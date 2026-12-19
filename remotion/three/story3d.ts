// Story + camera for the 3D remake — 60 s, 30 fps, 1800 frames, 1920x1080.
// Six 300-frame scenes: day hook, Goku arrives, dusk monologue, dusk punch-up,
// night countdown + machine wreck, night pull-back payoff with snacks.
// All world positions are three.js world units (ground y = 0), staged against
// the Blender set in public/models/doomstadt.glb (machine at x=2, z=-14).
import type { Burst, FrameLook, HeroSpot, LightName } from "./doomWorld";
import type { HeroFrame } from "./heroes";

export const FPS = 30;
export const TOTAL = 1800;
export const FLASH_AT = 1460; // machine dies: white flash + wreck swap
export const THUD_AT = 1460;
export const HITS = [930, 1000, 1075, 1150];
export const POPS = [310, 1215, 1310, 1395, 1650];

export type V3 = [number, number, number];

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
const glide = (u: number) => { const x = clamp01(u); return x * x * x * (x * (6 * x - 15) + 10); };

const lin = (pts: [number, number][], x: number) => {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  }
  return pts[pts.length - 1][1];
};
const A = (f: number, keys: [number, number][]) => lin(keys, f);

const track = (f: number, keys: [number, HeroFrame][], fallback: HeroFrame): HeroFrame => {
  let out = fallback;
  for (const [k, fr] of keys) if (f >= k) out = fr;
  return out;
};
const pulse = (f: number, at: number, len: number) => {
  const d = f - at;
  return d >= 0 && d < len ? (1 - d / len) ** 1.5 : 0;
};
const flashAt = (f: number, hits: number[], len: number) => {
  let m = 0;
  for (const h of hits) {
    const d = f - h;
    if (d >= 0 && d < len) m = Math.max(m, (1 - d / len) ** 1.2);
  }
  return m;
};

// ---------------- camera ----------------
export type Cam = { pos: V3; look: V3; fov: number; roll: number };
type Key = { f: number; dur?: number; s: () => Cam };
const key = (f: number, dur: number | undefined, pos: V3, look: V3, fov: number, roll = 0): Key => ({ f, dur, s: () => ({ pos, look, fov, roll }) });
const full = (c: Cam): Cam => ({ roll: 0, ...c });
const mix = (a: Cam, b: Cam, k: number): Cam => ({
  pos: a.pos.map((v, i) => v + (b.pos[i] - v) * k) as V3,
  look: a.look.map((v, i) => v + (b.look[i] - v) * k) as V3,
  fov: a.fov + (b.fov - a.fov) * k,
  roll: a.roll + (b.roll - a.roll) * k,
});
const run = (keys: Key[], f: number) => {
  let cur = full(keys[0].s());
  for (let i = 1; i < keys.length; i++) {
    const k = keys[i];
    if (f < k.f) break;
    cur = mix(cur, full(k.s()), glide((f - k.f) / (k.dur ?? 24)));
  }
  return cur;
};

