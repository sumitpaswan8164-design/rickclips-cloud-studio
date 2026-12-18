import fs from 'node:fs';
import path from 'node:path';
import {run} from './shell.mjs';
import {PATHS, ensureDir, readJson, writeJson, log, rel} from './util.mjs';
import {FPS, TOTAL_FRAMES, WIDTH, HEIGHT} from './timeline.mjs';

/** Probe a media file with ffprobe. Returns {ok, frames, width, height, fps, pixFmt, codec, duration, sizeMB, hasAudio}. */
export async function probe(file) {
  if (!fs.existsSync(file)) return {ok: false, error: 'file not found'};
  const r = await run('ffprobe', [
    '-v', 'error', '-count_frames', '-print_format', 'json', '-show_streams', '-show_format', file,
  ], {cwd: PATHS.root, timeout: 120000});
  if (r.code !== 0) return {ok: false, error: (r.stderr || 'ffprobe failed').slice(0, 400)};
  let j;
  try {
    j = JSON.parse(r.stdout);
  } catch (e) {
    return {ok: false, error: String(e)};
  }
  const v = (j.streams || []).find((s) => s.codec_type === 'video');
  const a = (j.streams || []).find((s) => s.codec_type === 'audio');
  if (!v) return {ok: false, error: 'no video stream'};
  const frames = parseInt(v.nb_read_frames ?? v.nb_frames ?? '0', 10) || 0;
  const [fn, fd] = String(v.r_frame_rate || '0/1').split('/').map(Number);
  const size = Number(j.format?.size || (fs.existsSync(file) ? fs.statSync(file).size : 0));
  return {
    ok: true,
    frames,
    width: v.width,
    height: v.height,
    fps: fd ? +(fn / fd).toFixed(3) : null,
    pixFmt: v.pix_fmt,
    codec: v.codec_name,
    duration: Number(j.format?.duration || 0),
    sizeMB: +(size / 1048576).toFixed(2),
    hasAudio: Boolean(a),
  };
}

export function frameCount(file) {
  return probe(file).then((p) => (p.ok ? p.frames : -1));
}

export function remotionRenderArgs({composition, outFile, propsPath, from, to, crf = 16}) {
  const args = [
    'remotion', 'render', PATHS.remotionEntry, composition, outFile,
    '--codec=h264', `--crf=${crf}`, '--pixel-format=yuv420p', '--image-format=png',
    '--concurrency=1', '--gl=angle', '--log=error', '--timeout=240000',
  ];
  if (propsPath) args.push(`--props=${propsPath}`);
  if (from !== undefined && to !== undefined) args.push(`--frames=${from}-${to}`);
  return args;
}

export async function renderRange({composition = 'RickClipsShort', propsPath = null, outFile, from, to, crf = 16, timeout = 40 * 60 * 1000}) {
  ensureDir(path.dirname(path.resolve(PATHS.root, outFile)));
  const args = remotionRenderArgs({composition, outFile, propsPath, from, to, crf});
  const r = await run('npx', args, {cwd: PATHS.root, shell: true, timeout});
  const want = from !== undefined && to !== undefined ? to - from + 1 : null;
  const p = await probe(path.resolve(PATHS.root, outFile));
  const ok = r.code === 0 && p.ok && (want === null || p.frames === want);
  return {ok, code: r.code, probe: p, stdout: r.stdout, stderr: r.stderr, outFile};
}

async function concatFiles(files, outFile, reencode = false) {
  const listPath = path.resolve(PATHS.root, outFile.replace(/\.mp4$/i, '.concat.txt'));
  const lines = files.map((f) => `file '${path.resolve(PATHS.root, f).replace(/\\/g, '/')}'`);
  fs.writeFileSync(listPath, lines.join('\n') + '\n', 'utf8');
  const args = ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', listPath,
    ...(reencode ? ['-c:v', 'libx264', '-crf', '16', '-pix_fmt', 'yuv420p', '-r', String(FPS)] : ['-c', 'copy']),
    '-movflags', '+faststart', outFile];
  const r = await run('ffmpeg', args, {cwd: PATHS.root, timeout: 30 * 60 * 1000});
  try { fs.unlinkSync(listPath); } catch {}
  return r.code === 0;
}

