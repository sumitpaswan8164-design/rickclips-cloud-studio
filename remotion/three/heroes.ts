// Painted hero cards for the 3D remake — Dr. Doom, Goku, Captain America, Thor.
// Same loose brush-ink language as the Emu War cast (big oval heads, stick limbs,
// mitten hands, flat matte fills, cel shade, heavy variable-width ink, canvas tooth),
// redrawn as the Avengers: Doomsday cast. Browser-only: document.createElement("canvas").
import {
  Ctl, Pt, INK, blob, brushHatch, brushLine, brushStroke, curve, fillPoly, lerp, clamp,
  mixCol, mottle, oval, paintFinish, rng, hsh, shade, tracePath, wobble, within,
} from "./brush";

export const H_DESIGN_W = 600, H_DESIGN_H = 900, H_SOLES = 868, H_SCALE = 0.72;
export const H_CELL_W = Math.round(H_DESIGN_W * H_SCALE), H_CELL_H = Math.round(H_DESIGN_H * H_SCALE);
export const H_ATLAS_COLS = 4, H_ATLAS_ROWS = 4;

export const HERO_FRAMES = [
  "stand", "stare", "talk", "monologue", "grin", "shout", "punch", "chargeA",
  "chargeB", "gasp", "slump", "snacks", "cheer", "blink", "flex", "question",
] as const;
export type HeroFrame = (typeof HERO_FRAMES)[number];
export type HeroId = "doom" | "goku" | "cap" | "thor";
export const HERO_IDS: HeroId[] = ["doom", "goku", "cap", "thor"];

type Spec = {
  skin: string; skinShade: string; skinLight: string;
  suit: string; suitShade: string; suitLight: string;
  accent: string; accentShade: string; accentLight: string;
  boot: string; bootLight: string;
  hair: string; hairShade: string; hairLight: string;
  metal: string; metalShade: string; metalLight: string;
  cape: string; capeShade: string; capeLight: string;
  browW: number; earK: number; jaw: number;
};

const SPECS: Record<HeroId, Spec> = {
  doom: {
    skin: "#c9c7d1", skinShade: "#9693a4", skinLight: "#eceaf2",
    suit: "#2f6b40", suitShade: "#1d4529", suitLight: "#4f9360",
    accent: "#8fe06a", accentShade: "#4d9a3e", accentLight: "#c8ff9a",
    boot: "#3a3f4a", bootLight: "#6b7380",
    hair: "#1b2a20", hairShade: "#0f1a13", hairLight: "#31523a",
    metal: "#8e94a2", metalShade: "#5d6270", metalLight: "#c9ced8",
    cape: "#2c633c", capeShade: "#1b4127", capeLight: "#468b52",
    browW: 12, earK: 0, jaw: 1.0,
  },
  goku: {
    skin: "#f4c9a0", skinShade: "#cf9a6e", skinLight: "#ffe4c2",
    suit: "#f08a26", suitShade: "#c16412", suitLight: "#ffae4e",
    accent: "#2f5fa8", accentShade: "#1e3f77", accentLight: "#5586ce",
    boot: "#2b3d68", bootLight: "#4d6494",
    hair: "#20232c", hairShade: "#101117", hairLight: "#3c4152",
    metal: "#c9b45e", metalShade: "#8e7a33", metalLight: "#f0dd92",
    cape: "#f08a26", capeShade: "#c16412", capeLight: "#ffae4e",
    browW: 12.5, earK: 1.0, jaw: 1.03,
  },
  cap: {
    skin: "#f0c69e", skinShade: "#c7976a", skinLight: "#ffe1bc",
    suit: "#2e5ba0", suitShade: "#1e3e74", suitLight: "#4d81c8",
    accent: "#c8392f", accentShade: "#8c1f18", accentLight: "#e85a4a",
    boot: "#b93228", bootLight: "#e05646",
    hair: "#8a5a30", hairShade: "#5c3a1c", hairLight: "#b88a52",
    metal: "#e9e4d4", metalShade: "#b6ae98", metalLight: "#fff8e8",
    cape: "#2e5ba0", capeShade: "#1e3e74", capeLight: "#4d81c8",
    browW: 11.5, earK: 1.0, jaw: 1.0,
  },
  thor: {
    skin: "#f2c9a2", skinShade: "#c8976f", skinLight: "#ffe2c0",
    suit: "#374766", suitShade: "#232f47", suitLight: "#5d7198",
    accent: "#a8262f", accentShade: "#74151c", accentLight: "#d1484e",
    boot: "#5a3a26", bootLight: "#8a6040",
    hair: "#e3bd68", hairShade: "#ae8840", hairLight: "#f7dda2",
    metal: "#b7bfcc", metalShade: "#7c8494", metalLight: "#e3e9f2",
    cape: "#a8262f", capeShade: "#74151c", capeLight: "#d1484e",
    browW: 13, earK: 0.9, jaw: 1.06,
  },
};

type Prop = "none" | "orb" | "shield" | "hammer" | "snacks" | "point";
type Pose = {
  lean: number; by: number;
  hdx: number; hdy: number; hrot: number;
  legL: [number, number]; legR: [number, number];
  armL: [number, number]; armR: [number, number];
  elbow: number;
  eye: number; brow: number; mouth: number; look: [number, number];
  prop: Prop; aura: number; sweat: number; sparks: number; shock: number;
};

const D: Pose = {
  lean: 0, by: 0, hdx: 0, hdy: 0, hrot: 0,
  legL: [-2, 0], legR: [2, 0],
  armL: [-14, 150], armR: [14, 150], elbow: 22,
  eye: 0.96, brow: 0.18, mouth: 0, look: [0.1, 0.05],
  prop: "none", aura: 0, sweat: 0, sparks: 0, shock: 0,
};
const Q = (p: Partial<Pose>): Pose => ({ ...D, ...p });

const COMMON: Record<HeroFrame, Partial<Pose>> = {
  stand: {},
  stare: { eye: 0.42, brow: 0.55, mouth: 2, look: [0.12, 0.06], legL: [-5, 0], legR: [5, 0] },
  talk: { eye: 0.92, brow: -0.05, mouth: 1, look: [0.12, 0.02], armR: [34, 120], elbow: 30 },
  monologue: { lean: -0.035, hdy: -6, hrot: 0.08, eye: 0.55, brow: 0.35, mouth: 1, armL: [-108, 42], armR: [46, 132], elbow: 34, prop: "point", look: [0.2, -0.1] },
  grin: { eye: 0.6, brow: -0.5, mouth: 3, hrot: 0.04, look: [0.15, 0.05] },
  shout: { lean: -0.03, hdy: -4, hrot: 0.02, eye: 1.08, brow: 0.9, mouth: 1, armL: [-92, 76], armR: [92, 72], elbow: 24, shock: 1 },
  punch: { lean: 0.11, by: -4, hrot: -0.05, eye: 0.9, brow: 0.85, mouth: 1, look: [0.6, 0.05], armR: [186, 8], armL: [-40, 120], elbow: 30, legL: [-30, 0], legR: [28, 0] },
  chargeA: { lean: 0.1, by: 10, hdy: 10, hrot: -0.03, eye: 0.28, brow: 0.9, mouth: 2, armL: [-60, 96], armR: [60, 96], elbow: 46, aura: 1, legL: [-24, 0], legR: [24, 0] },
  chargeB: { lean: 0.08, by: 4, hdy: 4, hrot: 0.02, eye: 0.32, brow: 0.8, mouth: 2, armL: [-88, 128], armR: [88, 128], elbow: 34, aura: 1, legL: [-18, 6], legR: [18, 0] },
  gasp: { lean: -0.06, hdy: -6, hrot: 0.05, eye: 1.18, brow: -0.9, mouth: 1, armL: [-116, 40], armR: [116, 38], elbow: 18, sweat: 1, shock: 1, look: [0.1, -0.1] },
  slump: { lean: 0.1, by: 16, hdy: 22, hrot: -0.16, eye: 0.06, brow: 0.75, mouth: 2, armL: [-8, 178], armR: [8, 178], elbow: 8, look: [0.1, 0.8], legL: [-8, 0], legR: [8, 0] },
  snacks: { eye: 0.8, brow: -0.35, mouth: 3, hrot: 0.05, armL: [-46, 96], armR: [46, 92], elbow: 38, prop: "snacks" },
  cheer: { by: -10, eye: 0.95, brow: -0.75, mouth: 1, armL: [-54, -46], armR: [54, -50], elbow: 22, hrot: -0.06, legL: [-16, 12], legR: [16, 0] },
  blink: { eye: 0.03, brow: 0.1 },
  flex: { eye: 0.85, brow: -0.55, mouth: 3, armL: [-100, 24], armR: [100, 20], elbow: 72, hrot: 0.05 },
  question: { hrot: -0.16, hdy: -4, eye: 1.04, brow: -0.6, mouth: 0, armL: [-16, 148], armR: [58, 82], elbow: 54, look: [0.35, -0.1] },
};

const HERO_TWEAKS: Record<HeroId, Partial<Record<HeroFrame, Partial<Pose>>>> = {
  doom: {
    stand: { brow: 0.45, mouth: 2, eye: 0.55, armL: [-20, 150], armR: [30, 140] },
    stare: { brow: 0.7, eye: 0.32, mouth: 2 },
    grin: { brow: 0.55, eye: 0.42, mouth: 3 },
    monologue: { prop: "orb", armL: [-104, 24], armR: [58, 120], eye: 0.3, brow: 0.55 },
    punch: { prop: "none", armR: [190, 2], eye: 0.4, brow: 0.9 },
    chargeA: { prop: "orb", armL: [-92, 44], armR: [92, 44], aura: 1, eye: 0.2 },
    chargeB: { prop: "orb", armL: [-70, -22], armR: [70, -26], aura: 1, eye: 0.16 },
    snacks: { brow: 0.55, eye: 0.4, mouth: 2 },
    flex: { eye: 0.3, brow: 0.6, mouth: 3 },
  },
  goku: {
    stand: { brow: -0.15, mouth: 3 },
    stare: { brow: 0.25, eye: 0.55, mouth: 0 },
    monologue: { prop: "point", armL: [-50, 120], armR: [176, -4], eye: 0.9, brow: -0.2 },
    punch: { prop: "none", eye: 0.75, brow: 0.4 },
    chargeA: { aura: 1, eye: 0.3, brow: 0.5, mouth: 2 },
    chargeB: { aura: 1, eye: 0.26, brow: 0.55, mouth: 2 },
    question: { hrot: -0.2, eye: 1.06, brow: -0.8, mouth: 0, armR: [64, 70] },
    flex: { eye: 0.8, brow: -0.4, mouth: 3 },
  },
  cap: {
    stand: { brow: 0.3, mouth: 0, armL: [-26, 140], armR: [26, 140] },
    stare: { brow: 0.5, eye: 0.55, mouth: 2 },
    monologue: { prop: "shield", armL: [-62, 80], armR: [124, 20], eye: 0.8, brow: 0.3 },
    punch: { prop: "shield", armR: [172, 10], eye: 0.85, brow: 0.55 },
    chargeA: { prop: "shield", armL: [-58, 98], armR: [58, 98], aura: 0, eye: 0.55 },
    chargeB: { prop: "shield", armL: [-30, 60], armR: [140, 40], aura: 0, eye: 0.6 },
    snacks: { prop: "snacks", eye: 0.86, brow: -0.35, mouth: 3 },
    flex: { eye: 0.85, brow: -0.4, mouth: 3 },
  },
  thor: {
    stand: { brow: 0.35, mouth: 0, armL: [-24, 138], armR: [34, 132], prop: "hammer" },
    stare: { brow: 0.55, eye: 0.5, mouth: 2, prop: "hammer" },
    monologue: { prop: "hammer", armL: [-104, 30], armR: [42, 130], eye: 0.7, brow: -0.2 },
    grin: { eye: 0.65, brow: -0.55, mouth: 3, prop: "hammer" },
    punch: { prop: "hammer", armR: [140, 4], eye: 0.8, brow: 0.7 },
    chargeA: { prop: "hammer", armL: [-72, 58], armR: [112, 22], aura: 0, sparks: 1, eye: 0.6, brow: 0.4 },
    chargeB: { prop: "hammer", armL: [-100, 8], armR: [66, 120], aura: 0, sparks: 1, eye: 0.55, brow: 0.3 },
    gasp: { prop: "hammer", eye: 1.15, brow: -0.85 },
    slump: { prop: "hammer", eye: 0.05, brow: 0.7 },
    snacks: { prop: "snacks", eye: 0.9, brow: -0.5, mouth: 3 },
    cheer: { prop: "hammer", armL: [-54, -46], armR: [64, -44], eye: 1.0, brow: -0.7, mouth: 1 },
    flex: { prop: "hammer", eye: 0.8, brow: -0.4, mouth: 3 },
    question: { prop: "hammer", hrot: -0.14, eye: 1.02, brow: -0.55, mouth: 0, armR: [66, 64] },
  },
};