const CAMS: Record<number, Key[]> = {
  1: [
    key(0, 0, [0.6, 5.8, 35.0], [0.3, 7.4, -8.0], 34),
    key(90, 84, [-0.3, 5.5, 33.5], [0.0, 7.5, -8.8], 33.6),
    key(190, 110, [-1.2, 5.4, 32.0], [-0.2, 7.6, -9.5], 33.2),
  ],
  2: [
    key(300, 0, [3.6, 5.2, 32.0], [0.6, 7.4, -6.0], 34),
    key(318, 270, [-2.6, 4.8, 28.6], [-3.2, 6.6, 0.0], 31.5),
  ],
  3: [
    key(600, 0, [-4.6, 4.6, 27.0], [-1.6, 7.2, 1.0], 34),
    key(640, 240, [1.8, 5.0, 23.8], [-1.0, 7.4, 0.5], 31.5),
  ],
  4: [
    key(900, 0, [0.2, 4.8, 25.5], [0.0, 6.4, 4.2], 34),
    key(912, 14, [-0.6, 5.0, 23.8], [-0.5, 5.5, 4.3], 33.2),
    key(966, 36, [1.0, 5.0, 22.6], [1.2, 5.6, 4.3], 32.5),
    key(1052, 34, [0.8, 4.2, 20.8], [0.7, 6.8, 4.4], 32),
    key(1142, 34, [2.6, 4.0, 19.4], [2.5, 6.9, 4.6], 31.5),
  ],
  5: [
    key(1200, 0, [3.8, 6.8, 28.0], [1.4, 9.4, -9.0], 37),
    key(1230, 140, [2.6, 6.2, 24.8], [1.6, 8.8, -10.5], 34.5),
    key(1356, 46, [3.0, 5.6, 25.2], [0.8, 8.0, -2.0], 36),
    key(1460, 10, [2.2, 5.4, 24.4], [1.0, 8.0, -2.5], 35.5),
    key(1470, 40, [2.0, 5.4, 23.8], [1.0, 8.0, -2.4], 35.5),
  ],
  6: [
    key(1500, 0, [-2.6, 5.2, 31.5], [-2.2, 7.6, -3.0], 35),
    key(1560, 90, [-3.0, 5.6, 34.0], [-2.4, 8.0, -6.0], 35.5),
    key(1650, 120, [-3.5, 6.2, 37.5], [-2.6, 8.4, -10.0], 36.5),
  ],
};

// Impact kicks: punch flurry, then the machine blowing up, then the snack pop.
const KICKS: [number, number, number][] = [
  [930, 1.0, 7], [1000, 1.15, 7], [1075, 1.7, 8], [1150, 2.1, 9], [1460, 2.6, 10], [1650, 0.6, 6],
];
export const kickAt = (f: number) => {
  let a = 0;
  for (const [t0, g, n] of KICKS) {
    const d = Math.floor(f - t0 + 1e-6);
    if (d >= 0 && d < n) a += g * (d % 2 ? -1 : 1) * (1 - d / n) ** 1.6;
  }
  return a;
};

export const sceneOf = (f: number) => Math.min(5, Math.max(0, Math.floor(f / 300)));

export const camAt = (f: number): Cam => {
  const scene = sceneOf(f);
  const c = run(CAMS[scene + 1], f);
  const a = kickAt(f);
  if (!a) return c;
  const d: V3 = [c.look[0] - c.pos[0], c.look[1] - c.pos[1], c.look[2] - c.pos[2]];
  const L = Math.hypot(...d), h = Math.hypot(d[0], d[2]) || 1;
  const m = 0.016 * Math.tan((c.fov * Math.PI) / 360) * L * a;
  return {
    ...c,
    roll: c.roll + 0.008 * a,
    look: [c.look[0] - (d[2] / h) * m, c.look[1] + 0.55 * m, c.look[2] + (d[0] / h) * m],
  };
};

// ---------------- lens ----------------
const DOF: { cInf: number; focus: V3 }[] = [
  { cInf: 14, focus: [-0.5, 6.6, 6.8] },
  { cInf: 16, focus: [-3.0, 6.6, 7.0] },
  { cInf: 18, focus: [-2.4, 7.0, 6.0] },
  { cInf: 16, focus: [0.8, 6.6, 5.6] },
  { cInf: 13, focus: [0.4, 7.2, 3.0] },
  { cInf: 20, focus: [-2.4, 6.8, 8.0] },
];
export const dofAt = (f: number) => DOF[sceneOf(f)];

const SHADOW: V3[] = [
  [-0.5, 0, 4.0], [-2.0, 0, 3.5], [-1.0, 0, 3.5], [0.5, 0, 3.5], [1.0, 0, 0.0], [-2.0, 0, 2.0],
];
const LIGHTS: LightName[] = ["day", "day", "dusk", "dusk", "night", "night"];

// ---------------- per-scene blocking ----------------
type SceneOut = { cast: HeroSpot[]; bursts: Burst[]; clockPulse: number; corePulse: number };

