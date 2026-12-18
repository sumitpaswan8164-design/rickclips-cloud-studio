#!/usr/bin/env node
// RickClips Cloud Studio orchestrator CLI.
// Usage: node orchestrator/scripts/rickclips.mjs <command> [args]
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
import {
  PATHS, ensureDir, readJson, writeJson, writeText, slugify, stamp, log, warn,
  parseArgs, rel, ROOT,
} from './lib/util.mjs';
import {run, which} from './lib/shell.mjs';
import {loadState, saveState, getProduction, updateProduction} from './lib/state.mjs';
import {
  FPS, TOTAL_FRAMES, WIDTH, HEIGHT, assignRanges, validateTimeline, sceneAt,
} from './lib/timeline.mjs';
import {
  findBlender, blenderVersion, buildBlend, exportManifest,
} from './lib/blender.mjs';
import {renderProduction, renderRange, probe, qualityWarnings} from './lib/remotion.mjs';
import {makeBed, makeSfx} from './build_audio.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));

function fail(msg, code = 1) {
  console.error('[studio:error]', msg);
  process.exit(code);
}

function prodDir(slug) {
  return path.join(PATHS.productions, slug);
}

function requireProd(slug) {
  const dir = prodDir(slug);
  if (!slug || !fs.existsSync(dir)) fail(`production "${slug}" not found. Run: new ${slug || '<slug>'} --idea "..."`);
  return dir;
}

function defaultSceneSpec() {
  return readJson(path.join(ROOT, 'blender', 'templates', 'scene_spec.example.json'));
}

function titleFromIdea(idea) {
  const t = String(idea || 'Untitled short').replace(/\s+/g, ' ').trim();
  return t.length > 54 ? t.slice(0, 51).trimEnd() + '…' : t;
}

// ------------------------------------------------------------ doctor

async function cmdDoctor(args) {
  const results = [];
  const add = (name, ok, detail, required = true) => results.push({name, ok, detail, required});

  add('node', true, process.version);
  const npm = await run('npm', ['--version'], {shell: true, timeout: 30000});
  add('npm', npm.code === 0, (npm.stdout || npm.stderr).trim().split(/\r?\n/)[0]);
  for (const tool of ['ffmpeg', 'ffprobe']) {
    const r = await run(tool, ['-version'], {timeout: 30000});
    add(tool, r.code === 0, (r.stdout || r.stderr).trim().split(/\r?\n/)[0]);
  }
  const py = await run('python', ['--version'], {timeout: 30000});
  add('python', py.code === 0, (py.stdout || py.stderr).trim());
  const blender = findBlender();
  if (blender) {
    const v = await blenderVersion(blender);
    add('blender', true, `${v} @ ${blender}`);
  } else {
    add('blender', false, 'not found (set BLENDER env var)');
  }
  const gh = await run('gh', ['auth', 'status'], {shell: true, timeout: 30000});
  add('gh (optional)', gh.code === 0,
    gh.code === 0 ? 'authenticated' : 'not logged in — manual: gh auth login', false);
  const remotionPkg = path.join(ROOT, 'node_modules', 'remotion', 'package.json');
  const remotionOk = fs.existsSync(remotionPkg);
  add('npm install', remotionOk,
    remotionOk ? `remotion ${readJson(remotionPkg)?.version}` : 'run: npm install', true);

  const total = os.totalmem() / 1048576;
  const free = os.freemem() / 1048576;
  add('memory', free > 400, `${Math.round(free)} MB free / ${Math.round(total)} MB`, false);
  try {
    const st = fs.statfsSync(ROOT);
    const gb = (st.bavail * st.bsize) / 1073741824;
    add('disk', gb > 2, `${gb.toFixed(1)} GB free`, false);
  } catch {}

  if (args.json) {
    console.log(JSON.stringify({ok: results.filter((r) => r.required).every((r) => r.ok), results}, null, 2));
  } else {
    console.log('RickClips Cloud Studio — doctor');
    for (const r of results) {
      const tag = r.ok ? 'OK     ' : r.required ? 'MISSING' : 'OPTIONAL';
      console.log(`  [${tag}] ${r.name.padEnd(14)} ${r.detail}`);
    }
  }
  const bad = results.filter((r) => r.required && !r.ok);
  if (bad.length) {
    console.error(`\nMissing required tools: ${bad.map((b) => b.name).join(', ')}. See docs/TROUBLESHOOTING.md`);
    process.exit(1);
  }
}