const posesFor = (id: HeroId): Record<HeroFrame, Pose> => {
  const out = {} as Record<HeroFrame, Pose>;
  for (const f of HERO_FRAMES) out[f] = Q({ ...(COMMON[f] ?? {}), ...(HERO_TWEAKS[id][f] ?? {}) });
  if (id === "cap") {
    // Cap keeps the shield on his left arm unless both arms are busy celebrating / shouting
    for (const f of HERO_FRAMES) {
      if (out[f].prop === "none" && !["shout", "cheer", "flex", "punch"].includes(f)) out[f].prop = "shield";
    }
  }
  return out;
};

/** choose a hammer rotation that keeps the whole hammer inside the card cell */
function pickHammerRot(hx: number, hy: number, base: number, sc: number): number {
  const corners: Pt[] = [[-70, -60], [192, -66], [192, 66], [-70, 60]];
  const cands = [base, base - 0.45, base + 0.35, -1.35, -1.55, -1.7];
  for (const r of cands) {
    const c = Math.cos(r), s = Math.sin(r);
    let ok = true;
    for (const [x, y] of corners) {
      const wx = hx + (x * c - y * s) * sc, wy = hy + (x * s + y * c) * sc;
      if (wx < 34 || wx > 590 || wy < 16 || wy > 892) { ok = false; break; }
    }
    if (ok) return r;
  }
  return -1.5;
}

// ============================================================================
//  Drawing kit (Canvas2D, browser only)
// ============================================================================
const rotAbout = (p: Pt, piv: Pt, a: number): Pt => {
  const c = Math.cos(a), s = Math.sin(a), dx = p[0] - piv[0], dy = p[1] - piv[1];
  return [piv[0] + dx * c - dy * s, piv[1] + dx * s + dy * c];
};

function cres(ctx: any, sil: Pt[], cx: number, cy: number, rx: number, ry: number, col: string, alpha = 1, light = false) {
  within(ctx, sil, () => {
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.beginPath();
    const pad = Math.max(rx, ry) * 2.4 + 40;
    ctx.rect(cx - pad, cy - pad, pad * 2, pad * 2);
    ctx.ellipse(cx + (light ? 0.24 : -0.2) * rx, cy + (light ? 0.24 : -0.2) * ry, rx * 0.98, ry * 0.98, 0, 0, Math.PI * 2);
    ctx.fillStyle = col;
    ctx.fill("evenodd");
    ctx.restore();
  });
}

function teardrop(ctx: any, x: number, y: number, r: number, rot: number, seed: number) {
  const ctl: Ctl[] = [[0, -r * 2.0, 1], [r * 0.72, -r * 0.25], [r * 0.98, r * 0.42], [0, r * 1.02], [-r * 0.98, r * 0.42], [-r * 0.72, -r * 0.25]];
  const pts = wobble(curve(ctl, true, 6), 0.6, seed, true, 1.3);
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  fillPoly(ctx, pts, "#9fdcf7");
  brushStroke(ctx, pts, 4.2, { closed: true, seed, min: 0.6, max: 1.45 });
  brushLine(ctx, [[-r * 0.3, r * 0.15], [-r * 0.15, r * 0.5]], 3, { color: "#f6fcff", taper: 0.2, seed: seed + 1 });
  ctx.restore();
}

function starPts(cx: number, cy: number, r: number, n = 5, inner = 0.42, rot = -Math.PI / 2): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < n * 2; i++) {
    const a = rot + (i / (n * 2)) * Math.PI * 2;
    const rr = i % 2 === 0 ? r : r * inner;
    out.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
  }
  return out;
}

/** S.H.I.E.L.D.-issue round shield: red / cream / red / blue rings with a white star. */
function drawShield(ctx: any, x: number, y: number, r: number, seed: number, rot = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  const disc = wobble(oval(0, 0, r, r, 34), r * 0.018, seed, true, 1.5);
  fillPoly(ctx, disc, "#c8392f");
  // rim thickness shadow at lower right
  within(ctx, disc, () => {
    fillPoly(ctx, oval(r * 0.2, r * 0.24, r, r, 30), "#8c1f18", 0.55);
    ctx.save();
    ctx.beginPath(); ctx.arc(r * 0.18, r * 0.2, r * 1.02, 0, 6.2832); ctx.rect(-r * 2, -r * 2, r * 2 + r * 0.2, r * 4); ctx.clip("evenodd");
    fillPoly(ctx, disc, "#c8392f");
    ctx.restore();
  });
  const ringW = wobble(oval(0, 0, r * 0.76, r * 0.76, 30), r * 0.014, seed + 1, true, 1.5);
  fillPoly(ctx, ringW, "#efe6d2");
  cres(ctx, ringW, 0, 0, r * 0.76, r * 0.76, "#c9b99a", 0.55, false);
  const ringR = wobble(oval(0, 0, r * 0.55, r * 0.55, 26), r * 0.012, seed + 2, true, 1.5);
  fillPoly(ctx, ringR, "#c8392f");
  cres(ctx, ringR, 0, 0, r * 0.55, r * 0.55, "#8c1f18", 0.6, false);
  const hub = wobble(oval(0, 0, r * 0.37, r * 0.37, 24), r * 0.01, seed + 3, true, 1.5);
  fillPoly(ctx, hub, "#2e5ba0");
  cres(ctx, hub, 0, 0, r * 0.37, r * 0.37, "#1e3e74", 0.65, false);
  cres(ctx, hub, 0, 0, r * 0.37, r * 0.37, "#4d81c8", 0.5, true);
  const st = wobble(starPts(0, 0, r * 0.25, 5, 0.42), r * 0.01, seed + 4, true, 1.2);
  fillPoly(ctx, st, "#f2ead8");
  // riveted ink rings
  brushStroke(ctx, disc, r * 0.105, { closed: true, seed: seed + 5, min: 0.56, max: 1.6 });
  brushStroke(ctx, ringW, r * 0.05, { closed: true, seed: seed + 6, min: 0.5, max: 1.5 });
  brushStroke(ctx, ringR, r * 0.045, { closed: true, seed: seed + 7, min: 0.5, max: 1.45 });
  brushStroke(ctx, hub, r * 0.045, { closed: true, seed: seed + 8, min: 0.5, max: 1.45 });
  // glint
  brushLine(ctx, [[-r * 0.76, -r * 0.3], [-r * 0.6, -r * 0.56], [-r * 0.32, -r * 0.74]], r * 0.07, { color: "#ffe9c8", alpha: 0.72, taper: 0.3, seed: seed + 9 });
  ctx.restore();
}

function lightning(ctx: any, x: number, y: number, len: number, rot: number, seed: number, sc = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(sc, sc);
  const pts = wobble(curve([[0, 0], [len * 0.3, -len * 0.16, 1], [len * 0.2, len * 0.05, 1], [len * 0.55, -len * 0.1, 1], [len * 0.42, len * 0.12, 1], [len, -len * 0.04]], false, 4), 1.2, seed, false, 1.2);
  brushStroke(ctx, pts, 16, { color: INK, min: 0.5, max: 1.35, taper: 0.12, seed: seed + 1 });
  brushStroke(ctx, pts, 8.5, { color: "#dff1ff", min: 0.5, max: 1.3, taper: 0.14, seed: seed + 2 });
  brushStroke(ctx, pts, 3.4, { color: "#ffffff", min: 0.5, max: 1.2, taper: 0.18, seed: seed + 3 });
  ctx.restore();
}

/** Mjolnir: origin at the grip, head towards +x. */
function drawHammer(ctx: any, x: number, y: number, rot: number, seed: number, sc = 1, sparks = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(sc, sc);
  // leather wrist loop at the pommel
  brushLine(ctx, [[-30, 4], [-58, 22], [-66, 52], [-46, 62], [-34, 40]], 9, { color: "#5a3a22", min: 0.85, max: 1.15, taper: 0.06, seed: seed + 1 });
  brushLine(ctx, [[-30, 4], [-58, 22], [-66, 52], [-46, 62], [-34, 40]], 12, { color: INK, min: 0, max: 0, seed: seed + 2, alpha: 0 });
  // handle
  const hpts = wobble(curve([[-34, 0], [0, -2], [36, 2], [74, 0]], false, 6), 1.0, seed + 3, false, 1.2);
  brushStroke(ctx, hpts, 19, { color: INK, min: 0.85, max: 1.2, taper: 0.03, seed: seed + 4 });
  brushStroke(ctx, hpts, 12, { color: "#8a5a34", min: 0.88, max: 1.12, taper: 0.04, seed: seed + 5 });
  brushStroke(ctx, hpts.map(([px, py]) => [px, py - 3] as Pt), 4, { color: "#b98450", alpha: 0.8, min: 0.8, max: 1.1, dir: [0.5, 0.8], taper: 0.08, seed: seed + 6 });
  // crossguard collar
  const guard = blob([[64, -30], [84, -34], [88, 34], [66, 30]], 1.0, seed + 7, 4, true);
  fillPoly(ctx, guard, "#7c8494");
  fillPoly(ctx, wobble(oval(76, -18, 9, 5, 10), 0.6, seed + 8, true, 1.2), "#c9d0dc", 0.8);
  brushStroke(ctx, guard, 6.4, { closed: true, seed: seed + 9, min: 0.6, max: 1.5 });
  // head block (forged, bevelled)
  const hd = blob([[86, -52], [150, -58], [178, -46], [182, 46], [152, 58], [86, 52], [80, 0]], 1.3, seed + 10, 5, true);
  fillPoly(ctx, hd, "#b7bfcc");
  cres(ctx, hd, 0, 0, 120, 78, "#7c8494", 0.92, false);
  cres(ctx, hd, 0, 0, 120, 78, "#e3e9f2", 0.7, true);
  within(ctx, hd, () => {
    // bevel facets + rune engraving
    brushLine(ctx, [[92, -44], [176, -50]], 5.5, { color: "#e9eef6", alpha: 0.85, taper: 0.12, seed: seed + 11 });
    brushLine(ctx, [[92, 44], [176, 50]], 5.5, { color: "#5d6474", alpha: 0.85, taper: 0.12, seed: seed + 12 });
    brushLine(ctx, [[98, -34], [98, 34]], 5, { color: INK, alpha: 0.6, taper: 0.1, seed: seed + 13 });
    brushLine(ctx, [[122, -26], [134, 0], [122, 26]], 5, { color: "#3a4150", alpha: 0.75, taper: 0.14, seed: seed + 14 });
    brushLine(ctx, [[142, -26], [154, 0], [142, 26]], 5, { color: "#3a4150", alpha: 0.75, taper: 0.14, seed: seed + 15 });
    fillPoly(ctx, wobble(oval(164, 0, 9, 26, 14), 0.9, seed + 16, true, 1.2), "#4c5468", 0.75);
  });
  brushStroke(ctx, hd, 8, { closed: true, seed: seed + 17, min: 0.56, max: 1.7 });
  if (sparks > 0.5) {
    lightning(ctx, 132, -66, 58, -1.05, seed + 20, 1.0);
    lightning(ctx, 184, -28, 50, 0.25, seed + 21, 0.86);
    lightning(ctx, 150, 62, 48, 1.0, seed + 22, 0.8);
  }
  ctx.restore();
}

/** Doom's green arcane orb (drawn on top of the hand). */
function drawOrb(ctx: any, x: number, y: number, r: number, seed: number) {
  ctx.save();
  // soft glow halo (no ink)
  const g = ctx.createRadialGradient(x, y, r * 0.2, x, y, r * 2.5);
  g.addColorStop(0, "rgba(190,255,150,0.62)");
  g.addColorStop(0.45, "rgba(120,230,110,0.28)");
  g.addColorStop(1, "rgba(90,220,100,0)");
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r * 2.5, 0, 6.2832); ctx.fill();
  const orb = wobble(oval(x, y, r, r, 26), r * 0.03, seed, true, 1.5);
  fillPoly(ctx, orb, "#57c85a");
  within(ctx, orb, () => {
    fillPoly(ctx, oval(x, y, r, r, 24), "#a8f57e", 0.85);
    cres(ctx, orb, x, y, r, r, "#2f8c46", 0.85, false);
    fillPoly(ctx, wobble(oval(x - r * 0.28, y - r * 0.3, r * 0.42, r * 0.34, 14, -0.4), 1.2, seed + 1, true, 1.3), "#f2ffd8", 0.92);
    // swirling arcane band
    brushLine(ctx, [[x - r * 0.62, y + r * 0.1], [x - r * 0.1, y + r * 0.46], [x + r * 0.5, y + r * 0.14], [x + r * 0.32, y - r * 0.34]], r * 0.16, { color: "#1f6b36", alpha: 0.8, taper: 0.22, seed: seed + 2 });
    brushLine(ctx, [[x - r * 0.5, y - r * 0.08], [x - r * 0.06, y + r * 0.3]], r * 0.09, { color: "#ecffd0", alpha: 0.8, taper: 0.25, seed: seed + 3 });
  });
  brushStroke(ctx, orb, r * 0.2, { closed: true, seed: seed + 4, min: 0.6, max: 1.6 });
  // motes
  for (let i = 0; i < 4; i++) {
    const a = i * 1.7 + 0.5;
    const rr = r * (1.45 + 0.22 * (i % 2));
    const mx = x + Math.cos(a) * rr, my = y + Math.sin(a) * rr * 0.85;
    fillPoly(ctx, oval(mx, my, r * 0.11, r * 0.11, 8), "#d9ffb0");
    brushStroke(ctx, oval(mx, my, r * 0.11, r * 0.11, 8), r * 0.07, { closed: true, color: INK, seed: seed + 10 + i, min: 0.6, max: 1.4 });
  }
  ctx.restore();
}