function scene1(f: number): SceneOut {
  const cast: HeroSpot[] = [
    {
      hero: "doom", x: -4.4, z: 7.6, h: 8.6, phase: 0,
      frame: track(f, [[0, "monologue"], [64, "talk"], [140, "monologue"], [218, "stare"], [260, "grin"]], "monologue"),
      lean: 0.012 * Math.sin(f * 0.07),
      lift: 0.10 * Math.abs(Math.sin(f * 0.085)),
    },
    {
      hero: "cap", x: 2.3, z: 5.2, h: 7.9, flip: true, phase: 1.1,
      frame: track(f, [[0, "stand"], [160, "stare"], [288, "stand"]], "stand"),
    },
    {
      hero: "thor", x: 7.4, z: 7.0, h: 8.1, phase: 2.3,
      frame: track(f, [[0, "stand"], [150, "flex"], [230, "stare"]], "stand"),
      lift: f >= 150 && f < 230 ? 0.18 * Math.abs(Math.sin((f - 150) * 0.16)) : 0,
    },
  ];
  return { cast, bursts: [], clockPulse: 0, corePulse: 0 };
}

function scene2(f: number): SceneOut {
  const cast: HeroSpot[] = [
    {
      hero: "doom", x: 7.8, z: 3.4, h: 7.8, flip: true, phase: 1.7,
      frame: track(f, [[300, "stand"], [380, "stare"], [500, "talk"], [560, "stare"]], "stand"),
      dx: A(f, [[300, 0], [380, 0], [400, -0.45], [600, -0.45]]),
    },
    {
      hero: "cap", x: 1.4, z: 2.4, h: 7.2, flip: true, phase: 2.4,
      frame: track(f, [[300, "stare"], [330, "stand"], [430, "stare"], [520, "stand"], [545, "question"]], "stand"),
    },
  ];
  const bursts: Burst[] = [];
  if (f >= 310) {
    const d = f - 310;
    cast.push({
      hero: "goku", x: -7.0, z: 9.2, h: 9.4, phase: 0.3,
      scale: d === 0 ? 0.55 : d === 1 ? 1.16 : d === 2 ? 1.06 : 1,
      lift: d === 0 ? 1.5 : d === 1 ? 0.55 : d === 2 ? 0.18 : 0,
      flash: d < 5 ? (1 - d / 5) ** 1.2 : 0,
      frame: track(f, [[310, "grin"], [366, "talk"], [452, "flex"], [520, "stare"], [552, "grin"]], "grin"),
    });
    if (d < 12) bursts.push({ x: -7.0, y: 0.9, z: 9.2, t: d / 12, size: 7.5, color: [1, 0.95, 0.82], alpha: 0.9, seed: 0.4 });
    if (d < 9) bursts.push({ x: -7.0, y: 4.8, z: 9.2, t: d / 9, size: 4.6, color: [1, 0.85, 0.42], alpha: 0.95, seed: 1.3 });
  }
  return { cast, bursts, clockPulse: 0, corePulse: 0 };
}

function scene3(f: number): SceneOut {
  const cast: HeroSpot[] = [
    {
      hero: "doom", x: -5.4, z: 6.2, h: 9.4, phase: 0.9,
      frame: track(f, [[600, "monologue"], [678, "talk"], [700, "monologue"], [756, "stare"], [830, "talk"], [872, "grin"]], "monologue"),
      lean: -0.02 + 0.028 * Math.sin((f - 600) * 0.045),
      lift: 0.10 * Math.abs(Math.sin((f - 600) * 0.07)),
      dx: A(f, [[600, 0], [750, 0], [766, -0.25], [900, -0.25]]),
    },
    {
      hero: "goku", x: 3.2, z: 5.6, h: 8.8, flip: true, phase: 1.9,
      frame: track(f, [[600, "stare"], [690, "stand"], [756, "question"], [886, "grin"]], "stare"),
      dx: A(f, [[600, 0], [748, 0], [762, -0.5], [880, -0.5], [900, 0]]),
      lean: f >= 756 && f < 886 ? -0.03 : 0,
      lift: f >= 756 && f < 886 ? 0.18 : 0,
    },
    {
      hero: "cap", x: 5.9, z: 5.3, h: 7.4, flip: true, phase: 2.7,
      frame: track(f, [[600, "stand"], [700, "stare"], [790, "stand"], [850, "stare"]], "stand"),
    },
  ];
  return { cast, bursts: [], clockPulse: 0, corePulse: 0 };
}