// ------------------------------------------------------------ new / plan / build

const BEATS = [
  ['s1', 'canvas', 'day', 'Hook', 'Opening', 'push'],
  ['s2', '3d', 'day', 'The setup', 'The town', 'push'],
  ['s3', 'canvas', 'dusk', 'Escalation', 'The plan', 'orbit'],
  ['s4', '3d', 'dusk', 'The turn', 'The attempt', 'pan'],
  ['s5', 'canvas', 'night', 'The twist', 'The twist', 'push'],
  ['s6', '3d', 'night', 'Payoff', 'The payoff', 'pull'],
];

const PLACEHOLDER_CAPTIONS = [
  'You see, the town had one very loud problem.',
  'Everybody had a different idea about it.',
  'So they called a meeting. It went badly.',
  'The first plan lasted about four minutes.',
  'Then somebody had a much worse idea.',
  'And that is how the town got its nickname.',
];

async function cmdNew(args) {
  const slug = slugify(args._[0] || args.slug || 'untitled');
  const idea = args.idea || 'Untitled idea';
  const dir = prodDir(slug);
  if (fs.existsSync(dir) && !args.force) {
    fail(`production "${slug}" already exists (use --force to overwrite)`);
  }
  if (fs.existsSync(dir) && args.force) fs.rmSync(dir, {recursive: true, force: true});

  for (const sub of ['assets', 'audio', 'blender/previews', 'cloud', 'renders']) {
    ensureDir(path.join(dir, sub));
  }

  const project = {
    slug, title: titleFromIdea(idea), idea,
    seconds: Number(args.seconds || 60), fps: FPS, width: WIDTH, height: HEIGHT,
    frames: TOTAL_FRAMES, createdAt: stamp(),
  };
  writeJson(path.join(dir, 'project.json'), project);

  const scenes = BEATS.map(([id, kind, palette, title, captionTitle, camera], i) => ({
    id, kind, palette, title, camera,
    caption: PLACEHOLDER_CAPTIONS[i],
    seed: 7 + i * 3,
    weight: 1,
  }));
  const timeline = {
    slug, title: project.title, fps: FPS, width: WIDTH, height: HEIGHT,
    scenes, captions: [], audio: null,
  };
  writeJson(path.join(dir, 'timeline.json'), timeline);
  writeJson(path.join(dir, 'blender', 'scene_spec.json'), defaultSceneSpec());
  writeJson(path.join(dir, 'storyboard.json'), {
    slug, idea,
    beats: BEATS.map(([id, kind, palette, title], i) => ({
      id, scene: `s${i + 1}`, kind, palette, title,
      action: 'TODO: describe the visible action, camera move and gag timing',
      frames: '300',
    })),
  });

  writeText(path.join(dir, 'brief.md'), `# Brief — ${project.title}

**Slug:** ${slug}
**Idea:** ${idea}
**Format:** 1920x1080, 30 fps, 1800 frames (60.0 s), H.264, stereo audio

## Story (fill in)
- Hook (0–3 s):
- Setup:
- Escalation:
- Turn:
- Payoff (last word):
- Visual motifs / palette:
- Characters:
- Sound:

## Constraints
- Free tools/assets only. No paid APIs. No commercial editor.
- Rick's Clips style: hand-drawn 2D cards in a lit 3D world, one key light,
  eased move-land-hold cameras, readable gags, calm music bed.
`);
  writeText(path.join(dir, 'script.md'), `# Script — ${project.title}

Idea: ${idea}

| Beat | Time | Visual | Caption / VO |
|---|---|---|---|
| Hook | 0–10 s | TODO | ${PLACEHOLDER_CAPTIONS[0]} |
| Setup | 10–20 s | TODO | ${PLACEHOLDER_CAPTIONS[1]} |
| Escalation | 20–30 s | TODO | ${PLACEHOLDER_CAPTIONS[2]} |
| Turn | 30–40 s | TODO | ${PLACEHOLDER_CAPTIONS[3]} |
| Twist | 40–50 s | TODO | ${PLACEHOLDER_CAPTIONS[4]} |
| Payoff | 50–60 s | TODO | ${PLACEHOLDER_CAPTIONS[5]} |

Rules: one idea per caption, max 64 chars, payoff lands on the last word,
no CTA. Edit \`timeline.json\` to match this script, then run \`plan ${slug}\`.
`);

  updateProduction(slug, {
    slug, title: project.title, idea, phase: 'created', dir: rel(dir),
    createdAt: new Date().toISOString(),
  });
  log(`created productions/${slug}`);
  log(`next: edit script.md + timeline.json, then: node orchestrator/scripts/rickclips.mjs plan ${slug}`);
}

