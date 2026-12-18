export const FPS = 30;
export const TOTAL_FRAMES = 1800;
export const WIDTH = 1920;
export const HEIGHT = 1080;
export const SCENE_KINDS = ['3d', 'canvas', 'title'];
export const PALETTES = ['day', 'dusk', 'night'];

/**
 * Fill in from/to on scenes that lack them. Distribution is by weight
 * (default equal), snapped to 30-frame boundaries, total exactly 1800.
 */
export function assignRanges(timeline) {
  const scenes = timeline.scenes || [];
  const units = TOTAL_FRAMES / FPS; // 60
  const needRanges = scenes.some((s) => s.from === undefined || s.to === undefined);
  if (!needRanges) return timeline;

  const weights = scenes.map((s) => Number(s.weight ?? s.seconds ?? 1) || 1);
  const sum = weights.reduce((a, b) => a + b, 0) || 1;
  const raw = weights.map((w) => (w / sum) * units);
  const alloc = raw.map((r) => Math.max(1, Math.round(r)));
  let diff = units - alloc.reduce((a, b) => a + b, 0);
  let i = alloc.length - 1;
  while (diff !== 0) {
    if (diff > 0) {
      alloc[i] += 1;
      diff -= 1;
    } else if (alloc[i] > 1) {
      alloc[i] -= 1;
      diff += 1;
    }
    i = (i - 1 + alloc.length) % alloc.length;
  }
  let cursor = 0;
  timeline.scenes = scenes.map((s, idx) => {
    const len = alloc[idx] * FPS;
    const from = cursor;
    const to = cursor + len;
    cursor = to;
    return {...s, from, to};
  });
  return timeline;
}

export function validateTimeline(timeline) {
  const errors = [];
  if (!timeline || typeof timeline !== 'object') return ['timeline is missing'];
  if (timeline.fps !== undefined && timeline.fps !== FPS) errors.push(`fps must be ${FPS}`);
  if (timeline.width !== undefined && timeline.width !== WIDTH) errors.push(`width must be ${WIDTH}`);
  if (timeline.height !== undefined && timeline.height !== HEIGHT) errors.push(`height must be ${HEIGHT}`);
  const scenes = timeline.scenes || [];
  if (scenes.length < 2) errors.push('need at least 2 scenes');
  if (scenes.length > 10) errors.push('too many scenes (max 10)');
  let cursor = 0;
  for (const [i, s] of scenes.entries()) {
    if (!SCENE_KINDS.includes(s.kind || 'canvas')) {
      errors.push(`scene ${i + 1}: kind must be one of ${SCENE_KINDS.join(', ')}`);
    }
    if (s.palette && !PALETTES.includes(s.palette)) {
      errors.push(`scene ${i + 1}: palette must be one of ${PALETTES.join(', ')}`);
    }
    if (!Number.isInteger(s.from) || !Number.isInteger(s.to)) {
      errors.push(`scene ${i + 1}: from/to must be integers (run plan)`);
      continue;
    }
    if (s.from !== cursor) errors.push(`scene ${i + 1}: starts at ${s.from}, expected ${cursor} (gap/overlap)`);
    if (s.to <= s.from) errors.push(`scene ${i + 1}: empty range`);
    if ((s.to - s.from) % FPS !== 0) errors.push(`scene ${i + 1}: length not a multiple of ${FPS} frames`);
    cursor = s.to;
  }
  if (cursor !== TOTAL_FRAMES) errors.push(`scenes end at frame ${cursor}, expected ${TOTAL_FRAMES}`);
  for (const [i, c] of (timeline.captions || []).entries()) {
    if (!c.text) errors.push(`caption ${i + 1}: empty text`);
    if (c.from < 0 || c.to > TOTAL_FRAMES || c.to <= c.from) {
      errors.push(`caption ${i + 1}: bad range ${c.from}-${c.to}`);
    }
    if (String(c.text || '').length > 64) errors.push(`caption ${i + 1}: longer than 64 chars`);
  }
  return errors;
}

export function sceneAt(timeline, frame) {
  const scenes = timeline.scenes || [];
  return scenes.find((s) => frame >= s.from && frame < s.to) || scenes[scenes.length - 1];
}