function scene4(f: number): SceneOut {
  const gfr = track(f, [
    [900, "grin"], [912, "chargeA"], [924, "punch"], [938, "chargeB"], [962, "chargeA"], [994, "punch"],
    [1008, "chargeB"], [1040, "chargeA"], [1069, "punch"], [1083, "chargeB"], [1118, "chargeA"], [1144, "punch"], [1158, "flex"],
  ], "grin");
  const gCharge = gfr === "chargeA" || gfr === "chargeB";
  const gdx = A(f, [
    [900, 0], [916, 0.25], [924, 0.6], [930, 3.0], [942, 0.9], [994, 0.9], [1000, 3.5], [1014, 1.1],
    [1069, 1.2], [1075, 4.7], [1090, 1.5], [1144, 1.6], [1150, 5.4], [1168, 2.2], [1200, 1.8],
  ]);
  const dfr = track(f, [
    [900, "stare"], [912, "talk"], [929, "shout"], [965, "shout"], [1000, "gasp"], [1032, "shout"],
    [1075, "gasp"], [1108, "shout"], [1150, "slump"],
  ], "stare");
  const cast: HeroSpot[] = [
    {
      hero: "goku", x: -4.4, z: 5.4, h: 9.0, phase: 0.2, frame: gfr,
      dx: gdx + (gCharge ? 0.07 * Math.sin(f * 2.0) : 0),
      lift: gCharge ? 0.10 + 0.10 * Math.abs(Math.sin(f * 0.3)) : 0,
      flash: flashAt(f, HITS, 5) * 0.35,
    },
    {
      hero: "doom", x: 4.1, z: 5.6, h: 9.4, flip: true, phase: 1.4, frame: dfr,
      dx: A(f, [
        [900, 0], [928, 0], [932, 0.6], [960, 0.4], [998, 0.4], [1004, 0.9], [1040, 0.7],
        [1073, 0.7], [1080, 1.4], [1120, 1.2], [1148, 1.2], [1156, 2.0], [1180, 2.0], [1200, 1.9],
      ]),
      lift: A(f, [[1150, 0], [1156, 0.5], [1176, 0], [1200, 0]]),
      lean: dfr === "slump" ? -0.2 : dfr === "gasp" ? -0.06 : 0,
      flash: flashAt(f, HITS, 6) * 0.9,
    },
    {
      hero: "cap", x: 1.2, z: 2.2, h: 7.2, phase: 2.1,
      frame: track(f, [[900, "stand"], [940, "stare"], [1040, "monologue"], [1078, "gasp"], [1120, "stare"], [1150, "gasp"], [1176, "stare"]], "stand"),
    },
  ];
  const bursts: Burst[] = [];
  const hitB = (h: number, x: number, y: number, size: number, life: number, halo: number) => {
    const d = f - h;
    if (d < 0 || d >= life) return;
    bursts.push({ x, y, z: 6.35, t: d / life, size, color: [1, 0.97, 0.86], alpha: 0.98, seed: h * 0.013 });
    bursts.push({ x: x + 0.25, y: y - 0.15, z: 6.3, t: Math.min(1, (d + 1) / (life + 2)), size: size * halo, color: [1, 0.69, 0.27], alpha: 0.8, seed: h * 0.021 + 0.7 });
  };
  hitB(930, 2.3, 6.0, 10.0, 11, 1.5);
  hitB(1000, 2.7, 6.0, 11.0, 11, 1.5);
  hitB(1075, 2.4, 6.3, 12.0, 13, 1.3);
  hitB(1150, 3.3, 6.3, 13.5, 14, 1.25);
  return { cast, bursts, clockPulse: 0, corePulse: 0 };
}