async function cmdPlan(args) {
  const slug = slugify(args._[0] || '');
  const dir = requireProd(slug);
  const tlPath = path.join(dir, 'timeline.json');
  const tl = readJson(tlPath);
  if (!tl) fail(`timeline.json missing for ${slug}`);
  tl.slug = tl.slug || slug;
  tl.fps = tl.fps || FPS;
  tl.width = tl.width || WIDTH;
  tl.height = tl.height || HEIGHT;
  assignRanges(tl);
  if (!Array.isArray(tl.captions) || tl.captions.length === 0) {
    tl.captions = tl.scenes
      .filter((s) => s.caption && s.kind !== 'title')
      .map((s) => ({from: s.from + 15, to: s.to - 15, text: s.caption}));
  }
  const errors = validateTimeline(tl);
  if (errors.length) {
    updateProduction(slug, {phase: 'plan-error', planErrors: errors});
    console.error(`Plan failed for ${slug}:`);
    for (const e of errors) console.error('  - ' + e);
    process.exit(1);
  }
  writeJson(tlPath, tl);
  updateProduction(slug, {
    phase: 'planned', totalFrames: TOTAL_FRAMES, planErrors: [],
    scenes: tl.scenes.map((s) => ({id: s.id, kind: s.kind, from: s.from, to: s.to, palette: s.palette})),
  });
  log(`planned ${slug}: ${tl.scenes.length} scenes, ${tl.captions.length} captions, ${TOTAL_FRAMES} frames`);
  for (const s of tl.scenes) {
    log(`  ${String(s.id).padEnd(3)} ${String(s.kind).padEnd(6)} ${String(s.palette).padEnd(5)} ${String(s.from).padStart(4)}-${String(s.to).padStart(4)}  ${s.title || ''}`);
  }
}

async function cmdBuild(args) {
  const slug = slugify(args._[0] || '');
  const dir = requireProd(slug);
  const tl = readJson(path.join(dir, 'timeline.json'));
  if (!tl) fail(`timeline.json missing for ${slug}`);
  const errors = validateTimeline(tl);
  if (errors.length) fail('timeline invalid: ' + errors.join('; ') + ' (run: plan ' + slug + ')');

  const cast = [];
  for (const s of tl.scenes) {
    if (Array.isArray(s.cast)) cast.push(...s.cast);
  }
  const chars = cast.length ? cast : [
    {seed: 3, mood: 'smile', hat: 'cap', prop: 'shovel', x: 0.08, h: 0.62},
    {seed: 11, mood: 'shout', hat: 'beanie', prop: 'flag', flip: true, x: 0.62, h: 0.62},
  ];
  writeJson(path.join(dir, 'assets', 'characters.json'), chars);
  writeJson(path.join(dir, 'assets', 'palette.json'), {
    scenes: Object.fromEntries(tl.scenes.map((s) => [s.id, s.palette || 'day'])),
    palettes: ['day', 'dusk', 'night'],
  });
  writeJson(path.join(dir, 'assets', 'captions.json'), tl.captions || []);

  // Copy audio to public/ if referenced
  if (tl.audio?.music) {
    const pubFile = path.join(PATHS.public, tl.audio.music);
    const srcFile = path.join(dir, 'audio', path.basename(tl.audio.music));
    if (!fs.existsSync(pubFile) && fs.existsSync(srcFile)) {
      ensureDir(path.dirname(pubFile));
      fs.copyFileSync(srcFile, pubFile);
    }
  }
  updateProduction(slug, {phase: 'built', assets: {characters: chars.length, captions: (tl.captions || []).length}});
  log(`built assets for ${slug}: ${chars.length} characters, ${(tl.captions || []).length} captions`);
}

