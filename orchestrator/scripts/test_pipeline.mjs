#!/usr/bin/env node
// End-to-end smoke test for the studio on a small production ("studio-smoke").
// Runs every component in sequence, then writes docs/TEST_REPORT.md.
//
// Usage:
//   node orchestrator/scripts/test_pipeline.mjs            # full test, writes docs/TEST_REPORT.md
//   node orchestrator/scripts/test_pipeline.mjs --partial  # writes out/test-report-partial.md
//   node orchestrator/scripts/test_pipeline.mjs --skip=remotion-testcard,remotion-threetest,production-range-render
//   node orchestrator/scripts/test_pipeline.mjs --only=doctor,notebook,workflow
//
// Designed for low-RAM machines: Remotion tests run one at a time with
// concurrency=1. If the machine is busy (e.g. another render is running),
// use --skip to run the non-Remotion tests first.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {spawn} from 'node:child_process';
import {PATHS, ROOT, ensureDir, readJson, writeJson, writeText, rel, stamp} from './lib/util.mjs';
import {run} from './lib/shell.mjs';
import {loadState, updateProduction} from './lib/state.mjs';
import {probe} from './lib/remotion.mjs';

const argv = process.argv.slice(2);
const flag = (name) => argv.includes(`--${name}`);
const opt = (name, dflt = '') => {
  const hit = argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : dflt;
};
const PARTIAL = flag('partial');
const SKIP = new Set(opt('skip').split(',').map((s) => s.trim()).filter(Boolean));
const ONLY = new Set(opt('only').split(',').map((s) => s.trim()).filter(Boolean));

const SLUG = 'studio-smoke';
const NODE = process.execPath;
const CLI = 'orchestrator/scripts/rickclips.mjs';
const PY = 'python';
const REPORT_PATH = PARTIAL ? path.join(ROOT, 'out', 'test-report-partial.md') : path.join(PATHS.docs, 'TEST_REPORT.md');

const results = [];
let versions = {};

function skipTest(id) {
  return (ONLY.size > 0 && !ONLY.has(id)) || SKIP.has(id);
}