function scene5(f: number): SceneOut {
  const cast: HeroSpot[] = [
    {
      hero: "doom", x: -4.8, z: 6.8, h: 8.6, phase: 0.7,
      frame: track(f, [[1200, "stare"], [1250, "monologue"], [1340, "stare"], [1438, "talk"], [1460, "gasp"]], "stare"),
      dx: A(f, [[1200, 0], [1458, 0], [1466, -0.75], [1500, -0.75]]),
      lift: f >= 1460 && f < 1470 ? 0.25 * (1 - (f - 1460) / 10) : 0,
      lean: f >= 1460 ? -0.07 : 0,
      flash: f >= 1460 && f < 1466 ? 0.45 * (1 - (f - 1460) / 6) : 0,
    },
    {
      hero: "goku", x: 5.8, z: 8.0, h: 8.8, flip: true, phase: 1.6,
      frame: track(f, [
        [1200, "stare"], [1246, "grin"], [1300, "flex"], [1356, "chargeA"], [1374, "chargeB"],
        [1392, "chargeA"], [1410, "chargeB"], [1428, "chargeA"], [1446, "chargeB"], [1462, "flex"],
      ], "stare"),
      dx: f >= 1356 && f < 1462 ? 0.07 * Math.sin(f * 2.0) : 0,
      lift: f >= 1356 && f < 1462 ? 0.12 + 0.08 * Math.abs(Math.sin(f * 0.3)) : 0,
      flash: (f >= 1374 && f < 1380) || (f >= 1412 && f < 1418) || (f >= 1448 && f < 1454) ? 0.3 : 0,
    },
    {
      hero: "cap", x: 9.4, z: 5.6, h: 7.4, flip: true, phase: 2.9,
      frame: track(f, [[1200, "stand"], [1290, "stare"], [1380, "stand"], [1440, "stare"], [1460, "gasp"], [1486, "stand"]], "stand"),
    },
  ];
  const clockPulse = Math.max(pulse(f, 1215, 16), pulse(f, 1310, 16), pulse(f, 1395, 16));
  const corePulse = f < 1460
    ? Math.min(1, 0.15 + 0.85 * Math.pow(Math.max(0, f - 1200) / 258, 1.35)) + 0.12 * clockPulse
    : 0;
  const bursts: Burst[] = [];
  for (const [p, sz, life] of [[1215, 5.2, 11], [1310, 6.2, 11], [1395, 7.2, 12]] as [number, number, number][]) {
    const d = f - p;
    if (d >= 0 && d < life) bursts.push({ x: 2.0, y: 14.0, z: -12.2, t: d / life, size: sz, color: [1, 0.78, 0.36], alpha: 0.9, seed: p * 0.003 });
    if (d >= 0 && d < life + 2) bursts.push({ x: 2.0, y: 7.4, z: -12.0, t: d / (life + 2), size: sz + 2.2, color: [0.45, 1, 0.66], alpha: 0.85, seed: p * 0.005 });
  }
  const td = f - 1460;
  if (td >= 0) {
    if (td < 13) bursts.push({ x: 2.0, y: 8.6, z: -12.0, t: td / 13, size: 30, color: [1, 1, 0.94], alpha: 1, seed: 0.2 });
    if (td < 15) bursts.push({ x: 2.0, y: 4.6, z: -11.2, t: td / 15, size: 22, color: [0.5, 1, 0.7], alpha: 0.85, seed: 0.8 });
    if (td < 16) bursts.push({ x: 1.0, y: 3.2, z: -8.5, t: td / 16, size: 10, color: [0.85, 0.75, 0.7], alpha: 0.75, seed: 1.4 });
    if (td < 14) bursts.push({ x: 2.2, y: 10.5, z: -12.5, t: td / 14, size: 8, color: [1, 0.65, 0.3], alpha: 0.9, seed: 2.0 });
  }
  return { cast, bursts, clockPulse: f < 1460 ? clockPulse : 0, corePulse };
}