// ------------------------------------------------------------ blender

async function cmdBlender(args) {
  const slug = slugify(args._[0] || '');
  const dir = requireProd(slug);
  const bdir = path.join(dir, 'blender');
  ensureDir(bdir);
  const specPath = path.join(bdir, 'scene_spec.json');
  if (!fs.existsSync(specPath)) writeJson(specPath, defaultSceneSpec());
  const outBlend = path.join(bdir, `${slug}.blend`);
  const wantPreview = args.preview !== undefined || args.preview === true || args.nopreview === undefined;
  const previewPath = wantPreview ? path.join(bdir, 'previews', `${slug}_preview.png`) : null;
  const engine = args.engine || 'workbench';
  const samples = Number(args.samples || 16);
  const res = args.res || '960x540';

  log(`blender: building ${slug} (engine=${engine}, res=${res})`);
  const r = await buildBlend({specPath, outBlend, previewPath, engine, samples, res});
  if (!r.ok) {
    console.error((r.stderr || r.stdout || '').split(/\r?\n/).slice(-15).join('\n'));
    updateProduction(slug, {phase: 'blender-error'});
    fail('blender build failed');
  }
  let manifest = null;
  const m = await exportManifest(outBlend);
  if (m.ok) {
    manifest = m.manifest;
    writeJson(path.join(bdir, 'manifest.json'), manifest);
  } else {
    warn('manifest export failed: ' + m.error);
  }
  updateProduction(slug, {
    phase: 'blender-ready',
    blender: {
      blend: rel(outBlend),
      preview: previewPath ? rel(previewPath) : null,
      engine,
      objects: manifest?.objects ?? null,
      frames: manifest?.frames ?? null,
      missingImages: manifest?.missing_images?.length ?? 0,
      renderer: manifest?.engine ?? null,
    },
  });
  log(`blend:    ${rel(outBlend)}`);
  if (previewPath) log(`preview:  ${rel(previewPath)}`);
  if (manifest) log(`objects:  ${manifest.objects}, frames: ${manifest.frames?.join('-')}, missing images: ${manifest.missing_images?.length ?? 0}`);
}

// ------------------------------------------------------------ cloud prep

async function cmdColab(args) {
  const slug = slugify(args._[0] || '');
  const dir = requireProd(slug);
  const nbPath = path.join(PATHS.cloud, 'colab', 'RickClips_Blender_Preview.ipynb');
  const nb = readJson(nbPath);
  if (!nb || !Array.isArray(nb.cells)) fail('Colab notebook is missing or invalid JSON');
  const outZip = path.join(PATHS.previews, `${slug}-colab.zip`);
  const r = await run('python', [
    path.join(PATHS.cloud, 'colab', 'make_zip.py'),
    '--root', ROOT, '--slug', slug, '--out', outZip,
  ], {cwd: ROOT, timeout: 120000});
  if (r.code !== 0) fail('colab zip failed: ' + (r.stderr || r.stdout));
  const instructions = `# Colab preview — ${slug}

1. Go to https://colab.research.google.com → File → Upload notebook →
   upload \`cloud/colab/RickClips_Blender_Preview.ipynb\` (or open it from Drive).
2. Runtime → Change runtime type → T4 GPU (free tier; subject to availability).
3. Run the cells in order and upload \`${path.basename(outZip)}\` when prompted.
4. Preview stills are rendered at 960x540 with Cycles (low samples) and zipped
   for download from the last cell.

Status: NEEDS MANUAL RUN (free Colab sessions are interactive only; no API/background jobs).
Zip: ${rel(outZip)}
`;
  writeText(path.join(dir, 'cloud', 'colab-instructions.md'), instructions);
  updateProduction(slug, {
    cloud: {
      ...(getProduction(slug)?.cloud || {}),
      colab: {status: 'needs-manual', zip: rel(outZip), notebook: rel(nbPath), cells: nb.cells.length},
    },
  });
  log(`colab package: ${rel(outZip)} (${nb.cells.length} notebook cells validated)`);
  log('manual step: upload the notebook + zip to https://colab.research.google.com and run the cells');
}