/** Split render: render head and tail separately, concat to the chunk file. */
async function renderSplit({slug, composition, propsPath, a, b, mid, crf, chunkFile}) {
  const head = chunkFile.replace(/\.mp4$/, '.head.mp4');
  const tail = chunkFile.replace(/\.mp4$/, '.tail.mp4');
  const r1 = await renderRange({composition, propsPath, outFile: head, from: a, to: mid, crf});
  if (!r1.ok) return {ok: false, stage: 'head', detail: r1};
  const r2 = await renderRange({composition, propsPath, outFile: tail, from: mid + 1, to: b, crf});
  if (!r2.ok) return {ok: false, stage: 'tail', detail: r2};
  const ok = await concatFiles([head, tail], chunkFile, false);
  const p = await probe(path.resolve(PATHS.root, chunkFile));
  if (!ok || !p.ok || p.frames !== b - a + 1) {
    const ok2 = await concatFiles([head, tail], chunkFile, true);
    const p2 = await probe(path.resolve(PATHS.root, chunkFile));
    try { fs.unlinkSync(path.resolve(PATHS.root, head)); } catch {}
    try { fs.unlinkSync(path.resolve(PATHS.root, tail)); } catch {}
    return {ok: ok2 && p2.ok && p2.frames === b - a + 1, probe: p2};
  }
  try { fs.unlinkSync(path.resolve(PATHS.root, head)); } catch {}
  try { fs.unlinkSync(path.resolve(PATHS.root, tail)); } catch {}
  return {ok: true, probe: p};
}

function nextVersionPath(slug) {
  ensureDir(PATHS.final);
  let max = 0;
  for (const f of fs.readdirSync(PATHS.final)) {
    const m = f.match(new RegExp(`^${slug.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}_v(\\d+)\\.mp4$`));
    if (m) max = Math.max(max, Number(m[1]));
  }
  return path.join(PATHS.final, `${slug}_v${max + 1}.mp4`);
}

/**
 * Render one production in chunks with resume, retries, split fallback and
 * final stitching. Never overwrites an existing delivered version.
 */