/** Snack carton (striped box with chips poking out). Origin at the box centre. */
function drawSnacks(ctx: any, x: number, y: number, seed: number, rot = -0.08, sc = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(sc, sc);
  // chips poking out of the top
  const chips: [number, number, number, string][] = [[-22, -56, -0.5, "#f6c84a"], [2, -66, 0.08, "#ffe08a"], [24, -56, 0.45, "#f0b53a"]];
  for (let i = 0; i < chips.length; i++) {
    const [cx, cy, cr, cc] = chips[i];
    const chip = wobble(oval(cx, cy, 19, 14, 16, cr), 1.4, seed + i, true, 1.4);
    fillPoly(ctx, chip, cc);
    within(ctx, chip, () => fillPoly(ctx, oval(cx + 4, cy + 4, 14, 8, 10, cr), "#d99a2a", 0.55));
    brushStroke(ctx, chip, 5.2, { closed: true, seed: seed + 10 + i, min: 0.6, max: 1.5 });
  }
  // carton
  const box = blob([[-34, -34], [34, -38], [28, 44], [-30, 48]], 1.2, seed + 20, 5, true);
  fillPoly(ctx, box, "#f4e8cc");
  within(ctx, box, () => {
    for (let i = 0; i < 3; i++) {
      const bx = -18 + i * 18;
      fillPoly(ctx, [[bx - 7, -40], [bx + 7, -40], [bx + 6, 50], [bx - 8, 50]], "#c8392f", 0.95);
    }
    fillPoly(ctx, [[-36, -34], [36, -38], [36, -22], [-36, -18]], "#5a2a22", 0.35);
    fillPoly(ctx, wiggle(), "#fff6e0", 0.75);
  });
  function wiggle(): Pt[] { return wobble(oval(0, 6, 13, 13, 18), 1.4, seed + 21, true, 1.5); }
  const badge = wiggle();
  fillPoly(ctx, badge, "#fff6e0");
  // little star on the badge
  fillPoly(ctx, starPts(0, 6, 9, 5, 0.45), "#e0a32e");
  brushStroke(ctx, badge, 4.2, { closed: true, seed: seed + 22, min: 0.6, max: 1.45 });
  brushStroke(ctx, box, 6.8, { closed: true, seed: seed + 23, min: 0.58, max: 1.55 });
  // second snack: steaming bun bowl floating near the other hand is overkill; add a few crumbs
  ctx.restore();
}

// ============================================================================
//  Hero drawing — design space 600 x 900, soles at y = 868
// ============================================================================
const HX = 300, HIP_Y = 592;

function gokuAura(ctx: any, cx: number, cy: number, rx: number, ry: number, seed: number) {
  const ring = (k: number): Ctl[] => {
    const out: Ctl[] = [];
    const N = 26;
    for (let i = 0; i < N; i++) {
      const a = -Math.PI / 2 + (i / N) * Math.PI * 2 + 0.04;
      const tip = i % 2 === 0;
      const m = tip ? 1.13 + 0.1 * hsh(i * 3.7 + seed) : 0.8 - 0.04 * hsh(i * 1.9 + seed);
      const x = cx + Math.cos(a) * rx * k * m;
      const y = cy + Math.sin(a) * ry * k * m + (tip && Math.sin(a) < 0.25 ? -24 : 0);
      out.push(tip ? [x, y, 1] : [x, y]);
    }
    return out;
  };
  const outer = blob(ring(1), 2.2, seed, 5, true);
  const inner = blob(ring(0.82), 2.0, seed + 5, 5, true);
  fillPoly(ctx, outer, "#ffc93a");
  within(ctx, outer, () => {
    fillPoly(ctx, oval(cx + rx * 0.1, cy + ry * 0.2, rx * 1.1, ry * 1.05, 26), "#ff9a2a", 0.55);
  });
  fillPoly(ctx, inner, "#ffe978");
  within(ctx, inner, () => fillPoly(ctx, oval(cx, cy + ry * 0.02, rx * 0.6, ry * 0.66, 24), "#fff6b8", 0.85));
  brushStroke(ctx, outer, 9, { closed: true, seed: seed + 9, min: 0.56, max: 1.7 });
}

/** Rick's Clips polish pass (v3 only, opt-in): keep the face a 250+ value anchor that takes only a tint, and deepen the ink. */
function rickPolish(ctx: any, id: HeroId) {
  const W = H_CELL_W, H = H_CELL_H;
  const img = ctx.getImageData(0, 0, W, H);
  const d = img.data;
  const cx = W * 0.5, cy = H * 0.289, ry = H * 0.128, rx = W * 0.155;
  const lift = id === "doom" ? 0.46 : 0.64;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      if (d[i + 3] < 32) continue;
      let r = d[i], g = d[i + 1], b = d[i + 2];
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      // crisper ink: pull the darks down a touch, keep the painted mid-tones
      if (lum < 86) { const k = 0.84; r *= k; g *= k; b *= k; }
      const ex = (x - cx) / rx, ey = (y - cy) / ry;
      const e2 = ex * ex + ey * ey;
      if (e2 < 1 && lum > 92) {
        // face value anchor: bright skin/mask fills climb toward 250+, ink lines and iris stay put
        const t = (1 - e2) * (1 - e2);
        const k = lift * t * (0.55 + 0.45 * Math.min(1, lum / 170));
        r += (255 - r) * k;
        g += (251 - g) * k;
        b += (242 - b) * k * 0.75;
      }
      d[i] = Math.max(0, Math.min(255, r));
      d[i + 1] = Math.max(0, Math.min(255, g));
      d[i + 2] = Math.max(0, Math.min(255, b));
    }
  }
  ctx.putImageData(img, 0, 0);
}