async function cmdSheepit(args) {
  const slug = slugify(args._[0] || '');
  const dir = requireProd(slug);
  const blend = path.join(dir, 'blender', `${slug}.blend`);
  if (!fs.existsSync(blend)) fail(`blend not found: ${rel(blend)} (run: blender ${slug} first)`);
  const outZip = path.join(PATHS.previews, `${slug}-sheepit.zip`);
  const frames = args.frames || '1-1800';
  const r = await run('python', [
    path.join(PATHS.cloud, 'sheepit', 'package_sheepit.py'),
    '--blend', blend, '--out', outZip, '--name', slug, '--frames', frames,
  ], {cwd: ROOT, timeout: 300000});
  if (r.code !== 0) {
    console.error((r.stderr || r.stdout || '').slice(-2000));
    fail('sheepit packaging failed');
  }
  let summary = null;
  for (const line of (r.stdout || '').split(/\r?\n/)) {
    if (line.startsWith('SHEEPIT_PACKAGE ')) {
      try { summary = JSON.parse(line.slice('SHEEPIT_PACKAGE '.length)); } catch {}
    }
  }
  const checklist = `# SheepIt package — ${slug}

Package: ${rel(outZip)}
${summary ? `Frames: ${summary.frames} · Blend: ${path.basename(summary.blend)} · Packed assets: ${summary.packed ? 'yes' : 'no'}` : ''}

## Manual submission (SheepIt has no public API)
1. Create a free account at https://www.sheepit-renderfarm.com
2. Install the SheepIt client (free) and log in, OR use the web upload form.
3. Upload the zip, set output format PNG, frame range ${frames}.
4. Wait for the queue (priority depends on contributed points), then download frames.
5. Validate the frames locally:

   python cloud/sheepit/validate_frames.py --dir <download dir> --expect 1800
`;
  writeText(path.join(dir, 'cloud', 'sheepit-checklist.md'), checklist);
  updateProduction(slug, {
    cloud: {
      ...(getProduction(slug)?.cloud || {}),
      sheepit: {status: 'needs-manual', zip: rel(outZip), frames, summary},
    },
  });
  log(`sheepit package: ${rel(outZip)}`);
  if (summary) log(`frames=${summary.frames} packed=${summary.packed} missing=${summary.missing_images?.length ?? 0}`);
  log('manual step: upload the zip on sheepit-renderfarm.com (see cloud/sheepit-checklist.md)');
}

async function cmdAudio(args) {
  const slug = slugify(args._[0] || '');
  const dir = requireProd(slug);
  const seconds = Number(args.seconds || 64);
  const outDir = path.join(PATHS.public, 'audio', slug);
  ensureDir(outDir);
  const bed = await makeBed(path.join(outDir, 'bed.wav'), seconds);
  if (!bed.ok) fail('audio bed failed: ' + bed.stderr);
  for (const kind of ['hit', 'pop', 'thud']) {
    const s = await makeSfx(path.join(outDir, `${kind}.wav`), kind);
    if (!s.ok) warn(`sfx ${kind} failed: ${s.stderr}`);
  }
  const tlPath = path.join(dir, 'timeline.json');
  const tl = readJson(tlPath);
  if (tl) {
    if (!tl.audio) {
      tl.audio = {music: `audio/${slug}/bed.wav`, musicVolume: 0.8, sfx: []};
      writeJson(tlPath, tl);
    }
  }
  updateProduction(slug, {audio: {dir: `public/audio/${slug}`, music: `audio/${slug}/bed.wav`, seconds}});
  log(`audio built: public/audio/${slug}/{bed,hit,pop,thud}.wav`);
}

// ------------------------------------------------------------ render / verify

