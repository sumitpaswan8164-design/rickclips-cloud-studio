// Camera rig: eased move-land-hold paths (C1, no hard stops).

export const clamp01 = (t) => Math.max(0, Math.min(1, t));
export const easeInOutCubic = (t) => {
  t = clamp01(t);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
};
export const easeOutCubic = (t) => 1 - Math.pow(1 - clamp01(t), 3);

export function lerp(a, b, u) {
  return a + (b - a) * u;
}
export function lerp3(a, b, u) {
  return [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)];
}

/**
 * Eased camera pose for a beat. The move lands at `duration` seconds and
 * holds thereafter — the Rick's Clips "move, land, hold" rule.
 */
export function cameraPose(mode, t, {duration = 4} = {}) {
  const u = easeInOutCubic(clamp01(t / Math.max(0.001, duration)));
  switch (mode) {
    case 'push':
      return {
        pos: lerp3([20, 9, 32], [6, 4.2, 15], u),
        look: lerp3([0, 3, -14], [0, 3, -18], u),
      };
    case 'pull':
      return {
        pos: lerp3([6, 4.2, 15], [20, 9, 32], u),
        look: lerp3([0, 3, -18], [0, 3, -14], u),
      };
    case 'orbit': {
      const a = -0.5 + u * 0.8;
      const r = 30 - 8 * u;
      return {pos: [Math.sin(a) * r, 8 - 3 * u, Math.cos(a) * r], look: [0, 3, -12]};
    }
    case 'pan':
      return {
        pos: lerp3([-16, 7, 24], [16, 7, 24], u),
        look: lerp3([-4, 3, -12], [4, 3, -12], u),
      };
    case 'hold':
    default:
      return {pos: [16, 7, 26], look: [0, 3, -12]};
  }
}
