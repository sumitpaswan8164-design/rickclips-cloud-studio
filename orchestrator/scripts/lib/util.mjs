import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const LIB_DIR = path.dirname(fileURLToPath(import.meta.url));
export const ORCH_DIR = path.resolve(LIB_DIR, '..', '..'); // orchestrator/
export const ROOT = path.resolve(ORCH_DIR, '..'); // studio root

export const PATHS = {
  root: ROOT,
  productions: path.join(ROOT, 'productions'),
  output: path.join(ROOT, 'output'),
  previews: path.join(ROOT, 'output', 'previews'),
  final: path.join(ROOT, 'output', 'final'),
  blenderFrames: path.join(ROOT, 'output', 'blender-frames'),
  public: path.join(ROOT, 'public'),
  state: path.join(ORCH_DIR, 'render_state.json'),
  blenderScripts: path.join(ROOT, 'blender', 'scripts'),
  cloud: path.join(ROOT, 'cloud'),
  docs: path.join(ROOT, 'docs'),
  remotionEntry: 'remotion/index.jsx',
};

export function ensureDir(p) {
  fs.mkdirSync(p, {recursive: true});
  return p;
}

export function readJson(p, fallback = null) {
  try {
    return JSON.parse(fs.readFileSync(p, 'utf8'));
  } catch {
    return fallback;
  }
}

export function writeJson(p, obj) {
  ensureDir(path.dirname(p));
  fs.writeFileSync(p, JSON.stringify(obj, null, 2) + '\n', 'utf8');
}

export function writeText(p, text) {
  ensureDir(path.dirname(p));
  fs.writeFileSync(p, text, 'utf8');
}

export function slugify(s) {
  return String(s || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'short';
}

export function stamp() {
  return new Date().toISOString().replace('T', ' ').slice(0, 19);
}

export function log(...a) {
  console.log('[studio]', ...a);
}

export function warn(...a) {
  console.warn('[studio:warn]', ...a);
}

export function parseArgs(argv) {
  const out = {_: []};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith('--')) {
        out[key] = next;
        i++;
      } else {
        out[key] = true;
      }
    } else {
      out._.push(a);
    }
  }
  return out;
}

export function rel(p) {
  return path.relative(ROOT, p).replace(/\\/g, '/');
}