function drawHero(id: HeroId, frame: HeroFrame, polish = false): HTMLCanvasElement {
  const S = SPECS[id];
  const poses = posesFor(id);
  const p = poses[frame] ?? poses.stand;
  const seed = 700 + HERO_IDS.indexOf(id) * 137 + HERO_FRAMES.indexOf(frame) * 13 + 3;
  const c = document.createElement("canvas");
  c.width = H_CELL_W; c.height = H_CELL_H;
  const ctx: any = c.getContext("2d")!;
  ctx.scale(H_SCALE, H_SCALE);

  const rx = 88, ry = 100 * S.jaw;

  // ---------------- Goku's golden aura (behind everything) ----------------
  if (p.aura > 0.5 && id === "goku") gokuAura(ctx, HX, 500, 166, 330, seed + 600);

  // ---------------- capes / cloaks behind the body ----------------
  if (id === "doom") {
    const cloak = blob([
      [HX - 88, 386], [HX - 146, 462], [HX - 172, 600], [HX - 160, 742], [HX - 130, 830, 1],
      [HX - 88, 796], [HX - 44, 838, 1], [HX + 2, 798], [HX + 48, 840, 1], [HX + 94, 794],
      [HX + 136, 828, 1], [HX + 166, 730], [HX + 172, 596], [HX + 146, 462], [HX + 88, 386], [HX, 352],
    ], 1.8, seed + 10, 6, true);
    fillPoly(ctx, cloak, S.cape);
    cres(ctx, cloak, HX, 620, 168, 250, S.capeShade, 0.92, false);
    cres(ctx, cloak, HX, 620, 168, 250, S.capeLight, 0.55, true);
    within(ctx, cloak, () => {
      brushLine(ctx, [[HX - 110, 480], [HX - 132, 640], [HX - 110, 790]], 7, { color: S.capeShade, alpha: 0.75, taper: 0.24, seed: seed + 11 });
      brushLine(ctx, [[HX + 116, 492], [HX + 138, 660], [HX + 112, 772]], 7, { color: S.capeShade, alpha: 0.75, taper: 0.24, seed: seed + 12 });
      brushLine(ctx, [[HX - 40, 560], [HX - 52, 700], [HX - 30, 808]], 6, { color: S.capeShade, alpha: 0.6, taper: 0.26, seed: seed + 13 });
      brushLine(ctx, [[HX + 52, 600], [HX + 44, 720], [HX + 66, 806]], 6, { color: S.capeShade, alpha: 0.6, taper: 0.26, seed: seed + 14 });
    });
    brushStroke(ctx, cloak, 9.6, { closed: true, seed: seed + 15, min: 0.55, max: 1.8 });
  }
  if (id === "thor") {
    const cape = blob([
      [HX - 86, 390], [HX - 142, 438], [HX - 172, 560], [HX - 178, 684], [HX - 158, 792], [HX - 128, 832, 1],
      [HX - 92, 794], [HX - 58, 838, 1], [HX - 18, 800], [HX + 22, 840, 1], [HX + 62, 800], [HX + 98, 838, 1],
      [HX + 134, 792], [HX + 168, 722], [HX + 176, 590], [HX + 148, 452], [HX + 86, 390], [HX, 356],
    ], 1.8, seed + 10, 6, true);
    fillPoly(ctx, cape, S.cape);
    cres(ctx, cape, HX, 620, 172, 250, S.capeShade, 0.94, false);
    cres(ctx, cape, HX, 620, 172, 250, S.capeLight, 0.6, true);
    within(ctx, cape, () => {
      brushLine(ctx, [[HX - 112, 470], [HX - 138, 640], [HX - 116, 800]], 7, { color: S.capeShade, alpha: 0.78, taper: 0.24, seed: seed + 11 });
      brushLine(ctx, [[HX + 118, 484], [HX + 142, 660], [HX + 114, 790]], 7, { color: S.capeShade, alpha: 0.78, taper: 0.24, seed: seed + 12 });
      brushLine(ctx, [[HX + 36, 560], [HX + 58, 700], [HX + 40, 808]], 6, { color: S.capeShade, alpha: 0.62, taper: 0.26, seed: seed + 13 });
      brushLine(ctx, [[HX - 46, 610], [HX - 40, 730], [HX - 62, 812]], 6, { color: S.capeShade, alpha: 0.62, taper: 0.26, seed: seed + 14 });
      brushLine(ctx, [[HX - 120, 520], [HX - 136, 600], [HX - 142, 680]], 5, { color: S.capeLight, alpha: 0.6, taper: 0.3, seed: seed + 16 });
    });
    brushStroke(ctx, cape, 9.6, { closed: true, seed: seed + 15, min: 0.55, max: 1.8 });
  }

  // ---------------- legs ----------------
  const leg = (side: -1 | 1) => {
    const [dx, lift] = side < 0 ? p.legL : p.legR;
    const hx = HX + side * 34, hy = HIP_Y + 6 + p.by;
    const fx = HX + side * 38 + dx, fy = H_SOLES - lift;
    const kx = lerp(hx, fx, 0.5) + side * 10 + (lift > 6 ? 20 : 5), ky = lerp(hy, fy, 0.5) - lift * 0.1;
    const ctl: Ctl[] = [[hx, hy], [lerp(hx, kx, 0.55), lerp(hy, ky, 0.55)], [kx, ky], [lerp(kx, fx, 0.45), lerp(ky, fy, 0.5)], [fx, fy - 4]];
    const pts = wobble(curve(ctl, false, 5), 1.4, seed + side * 3, false, 1.2);
    brushStroke(ctx, pts, 21, { color: INK, min: 0.86, max: 1.18, dir: [0.55, 0.15], taper: 0.02, seed: seed + side + 3 });
    brushStroke(ctx, pts, 13.5, { color: S.suit, min: 0.9, max: 1.1, dir: [0.55, 0.15], taper: 0.05, seed: seed + side + 4 });
    brushStroke(ctx, pts.map(([x, y]) => [x + side * 2.2, y + 0.6] as Pt), 4.8, { color: S.suitShade, alpha: 0.88, min: 0.9, max: 1.08, dir: [0.55, 0.15], taper: 0.06, seed: seed + side + 5 });
    brushStroke(ctx, pts.map(([x, y]) => [x - side * 2.6, y - 0.2] as Pt), 2.5, { color: S.suitLight, alpha: 0.8, min: 0.9, max: 1.08, dir: [0.55, 0.15], taper: 0.08, seed: seed + side + 6 });
    // boot
    if (id === "cap") {
      // tall red boot cuff
      const bxx = lerp(kx, fx, 0.7), byy = lerp(ky, fy, 0.7);
      brushLine(ctx, [[bxx - 14, byy - 4], [bxx, byy + 3], [bxx + 14, byy - 2]], 5.5, { color: S.accentShade, alpha: 0.8, taper: 0.16, seed: seed + side + 20 });
    }
    const bc: Ctl[] = [
      [fx - 23, fy - 19], [fx - 5, fy - 28], [fx + 16, fy - 19], [fx + 39, fy - 12],
      [fx + 55, fy - 2], [fx + 51, fy + 11], [fx - 23, fy + 11], [fx - 29, fy - 4],
    ];
    const bp = blob(bc, 1.1, seed + side + 30, 5, true);
    fillPoly(ctx, bp, S.boot);
    within(ctx, bp, () => {
      fillPoly(ctx, oval(fx + 30, fy - 10, 20, 7, 12, 0.1), S.bootLight, 0.82);
      fillPoly(ctx, [[fx - 30, fy + 4], [fx + 58, fy + 3], [fx + 58, fy + 16], [fx - 30, fy + 16]], shade(S.boot, -0.35), 0.55);
    });
    brushStroke(ctx, bp, 6.8, { closed: true, seed: seed + side + 31, min: 0.62, max: 1.55 });
    brushLine(ctx, [[fx - 27, fy + 9], [fx + 12, fy + 10], [fx + 51, fy + 9]], 6.2, { color: INK, min: 0.8, max: 1.2, taper: 0.12, seed: seed + side + 32 });
    if (id === "goku") {
      // cream cuff ring at the boot top
      brushLine(ctx, [[fx - 17, fy - 33], [fx, fy - 25], [fx + 16, fy - 34]], 10, { color: INK, min: 0.6, max: 1.3, taper: 0.05, seed: seed + side + 33 });
      brushLine(ctx, [[fx - 17, fy - 33], [fx, fy - 25], [fx + 16, fy - 34]], 5, { color: "#f3e2b4", min: 0.7, max: 1.2, taper: 0.08, seed: seed + side + 34 });
    }
  };
  leg(-1);
  leg(1);

  // ---------------- upper body (rotates about the hip) ----------------
  ctx.save();
  ctx.translate(HX, HIP_Y + p.by);
  ctx.rotate(p.lean);
  ctx.translate(-HX, -HIP_Y);

  // neck
  const neckCol = id === "doom" ? S.suit : S.skin;
  const neck = blob([[HX - 22, 326], [HX + 22, 326], [HX + 30, 404], [HX - 30, 404]], 1.0, seed + 40, 4, true);
  fillPoly(ctx, neck, neckCol);
  fillPoly(ctx, [[HX - 24, 328], [HX + 2, 328], [HX + 9, 404], [HX - 30, 404]], id === "doom" ? S.suitShade : S.skinShade, 0.72);
  fillPoly(ctx, [[HX - 24, 326], [HX + 24, 326], [HX + 21, 352], [HX, 362], [HX - 21, 350]], id === "doom" ? S.suitShade : S.skinShade, 0.82);
  brushStroke(ctx, neck, 7.5, { closed: true, seed: seed + 41, min: 0.55, max: 1.6 });

  // tunic silhouette
  const tc: Ctl[] = [
    [HX - 80, 402], [HX - 88, 440], [HX - 72, 512], [HX - 72, 542], [HX - 86, 594], [HX - 100, 638, 1],
    [HX - 56, 650], [HX, 654], [HX + 56, 650], [HX + 100, 638, 1],
    [HX + 86, 594], [HX + 72, 542], [HX + 72, 512], [HX + 88, 440], [HX + 80, 402],
    [HX + 46, 386], [HX, 378], [HX - 46, 386],
  ];
  const torso = blob(tc, 1.5, seed + 40, 6, true);
  fillPoly(ctx, torso, S.suit);
  cres(ctx, torso, HX, 518, 88, 138, S.suitShade, 0.95, false);
  cres(ctx, torso, HX - 8, 506, 80, 128, shade(S.suitShade, -0.2), 0.5, false);
  cres(ctx, torso, HX + 2, 516, 86, 136, S.suitLight, 0.68, true);
  within(ctx, torso, () => {
    fillPoly(ctx, wobble(oval(HX - 10, 448, 44, 30, 14, -0.25), 2, seed + 43, true, 1.3), S.suitLight, 0.5);
    // cloth folds
    brushLine(ctx, [[HX - 72, 470], [HX - 50, 512], [HX - 34, 540]], 5.2, { color: S.suitShade, alpha: 0.5, taper: 0.26, seed: seed + 70 });
    brushLine(ctx, [[HX + 72, 466], [HX + 52, 510], [HX + 36, 540]], 5.2, { color: S.suitShade, alpha: 0.58, taper: 0.26, seed: seed + 71 });
    brushLine(ctx, [[HX - 54, 580], [HX - 62, 616], [HX - 76, 642]], 5.4, { color: S.suitShade, alpha: 0.52, taper: 0.28, seed: seed + 72 });
    brushLine(ctx, [[HX + 28, 584], [HX + 22, 618], [HX + 14, 648]], 4.8, { color: S.suitShade, alpha: 0.44, taper: 0.28, seed: seed + 73 });
    brushLine(ctx, [[HX + 58, 584], [HX + 68, 616], [HX + 82, 642]], 5.0, { color: S.suitShade, alpha: 0.52, taper: 0.28, seed: seed + 74 });
    brushLine(ctx, [[HX - 64, 482], [HX - 44, 516], [HX - 27, 540]], 4.0, { color: S.suitLight, alpha: 0.6, taper: 0.3, seed: seed + 76 });

    // ---------------- per-hero costume details ----------------
    if (id === "goku") {
      // blue undershirt V
      fillPoly(ctx, [[HX - 36, 376], [HX + 36, 376], [HX, 474]], S.accent, 1);
      within(ctx, torso, () => {});
      brushLine(ctx, [[HX - 36, 378], [HX - 18, 428], [HX, 474]], 5.6, { color: INK, alpha: 0.9, taper: 0.08, seed: seed + 80 });
      brushLine(ctx, [[HX + 36, 378], [HX + 18, 428], [HX, 474]], 5.6, { color: INK, alpha: 0.9, taper: 0.08, seed: seed + 81 });
      // crossed gi lapels
      brushLine(ctx, [[HX - 52, 386], [HX - 20, 436], [HX + 14, 478]], 17, { color: S.suitLight, min: 0.85, max: 1.15, taper: 0.05, seed: seed + 82 });
      brushLine(ctx, [[HX - 58, 388], [HX - 26, 440], [HX + 10, 474]], 5.5, { color: S.suitShade, alpha: 0.85, taper: 0.1, seed: seed + 83 });
      brushLine(ctx, [[HX + 50, 386], [HX + 16, 428], [HX - 6, 458]], 15, { color: S.suitLight, min: 0.85, max: 1.15, taper: 0.05, seed: seed + 84 });
      brushLine(ctx, [[HX + 56, 388], [HX + 22, 430], [HX + 2, 454]], 5.5, { color: S.suitShade, alpha: 0.85, taper: 0.1, seed: seed + 85 });
      // kanji patch
      const patch = wobble(oval(HX - 38, 452, 21, 21, 20), 1.0, seed + 86, true, 1.4);
      fillPoly(ctx, patch, "#f4e8cc");
      brushLine(ctx, [[HX - 46, 444], [HX - 32, 442]], 5, { color: INK, taper: 0.14, seed: seed + 87 });
      brushLine(ctx, [[HX - 39, 436], [HX - 39, 452], [HX - 45, 460]], 5, { color: INK, taper: 0.14, seed: seed + 88 });
      brushLine(ctx, [[HX - 32, 452], [HX - 30, 460]], 4.4, { color: INK, taper: 0.14, seed: seed + 89 });
      brushStroke(ctx, patch, 4.6, { closed: true, seed: seed + 90, min: 0.62, max: 1.45 });
    }
    if (id === "cap") {
      // chest star
      const chev = wobble(oval(HX, 470, 70, 40, 22), 1.2, seed + 80, true, 1.4);
      fillPoly(ctx, chev, S.suitLight, 0.42);
      const st = starPts(HX, 462, 30, 5, 0.42);
      fillPoly(ctx, wobble(st, 1.4, seed + 81, true, 1.3), "#efe6d2");
      brushStroke(ctx, wobble(st, 1.4, seed + 81, true, 1.3), 5.8, { closed: true, seed: seed + 82, min: 0.58, max: 1.5 });
      // red-and-white abdomen stripes
      for (const sx of [-32, 0, 32]) {
        fillPoly(ctx, [[HX + sx - 11, 548], [HX + sx + 11, 548], [HX + sx + 12, 668], [HX + sx - 12, 668]], S.accent, 0.96);
      }
    }
    if (id === "thor") {
      // six forged discs
      for (const [dx, dy] of [[-34, 446], [34, 446], [-36, 498], [36, 498], [-34, 550], [34, 550]] as [number, number][]) {
        const dc = wobble(oval(HX + dx, dy, 21, 21, 22), 1.1, seed + 80 + dx + dy, true, 1.4);
        fillPoly(ctx, dc, S.metal);
        cres(ctx, dc, HX + dx, dy, 21, 21, S.metalShade, 0.92, false);
        cres(ctx, dc, HX + dx, dy, 21, 21, S.metalLight, 0.78, true);
        fillPoly(ctx, oval(HX + dx - 3, dy - 4, 5, 4, 10), "#f4f7fc", 0.85);
        brushStroke(ctx, dc, 5.6, { closed: true, seed: seed + 90 + dx + dy, min: 0.6, max: 1.5 });
      }
      brushLine(ctx, [[HX, 424], [HX, 570]], 4.2, { color: S.suitShade, alpha: 0.7, taper: 0.1, seed: seed + 79 });
    }
    if (id === "doom") {
      // tunic placket + dark under-cape
      brushLine(ctx, [[HX + 2, 478], [HX - 2, 566], [HX + 2, 656]], 5.6, { color: INK, alpha: 0.85, seed: seed + 80, amp: 1.0 });
      for (const s of [-1, 1]) {
        fillPoly(ctx, [[HX + s * 76, 486], [HX + s * 92, 470], [HX + s * 104, 650], [HX + s * 80, 660]], S.cape, 0.95);
      }
    }

    // ---------------- shared belts / sashes ----------------
    if (id === "goku") {
      const sash = blob([[HX - 82, 538], [HX, 552], [HX + 82, 538], [HX + 82, 574], [HX, 588], [HX - 82, 574]], 1.1, seed + 50, 5, true);
      fillPoly(ctx, sash, S.accent);
      cres(ctx, sash, HX, 562, 82, 24, S.accentShade, 0.75, false);
      brushStroke(ctx, sash, 5.8, { closed: true, color: INK, seed: seed + 51, min: 0.62, max: 1.45 });
      brushLine(ctx, [[HX - 56, 546], [HX - 10, 558], [HX + 36, 556]], 4.2, { color: S.accentLight, alpha: 0.75, taper: 0.2, seed: seed + 52 });
    } else if (id === "cap") {
      const belt = blob([[HX - 82, 566], [HX, 578], [HX + 82, 566], [HX + 82, 594], [HX, 606], [HX - 82, 594]], 1.1, seed + 50, 5, true);
      fillPoly(ctx, belt, "#7a2a22");
      brushStroke(ctx, belt, 5.6, { closed: true, color: INK, seed: seed + 51, min: 0.62, max: 1.45 });
      const bk = blob([[HX - 20, 572], [HX + 20, 572], [HX + 22, 600], [HX - 22, 600]], 0.9, seed + 52, 4, true);
      fillPoly(ctx, bk, S.metal);
      fillPoly(ctx, starPts(HX, 586, 9, 5, 0.44), S.accent);
      brushStroke(ctx, bk, 5, { closed: true, color: INK, seed: seed + 53, min: 0.65, max: 1.4 });
    } else if (id === "thor") {
      const belt = blob([[HX - 84, 590], [HX, 602], [HX + 84, 590], [HX + 84, 620], [HX, 632], [HX - 84, 620]], 1.1, seed + 50, 5, true);
      fillPoly(ctx, belt, "#3a2a22");
      brushStroke(ctx, belt, 5.6, { closed: true, color: INK, seed: seed + 51, min: 0.62, max: 1.45 });
      const bk = wobble(oval(HX, 610, 24, 22, 20), 1.0, seed + 52, true, 1.3);
      fillPoly(ctx, bk, S.metal);
      cres(ctx, bk, HX, 610, 24, 22, S.metalShade, 0.85, false);
      brushLine(ctx, [[HX - 8, 602], [HX + 8, 602]], 5, { color: INK, taper: 0.12, seed: seed + 53 });
      brushLine(ctx, [[HX, 602], [HX, 620]], 5, { color: INK, taper: 0.12, seed: seed + 54 });
      brushStroke(ctx, bk, 5.2, { closed: true, color: INK, seed: seed + 55, min: 0.65, max: 1.4 });
    } else {
      // Doom: silver war-belt with a round D clasp
      const belt = blob([[HX - 82, 528], [HX, 540], [HX + 82, 528], [HX + 82, 558], [HX, 570], [HX - 82, 558]], 1.1, seed + 50, 5, true);
      fillPoly(ctx, belt, S.metal);
      cres(ctx, belt, HX, 548, 82, 22, S.metalShade, 0.9, false);
      cres(ctx, belt, HX, 548, 82, 22, S.metalLight, 0.7, true);
      brushStroke(ctx, belt, 5.8, { closed: true, color: INK, seed: seed + 51, min: 0.62, max: 1.45 });
      for (const sx of [-52, -28, 28, 52]) fillPoly(ctx, oval(HX + sx, 548 + (sx % 8 ? 2 : -2), 4.5, 4.5, 8), INK);
      const bk = wobble(oval(HX, 548, 23, 23, 22), 1.0, seed + 52, true, 1.3);
      fillPoly(ctx, bk, S.metal);
      cres(ctx, bk, HX, 548, 23, 23, S.metalShade, 0.85, false);
      cres(ctx, bk, HX, 548, 23, 23, S.metalLight, 0.8, true);
      brushLine(ctx, [[HX - 7, 534], [HX - 7, 562], [HX + 2, 562], [HX + 10, 554], [HX + 2, 534], [HX - 7, 534]], 6, { color: INK, taper: 0.08, seed: seed + 53 });
      brushStroke(ctx, bk, 5.4, { closed: true, color: INK, seed: seed + 55, min: 0.65, max: 1.4 });
    }
    // hem shadow
    brushLine(ctx, [[HX - 92, 632], [HX - 40, 644], [HX + 42, 644], [HX + 92, 632]], 5.2, { color: S.suitShade, alpha: 0.7, taper: 0.14, seed: seed + 57 });
  });
  mottle(ctx, HX - 112, 372, 224, 296, 8, seed + 60);
  brushStroke(ctx, torso, 9.4, { closed: true, seed: seed + 61, min: 0.55, max: 1.85, swell: 0.08 });

  // Doom's shoulder mantle sits over the top of the tunic
  if (id === "doom") {
    const mantle = blob([
      [HX - 96, 432], [HX - 88, 398], [HX - 46, 374], [HX, 366], [HX + 46, 374], [HX + 88, 398], [HX + 96, 432],
      [HX + 76, 470], [HX + 40, 446], [HX, 476], [HX - 40, 446], [HX - 76, 470],
    ], 1.3, seed + 62, 5, true);
    fillPoly(ctx, mantle, S.cape);
    cres(ctx, mantle, HX, 420, 100, 60, S.capeShade, 0.9, false);
    cres(ctx, mantle, HX, 420, 100, 60, S.capeLight, 0.62, true);
    within(ctx, mantle, () => {
      brushLine(ctx, [[HX - 56, 392], [HX - 34, 420], [HX - 42, 452]], 5, { color: S.capeShade, alpha: 0.7, taper: 0.22, seed: seed + 63 });
      brushLine(ctx, [[HX + 58, 390], [HX + 38, 420], [HX + 46, 452]], 5, { color: S.capeShade, alpha: 0.7, taper: 0.22, seed: seed + 64 });
      brushLine(ctx, [[HX - 2, 380], [HX + 2, 424], [HX - 1, 466]], 4.6, { color: S.capeShade, alpha: 0.62, taper: 0.18, seed: seed + 65 });
    });
    brushStroke(ctx, mantle, 8.8, { closed: true, seed: seed + 66, min: 0.56, max: 1.75 });
    // silver cloak clasps
    for (const s of [-1, 1]) {
      const cl = wobble(oval(HX + s * 54, 398, 15, 15, 18), 0.9, seed + 67 + s, true, 1.3);
      fillPoly(ctx, cl, S.metal);
      cres(ctx, cl, HX + s * 54, 398, 15, 15, S.metalShade, 0.85, false);
      fillPoly(ctx, oval(HX + s * 54 - 4, 394, 4, 3.6, 8), S.metalLight, 0.9);
      brushStroke(ctx, cl, 5.2, { closed: true, seed: seed + 69 + s, min: 0.62, max: 1.45 });
    }
  }

  // collar tabs for the human heroes
  if (id !== "doom") {
    const collarCol = id === "goku" ? S.suit : S.suit;
    const collarLight = id === "goku" ? S.suitLight : S.suitLight;
    for (const s of [-1, 1]) {
      const tab = blob([[HX + s * 40, 378], [HX + s * 8, 392], [HX + s * 20, 414], [HX + s * 52, 390]], 0.9, seed + 63 + s, 4, true);
      fillPoly(ctx, tab, collarCol);
      fillPoly(ctx, [[HX + s * 34, 384], [HX + s * 14, 394], [HX + s * 22, 406], [HX + s * 44, 390]], collarLight, 0.7);
      brushStroke(ctx, tab, 5.2, { closed: true, color: INK, seed: seed + 65 + s, min: 0.62, max: 1.45 });
    }
  }

  // ---------------- Thor's back hair falls over the shoulders ----------------
  if (id === "thor") {
    const hairBack = blob([
      [-rx * 1.16, -26], [-rx * 1.34, 44], [-rx * 1.46, 104], [-rx * 1.16, 132], [-rx * 0.9, 104],
      [0, 118], [rx * 0.9, 104], [rx * 1.16, 132], [rx * 1.46, 104], [rx * 1.34, 44], [rx * 1.16, -26],
      [rx * 0.78, -ry * 1.0], [0, -ry * 1.12], [-rx * 0.78, -ry * 1.0],
    ], 1.6, seed + 300, 6, true);
    ctx.save();
    ctx.translate(HX + p.hdx, 256 + p.hdy);
    ctx.rotate(p.hrot);
    fillPoly(ctx, hairBack, S.hair);
    cres(ctx, hairBack, 0, 20, rx * 1.4, 130, S.hairShade, 0.92, false);
    cres(ctx, hairBack, 0, 20, rx * 1.4, 130, S.hairLight, 0.62, true);
    within(ctx, hairBack, () => {
      brushLine(ctx, [[-rx * 1.18, 20], [-rx * 1.26, 70], [-rx * 1.08, 112]], 5.4, { color: S.hairShade, alpha: 0.8, taper: 0.24, seed: seed + 301 });
      brushLine(ctx, [[rx * 1.18, 20], [rx * 1.26, 70], [rx * 1.08, 112]], 5.4, { color: S.hairShade, alpha: 0.8, taper: 0.24, seed: seed + 302 });
      brushLine(ctx, [[-rx * 1.2, 40], [-rx * 1.3, 84]], 4.4, { color: S.hairLight, alpha: 0.72, taper: 0.28, seed: seed + 303 });
    });
    brushStroke(ctx, hairBack, 8.2, { closed: true, seed: seed + 304, min: 0.56, max: 1.7 });
    ctx.restore();
  }

  // ---------------- arms ----------------
  const shL: Pt = [HX - 78, 400], shR: Pt = [HX + 78, 400];
  const handL: Pt = [shL[0] + p.armL[0], shL[1] + p.armL[1]];
  const handR: Pt = [shR[0] + p.armR[0], shR[1] + p.armR[1]];
  const handCol = id === "doom" ? S.metal : id === "cap" ? S.accent : S.skin;
  const handShade = id === "doom" ? S.metalShade : id === "cap" ? S.accentShade : S.skinShade;

  const arm = (side: -1 | 1, target: Pt, layer: number) => {
    const sx = side < 0 ? shL[0] : shR[0], sy = shL[1];
    const [hx, hy] = target;
    const eo = p.elbow;
    const mx = (sx + hx) / 2 + side * eo, my = (sy + hy) / 2 + Math.min(36, Math.abs(hy - sy) * 0.16 + 12);
    const pts = wobble(curve([[sx, sy], [mx, my], [hx, hy]], false, 7), 1.3, seed + side * 7 + 80 + layer, false, 1.3);
    brushStroke(ctx, pts, 18.5, { color: INK, min: 0.86, max: 1.24, dir: [0.5, 0.2], taper: 0.035, seed: seed + side + 81 + layer });
    brushStroke(ctx, pts, 14, { color: S.suit, min: 0.9, max: 1.1, dir: [0.5, 0.2], taper: 0.04, seed: seed + side + 82 + layer });
    brushStroke(ctx, pts.map(([x, y]) => [x, y + 2.4] as Pt), 4.6, { color: S.suitShade, alpha: 0.8, min: 0.8, max: 1.1, dir: [0.5, 0.2], taper: 0.08, seed: seed + side + 83 + layer });
    const n = pts.length;
    if (id === "goku") {
      // short sleeve: bare forearm + blue wristband
      const fore = pts.slice(Math.floor(n * 0.5));
      brushStroke(ctx, fore, 17.5, { color: INK, min: 0.86, max: 1.22, dir: [0.5, 0.2], taper: 0.03, seed: seed + side + 84 + layer });
      brushStroke(ctx, fore, 13.2, { color: S.skin, min: 0.9, max: 1.1, dir: [0.5, 0.2], taper: 0.04, seed: seed + side + 85 + layer });
      brushStroke(ctx, fore.map(([x, y]) => [x + side * 1.6, y + 1.6] as Pt), 4.4, { color: S.skinShade, alpha: 0.82, min: 0.85, max: 1.08, dir: [0.5, 0.2], taper: 0.08, seed: seed + side + 86 + layer });
      const band = pts.slice(Math.floor(n * 0.8), Math.floor(n * 0.93));
      brushStroke(ctx, band, 18, { color: INK, min: 0.86, max: 1.2, dir: [0.5, 0.2], taper: 0.08, seed: seed + side + 87 + layer });
      brushStroke(ctx, band, 13.6, { color: S.accent, min: 0.9, max: 1.1, dir: [0.5, 0.2], taper: 0.1, seed: seed + side + 88 + layer });
    } else if (id === "doom") {
      // metal gauntlet on the forearm
      const g = pts.slice(Math.floor(n * 0.68));
      brushStroke(ctx, g, 18.5, { color: INK, min: 0.86, max: 1.2, dir: [0.5, 0.2], taper: 0.04, seed: seed + side + 84 + layer });
      brushStroke(ctx, g, 14, { color: S.metal, min: 0.9, max: 1.1, dir: [0.5, 0.2], taper: 0.05, seed: seed + side + 85 + layer });
      brushStroke(ctx, g.map(([x, y]) => [x + 1.6, y + 2] as Pt), 4.4, { color: S.metalShade, alpha: 0.85, min: 0.85, max: 1.08, dir: [0.5, 0.2], taper: 0.08, seed: seed + side + 86 + layer });
    } else if (id === "cap") {
      // red gauntlet cuff
      const g = pts.slice(Math.floor(n * 0.74));
      brushStroke(ctx, g, 18.5, { color: INK, min: 0.86, max: 1.2, dir: [0.5, 0.2], taper: 0.04, seed: seed + side + 84 + layer });
      brushStroke(ctx, g, 14, { color: S.accent, min: 0.9, max: 1.1, dir: [0.5, 0.2], taper: 0.05, seed: seed + side + 85 + layer });
    } else if (id === "thor") {
      // leather bracer band
      const g = pts.slice(Math.floor(n * 0.72), Math.floor(n * 0.9));
      brushStroke(ctx, g, 17, { color: INK, min: 0.86, max: 1.16, dir: [0.5, 0.2], taper: 0.08, seed: seed + side + 84 + layer });
      brushStroke(ctx, g, 12.4, { color: S.boot, min: 0.9, max: 1.1, dir: [0.5, 0.2], taper: 0.1, seed: seed + side + 85 + layer });
    }
    // mitten hand
    const hp = wobble(oval(hx, hy, 18, 19, 20), 1.1, seed + side + 90 + layer, true, 1.3);
    fillPoly(ctx, hp, handCol);
    cres(ctx, hp, hx, hy, 18, 19, handShade, 0.85, false);
    if (id === "doom") fillPoly(ctx, wobble(oval(hx - 5, hy - 5, 8, 6, 10, -0.3), 0.8, seed + side + 91 + layer, true, 1.2), S.metalLight, 0.85);
    brushStroke(ctx, hp, 6.2, { closed: true, seed: seed + side + 92 + layer, min: 0.6, max: 1.5 });
    return [hx, hy] as Pt;
  };
  arm(-1, handL, 0);
  arm(1, handR, 1);
  // pointing finger for monologue poses without a held prop
  if (p.prop === "point") {
    const a = Math.atan2(handR[1] - shR[1], handR[0] - shR[0]);
    const tx = handR[0] + Math.cos(a) * 38, ty = handR[1] + Math.sin(a) * 38;
    brushLine(ctx, [[handR[0] + Math.cos(a) * 8, handR[1] + Math.sin(a) * 8], [tx, ty + 4]], 12, { color: S.skin, min: 0.7, max: 1.1, taper: 0.14, seed: seed + 95 });
  }

  // ---------------- held / conjured props ----------------
  if (p.prop === "orb") {
    const charging = frame === "chargeA" || frame === "chargeB";
    const ox = charging ? (handL[0] + handR[0]) / 2 : handL[0] + 2;
    const oy = charging ? Math.min(handL[1], handR[1]) - 30 : handL[1] - 42;
    drawOrb(ctx, ox, oy, frame === "chargeB" ? 44 : 36, seed + 400);
  }
  if (p.prop === "shield") {
    if (frame === "punch") drawShield(ctx, handR[0] - 22, handR[1] - 6, 66, seed + 420, 0.12);
    else if (frame === "chargeB") drawShield(ctx, handR[0] + 2, handR[1] - 10, 66, seed + 420, 0.2);
    else drawShield(ctx, handL[0] - 14, handL[1] - 4, 78, seed + 420, -0.08);
  }
  if (p.prop === "hammer") {
    // Thor's hammer hangs from the right hand, rotated to stay inside the card
    const dxh = handR[0] - shR[0], dyh = handR[1] - shR[1];
    let rot = Math.atan2(dyh, dxh);
    if (dyh > 90) rot = rot - 0.32;
    rot = pickHammerRot(handR[0], handR[1], rot, 0.9);
    drawHammer(ctx, handR[0], handR[1], rot, seed + 440, 0.9, p.sparks);
  }
  if (p.prop === "snacks") {
    drawSnacks(ctx, handL[0] + 18, handL[1] - 34, seed + 460, -0.1, 1.0);
  }

  // ---------------- head ----------------
  ctx.save();
  ctx.translate(HX + p.hdx, 258 + p.hdy);
  ctx.rotate(p.hrot);

  if (id === "doom") {
    // deep green hood
    const hood = blob([
      [-rx * 1.16, 14], [-rx * 1.24, -52], [-rx * 0.9, -ry * 1.0], [-rx * 0.4, -ry * 1.2], [rx * 0.08, -ry * 1.3],
      [rx * 0.62, -ry * 1.14], [rx * 1.04, -ry * 0.86], [rx * 1.24, -40], [rx * 1.18, 18], [rx * 1.0, 68],
      [rx * 0.6, 98], [0, 106], [-rx * 0.6, 98], [-rx * 1.0, 68],
    ], 1.6, seed + 130, 6, true);
    fillPoly(ctx, hood, S.cape);
    cres(ctx, hood, 0, 0, rx * 1.2, ry * 1.16, S.capeShade, 0.94, false);
    cres(ctx, hood, 0, 0, rx * 1.2, ry * 1.16, S.capeLight, 0.66, true);
    within(ctx, hood, () => {
      brushLine(ctx, [[-rx * 1.04, -30], [-rx * 1.12, 20], [-rx * 0.96, 62]], 6.4, { color: S.capeShade, alpha: 0.8, taper: 0.24, seed: seed + 131 });
      brushLine(ctx, [[rx * 1.04, -30], [rx * 1.12, 20], [rx * 0.96, 62]], 6.4, { color: S.capeShade, alpha: 0.8, taper: 0.24, seed: seed + 132 });
      brushLine(ctx, [[-rx * 0.86, -58], [-rx * 0.94, -14], [-rx * 0.88, 30]], 5, { color: S.capeLight, alpha: 0.7, taper: 0.28, seed: seed + 133 });
      // pointed cowl peak flopping to the left
      const peak = blob([[-rx * 0.5, -ry * 0.86], [-rx * 1.12, -ry * 1.36, 1], [-rx * 0.86, -ry * 0.78], [-rx * 0.36, -ry * 1.06]], 1.2, seed + 134, 4, true);
      fillPoly(ctx, peak, S.cape);
      cres(ctx, peak, 0, 0, rx, ry, S.capeShade, 0.5, false);
      brushStroke(ctx, peak, 7, { closed: true, seed: seed + 135, min: 0.58, max: 1.6 });
    });
    brushStroke(ctx, hood, 9, { closed: true, seed: seed + 136, min: 0.56, max: 1.8 });

    // iron mask
    const mask = blob([
      [-rx * 0.82, -6, 1], [-rx * 0.78, -54], [-rx * 0.42, -ry * 0.9], [0, -ry * 0.96], [rx * 0.42, -ry * 0.9],
      [rx * 0.78, -54], [rx * 0.82, -6, 1], [rx * 0.74, 42], [rx * 0.44, ry * 0.84], [0, ry * 0.93],
      [-rx * 0.44, ry * 0.84], [-rx * 0.74, 42],
    ], 1.4, seed + 140, 6, true);
    fillPoly(ctx, mask, S.metal);
    cres(ctx, mask, 0, 4, rx * 0.84, ry * 0.94, S.metalShade, 0.95, false);
    cres(ctx, mask, 0, 8, rx * 0.76, ry * 0.86, shade(S.metalShade, -0.25), 0.5, false);
    cres(ctx, mask, 0, 0, rx * 0.84, ry * 0.94, S.metalLight, 0.78, true);
    within(ctx, mask, () => {
      // forged cheek planes
      brushLine(ctx, [[-rx * 0.62, 10], [-rx * 0.48, 46], [-rx * 0.3, 70]], 5, { color: INK, alpha: 0.62, taper: 0.2, seed: seed + 141 });
      brushLine(ctx, [[rx * 0.62, 10], [rx * 0.48, 46], [rx * 0.3, 70]], 5, { color: INK, alpha: 0.62, taper: 0.2, seed: seed + 142 });
      brushLine(ctx, [[-rx * 0.5, 12], [-rx * 0.38, 42]], 4, { color: S.metalLight, alpha: 0.72, taper: 0.3, seed: seed + 143 });
      // forehead rivets
      for (const [vx, vy] of [[-24, -60], [0, -66], [24, -60]]) {
        fillPoly(ctx, oval(vx, vy, 4.6, 4.6, 10), INK);
        fillPoly(ctx, oval(vx - 1.4, vy - 1.4, 1.8, 1.8, 8), S.metalLight);
      }
      // deep angular eye slits + glowing optic bars (menacing iron-mask eyes, not skull sockets)
      const ex0 = 32, ey0 = 2;
      const openK = clamp(p.eye, 0.08, 1.25);
      const wide = p.eye > 1.05;
      for (const s of [-1, 1]) {
        const ex = s * ex0, ey = ey0;
        if (p.eye <= 0.2) {
          // narrowed to a thin dark slit with an ember of green light
          brushLine(ctx, [[ex - s * 20, ey + 3], [ex, ey - 2], [ex + s * 21, ey - 6]], 8.4, { color: "#120f18", seed: seed + 150 + s, amp: 0.6 });
          brushLine(ctx, [[ex - s * 13, ey + 1], [ex + s * 12, ey - 3]], 3.2, { color: "#c8ff9e", alpha: 0.85, taper: 0.24, seed: seed + 152 + s });
        } else {
          const hh = (3.6 + 7.4 * clamp(openK, 0.2, 1.15)) * (wide ? 1.42 : 1);
          const halfW = wide ? 23.5 : 20.5;
          const iX = ex - s * halfW * 0.94, oX = ex + s * halfW;
          const iY = ey + 3.0, oY = ey - 6.5;
          const slit = blob([[iX, iY, 1], [oX, oY, 1], [oX + s * 1.5, oY + hh * 1.18, 1], [iX - s * 0.5, iY + hh * 0.82, 1]], 0.9, seed + 154 + s, 4, true);
          fillPoly(ctx, slit, "#120f18");
          within(ctx, slit, () => {
            // dark socket walls top/bottom
            fillPoly(ctx, [[iX - s * 4, iY - 3], [oX + s * 4, oY - 4], [oX + s * 4, oY + 2.6], [iX - s * 4, iY + 3.4]], shade(S.metalShade, -0.42), 0.9);
            const gx = ex + p.look[0] * 7.5 + s * 1.2, gy = ey + 1.2 + hh * 0.32 + p.look[1] * 5.0;
            const grx = wide ? 11.5 : 9.2, gry = 1.5 + 3.1 * clamp(openK, 0.2, 1.15) * (wide ? 1.34 : 1);
            fillPoly(ctx, oval(gx, gy, grx * 1.55, gry * 1.75, 14), "#4f9445", 0.5);
            fillPoly(ctx, oval(gx, gy, grx, gry, 14), "#d2ffa6", 0.96);
            fillPoly(ctx, oval(gx - 1.2, gy - gry * 0.2, grx * 0.44, Math.max(1.0, gry * 0.45), 12), "#f8ffe6", 0.95);
          });
          brushStroke(ctx, slit, 5.2, { closed: true, seed: seed + 156 + s, min: 0.62, max: 1.5 });
          // lower lid plate catching the light
          brushLine(ctx, [[iX - s * 3, iY + hh * 0.86 + 5], [ex + s * 2, ey + hh * 0.72 + 6], [oX + s * 1, oY + hh * 1.2 + 5]], 3.4, { color: S.metalLight, alpha: 0.72, taper: 0.24, seed: seed + 158 + s });
        }
        // heavy slanted iron brow plate
        const br = p.brow;
        const up = Math.max(0, -br), dn = Math.max(0, br);
        const outer: Pt = [ex + s * 31, ey - 31 - up * 20 + dn * 11];
        const inner: Pt = [ex - s * 25, ey - 26 - up * 22 + dn * 22];
        const mid: Pt = [ex + s * 3, ey - 40 - up * 26 + dn * 7];
        brushLine(ctx, [outer, mid, inner], 13.5, { color: INK, min: 0.62, max: 1.5, taper: 0.18, dir: [s * 0.3, 0.2], seed: seed + 160 + s, amp: 0.9 });
        brushLine(ctx, [outer.map((v, i) => v + (i ? 4 : 0)) as Pt, mid.map((v, i) => v + (i ? 4.5 : 0)) as Pt, inner], 4.2, { color: S.metalLight, alpha: 0.85, min: 0.6, max: 1.3, taper: 0.24, seed: seed + 162 + s });
      }
      // nose ridge plate
      brushLine(ctx, [[0, -32], [5, 4], [1, 36]], 7.0, { color: INK, taper: 0.1, seed: seed + 166, amp: 0.6 });
      brushLine(ctx, [[-4, -26], [-2, 6], [-3, 30]], 3.4, { color: S.metalLight, alpha: 0.85, taper: 0.22, seed: seed + 167 });
      // rivets on cheekbones
      for (const [vx, vy] of [[-60, 28], [60, 28]]) {
        fillPoly(ctx, oval(vx, vy, 4.2, 4.2, 10), INK);
        fillPoly(ctx, oval(vx - 1.2, vy - 1.2, 1.7, 1.7, 8), S.metalLight);
      }
      // wide mouth grille with vertical iron bars
      const op = p.mouth === 1, gr = p.mouth === 3;
      let gctl: Ctl[];
      if (gr) gctl = [[-31, 47], [0, 43], [31, 47], [26, 68], [0, 74], [-26, 68]];
      else if (op) gctl = [[-26, 46], [26, 46], [30, 86], [0, 92], [-30, 86]];
      else gctl = [[-26, 48], [26, 48], [27, 70], [0, 75], [-27, 70]];
      const grille = blob(gctl, 0.9, seed + 170, 4, true);
      fillPoly(ctx, grille, "#17141e");
      within(ctx, grille, () => {
        for (let i = -3; i <= 3; i++) {
          const bx = i * 8.0;
          fillPoly(ctx, [[bx - 2.5, 34], [bx + 2.5, 34], [bx + 2.5, 96], [bx - 2.5, 96]], S.metalShade, 0.96);
          fillPoly(ctx, [[bx - 2.5, 34], [bx - 0.5, 34], [bx - 0.5, 96], [bx - 2.5, 96]], S.metalLight, 0.6);
        }
        if (op) fillPoly(ctx, oval(0, 84, 13, 6, 12), "#3d6a30", 0.7);
      });
      brushStroke(ctx, grille, 6.4, { closed: true, seed: seed + 171, min: 0.6, max: 1.55 });
    });
    mottle(ctx, -rx, -ry, rx * 2, ry * 2 + 22, 8, seed + 176);
    brushStroke(ctx, mask, 8.6, { closed: true, seed: seed + 177, min: 0.55, max: 1.8, swell: 0.07 });

    // hood drape under the chin (covers the mask's lower rim)
    const drape = blob([
      [-rx * 0.96, 56], [-rx * 0.88, 102], [-rx * 0.42, 126], [0, 132], [rx * 0.42, 126], [rx * 0.88, 102],
      [rx * 0.96, 56], [rx * 0.62, 84], [0, 96], [-rx * 0.62, 84],
    ], 1.3, seed + 180, 5, true);
    fillPoly(ctx, drape, S.cape);
    cres(ctx, drape, 0, 100, rx * 0.9, 44, S.capeShade, 0.9, false);
    cres(ctx, drape, 0, 100, rx * 0.9, 44, S.capeLight, 0.6, true);
    brushStroke(ctx, drape, 8, { closed: true, seed: seed + 181, min: 0.58, max: 1.65 });
  } else {
    // ---- human head base (Goku / Cap / Thor) ----
    if (id === "goku") {
      // spiky Saiyan hair silhouette behind the head
      const hp: Ctl[] = [
        [-1.0, 0.12], [-1.62, -0.5, 1], [-1.1, -0.74], [-1.52, -1.36, 1], [-0.86, -1.04], [-0.94, -1.76, 1],
        [-0.34, -1.16], [-0.1, -1.88, 1], [0.22, -1.14], [0.68, -1.72, 1], [0.62, -1.02], [1.28, -1.34, 1],
        [0.98, -0.72], [1.58, -0.6, 1], [1.0, -0.12], [1.08, 0.36], [0.6, 0.2], [-0.6, 0.2], [-1.08, 0.42],
      ].map(([x, y, c]) => [x * rx, y * ry, c] as Ctl);
      const hair = blob(hp, 1.8, seed + 200, 6, true);
      fillPoly(ctx, hair, S.hair);
      cres(ctx, hair, 0, -30, rx * 1.4, ry * 1.1, S.hairShade, 0.9, false);
      within(ctx, hair, () => {
        brushLine(ctx, [[-rx * 0.9, -ry * 0.7], [-rx * 1.2, -ry * 1.1]], 10, { color: S.hairLight, alpha: 0.85, taper: 0.3, seed: seed + 201 });
        brushLine(ctx, [[-rx * 0.4, -ry * 1.0], [-rx * 0.66, -ry * 1.46]], 9, { color: S.hairLight, alpha: 0.8, taper: 0.3, seed: seed + 202 });
        brushLine(ctx, [[rx * 0.0, -ry * 1.1], [rx * 0.02, -ry * 1.62]], 9, { color: S.hairLight, alpha: 0.8, taper: 0.3, seed: seed + 203 });
        brushLine(ctx, [[rx * 0.5, -ry * 1.0], [rx * 0.78, -ry * 1.42]], 9, { color: S.hairLight, alpha: 0.8, taper: 0.3, seed: seed + 204 });
        brushLine(ctx, [[rx * 0.8, -ry * 0.66], [rx * 1.18, -ry * 0.98]], 9, { color: S.hairLight, alpha: 0.8, taper: 0.3, seed: seed + 205 });
        brushLine(ctx, [[-rx * 0.5, -ry * 0.86], [-rx * 0.44, -ry * 1.06]], 6, { color: INK, alpha: 0.55, taper: 0.3, seed: seed + 206 });
        brushLine(ctx, [[rx * 0.3, -ry * 0.86], [rx * 0.36, -ry * 1.08]], 6, { color: INK, alpha: 0.55, taper: 0.3, seed: seed + 207 });
      });
      brushStroke(ctx, hair, 8.6, { closed: true, seed: seed + 208, min: 0.56, max: 1.75 });
    } else {
      // ears for Goku + Thor; Cap's cowl hides them
      for (const s of [-1, 1]) {
        const er = id === "thor" ? 15 : 17 * S.earK, ey = 10;
        const ep = wobble(oval(s * (rx - 2), ey, er, er * 1.45, 18), 1.0, seed + 120 + s, true, 1.3);
        fillPoly(ctx, ep, S.skin);
        fillPoly(ctx, oval(s * (rx + 1), ey + 2, er * 0.45, er * 0.8, 12), S.skinShade, 0.8);
        brushStroke(ctx, ep, 6, { closed: true, seed: seed + 122 + s, min: 0.6, max: 1.5 });
      }
    }

    const hc: Ctl[] = [
      [-rx * 0.98, 6], [-rx * 0.9, -50], [-rx * 0.52, -ry * 0.94], [0, -ry], [rx * 0.52, -ry * 0.94],
      [rx * 0.9, -50], [rx * 0.98, 8], [rx * 0.78, 62], [rx * 0.34, ry * 0.95],
      [0, ry], [-rx * 0.36, ry * 0.95], [-rx * 0.8, 60],
    ];
    const head = blob(hc, 1.5, seed + 130, 6, true);
    fillPoly(ctx, head, S.skin);
    cres(ctx, head, 0, 0, rx, ry, S.skinShade, 0.94, false);
    cres(ctx, head, 0, 14, rx * 0.86, ry * 0.86, shade(S.skinShade, -0.22), 0.6, false);
    cres(ctx, head, 0, 0, rx, ry, S.skinLight, 0.74, true);
    within(ctx, head, () => {
      fillPoly(ctx, wobble(oval(-rx * 0.42, 6, rx * 0.34, ry * 0.28, 14, -0.24), 2, seed + 132, true, 1.3), S.skinLight, 0.56);
      fillPoly(ctx, wobble(oval(-rx * 0.18, -ry * 0.56, rx * 0.62, ry * 0.14, 14, -0.06), 2, seed + 133, true, 1.3), shade(S.skinShade, -0.16), 0.42);
      brushLine(ctx, [[-rx * 0.52, ry * 0.62], [-rx * 0.18, ry * 0.86], [rx * 0.22, ry * 0.84]], 7.5, { color: shade(S.skinLight, 0.1), alpha: 0.5, taper: 0.3, seed: seed + 134 });
      brushLine(ctx, [[rx * 0.82, -ry * 0.3], [rx * 0.9, ry * 0.1], [rx * 0.72, ry * 0.56]], 6.0, { color: "#ffd9b0", alpha: 0.5, taper: 0.3, seed: seed + 135 });
    });
    // temple hair
    within(ctx, head, () => {
      if (id === "goku") {
        for (const s of [-1, 1]) fillPoly(ctx, blob([[s * rx * 0.98, -46], [s * rx * 0.6, -56], [s * rx * 0.64, -18], [s * rx * 0.92, -4], [s * rx * 1.0, -22]], 1.2, seed + 131 + s, 4, true), S.hair, 0.96);
      } else if (id === "thor") {
        for (const s of [-1, 1]) fillPoly(ctx, blob([[s * rx * 0.98, -46], [s * rx * 0.62, -58], [s * rx * 0.66, -16], [s * rx * 0.92, -2], [s * rx * 1.0, -22]], 1.2, seed + 131 + s, 4, true), S.hair, 0.96);
      }
    });

    // Cap's cowl covers top + sides of the head, leaving the face window open
    if (id === "cap") {
      const strap = wobble(curve([[-rx * 0.84, 70], [-rx * 0.4, ry * 0.96], [0, ry * 1.02], [rx * 0.4, ry * 0.96], [rx * 0.84, 70]], false, 6), 1.0, seed + 140, false, 1.2);
      brushStroke(ctx, strap, 21, { color: INK, min: 0.85, max: 1.15, taper: 0.05, seed: seed + 141 });
      brushStroke(ctx, strap, 14, { color: S.suit, min: 0.9, max: 1.1, taper: 0.06, seed: seed + 142 });
      const cowlCtl: Ctl[] = [
        [-rx * 0.86, 86], [-rx * 1.06, 34], [-rx * 1.12, -36], [-rx * 0.86, -ry * 0.92], [-rx * 0.36, -ry * 1.14],
        [0, -ry * 1.17], [rx * 0.36, -ry * 1.14], [rx * 0.86, -ry * 0.92], [rx * 1.12, -36], [rx * 1.06, 34], [rx * 0.86, 86, 1],
        [rx * 0.68, 40], [rx * 0.66, -8], [rx * 0.42, -38], [0, -45, 1], [-rx * 0.42, -38], [-rx * 0.66, -8], [-rx * 0.68, 40],
      ];
      const cowl = blob(cowlCtl, 1.4, seed + 144, 6, true);
      fillPoly(ctx, cowl, S.suit);
      cres(ctx, cowl, 0, -30, rx * 1.1, ry * 1.0, S.suitShade, 0.95, false);
      cres(ctx, cowl, 0, -30, rx * 1.1, ry * 1.0, S.suitLight, 0.68, true);
      within(ctx, cowl, () => {
        brushLine(ctx, [[-rx * 0.92, -30], [-rx * 1.0, 8], [-rx * 0.92, 44]], 5.4, { color: S.suitShade, alpha: 0.8, taper: 0.24, seed: seed + 145 });
        brushLine(ctx, [[rx * 0.92, -30], [rx * 1.0, 8], [rx * 0.92, 44]], 5.4, { color: S.suitShade, alpha: 0.8, taper: 0.24, seed: seed + 146 });
        brushLine(ctx, [[-rx * 0.7, -66], [-rx * 0.3, -92], [rx * 0.2, -98]], 5.0, { color: S.suitLight, alpha: 0.7, taper: 0.3, seed: seed + 147 });
        // forehead A
        const ay = -ry * 0.62;
        const stroke = (pts: Pt[], w: number, seed2: number) => brushLine(ctx, pts, w, { color: "#efe6d2", min: 0.9, max: 1.1, dir: [0, -1], taper: 0.05, seed: seed2, amp: 0.5 });
        const Apts: [Pt[], Pt[], Pt[]] = [[[-15, ay + 24], [0, ay - 22]], [[0, ay - 22], [15, ay + 24]], [[-9, ay + 4], [9, ay + 4]]];
        for (let i = 0; i < 3; i++) {
          brushLine(ctx, Apts[i], 12.5, { color: INK, min: 0.85, max: 1.15, taper: 0.05, seed: seed + 150 + i, amp: 0.4 });
        }
        for (let i = 0; i < 3; i++) stroke(Apts[i], 7.4, seed + 154 + i);
      });
      // cowl wings (white feathers at the temples)
      for (const s of [-1, 1]) {
        const pts: Ctl[] = [
          [s * rx * 0.84, -ry * 0.52], [s * rx * 1.42, -ry * 0.84, 1], [s * rx * 1.16, -ry * 0.44, 1],
          [s * rx * 1.44, -ry * 0.42, 1], [s * rx * 1.12, -ry * 0.22, 1], [s * rx * 1.3, -ry * 0.1, 1], [s * rx * 0.88, -ry * 0.08],
        ];
        const wing = blob(pts, 1.0, seed + 160 + s, 4, true);
        fillPoly(ctx, wing, "#efe6d2");
        fillPoly(ctx, [[s * rx * 0.9, -ry * 0.22], [s * rx * 1.3, -ry * 0.16], [s * rx * 0.9, -ry * 0.1]], "#c9bfa8", 0.7);
        brushStroke(ctx, wing, 5.4, { closed: true, seed: seed + 162 + s, min: 0.6, max: 1.5 });
      }
      mottle(ctx, -rx * 1.14, -ry * 1.2, rx * 2.28, ry * 2.3, 8, seed + 165);
      brushStroke(ctx, cowl, 9.0, { closed: true, seed: seed + 166, min: 0.55, max: 1.8 });
    }

    // ---------------- eyes ----------------
    const ex0 = 32, ey0 = 4;
    const stare = p.eye <= 0.2;
    const wide = p.eye > 1.04;
    const browCol = id === "goku" ? S.hair : id === "thor" ? "#8e6a2e" : "#4e3620";
    for (const s of [-1, 1]) {
      const ex = s * ex0 + (s < 0 ? -1.8 : 1.8), ey = ey0;
      const openK = clamp(p.eye, 0.1, 1.2);
      if (stare) {
        brushLine(ctx, [[ex - 22, ey + 2], [ex, ey + 10], [ex + 22, ey + 2]], 6.6, { color: INK, seed: seed + 140 + s, amp: 0.8 });
      } else {
        const erx = wide ? 23 : 20.5, ery = (wide ? 25 : 22.5) * clamp(openK, 0.36, 1.12);
        const wt = wobble(oval(ex, ey, erx, ery, 24), 0.9, seed + 142 + s, true, 1.4);
        fillPoly(ctx, wt, "#fffaf0");
        const pr = wide ? 8.4 : 10.2;
        const px = ex + p.look[0] * 9 + (s < 0 ? 1 : -1) * 1.4, py = ey + p.look[1] * 8;
        within(ctx, wt, () => {
          fillPoly(ctx, oval(px, py, pr, pr * 1.08, 16), "#1a1319");
          fillPoly(ctx, oval(px - pr * 0.32, py - pr * 0.36, pr * 0.3, pr * 0.32, 8), "#fffbf2", 0.95);
          const lid = clamp(1 - openK, 0, 0.75);
          if (lid > 0.03) {
            const ly = ey - ery + 2 * ery * clamp(lid, 0, 0.9);
            ctx.globalAlpha *= 0.94; ctx.fillStyle = S.skin; ctx.fillRect(ex - erx - 4, ey - ery - 6, erx * 2 + 8, ly - (ey - ery - 6));
            ctx.globalAlpha *= 0.34; ctx.fillStyle = S.skinShade; ctx.fillRect(ex - erx - 4, ly - 7, erx * 2 + 8, 7);
          }
        });
        brushStroke(ctx, wt, 5.8, { closed: true, seed: seed + 143 + s, min: 0.62, max: 1.6, swell: 0.05 });
        if (openK < 0.92) {
          const ly = ey - ery + 2 * ery * clamp(1 - openK, 0, 0.9);
          brushLine(ctx, [[ex - erx - 3, ly + (s < 0 ? 2 : -2)], [ex, ly - 3], [ex + erx + 3, ly + (s < 0 ? -2 : 2)]], 7.2, { color: INK, seed: seed + 146 + s, amp: 0.7 });
        }
      }
      // eyebrows: heavy feather strokes
      const br = p.brow;
      const up = Math.max(0, -br), dn = Math.max(0, br);
      const outer: Pt = [ex + s * 27, ey - 31 - up * 22 + dn * 11];
      const inner: Pt = [ex - s * 23, ey - 29 - up * 24 + dn * 24];
      const mid: Pt = [ex + s * 2, ey - 41 - up * 28 + dn * 9];
      brushLine(ctx, [outer, mid, inner], S.browW + 1.5, { color: browCol, min: 0.62, max: 1.55, dir: [s * 0.3, 0.2], taper: 0.26, seed: seed + 150 + s, amp: 0.9 });
    }

    // nose
    brushLine(ctx, [[4, -4], [14, 20], [11, 31], [-2, 33], [-8, 28]], 6.0, { color: INK, seed: seed + 160, amp: 0.8, taper: 0.14 });
    fillPoly(ctx, wobble(oval(7, 21, 8, 11, 12), 0.8, seed + 161, true, 1.2), S.skinLight, 0.7);

    // ---------------- Thor's beard + moustache ----------------
    if (id === "thor") {
      const beard = blob([
        [-rx * 0.88, 34], [-rx * 0.98, 78], [-rx * 0.74, 118], [-rx * 0.36, ry * 1.18, 1], [0, ry * 1.3],
        [rx * 0.36, ry * 1.18, 1], [rx * 0.74, 118], [rx * 0.98, 78], [rx * 0.88, 34],
        [rx * 0.62, 54], [rx * 0.3, 46], [0, 56], [-rx * 0.3, 46], [-rx * 0.62, 54],
      ], 1.4, seed + 170, 5, true);
      fillPoly(ctx, beard, S.hair);
      cres(ctx, beard, 0, 80, rx * 0.95, 78, S.hairShade, 0.92, false);
      cres(ctx, beard, 0, 80, rx * 0.95, 78, S.hairLight, 0.62, true);
      within(ctx, beard, () => {
        brushLine(ctx, [[-rx * 0.54, 86], [-rx * 0.4, 118], [-rx * 0.2, 124]], 5.4, { color: S.hairShade, alpha: 0.8, taper: 0.24, seed: seed + 171 });
        brushLine(ctx, [[rx * 0.56, 84], [rx * 0.44, 118], [rx * 0.2, 126]], 5.4, { color: S.hairShade, alpha: 0.8, taper: 0.24, seed: seed + 172 });
        brushLine(ctx, [[0, 88], [4, 114], [0, 128]], 5.0, { color: S.hairShade, alpha: 0.7, taper: 0.26, seed: seed + 173 });
        brushLine(ctx, [[-rx * 0.5, 96], [-rx * 0.32, 118]], 4.2, { color: S.hairLight, alpha: 0.78, taper: 0.3, seed: seed + 174 });
      });
      brushStroke(ctx, beard, 7.6, { closed: true, seed: seed + 175, min: 0.58, max: 1.65 });
    }

    // ---------------- mouth ----------------
    const wy = 62;
    if (p.mouth === 1) {
      const mo = blob([[-20, wy - 4], [0, wy - 10], [20, wy - 4], [17, wy + 24], [0, wy + 32], [-17, wy + 24]], 1.0, seed + 180, 5, true);
      fillPoly(ctx, mo, "#3a1f1c");
      within(ctx, mo, () => fillPoly(ctx, oval(2, wy + 24, 13, 8, 12), "#b0524a", 0.9));
      brushStroke(ctx, mo, 6, { closed: true, seed: seed + 181, min: 0.62, max: 1.55 });
    } else if (p.mouth === 3) {
      const mo = blob([[-25, wy - 6], [0, wy - 2], [25, wy - 6], [16, wy + 18], [0, wy + 24], [-16, wy + 18]], 1.0, seed + 182, 5, true);
      fillPoly(ctx, mo, "#3a1f1c");
      within(ctx, mo, () => fillPoly(ctx, oval(0, wy + 16, 12, 5, 10), "#b0524a", 0.85));
      brushStroke(ctx, mo, 6, { closed: true, seed: seed + 183, min: 0.62, max: 1.55 });
    } else if (p.mouth === 2 || id === "thor") {
      brushLine(ctx, [[-19, wy + 8], [-8, wy + 2], [8, wy + 2], [19, wy + 8]], 6.2, { color: INK, seed: seed + 184, amp: 0.7, taper: 0.16 });
    } else {
      brushLine(ctx, [[-16, wy + 3], [0, wy + 6], [16, wy + 3]], 6.2, { color: INK, seed: seed + 185, amp: 0.7, taper: 0.16 });
    }

    // Thor: moustache over the mouth
    if (id === "thor") {
      for (const s of [-1, 1]) {
        const mp = blob([[s * 2, 42], [s * 26, 40], [s * 54, 50], [s * 62, 64], [s * 44, 64], [s * 20, 54], [s * 2, 52]], 1.1, seed + 186 + s, 5, true);
        fillPoly(ctx, mp, S.hairLight);
        fillPoly(ctx, [[s * 14, 52], [s * 48, 58], [s * 54, 64], [s * 26, 58]], S.hairShade, 0.6);
        brushStroke(ctx, mp, 5.8, { closed: true, seed: seed + 188 + s, min: 0.62, max: 1.55 });
      }
    }

    // ---------------- Goku's forehead bangs ----------------
    if (id === "goku") {
      for (const [pts, sd] of [
        [[[-rx * 0.74, -ry * 0.7], [-rx * 0.3, -ry * 1.0], [-rx * 0.26, -ry * 0.34, 1], [-rx * 0.52, -ry * 0.62]], seed + 190],
        [[[-rx * 0.1, -ry * 1.02], [rx * 0.3, -ry * 0.86], [rx * 0.02, -ry * 0.26, 1]], seed + 191],
        [[[rx * 0.3, -ry * 1.0], [rx * 0.78, -ry * 0.66], [rx * 0.52, -ry * 0.56], [rx * 0.34, -ry * 0.34, 1]], seed + 192],
      ] as [Ctl[], number][]) {
        const bang = blob(pts, 1.2, sd, 5, true);
        fillPoly(ctx, bang, S.hair);
        brushStroke(ctx, bang, 5.6, { closed: true, seed: sd + 5, min: 0.58, max: 1.55 });
      }
    }

    // ---------------- Thor's top hair + locks ----------------
    if (id === "thor") {
      const top = blob([
        [-rx * 1.02, -30], [-rx * 0.9, -ry * 0.94], [-rx * 0.36, -ry * 1.14], [0, -ry * 1.17], [rx * 0.36, -ry * 1.14],
        [rx * 0.9, -ry * 0.94], [rx * 1.02, -30], [rx * 0.74, -56], [rx * 0.24, -68], [-rx * 0.24, -68], [-rx * 0.74, -56],
      ], 1.4, seed + 200, 5, true);
      fillPoly(ctx, top, S.hair);
      cres(ctx, top, 0, -80, rx, 70, S.hairShade, 0.9, false);
      cres(ctx, top, 0, -80, rx, 70, S.hairLight, 0.66, true);
      within(ctx, top, () => {
        brushLine(ctx, [[-rx * 0.6, -64], [-rx * 0.5, -90], [-rx * 0.24, -104]], 5.4, { color: S.hairShade, alpha: 0.75, taper: 0.24, seed: seed + 201 });
        brushLine(ctx, [[rx * 0.2, -72], [rx * 0.42, -96], [rx * 0.72, -84]], 5.4, { color: S.hairShade, alpha: 0.75, taper: 0.24, seed: seed + 202 });
        brushLine(ctx, [[-rx * 0.5, -74], [-rx * 0.36, -98]], 4.2, { color: S.hairLight, alpha: 0.8, taper: 0.3, seed: seed + 203 });
      });
      brushStroke(ctx, top, 7.8, { closed: true, seed: seed + 204, min: 0.56, max: 1.7 });
      for (const s of [-1, 1]) {
        const lock = blob([
          [s * rx * 0.96, -48], [s * rx * 1.26, -16], [s * rx * 1.4, 56], [s * rx * 1.3, 104, 1],
          [s * rx * 1.1, 84], [s * rx * 0.96, 30],
        ], 1.2, seed + 210 + s, 5, true);
        fillPoly(ctx, lock, S.hair);
        cres(ctx, lock, s * rx * 1.1, 30, 40, 90, S.hairShade, 0.85, false);
        if (s > 0) cres(ctx, lock, s * rx * 1.1, 30, 40, 90, S.hairLight, 0.6, true);
        brushStroke(ctx, lock, 6.6, { closed: true, seed: seed + 212 + s, min: 0.58, max: 1.6 });
      }
    }

    mottle(ctx, -rx - 12, -ry - 10, rx * 2 + 24, ry * 2 + 36, 8, seed + 220);
    if (!(id === "cap")) brushStroke(ctx, head, 9.4, { closed: true, seed: seed + 222, min: 0.54, max: 1.85, swell: 0.08 });
  }

  // sweat / surprise ticks
  if (p.sweat > 0.5) {
    teardrop(ctx, rx + 44, -ry - 8, 11, 0.5, seed + 230);
    teardrop(ctx, rx + 66, -44, 8, 0.95, seed + 231);
    teardrop(ctx, -rx - 26, -ry + 22, 8, -0.4, seed + 232);
  }
  if (p.shock > 0.5) {
    brushLine(ctx, [[-rx - 34, -ry - 12], [-rx - 58, -ry - 34]], 7, { color: INK, taper: 0.24, seed: seed + 235 });
    brushLine(ctx, [[rx + 34, -ry - 12], [rx + 58, -ry - 34]], 7, { color: INK, taper: 0.24, seed: seed + 236 });
    brushLine(ctx, [[rx + 62, -ry + 10], [rx + 86, -ry + 2]], 6.4, { color: INK, taper: 0.24, seed: seed + 237 });
  }
  ctx.restore(); // head

  ctx.restore(); // upper-body rotate

  // ---------------- painterly finish ----------------
  brushHatch(ctx, 0, 0, H_CELL_W, H_CELL_H, 140, seed + 310, "#fff0d2", "#2a170f", 0.085);
  paintFinish(ctx, 0, 0, H_CELL_W, H_CELL_H, seed + 300, 1);
  if (polish) rickPolish(ctx, id);
  return c;
}

export function makeHeroAtlas(id: HeroId, opts?: { polish?: boolean }): { canvas: HTMLCanvasElement; regions: Record<HeroFrame, { x: number; y: number; w: number; h: number }> } {
  const atlas = document.createElement("canvas");
  atlas.width = H_CELL_W * H_ATLAS_COLS;
  atlas.height = H_CELL_H * H_ATLAS_ROWS;
  const ctx: any = atlas.getContext("2d")!;
  const regions = {} as Record<HeroFrame, { x: number; y: number; w: number; h: number }>;
  HERO_FRAMES.forEach((fr, i) => {
    const col = i % H_ATLAS_COLS, row = Math.floor(i / H_ATLAS_COLS);
    ctx.drawImage(drawHero(id, fr, opts?.polish === true), col * H_CELL_W, row * H_CELL_H);
    regions[fr] = { x: col * H_CELL_W, y: row * H_CELL_H, w: H_CELL_W, h: H_CELL_H };
  });
  return { canvas: atlas, regions };
}