export async function renderProduction(slug, opts = {}) {
  const {
    chunk = 300,
    crf = 16,
    composition = 'RickClipsShort',
    frames = null,
    onState = () => {},
  } = opts;
  const prodDir = path.join(PATHS.productions, slug);
  const timelinePath = path.join(prodDir, 'timeline.json');
  const timeline = readJson(timelinePath);
  if (!timeline) throw new Error(`timeline.json not found for "${slug}" (run: plan ${slug})`);

  const propsPath = rel(timelinePath);
  const chunkDir = ensureDir(path.join(PATHS.final, 'chunks', slug));

  // Single-range mode (manual chunk / smoke test)
  if (frames) {
    const outRel = rel(path.join(PATHS.final, `${slug}_${frames[0]}-${frames[1]}.mp4`));
    const r = await renderRange({composition, propsPath, outFile: outRel, from: frames[0], to: frames[1], crf});
    return {ok: r.ok, outFile: outRel, probe: r.probe};
  }

  const size = Number(chunk) || 300;
  const ranges = [];
  for (let a = 0; a < TOTAL_FRAMES; a += size) {
    ranges.push([a, Math.min(a + size - 1, TOTAL_FRAMES - 1)]);
  }

  const state = {composition, crf, chunk: size, chunks: {}, finalPath: null};
  const statePath = path.join(prodDir, 'render_state.json');
  const prev = readJson(statePath, null);
  const prevStatus = prev?.status || null;
  if (prev) Object.assign(state, prev, {composition, crf, chunk: size, chunks: prev.chunks || {}});
  state.status = prevStatus === 'done' ? null : prevStatus;

  const chunkFiles = [];
  for (const [a, b] of ranges) {
    const key = `${a}-${b}`;
    const name = `${slug}_${key}.mp4`;
    const relFile = rel(path.join(chunkDir, name));
    const absFile = path.resolve(PATHS.root, relFile);
    const want = b - a + 1;
    chunkFiles.push(relFile);

    const existing = fs.existsSync(absFile) ? await probe(absFile) : null;
    if (existing?.ok && existing.frames === want) {
      state.chunks[key] = {status: 'done', frames: existing.frames, file: relFile, skipped: true};
      writeJson(statePath, state);
      log(`skip ${name} (verified ${existing.frames} frames)`);
      onState({phase: 'rendering', key, status: 'skipped'});
      continue;
    }
    if (fs.existsSync(absFile)) {
      log(`discard bad ${name} (${existing?.frames ?? '?'} frames)`);
      fs.unlinkSync(absFile);
    }

    let ok = false;
    let lastProbe = null;
    for (let attempt = 1; attempt <= 3 && !ok; attempt++) {
      log(`render ${name} (frame ${a}-${b}, attempt ${attempt})`);
      const part = rel(path.join(chunkDir, `${slug}_${key}.part.mp4`));
      const partAbs = path.resolve(PATHS.root, part);
      try { fs.unlinkSync(partAbs); } catch {}
      const r = await renderRange({composition, propsPath, outFile: part, from: a, to: b, crf});
      lastProbe = r.probe;
      if (r.ok) {
        fs.renameSync(partAbs, absFile);
        ok = true;
      } else {
        try { fs.unlinkSync(partAbs); } catch {}
        log(`attempt ${attempt} failed for ${name}: ${r.probe?.frames ?? 0} frames`);
      }
    }

    if (!ok && b - a + 1 > 8) {
      // Crossfade-heavy chunks sometimes fail as a whole; split 4 + rest.
      log(`trying split render for ${name}`);
      const split = await renderSplit({
        slug, composition, propsPath, a, b, mid: a + 3, crf,
        chunkFile: relFile,
      });
      if (split.ok) {
        ok = true;
        lastProbe = split.probe;
      }
    }

    if (!ok) {
      state.chunks[key] = {status: 'error', frames: lastProbe?.frames ?? 0, file: relFile};
      writeJson(statePath, state);
      onState({phase: 'error', key, status: 'error'});
      return {ok: false, error: `chunk ${key} failed after retries`, state};
    }

    const p = await probe(absFile);
    state.chunks[key] = {status: 'done', frames: p.frames, file: relFile};
    writeJson(statePath, state);
    log(`done ${name} (${p.frames} frames, ${p.sizeMB} MB)`);
    onState({phase: 'rendering', key, status: 'done', done: Object.values(state.chunks).filter((c) => c.status === 'done').length, total: ranges.length});
  }

  // Stitch. A finished previous run is never overwritten: a new run writes vN+1.
  let finalAbs = prev?.finalPath && prevStatus !== 'done'
    ? path.resolve(PATHS.root, prev.finalPath)
    : nextVersionPath(slug);
  let finalRel = rel(finalAbs);
  log(`stitching ${chunkFiles.length} chunks -> ${finalRel}`);
  onState({phase: 'stitching'});
  let stitched = await concatFiles(chunkFiles, finalRel, false);
  let p = await probe(finalAbs);
  if (!stitched || !p.ok || p.frames !== TOTAL_FRAMES) {
    log(`copy stitch gave ${p.frames ?? '?'} frames; re-encoding`);
    stitched = await concatFiles(chunkFiles, finalRel, true);
    p = await probe(finalAbs);
  }
  state.finalPath = finalRel;
  state.finalProbe = p;
  state.status = stitched && p.ok && p.frames === TOTAL_FRAMES ? 'done' : 'error';
  if (state.status === 'error') state.finalPath = null;
  writeJson(statePath, state);
  onState({phase: state.status, finalPath: finalRel, probe: p});
  return {ok: state.status === 'done', finalPath: finalRel, probe: p, state};
}

export function qualityWarnings(p) {
  const w = [];
  if (!p.ok) return ['probe failed: ' + p.error];
  if (p.frames !== TOTAL_FRAMES) w.push(`frames=${p.frames}, expected ${TOTAL_FRAMES}`);
  if (p.width !== WIDTH || p.height !== HEIGHT) w.push(`resolution=${p.width}x${p.height}, expected ${WIDTH}x${HEIGHT}`);
  if (p.fps !== FPS) w.push(`fps=${p.fps}, expected ${FPS}`);
  if (p.codec !== 'h264') w.push(`codec=${p.codec}, expected h264`);
  if (p.pixFmt !== 'yuv420p') w.push(`pix_fmt=${p.pixFmt}, expected yuv420p`);
  if (!p.hasAudio) w.push('no audio stream');
  return w;
}