function scene6(f: number): SceneOut {
  const sp = f - 1650;
  const psc = sp < 0 ? 1 : sp === 0 ? 0.9 : sp === 1 ? 1.08 : sp === 2 ? 1.03 : 1;
  const plift = sp < 0 ? 0 : sp === 0 ? 0.85 : sp === 1 ? 0.38 : sp === 2 ? 0.12 : 0;
  const pflash = sp >= 0 && sp < 6 ? (1 - sp / 6) ** 1.2 : 0;
  const cast: HeroSpot[] = [
    {
      hero: "doom", x: -11.5, z: 7.6, h: 7.8, flip: true, phase: 0.5,
      frame: track(f, [[1500, "slump"], [1548, "stare"], [1600, "stand"], [1650, "snacks"]], "slump"),
      scale: psc, lift: plift, flash: pflash, lean: f < 1548 ? -0.1 : 0,
    },
    {
      hero: "goku", x: -3.2, z: 8.8, h: 9.2, phase: 1.2,
      frame: track(f, [[1500, "flex"], [1570, "cheer"], [1610, "grin"], [1650, "snacks"]], "flex"),
      scale: psc, lift: plift, flash: pflash,
    },
    {
      hero: "cap", x: 1.2, z: 8.2, h: 8.2, phase: 2.0,
      frame: track(f, [[1500, "cheer"], [1560, "stand"], [1650, "snacks"]], "cheer"),
      scale: psc, lift: plift, flash: pflash,
    },
    {
      hero: "thor", x: 7.0, z: 7.4, h: 8.2, flip: true, phase: 3.0,
      frame: track(f, [[1500, "flex"], [1540, "cheer"], [1600, "grin"], [1650, "snacks"]], "flex"),
      scale: psc, lift: plift, flash: pflash,
    },
  ];
  const bursts: Burst[] = [];
  if (sp >= 0 && sp < 12) {
    for (const [bx, by] of [[-11.1, 4.5], [-2.8, 5.0], [0.8, 4.6], [6.6, 4.6]] as [number, number][]) {
      bursts.push({ x: bx, y: by, z: 8.4, t: sp / 12, size: 3.2, color: [1, 0.9, 0.62], alpha: 0.9, seed: bx });
    }
    bursts.push({ x: -1.4, y: 7.6, z: 8.6, t: sp / 12, size: 7.5, color: [1, 0.92, 0.7], alpha: 0.85, seed: 2.2 });
  }
  return { cast, bursts, clockPulse: 0, corePulse: 0 };
}

const SCENES = [scene1, scene2, scene3, scene4, scene5, scene6];

/** Everything the world needs for one frame. */
export function storyAt(f: number): FrameLook {
  const scene = sceneOf(f);
  const out = SCENES[scene](f);
  const wreck = f >= THUD_AT;
  return {
    light: LIGHTS[scene],
    cast: out.cast,
    wreck,
    wreckAge: wreck ? (f - THUD_AT) / FPS : 0,
    clockPulse: out.clockPulse,
    corePulse: out.corePulse,
    bursts: out.bursts,
    focusAt: DOF[scene].focus,
    shadowAt: SHADOW[scene],
  };
}

// ---------------- captions (fallback when no --props file is passed) ----------------
export type Cap = [number, number, string];
export const FALLBACK_CAPTIONS: Cap[] = [
  [15, 145, "Doctor Doom had a plan to end every universe."],
  [162, 288, "The Avengers had forty-eight hours to stop him."],
  [315, 445, "Then Goku showed up, looking for a tournament."],
  [462, 588, "No invite. No plan. He just wanted a good fight."],
  [615, 738, "Doom gave a very long villain speech."],
  [756, 888, "Goku asked one question: 'Are you strong?'"],
  [915, 1040, "Doom said yes. That was his first mistake."],
  [1058, 1188, "Avengers had a six-step plan. Goku had one punch."],
  [1215, 1338, "Doom's machine needed ten minutes to charge."],
  [1356, 1488, "Goku warmed up. The machine did not survive."],
  [1515, 1638, "Doom's Doomsday became a sparring match."],
  [1656, 1788, "Avengers didn't save the day. They brought snacks."],
];

export const captionAt = (f: number, caps: Cap[]) => {
  for (const [a, b, t] of caps) if (f >= a && f < b) return t;
  return null;
};