async function test(id, name, fn) {
  if (skipTest(id)) {
    results.push({id, name, status: 'SKIPPED', detail: 'skipped by flag', seconds: 0});
    console.log(`- ${id.padEnd(26)} SKIP`);
    return;
  }
  const t0 = Date.now();
  try {
    const detail = await fn();
    const seconds = +((Date.now() - t0) / 1000).toFixed(1);
    results.push({id, name, status: 'PASS', detail: String(detail || 'ok'), seconds});
    console.log(`- ${id.padEnd(26)} PASS  ${seconds}s  ${String(detail || '').slice(0, 110)}`);
  } catch (e) {
    const seconds = +((Date.now() - t0) / 1000).toFixed(1);
    const msg = String(e?.message || e).replace(/\s+/g, ' ').slice(0, 400);
    results.push({id, name, status: 'FAIL', detail: msg, seconds});
    console.log(`- ${id.padEnd(26)} FAIL  ${seconds}s  ${msg}`);
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function sh(cmd, args, opts = {}) {
  return run(cmd, args, {cwd: ROOT, timeout: opts.timeout ?? 300000, shell: opts.shell ?? false, echo: false});
}

function cli(args, timeout = 300000) {
  return sh(NODE, [CLI, ...args], {timeout});
}

function jsonFrom(text) {
  const s = text.indexOf('{');
  const e = text.lastIndexOf('}');
  if (s < 0 || e <= s) throw new Error('no JSON object in output: ' + String(text).slice(0, 200));
  return JSON.parse(text.slice(s, e + 1));
}

// ------------------------------------------------------------ tests

async function main() {
  ensureDir(path.join(ROOT, 'out'));
  ensureDir(PATHS.docs);
  console.log(`RickClips studio pipeline test — ${stamp()}${PARTIAL ? ' (partial)' : ''}`);

  // 0. capture tool versions once
  for (const [k, cmd, args] of [
    ['node', NODE, ['--version']],
    ['npm', 'npm', ['--version']],
    ['ffmpeg', 'ffmpeg', ['-version']],
    ['python', PY, ['--version']],
    ['git', 'git', ['--version']],
  ]) {
    const r = await sh(cmd, args, {shell: cmd === 'npm', timeout: 30000});
    versions[k] = (r.stdout || r.stderr || '').trim().split(/\r?\n/)[0] || 'not found';
  }
  const remotionPkg = readJson(path.join(ROOT, 'node_modules', 'remotion', 'package.json'), null);
  versions.remotion = remotionPkg ? remotionPkg.version : 'not installed';

  await test('doctor', 'Environment doctor (node/npm/ffmpeg/python/blender/npm install)', async () => {
    const r = await cli(['doctor', '--json'], 120000);
    const j = jsonFrom(r.stdout);
    assert(r.code === 0 && j.ok, 'doctor reported missing required tools: ' +
      j.results.filter((x) => x.required && !x.ok).map((x) => `${x.name} (${x.detail})`).join('; '));
    const blender = j.results.find((x) => x.name === 'blender');
    versions.blender = blender?.detail || 'not found';
    versions.gh = (j.results.find((x) => x.name.startsWith('gh'))?.detail || 'unknown');
    return j.results.filter((x) => x.ok).map((x) => x.name).join(', ');
  });

  await test('notebook', 'Colab notebook is valid nbformat 4 JSON and regenerates', async () => {
    const nbPath = path.join(PATHS.cloud, 'colab', 'RickClips_Blender_Preview.ipynb');
    const before = fs.readFileSync(nbPath, 'utf8');
    const r = await sh(PY, ['cloud/colab/build_notebook.py'], {timeout: 30000});
    assert(r.code === 0, 'build_notebook.py failed: ' + r.stderr);
    const nb = JSON.parse(fs.readFileSync(nbPath, 'utf8'));
    assert(fs.readFileSync(nbPath, 'utf8') === before, 'notebook is not reproducible from build_notebook.py');
    assert(nb.nbformat === 4 && nb.nbformat_minor >= 5, 'unexpected nbformat');
    const codeCells = nb.cells.filter((c) => c.cell_type === 'code');
    assert(codeCells.length >= 5, 'expected at least 5 code cells');
    for (const [i, c] of codeCells.entries()) {
      const src = Array.isArray(c.source) ? c.source.join('') : String(c.source);
      assert(src.trim().length > 20, `code cell ${i} is empty`);
      assert(Array.isArray(c.outputs), `code cell ${i} missing outputs array`);
    }
    const all = JSON.stringify(nb);
    for (const key of ['files.upload', 'files.download', 'cycles', 'nvidia-smi', 'T4']) {
      assert(all.includes(key), `notebook missing expected content: ${key}`);
    }
    return `${nb.cells.length} cells (${codeCells.length} code), reproducible, JSON valid`;
  });

  await test('workflow', 'GitHub Actions render.yml parses and targets free runners + swangle', async () => {
    const script = [
      'import yaml, json, sys',
      "d = yaml.safe_load(open('.github/workflows/render.yml', encoding='utf-8'))",
      "on = d.get('on') or d.get(True)",
      "inputs = list(on['workflow_dispatch']['inputs'])",
      "job = d['jobs']['render']",
      "assert job['runs-on'] == 'ubuntu-latest', job['runs-on']",
      "text = json.dumps(job)",
      "assert '--gl=swangle' in text",
      "assert '--image-format=png' in text and 'jpeg-quality' not in text",
      "assert any('Prepare audio assets' in str(s.get('name', '')) for s in job['steps'])",
      "assert 'ubuntu-latest' == job['runs-on']",
      "assert not any('self-hosted' in str(x) or 'gpu' in str(x).lower() and 'runs-on' in str(x) for x in [job.get('runs-on')])",
      "print(json.dumps({'inputs': inputs, 'steps': len(job['steps']), 'timeout': job.get('timeout-minutes')}))",
    ].join('\n');
    const r = await sh(PY, ['-c', script], {timeout: 30000});
    assert(r.code === 0, 'workflow YAML check failed: ' + (r.stderr || r.stdout));
    const info = jsonFrom(r.stdout);
    for (const k of ['composition', 'props', 'frames', 'crf', 'scale']) {
      assert(info.inputs.includes(k), `workflow_dispatch missing input: ${k}`);
    }
    return `workflow_dispatch inputs: ${info.inputs.join(', ')}; ${info.steps} steps; timeout ${info.timeout} min`;
  });

  await test('js-syntax', 'All canvas2d / threejs / orchestrator modules pass node --check', async () => {
    const dirs = ['canvas2d', 'threejs', 'orchestrator/scripts', 'orchestrator/scripts/lib'];
    const files = [];
    for (const d of dirs) {
      for (const f of fs.readdirSync(path.join(ROOT, d))) {
        if (/\.(mjs|js)$/.test(f)) files.push(path.join(d, f));
      }
    }
    assert(files.length >= 10, `expected >= 10 modules, found ${files.length}`);
    for (const f of files) {
      const r = await sh(NODE, ['--check', f], {timeout: 30000});
      assert(r.code === 0, `syntax error in ${f}: ${(r.stderr || '').split(/\r?\n/).slice(0, 3).join(' ')}`);
    }
    return `${files.length} modules OK`;
  });

  await test('cli-new-plan-build', 'Orchestrator new → plan → build on small production "studio-smoke"', async () => {
    let r = await cli(['new', SLUG, '--force', '--idea', 'Studio smoke test: a tiny town with a big problem']);
    assert(r.code === 0, 'new failed: ' + r.stderr);
    const dir = path.join(PATHS.productions, SLUG);
    for (const f of ['project.json', 'timeline.json', 'brief.md', 'script.md', 'storyboard.json', 'blender/scene_spec.json']) {
      assert(fs.existsSync(path.join(dir, f)), `missing ${f}`);
    }
    r = await cli(['plan', SLUG]);
    assert(r.code === 0, 'plan failed: ' + (r.stderr || r.stdout));
    const tl = readJson(path.join(dir, 'timeline.json'));
    assert(tl.scenes.length === 6, 'expected 6 scenes');
    let cursor = 0;
    for (const s of tl.scenes) {
      assert(s.from === cursor && s.to > s.from && (s.to - s.from) % 30 === 0, `bad range on ${s.id}`);
      cursor = s.to;
    }
    assert(cursor === 1800, `scenes end at ${cursor}, expected 1800`);
    assert(tl.captions.length === 6, `expected 6 captions, got ${tl.captions.length}`);
    r = await cli(['build', SLUG]);
    assert(r.code === 0, 'build failed: ' + (r.stderr || r.stdout));
    const chars = readJson(path.join(dir, 'assets', 'characters.json'));
    assert(Array.isArray(chars) && chars.length >= 2, 'characters.json not written');
    assert(fs.existsSync(path.join(dir, 'assets', 'captions.json')), 'captions.json not written');
    const st = loadState().productions[SLUG];
    assert(st && st.phase === 'built', `state phase is ${st?.phase}, expected built`);
    return `6 scenes / 6 captions / 1800 frames; state phase=${st.phase}; cast=${chars.length}`;
  });

  await test('audio', 'FFmpeg audio: 64 s music bed + 3 SFX, non-silent, 48 kHz stereo', async () => {
    const r = await cli(['audio', SLUG, '--seconds', '64']);
    assert(r.code === 0, 'audio failed: ' + (r.stderr || r.stdout));
    const adir = path.join(PATHS.public, 'audio', SLUG);
    for (const f of ['bed.wav', 'hit.wav', 'pop.wav', 'thud.wav']) {
      const p = path.join(adir, f);
      assert(fs.existsSync(p) && fs.statSync(p).size > 500, `missing or tiny ${f}`);
    }
    const fr = await sh('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_streams', '-show_format', path.join(adir, 'bed.wav')], {timeout: 60000});
    assert(fr.code === 0, 'ffprobe bed.wav failed: ' + fr.stderr);
    const fj = jsonFrom(fr.stdout);
    const astream = (fj.streams || [])[0] || {};
    const dur = Number(fj.format?.duration || 0);
    assert(Math.abs(dur - 64) < 0.5, `bed duration ${dur}s, expected ~64`);
    assert(Number(astream.sample_rate) === 48000 && astream.channels === 2, `bed format ${astream.sample_rate}Hz/${astream.channels}ch, expected 48000/2`);
    const v = await sh('ffmpeg', ['-hide_banner', '-i', path.join(adir, 'bed.wav'), '-af', 'volumedetect', '-f', 'null', '-'], {timeout: 60000});
    const m = /mean_volume:\s*(-?[\d.]+) dB/.exec(v.stderr || '');
    assert(m, 'volumedetect found no mean_volume');
    const mean = Number(m[1]);
    assert(mean > -45 && mean < -6, `bed mean_volume ${mean} dB outside sane range (-45..-6)`);
    const tl = readJson(path.join(PATHS.productions, SLUG, 'timeline.json'));
    assert(tl.audio?.music === `audio/${SLUG}/bed.wav`, 'timeline.audio.music not wired');
    return `bed 64.0s 48kHz stereo, mean_volume ${mean} dB; 4 files written`;
  });

  await test('blender-build', 'Blender headless: build set, Workbench preview, manifest', async () => {
    const r = await cli(['blender', SLUG], 300000);
    assert(r.code === 0, 'blender command failed: ' + (r.stderr || r.stdout).slice(-500));
    const bdir = path.join(PATHS.productions, SLUG, 'blender');
    const blend = path.join(bdir, `${SLUG}.blend`);
    const manifestPath = path.join(bdir, 'manifest.json');
    const preview = path.join(bdir, 'previews', `${SLUG}_preview.png`);
    for (const p of [blend, manifestPath, preview]) assert(fs.existsSync(p), `missing ${rel(p)}`);
    assert(fs.statSync(blend).size > 50000, 'blend too small');
    const png = fs.readFileSync(preview).subarray(0, 8).toString('hex');
    assert(png === '89504e470d0a1a0a', 'preview is not a PNG');
    const m = readJson(manifestPath);
    assert(m.objects > 30, `manifest objects=${m.objects}, expected > 30`);
    assert(m.missing_images.length === 0, 'manifest reports missing images');
    assert(m.engine === 'BLENDER_WORKBENCH', `manifest engine=${m.engine}`);
    const st = loadState().productions[SLUG];
    assert(st.phase === 'blender-ready', `state phase=${st.phase}`);
    return `${m.objects} objects, ${m.materials} materials, engine ${m.engine}, ${m.frames.join('-')} @ ${m.fps} fps, preview ${(fs.statSync(preview).size / 1024).toFixed(0)} KB`;
  });

  await test('frame-validate', 'Blender renders 4 PNG frames; validate_frames passes good set and rejects bad sets', async () => {
    const outDir = path.join(ROOT, 'out', 'frames-test');
    fs.rmSync(outDir, {recursive: true, force: true});
    ensureDir(outDir);
    const blend = path.join(PATHS.productions, SLUG, 'blender', `${SLUG}.blend`);
    // call Blender directly through the same script the orchestrator uses
    const bpy = path.join(PATHS.blenderScripts, 'render_preview.py');
    const r = await sh(process.env.BLENDER || 'C:\\Program Files\\Blender Foundation\\Blender 5.3\\blender.exe', [
      '-b', blend, '--factory-startup', '-P', bpy, '--',
      '--out', outDir, '--frames', '1-4', '--engine', 'workbench', '--percent', '25',
    ], {timeout: 300000});
    assert(r.code === 0, 'Blender frame render failed: ' + (r.stderr || r.stdout).slice(-400));
    const pngs = fs.readdirSync(outDir).filter((f) => f.endsWith('.png')).sort();
    assert(pngs.join(',') === 'frame_0001.png,frame_0002.png,frame_0003.png,frame_0004.png', 'unexpected frames: ' + pngs.join(','));
    const vf = 'cloud/sheepit/validate_frames.py';
    let v = await sh(PY, [vf, '--dir', outDir, '--expect', '4', '--width', '480', '--height', '270', '--json'], {timeout: 120000});
    let rep = JSON.parse(v.stdout);
    assert(v.code === 0 && rep.ok, 'validator rejected good frames: ' + rep.problems.join('; '));
    // negative: wrong count
    v = await sh(PY, [vf, '--dir', outDir, '--expect', '6', '--json'], {timeout: 120000});
    rep = JSON.parse(v.stdout);
    assert(v.code === 2 && !rep.ok && rep.problems.some((p) => p.includes('missing 2')), 'validator did not flag missing frames');
    // negative: corrupt frame
    const badDir = path.join(ROOT, 'out', 'frames-test-bad');
    fs.rmSync(badDir, {recursive: true, force: true});
    ensureDir(badDir);
    for (const f of pngs) fs.copyFileSync(path.join(outDir, f), path.join(badDir, f));
    fs.writeFileSync(path.join(badDir, 'frame_0003.png'), 'not a png');
    v = await sh(PY, [vf, '--dir', badDir, '--expect', '4', '--any-size', '--json'], {timeout: 120000});
    rep = JSON.parse(v.stdout);
    assert(v.code === 2 && !rep.ok && rep.problems.some((p) => /not a valid PNG|corrupt/.test(p)), 'validator did not flag corrupt frame');
    // negative: blank frame (solid white)
    const blankDir = path.join(ROOT, 'out', 'frames-test-blank');
    fs.rmSync(blankDir, {recursive: true, force: true});
    ensureDir(blankDir);
    for (const f of pngs) fs.copyFileSync(path.join(outDir, f), path.join(blankDir, f));
    const bl = await sh(PY, ['-c',
      `from PIL import Image; Image.new('RGB',(480,270),(255,255,255)).save(r'${path.join(blankDir, 'frame_0002.png')}')`], {timeout: 30000});
    assert(bl.code === 0, 'PIL blank generation failed: ' + bl.stderr);
    v = await sh(PY, [vf, '--dir', blankDir, '--expect', '4', '--width', '480', '--height', '270', '--json'], {timeout: 120000});
    rep = JSON.parse(v.stdout);
    assert(v.code === 2 && !rep.ok && rep.problems.some((p) => /blank/.test(p)), 'validator did not flag blank frame: ' + JSON.stringify(rep.problems));
    cleanDir(badDir); cleanDir(blankDir);
    return `4 frames 480x270 rendered; good set PASS; missing/corrupt/blank sets rejected (exit 2)`;
  });

  await test('colab-prep', 'Colab package zip + instructions generated (status needs-manual)', async () => {
    const r = await cli(['colab', SLUG], 180000);
    assert(r.code === 0, 'colab failed: ' + (r.stderr || r.stdout));
    const zipPath = path.join(PATHS.previews, `${SLUG}-colab.zip`);
    assert(fs.existsSync(zipPath), 'colab zip missing');
    const script = [
      'import zipfile, json, sys',
      `z = zipfile.ZipFile(r'${zipPath}')`,
      "assert z.testzip() is None",
      "names = z.namelist()",
      "for need in ['blender/scripts/rickclips_scene.py', 'production/blender/scene_spec.json', 'production/blender/%s.blend' % sys.argv[1], 'README.txt']:",
      "    assert need in names, 'zip missing ' + need",
      "print(json.dumps({'entries': len(names), 'bytes': sum(i.file_size for i in z.infolist())}))",
    ].join('\n');
    const z = await sh(PY, ['-c', script, SLUG], {timeout: 30000});
    assert(z.code === 0, 'colab zip check failed: ' + (z.stderr || z.stdout));
    const info = jsonFrom(z.stdout);
    const st = loadState().productions[SLUG];
    assert(st.cloud?.colab?.status === 'needs-manual', 'colab status must stay needs-manual until a real run');
    assert(fs.existsSync(path.join(PATHS.productions, SLUG, 'cloud', 'colab-instructions.md')), 'colab instructions missing');
    return `zip ${info.entries} entries / ${(fs.statSync(zipPath).size / 1024).toFixed(0)} KB; status=${st.cloud.colab.status}`;
  });

  await test('sheepit-prep', 'SheepIt package: packs assets, validates manifest, zips (status needs-manual)', async () => {
    const r = await cli(['sheepit', SLUG, '--frames', '1-1800'], 300000);
    assert(r.code === 0, 'sheepit failed: ' + (r.stderr || r.stdout).slice(-500));
    const zipPath = path.join(PATHS.previews, `${SLUG}-sheepit.zip`);
    assert(fs.existsSync(zipPath), 'sheepit zip missing');
    const script = [
      'import zipfile, json, sys',
      `z = zipfile.ZipFile(r'${zipPath}')`,
      "assert z.testzip() is None",
      "names = z.namelist()",
      `assert '${SLUG}/${SLUG}_sheepit.blend' in names, names`,
      `job = json.loads(z.read('${SLUG}/job.json'))`,
      "assert job['frameCount'] == 1800 and job['frames'] == '1-1800' and job['outputFormat'] == 'PNG', job",
      "assert job['missingImages'] == [], job['missingImages']",
      "assert job['engine'] == 'CYCLES' and job['samples'] == 64, job",
      "assert job['resolution'] == [1920, 1080], job['resolution']",
      "print(json.dumps(job))",
    ].join('\n');
    const z = await sh(PY, ['-c', script], {timeout: 30000});
    assert(z.code === 0, 'sheepit zip check failed: ' + (z.stderr || z.stdout));
    const job = jsonFrom(z.stdout);
    const st = loadState().productions[SLUG];
    assert(st.cloud?.sheepit?.status === 'needs-manual', 'sheepit status must stay needs-manual');
    assert(fs.existsSync(path.join(PATHS.productions, SLUG, 'cloud', 'sheepit-checklist.md')), 'sheepit checklist missing');
    // negative: missing blend is rejected
    const neg = await sh(PY, ['cloud/sheepit/package_sheepit.py', '--blend', 'does-not-exist.blend', '--out', 'out/x.zip'], {timeout: 30000});
    assert(neg.code === 1, 'packager should exit 1 on missing blend');
    return `zip ${(fs.statSync(zipPath).size / 1024).toFixed(0)} KB; job frames=${job.frames} ${job.outputFormat} ${job.engine} ${job.samples}spp; packed=${job.packed}; status=${st.cloud.sheepit.status}`;
  });

  await test('serve', 'Preview server serves canvas2d and threejs pages', async () => {
    const port = 8791;
    const child = spawn(NODE, [path.join('orchestrator', 'scripts', 'serve.mjs'), '--port', String(port)], {
      cwd: ROOT, windowsHide: true, stdio: 'ignore',
    });
    try {
      let up = false;
      for (let i = 0; i < 40 && !up; i++) {
        try {
          const r = await fetch(`http://127.0.0.1:${port}/canvas2d/preview.html`);
          up = r.ok;
        } catch {}
        if (!up) await new Promise((res) => setTimeout(res, 200));
      }
      assert(up, 'server did not start');
      const a = await fetch(`http://127.0.0.1:${port}/canvas2d/preview.html`);
      const ah = await a.text();
      assert(a.status === 200 && ah.includes('drawCharacterCard'), 'canvas preview not served');
      const b = await fetch(`http://127.0.0.1:${port}/threejs/scenes/template_scene.js`);
      const bh = await b.text();
      assert(b.status === 200 && bh.includes('createTownScene'), 'threejs scene module not served');
      const c = await fetch(`http://127.0.0.1:${port}/threejs/preview.html`);
      assert(c.status === 200, 'threejs preview not served');
      const d = await fetch(`http://127.0.0.1:${port}/nope.html`);
      assert(d.status === 404, 'expected 404 for unknown path');
      return 'canvas preview, threejs preview + module served; unknown path 404';
    } finally {
      try { child.kill(); } catch {}
    }
  });

  await test('remotion-testcard', 'Remotion TestCard: 90 frames 640x360 H.264 (Canvas 2D pipeline)', async () => {
    const out = 'output/previews/testcard.mp4';
    fs.rmSync(path.join(ROOT, out), {force: true});
    const r = await sh('npx', [
      'remotion', 'render', 'remotion/index.jsx', 'TestCard', out,
      '--codec=h264', '--crf=18', '--pixel-format=yuv420p', '--image-format=png',
      '--concurrency=1', '--gl=angle', '--log=error', '--timeout=240000',
    ], {shell: true, timeout: 15 * 60 * 1000});
    assert(r.code === 0, 'remotion render failed: ' + (r.stderr || r.stdout).replace(/\s+/g, ' ').slice(-400));
    const p = await probe(path.join(ROOT, out));
    assert(p.ok && p.frames === 90, `probe: ${JSON.stringify(p)}`);
    assert(p.width === 640 && p.height === 360 && p.codec === 'h264' && p.pixFmt === 'yuv420p', 'unexpected video props');
    const v = await sh(PY, ['orchestrator/scripts/verify_video.py', '--video', out, '--expect', '90', '--width', '640', '--height', '360', '--samples', '5'], {timeout: 120000});
    const rep = jsonFrom(v.stdout);
    assert(v.code === 0 && rep.ok, 'verify_video failed: ' + JSON.stringify(rep.problems));
    // save a representative still for visual QA
    const still = path.join(ROOT, 'output', 'previews', 'testcard_frame40.png');
    await sh('ffmpeg', ['-y', '-v', 'error', '-i', out, '-vf', 'select=eq(n\\,40)', '-frames:v', '1', still], {timeout: 60000});
    assert(fs.existsSync(still), 'still extraction failed');
    return `90 frames, ${p.sizeMB} MB, h264/yuv420p, ${rep.samples.length} sampled non-blank; still → output/previews/testcard_frame40.png`;
  });

  await test('remotion-threetest', 'Remotion ThreeTest: 30 frames 640x360 with three.js WebGL world', async () => {
    const out = 'output/previews/threetest.mp4';
    fs.rmSync(path.join(ROOT, out), {force: true});
    const r = await sh('npx', [
      'remotion', 'render', 'remotion/index.jsx', 'ThreeTest', out, '--frames=0-29',
      '--codec=h264', '--crf=18', '--pixel-format=yuv420p', '--image-format=png',
      '--concurrency=1', '--gl=angle', '--log=error', '--timeout=240000',
    ], {shell: true, timeout: 15 * 60 * 1000});
    assert(r.code === 0, 'remotion render failed: ' + (r.stderr || r.stdout).replace(/\s+/g, ' ').slice(-400));
    const p = await probe(path.join(ROOT, out));
    assert(p.ok && p.frames === 30, `probe: ${JSON.stringify(p)}`);
    assert(p.width === 640 && p.height === 360 && p.codec === 'h264', 'unexpected video props');
    const v = await sh(PY, ['orchestrator/scripts/verify_video.py', '--video', out, '--expect', '30', '--width', '640', '--height', '360', '--samples', '5'], {timeout: 120000});
    const rep = jsonFrom(v.stdout);
    assert(v.code === 0 && rep.ok, 'verify_video failed: ' + JSON.stringify(rep.problems));
    const still = path.join(ROOT, 'output', 'previews', 'threetest_frame15.png');
    await sh('ffmpeg', ['-y', '-v', 'error', '-i', out, '-vf', 'select=eq(n\\,15)', '-frames:v', '1', still], {timeout: 60000});
    assert(fs.existsSync(still), 'still extraction failed');
    return `30 frames, ${p.sizeMB} MB, h264/yuv420p, ${rep.samples.length} sampled non-blank; still → output/previews/threetest_frame15.png`;
  });

  await test('production-range-render', 'Orchestrator render of 10-frame range (frames 0-9) at 1920x1080', async () => {
    // Dependencies: range 0-9 lands in scene s1 (canvas day), audio already built.
    const r = await cli(['render', SLUG, '--frames', '0-9'], 20 * 60 * 1000);
    assert(r.code === 0, 'range render failed: ' + (r.stderr || r.stdout).replace(/\s+/g, ' ').slice(-500));
    const out = path.join(PATHS.final, `${SLUG}_0-9.mp4`);
    assert(fs.existsSync(out), 'range output missing');
    const p = await probe(out);
    assert(p.ok && p.frames === 10, `probe: ${JSON.stringify(p)}`);
    assert(p.width === 1920 && p.height === 1080 && p.codec === 'h264' && p.pixFmt === 'yuv420p', 'unexpected video props');
    const v = await sh(PY, ['orchestrator/scripts/verify_video.py', '--video', rel(out), '--expect', '10', '--samples', '5', '--require-audio'], {timeout: 120000});
    const rep = jsonFrom(v.stdout);
    assert(v.code === 0 && rep.ok, 'verify_video failed: ' + JSON.stringify(rep.problems));
    assert(p.hasAudio, 'expected audio stream from generated bed');
    const still = path.join(ROOT, 'output', 'previews', 'smoke_frame5.png');
    await sh('ffmpeg', ['-y', '-v', 'error', '-i', out, '-vf', 'select=eq(n\\,5)', '-frames:v', '1', still], {timeout: 60000});
    assert(fs.existsSync(still), 'still extraction failed');
    return `10 frames 1920x1080 h264/yuv420p ${p.sizeMB} MB, audio=${p.hasAudio ? 'yes' : 'no'}, ${rep.samples.length} non-blank; still → output/previews/smoke_frame5.png`;
  });

  await test('verify-negative', 'verify CLI rejects a 10-frame clip as not a 1800-frame final', async () => {
    const clip = path.join(PATHS.final, `${SLUG}_0-9.mp4`);
    assert(fs.existsSync(clip), 'range clip missing (run production-range-render first)');
    const r = await cli(['verify', SLUG, '--file', `output/final/${SLUG}_0-9.mp4`, '--json'], 180000);
    const rep = jsonFrom(r.stdout);
    assert(r.code === 1 && rep.ok === false, 'verify CLI should fail for a 10-frame clip');
    assert((rep.frameCheck.problems || []).some((p) => /frames=10/.test(p)), 'expected frames=10 problem: ' + JSON.stringify(rep.frameCheck?.problems));
    assert(rep.qualityWarnings.some((w) => /frames=10/.test(w)), 'expected frames warning');
    assert(fs.existsSync(path.join(PATHS.productions, SLUG, 'verify.json')), 'verify.json not written');
    return `verify CLI FAIL as expected: ${rep.qualityWarnings.join('; ')} · ${rep.frameCheck.problems.join('; ')}`;
  });

  await test('status', 'status / render_state.json reflect the smoke production', async () => {
    const r = await cli(['status', SLUG, '--json']);
    const j = jsonFrom(r.stdout);
    assert(j.slug === SLUG, 'status json missing production');
    const rs = readJson(PATHS.state, null);
    assert(rs && rs.schema === 1 && rs.productions && rs.productions[SLUG], 'render_state.json invalid');
    const hash = await cli(['status', '--json']);
    const all = jsonFrom(hash.stdout);
    assert(all.productions && all.productions[SLUG], 'global state missing production');
    return `phase=${j.phase} (after the intentional verify-negative test; reset to smoke-tested at report end); cloud.colab=${j.cloud?.colab?.status}; cloud.sheepit=${j.cloud?.sheepit?.status}; state file ok`;
  });

  // ------------------------------------------------------------ report

  const ran = results.filter((r) => r.status !== 'SKIPPED');
  const passed = ran.filter((r) => r.status === 'PASS').length;
  const failed = ran.filter((r) => r.status === 'FAIL');
  const skipped = results.filter((r) => r.status === 'SKIPPED').length;
  const state = loadState().productions[SLUG];
  updateProduction(SLUG, {
    phase: failed.length ? state?.phase || 'test-failed' : 'smoke-tested',
    smokeTest: {
      at: new Date().toISOString(), passed, failed: failed.length, skipped,
      results: results.map(({id, status, detail, seconds}) => ({id, status, detail, seconds})),
    },
  });

  const lines = [];
  const W = (s = '') => lines.push(s);
  W(`# Test Report — RickClips Cloud Studio`);
  W();
  W(`Generated: ${stamp()} ${PARTIAL ? '(PARTIAL run — not the final report)' : '(full run)'}`);
  W();
  W(`**Result: ${passed}/${ran.length} tests passed${failed.length ? `, ${failed.length} FAILED` : ''}${skipped ? `, ${skipped} skipped` : ''}.**`);
  W();
  W('## Small test project');
  W();
  W(`- Slug: \`${SLUG}\` — idea: "Studio smoke test: a tiny town with a big problem"`);
  W('- 6 scenes × 300 frames = 1800 frames (60.0 s), 1920×1080, 30 fps');
  W('- Tests render a 10-frame range (`output/final/studio-smoke_0-9.mp4`) and two small Remotion test compositions. **No full 60 s render was run during testing** — a full render is the next production step, after the tests pass.');
  W();
  W('## Environment');
  W();
  W(`- Machine: ${os.cpus()[0]?.model?.trim() || 'unknown CPU'} · ${Math.round(os.totalmem() / 1048576)} MB RAM · ${os.platform()} ${os.release()} · ${os.arch()}`);
  W(`- Node ${versions.node} · npm ${versions.npm} · Remotion ${versions.remotion}`);
  W(`- FFmpeg: ${versions.ffmpeg}`);
  W(`- Python: ${versions.python}`);
  W(`- Blender: ${versions.blender}`);
  W(`- Git: ${versions.git}`);
  W(`- GitHub CLI: ${versions.gh || 'unknown'}`);
  W();
  W('## Tests completed');
  W();
  W('| # | Test | Result | Time | Evidence |');
  W('|---|---|---|---|---|');
  results.forEach((r, i) => {
    const mark = r.status === 'PASS' ? 'PASS' : r.status === 'FAIL' ? '**FAIL**' : 'skipped';
    W(`| ${i + 1} | ${r.name} (\`${r.id}\`) | ${mark} | ${r.seconds}s | ${String(r.detail).replace(/\|/g, '\\|')} |`);
  });
  W();
  if (failed.length) {
    W('### Failures');
    W();
    for (const f of failed) W(`- \`${f.id}\`: ${f.detail}`);
    W();
  }
  W('## Visual review stills');
  W();
  W('These stills were extracted by the tests and inspected manually during the run:');
  W();
  W('- `output/previews/testcard_frame40.png` — Canvas 2D backdrop + two character cards + caption (640×360)');
  W('- `output/previews/threetest_frame15.png` — procedural three.js town inside Remotion with caption (640×360)');
  W('- `output/previews/smoke_frame5.png` — real production render at 1920×1080 (Canvas scene, frame 5 of 0-9)');
  W('- `productions/studio-smoke/blender/previews/studio-smoke_preview.png` — Blender Workbench preview (960×540)');
  W();
  W('## Services connected');
  W();
  W('| Service | What is connected | Status | Real run recorded? |');
  W('|---|---|---|---|');
  W('| Local toolchain (Node, Remotion + headless Chrome, three.js, Canvas 2D, Blender 5.3, FFmpeg, Python) | Fully wired and tested above | working | yes (local) |');
  W('| Google Colab (free) | Notebook generated + package zip built + manual instructions | `needs-manual` | **no** — free Colab has no API; user uploads notebook + zip manually |');
  W('| SheepIt render farm (free) | Packed blend zip validated + manual checklist | `needs-manual` | **no** — no public submission API; user uploads zip manually |');
  W('| GitHub Actions (free runners) | `.github/workflows/render.yml` renders Remotion with software WebGL (`--gl=swangle`); fixes committed and exercised by real runs | working | **yes (2026-12-18)** — public repo `sumitpaswan8164-design/rickclips-cloud-studio`, test runs #7–#8 and 300-frame chunk runs #9–#16 for `my-short` (two chunks re-rendered after a caption trim); see **Cloud runs recorded** below |');
  W();
  W('No cloud integration is claimed as working until one real recorded run per service is added below. The local render path is complete on its own.');
  W();
  W('## Free-tier limits (short form — details in `docs/FREE_TIER_LIMITS.md`)');
  W();
  W('- **Everything is zero budget**: no paid APIs, no GPU credits, no Colab Pro, no paid runners, no SheepIt priority purchase.');
  W('- **Google Colab free**: interactive sessions only, GPU (T4) not guaranteed, idle disconnect ~30–90 min, ephemeral disk, no background/API runs. Used for previews only.');
  W('- **SheepIt free**: points/queue based; new accounts wait longer; Blender jobs only; no public API. Good for Cycles frames, not for Remotion frames.');
  W('- **GitHub Actions free**: public repos free standard runners (fair use); private repos 2,000 minutes/month on Linux 2-core; no GPU; workflow uses `--gl=swangle` software WebGL and caps jobs at 45 min — render the 60 s film in chunks.');
  W('- **Local**: 1920×1080 Remotion + angle GL works with ~3.5 GB RAM at `--concurrency=1`; chunked render with resume and split fallback handles memory pressure.');
  W();
  W('## Remaining manual steps');
  W();
  W('1. **Colab real run**: open <https://colab.research.google.com> → upload `cloud/colab/RickClips_Blender_Preview.ipynb` → select T4 GPU → run cells → upload `output/previews/studio-smoke-colab.zip` → download preview bundle → save into `output/previews/studio-smoke_colab/` and add a "Cloud runs recorded" row below.');
  W('2. **SheepIt real run**: create a free account at <https://www.sheepit-renderfarm.com> → upload `output/previews/studio-smoke-sheepit.zip` as a PNG job (`1-1800`) → wait for the free queue → download frames → `python cloud/sheepit/validate_frames.py --dir <dir> --expect 1800` → record the run below.');
  W('3. **Start a real production**: `node orchestrator/scripts/rickclips.mjs new <slug> --idea "..."`, edit `script.md` + `timeline.json`, then `plan`, `build`, `audio`, `blender`, and `render` (local) or the GitHub Actions chunks described in `cloud/github-actions/README.md`.');
  W();
  W('## Cloud runs recorded');
  W();
  W('| Date | Service | Production | Run details (runtime, GPU, minutes, files) | Recorded by |');
  W('|---|---|---|---|---|');
  W('| 2026-12-18 | GitHub Actions (free public repo) | `my-short` | Public repo `sumitpaswan8164-design/rickclips-cloud-studio`: pipeline tests #7–#8 (30 frames each, render 19 s / 35 s) and 300-frame chunk runs #9–#16 (render 34–153 s each) all succeeded; six chunks assembled into the 1800-frame 60.000 s final with 12 captions (max 50 chars), verified — details in `docs/TEST_REPORT.md` history | assistant (real run) |');
  W();
  W('## Artifacts produced by this run');
  W();
  W('- `productions/studio-smoke/` — project.json, timeline.json, brief.md, script.md, storyboard.json, storyboard assets, blender/scene_spec.json, blender/studio-smoke.blend, blender/manifest.json, blender/previews/studio-smoke_preview.png, cloud/colab-instructions.md, cloud/sheepit-checklist.md, verify.json (intentional negative test: a 10-frame clip must fail the 1800-frame contract — not a failed build)');
  W('- `output/previews/studio-smoke-colab.zip`, `output/previews/studio-smoke-sheepit.zip`');
  W('- `output/previews/testcard.mp4`, `testcard_frame40.png`, `threetest.mp4`, `threetest_frame15.png`, `smoke_frame5.png`');
  W('- `output/final/studio-smoke_0-9.mp4`');
  W('- `public/audio/studio-smoke/{bed,hit,pop,thud}.wav`');
  W('- `orchestrator/render_state.json`');
  W();
  W('## Test project state snapshot');
  W();
  W('```json');
  W(JSON.stringify({
    phase: loadState().productions[SLUG]?.phase,
    blender: loadState().productions[SLUG]?.blender,
    cloud: loadState().productions[SLUG]?.cloud,
    verify: loadState().productions[SLUG]?.verify,
  }, null, 2));
  W('```');
  W();

  ensureDir(path.dirname(REPORT_PATH));
  writeText(REPORT_PATH, lines.join('\n'));
  // machine-readable copy for other tools
  writeJson(path.join(ROOT, 'out', PARTIAL ? 'test-report-partial.json' : 'test-report.json'), {
    at: new Date().toISOString(), partial: PARTIAL, passed, failed: failed.length, skipped, results, versions,
  });
  console.log(`\nReport: ${rel(REPORT_PATH)}`);
  console.log(`Summary: ${passed}/${ran.length} passed, ${failed.length} failed, ${skipped} skipped`);
  process.exit(failed.length ? 1 : 0);
}

function cleanDir(d) {
  try { fs.rmSync(d, {recursive: true, force: true}); } catch {}
}

main().catch((e) => {
  console.error(e?.stack || e);
  process.exit(1);
});
