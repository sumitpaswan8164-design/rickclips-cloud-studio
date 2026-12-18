import {PATHS, readJson, writeJson, ensureDir} from './util.mjs';

const EMPTY = {
  schema: 1,
  createdAt: null,
  updatedAt: null,
  productions: {},
};

export function loadState() {
  const s = readJson(PATHS.state, null) || {
    ...EMPTY,
    createdAt: new Date().toISOString(),
  };
  s.productions = s.productions || {};
  return s;
}

export function saveState(state) {
  state.updatedAt = new Date().toISOString();
  ensureDir(PATHS.state.replace(/[\\/][^\\/]+$/, ''));
  writeJson(PATHS.state, state);
  return state;
}

export function getProduction(slug) {
  return loadState().productions[slug] || null;
}

export function updateProduction(slug, patch) {
  const s = loadState();
  const prev = s.productions[slug] || {slug, createdAt: new Date().toISOString()};
  s.productions[slug] = {
    ...prev,
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  saveState(s);
  return s.productions[slug];
}