async function cmdRender(args, isResume = false) {
  const slug = slugify(args._[0] || '');
  const dir = requireProd(slug);
  const tl = readJson(path.join(dir, 'timeline.json'));
  if (!tl) fail(`timeline.json missing for ${slug}`);
  const errors = validateTimeline(tl);
  if (errors.length) fail('timeline invalid: ' + errors.join('; '));

  const framesArg = args.frames && args.frames !== true ? String(args.frames).split('-').map(Number) : null;
  const opts = {
    chunk: Number(args.chunk || 300),
    crf: Number(args.crf || 16),
    composition: args.composition || 'RickClipsShort',
    frames: framesArg && framesArg.length === 2 && framesArg.every(Number.isFinite) ? framesArg : null,
    onState: (st) => {
      updateProduction(slug, {
        phase: st.phase === 'error' ? 'render-error' : st.phase === 'done' ? 'rendered' : 'rendering',
        render: {
          key: st.key ?? null, status: st.status ?? null,
          done: st.done ?? null, total: st.total ?? null,
          finalPath: st.finalPath ?? getProduction(slug)?.render?.finalPath ?? null,
          updatedAt: new Date().toISOString(),
        },
      });
    },
  };
  if (isResume) log(`resuming ${slug} (verified chunks are skipped)`);
  const res = await renderProduction(slug, opts);
  if (!res.ok) fail(`render failed for ${slug}: ${res.error || 'see output above'}`);
  if (opts.frames) {
    log(`range ready: ${res.outFile} (${res.probe?.frames ?? '?'} frames)`);
    return;
  }
  log(`final: ${res.finalPath} (${res.probe?.frames ?? '?'} frames, ${res.probe?.sizeMB ?? '?'} MB)`);
  const warns = qualityWarnings(res.probe);
  if (warns.length) warn('quality warnings: ' + warns.join('; '));
  log(`next: node orchestrator/scripts/rickclips.mjs verify ${slug}`);
}

async function cmdVerify(args) {
  const slug = slugify(args._[0] || '');
  const dir = requireProd(slug);
  const st = getProduction(slug);
  const rstate = readJson(path.join(dir, 'render_state.json'), null);
  let videoRel = rstate?.finalPath || st?.render?.finalPath || null;
  if (!videoRel && args.file) videoRel = args.file;
  if (!videoRel) {
    const cands = fs.existsSync(PATHS.final)
      ? fs.readdirSync(PATHS.final)
          .filter((f) => f.startsWith(slug + '_v') && f.endsWith('.mp4'))
          .sort()
      : [];
    if (cands.length) videoRel = rel(path.join(PATHS.final, cands[cands.length - 1]));
  }
  if (!videoRel) fail(`no final video for ${slug} (run: render ${slug})`);
  const videoAbs = path.resolve(ROOT, videoRel);
  if (!fs.existsSync(videoAbs)) fail(`video not found: ${videoRel}`);

  const p = await probe(videoAbs);
  const warns = qualityWarnings(p);
  const r = await run('python', [
    path.join(HERE, 'verify_video.py'), '--video', videoAbs,
    '--expect', String(TOTAL_FRAMES), '--samples', String(args.samples || 12),
    '--require-audio',
  ], {cwd: ROOT, timeout: 300000});
  let report = null;
  try {
    report = JSON.parse(r.stdout);
  } catch {
    report = {ok: false, error: 'verify_video.py output unreadable', stdout: r.stdout, stderr: r.stderr};
  }
  const combined = {
    slug, video: videoRel, verifiedAt: stamp(),
    ok: Boolean(report.ok && warns.length === 0),
    probe: p,
    qualityWarnings: warns,
    frameCheck: report,
  };
  writeJson(path.join(dir, 'verify.json'), combined);
  updateProduction(slug, {
    phase: combined.ok ? 'verified' : 'verify-failed',
    verify: {
      ok: combined.ok, video: videoRel, frames: p.frames, duration: p.duration,
      sizeMB: p.sizeMB, hasAudio: p.hasAudio, warnings: warns,
      sampled: report.samples?.length ?? 0, problems: report.problems || [],
    },
  });
  if (args.json) {
    console.log(JSON.stringify(combined, null, 2));
  } else {
    log(`verify ${slug}: ${combined.ok ? 'PASS' : 'FAIL'}`);
    log(`  video: ${videoRel}`);
    log(`  frames=${p.frames} duration=${p.duration?.toFixed(2)}s ${p.width}x${p.height} ${p.codec}/${p.pixFmt} audio=${p.hasAudio} size=${p.sizeMB}MB`);
    if (report.samples?.length) {
      const blanks = report.samples.filter((s) => s.blank).length;
      log(`  sampled frames: ${report.samples.length}, blank: ${blanks}`);
    }
    for (const w of warns) console.log('  warning: ' + w);
    for (const pr of report.problems || []) console.log('  problem: ' + pr);
  }
  if (!combined.ok) process.exit(1);
}

