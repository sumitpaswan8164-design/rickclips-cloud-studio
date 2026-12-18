import fs from 'node:fs';
import path from 'node:path';
import {run} from './shell.mjs';
import {PATHS, ensureDir, rel} from './util.mjs';

const DEFAULT_PATHS = [
  'C:\\Program Files\\Blender Foundation\\Blender 5.3\\blender.exe',
  'C:\\Program Files\\Blender Foundation\\Blender 5.2\\blender.exe',
  'C:\\Program Files\\Blender Foundation\\Blender 4.5\\blender.exe',
];

export function findBlender() {
  const cands = [process.env.BLENDER, ...DEFAULT_PATHS].filter(Boolean);
  for (const c of cands) {
    if (fs.existsSync(c)) return c;
  }
  return null;
}

export async function blenderVersion(exe) {
  const r = await run(exe, ['--version'], {cwd: PATHS.root, timeout: 30000});
  const line = (r.stdout || '').split(/\r?\n/).find((l) => l.trim().length > 0) || '';
  return line.trim();
}

/** Run a Blender Python script headless. */
export async function runBlenderScript({script, args = [], blend = null, timeout = 600000}) {
  const blender = findBlender();
  if (!blender) throw new Error('Blender not found. Set the BLENDER env var to blender.exe.');
  const fullArgs = ['-b'];
  if (blend) fullArgs.push(blend);
  fullArgs.push('--factory-startup', '-P', script, '--', ...args);
  const r = await run(blender, fullArgs, {cwd: PATHS.root, timeout});
  return {...r, blender};
}

export async function buildBlend({
  specPath,
  outBlend,
  previewPath = null,
  engine = 'workbench',
  samples = 16,
  res = '960x540',
}) {
  const args = ['--spec', specPath, '--out', outBlend, '--engine', engine,
    '--samples', String(samples), '--res', res];
  if (previewPath) args.push('--preview', previewPath);
  ensureDir(path.dirname(outBlend));
  if (previewPath) ensureDir(path.dirname(previewPath));
  const r = await runBlenderScript({
    script: path.join(PATHS.blenderScripts, 'rickclips_scene.py'),
    args,
  });
  const ok = r.code === 0 && fs.existsSync(outBlend);
  return {ok, code: r.code, stdout: r.stdout, stderr: r.stderr, blender: r.blender};
}

export async function exportManifest(blendPath) {
  const r = await runBlenderScript({
    blend: blendPath,
    script: path.join(PATHS.blenderScripts, 'export_manifest.py'),
    args: [],
    timeout: 120000,
  });
  if (r.code !== 0) return {ok: false, error: r.stderr || r.stdout};
  const text = r.stdout || '';
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return {ok: false, error: 'manifest JSON not found in output'};
  try {
    return {ok: true, manifest: JSON.parse(text.slice(start, end + 1))};
  } catch (e) {
    return {ok: false, error: String(e)};
  }
}

export async function renderBlenderPreview({
  blendPath,
  outDir,
  frames = null,
  engine = 'workbench',
  samples = 16,
  percent = 50,
  mp4 = null,
}) {
  ensureDir(outDir);
  const args = ['--out', outDir, '--engine', engine, '--samples', String(samples),
    '--percent', String(percent)];
  if (frames) args.push('--frames', `${frames[0]}-${frames[1]}`);
  if (mp4) args.push('--mp4', mp4);
  const r = await runBlenderScript({
    blend: blendPath,
    script: path.join(PATHS.blenderScripts, 'render_preview.py'),
    args,
    timeout: 1800000,
  });
  return {ok: r.code === 0, code: r.code, stdout: r.stdout, stderr: r.stderr};
}

export function relBlend(p) {
  return rel(p);
}