// ------------------------------------------------------------ status / serve

function cmdStatus(args) {
  const slug = args._[0] ? slugify(args._[0]) : null;
  const state = loadState();
  if (args.json) {
    console.log(JSON.stringify(slug ? state.productions[slug] || null : state, null, 2));
    return;
  }
  const keys = slug ? [slug] : Object.keys(state.productions);
  if (!keys.length) {
    console.log('No productions yet. Run: new <slug> --idea "..."');
    return;
  }
  for (const k of keys) {
    const p = state.productions[k];
    if (!p) {
      console.log(`${k}: not in state`);
      continue;
    }
    console.log(`\n${k} — ${p.title || ''}`);
    console.log(`  phase: ${p.phase}`);
    const dir = prodDir(k);
    const rs = readJson(path.join(dir, 'render_state.json'), null);
    if (rs?.chunks) {
      const done = Object.values(rs.chunks).filter((c) => c.status === 'done').length;
      console.log(`  chunks: ${done}/${Object.keys(rs.chunks).length}  final: ${rs.finalPath || '-'}  status: ${rs.status || '-'}`);
    }
    if (p.blender) console.log(`  blender: ${p.blender.blend} (${p.blender.objects ?? '?'} objects)`);
    if (p.cloud) {
      for (const [svc, info] of Object.entries(p.cloud)) {
        console.log(`  cloud.${svc}: ${info.status}${info.zip ? ' ' + info.zip : ''}`);
      }
    }
    if (p.verify) console.log(`  verify: ${p.verify.ok ? 'PASS' : 'FAIL'} ${p.verify.video || ''}`);
  }
  console.log('');
}

async function cmdServe(args) {
  const port = args.port || '8787';
  await run('node', [path.join(HERE, 'serve.mjs'), '--port', String(port)], {cwd: ROOT, echo: true});
}

// ------------------------------------------------------------ main

const HELP = `RickClips Cloud Studio CLI

  doctor [--json]                     check node/npm/ffmpeg/python/blender/gh
  new <slug> --idea "..." [--force]   create a production skeleton
  plan <slug>                         assign frame ranges and validate timeline
  build <slug>                        build asset manifests (characters/captions)
  blender <slug> [--preview] [--engine workbench|eevee|cycles] [--res 960x540]
  audio <slug> [--seconds 64]         generate music bed + SFX in public/audio
  colab <slug>                        build Colab preview zip (manual run)
  sheepit <slug> [--frames 1-1800]    package validated SheepIt zip (manual run)
  render <slug> [--chunk 300] [--crf 16] [--frames a-b] [--composition Name]
  resume <slug>                       continue a chunked render
  verify <slug> [--samples 12] [--json]
  status [slug] [--json]
  serve [--port 8787]                 preview server (canvas2d + threejs)
`;

async function main() {
  const [, , cmdRaw, ...rest] = process.argv;
  const cmd = cmdRaw || 'help';
  const args = parseArgs(rest);
  switch (cmd) {
    case 'doctor': return cmdDoctor(args);
    case 'new': return cmdNew(args);
    case 'plan': return cmdPlan(args);
    case 'build': return cmdBuild(args);
    case 'blender': return cmdBlender(args);
    case 'colab': return cmdColab(args);
    case 'sheepit': return cmdSheepit(args);
    case 'audio': return cmdAudio(args);
    case 'render': return cmdRender(args, false);
    case 'resume': return cmdRender(args, true);
    case 'verify': return cmdVerify(args);
    case 'status': return cmdStatus(args);
    case 'serve': return cmdServe(args);
    case 'help':
    case '--help':
    case '-h':
      console.log(HELP);
      return;
    default:
      console.error(`Unknown command: ${cmd}\n`);
      console.log(HELP);
      process.exit(1);
  }
}

main().catch((e) => {
  console.error(e?.stack || e);
  process.exit(1);
});
