// Doomstadt 3D world — Rick's Clips vertical restyle (v3, 1080x1920).
// Same Blender set (public/models/doomstadt.glb), re-lit and re-dressed for 9:16:
// visible key light (sun / dusk sun / moon) with round bloom, string lights over
// the plaza, two hand-painted insert boards (tournament poster, six-step plan),
// polished hero cards, anime energy ghosts / auras / ground rings, and expanded
// burst FX. Browser-only (document.createElement("canvas")); no node-canvas.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { staticFile } from "remotion";
import { twoTone, TONE } from "./shade";
import { NOINK } from "./ink";
import {
  makeHeroAtlas, HERO_FRAMES, H_DESIGN_W, H_DESIGN_H, H_CELL_W, H_CELL_H,
  H_ATLAS_COLS, H_ATLAS_ROWS, HeroFrame, HeroId,
} from "./heroes";

export const MX = 2.0, MZ = -14.0;
const UP = new THREE.Vector3(0, 1, 0);
type C3 = [number, number, number];
type V3 = [number, number, number];

// ============================================================================
//  Material palette (sRGB, from productions/my-short-3d/blender/build_doomstadt.py)
// ============================================================================
const MAT_SRGB: Record<string, [number, number, number, number?]> = {
  M_Cobble: [0.50, 0.46, 0.52], M_Ground: [0.40, 0.44, 0.32],
  M_PlasterCream: [0.94, 0.86, 0.66], M_PlasterOchre: [0.90, 0.62, 0.30],
  M_PlasterSage: [0.50, 0.72, 0.52], M_PlasterRose: [0.88, 0.48, 0.44],
  M_PlasterBlue: [0.42, 0.62, 0.80], M_PlasterLilac: [0.68, 0.54, 0.80],
  M_Timber: [0.24, 0.15, 0.10], M_Door: [0.38, 0.21, 0.11], M_RoughWood: [0.46, 0.31, 0.18],
  M_RoofTeal: [0.10, 0.42, 0.48], M_RoofRed: [0.68, 0.25, 0.18],
  M_RoofSlate: [0.25, 0.31, 0.47], M_Brick: [0.58, 0.29, 0.22],
  M_Stone: [0.62, 0.58, 0.54], M_StoneLight: [0.86, 0.79, 0.64],
  M_StoneDark: [0.30, 0.29, 0.40], M_Patina: [0.28, 0.60, 0.50],
  M_WindowFrame: [0.90, 0.84, 0.70],
  M_ClothRed: [0.78, 0.22, 0.20], M_ClothCream: [0.95, 0.87, 0.68],
  M_ClothGreen: [0.12, 0.46, 0.27], M_ClothPurple: [0.38, 0.21, 0.54],
  M_Metal: [0.66, 0.70, 0.76, 1.1], M_MetalDark: [0.23, 0.25, 0.33, 1.25],
  M_Brass: [0.86, 0.66, 0.26, 1.08], M_Copper: [0.76, 0.43, 0.24, 1.08],
  M_Rust: [0.48, 0.29, 0.18], M_Bark: [0.36, 0.25, 0.17],
  M_Leaves: [0.20, 0.47, 0.22], M_LeavesGold: [0.80, 0.54, 0.13],
  M_Mountain: [0.38, 0.42, 0.66], M_Ink: [0.03, 0.02, 0.04],
};

// material name -> photo detail source, world tile size (units per texture repeat), contrast / mean
const TEX_RULES: Record<string, { t: string; s: number; c?: number; m?: number }> = {
  M_Ground: { t: "ground", s: 13, c: 0.95, m: 0.80 },
  M_Cobble: { t: "pebble", s: 7.0, c: 1.0, m: 0.80 },
  M_Stone: { t: "plaster", s: 6.5, c: 1.15, m: 0.78 },
  M_StoneLight: { t: "plaster", s: 6.5, c: 0.85, m: 0.82 },
  M_StoneDark: { t: "plaster", s: 8.0, c: 1.2, m: 0.76 },
  M_PlasterCream: { t: "plaster", s: 6.0, c: 0.85, m: 0.82 },
  M_PlasterOchre: { t: "plaster", s: 6.2, c: 0.9, m: 0.80 },
  M_PlasterSage: { t: "plaster", s: 6.4, c: 0.9, m: 0.80 },
  M_PlasterRose: { t: "plaster", s: 6.6, c: 0.9, m: 0.80 },
  M_PlasterBlue: { t: "plaster", s: 6.8, c: 0.9, m: 0.80 },
  M_PlasterLilac: { t: "plaster", s: 7.0, c: 0.9, m: 0.80 },
  M_Timber: { t: "wood", s: 3.4, c: 1.1, m: 0.72 },
  M_Door: { t: "planks", s: 3.2, c: 1.0, m: 0.74 },
  M_RoughWood: { t: "planks", s: 3.4, c: 1.0, m: 0.78 },
  M_Bark: { t: "bark", s: 3.2, c: 1.1, m: 0.74 },
  M_RoofTeal: { t: "planks", s: 4.4, c: 1.15, m: 0.80 },
  M_RoofRed: { t: "planks", s: 4.4, c: 1.15, m: 0.80 },
  M_RoofSlate: { t: "planks", s: 4.4, c: 1.15, m: 0.80 },
  M_Brick: { t: "plaster", s: 4.2, c: 1.35, m: 0.76 },
  M_Patina: { t: "rust", s: 5.0, c: 0.9, m: 0.80 },
  M_WindowFrame: { t: "plaster", s: 4.0, c: 0.55, m: 0.86 },
  M_ClothRed: { t: "hessian", s: 3.4, c: 1.1, m: 0.82 },
  M_ClothCream: { t: "hessian", s: 3.4, c: 1.1, m: 0.82 },
  M_ClothGreen: { t: "hessian", s: 3.4, c: 1.1, m: 0.82 },
  M_ClothPurple: { t: "hessian", s: 3.4, c: 1.1, m: 0.82 },
  M_Metal: { t: "iron", s: 4.2, c: 0.9, m: 0.82 },
  M_MetalDark: { t: "iron", s: 4.8, c: 1.0, m: 0.78 },
  M_Brass: { t: "iron", s: 3.0, c: 0.7, m: 0.84 },
  M_Copper: { t: "rust", s: 3.6, c: 0.8, m: 0.82 },
  M_Leaves: { t: "leaves", s: 4.6, c: 1.3, m: 0.80 },
  M_LeavesGold: { t: "leaves", s: 5.0, c: 1.3, m: 0.80 },
  M_Mountain: { t: "plaster", s: 22, c: 1.25, m: 0.80 },
};

const TEX_SRC: Record<string, string> = {
  plaster: "tex/plaster.jpg", planks: "tex/weathered_planks.jpg", wood: "tex/rough_wood.jpg",
  bark: "tex/bark.jpg", iron: "tex/corrugated_iron.jpg", rust: "tex/rust.jpg",
  hessian: "tex/hessian.jpg", ground: "tex/ground.jpg", pebble: "tex/dl/leaves2.jpg",
  leaves: "tex/dl/leaves2.jpg",
};

const EMISSIVE_SET = new Set(["E_Window", "E_Lamp", "E_Core", "E_Rune", "E_Clock", "E_Wreck", "E_ClockFace"]);

// ============================================================================
//  Light presets (day / dusk / night)
// ============================================================================
export type LightName = "day" | "dusk" | "night";
type KeySpec = {
  kind: "sun" | "moon"; u: number; v: number; size: number; color: string;
  haloColor: string; haloSize: number; haloOp: number; hot: number;
};
type LightPreset = {
  az: number; el: number;
  lit: C3; shade: C3; lift: C3; lambert: number; sideK: number; term: number; sat: number;
  fog: string; fogNear: number; fogFar: number;
  sunCol: string; sunI: number; bias: number; normalBias: number;
  bg: "day" | "dusk" | "night"; bgIntensity: number; bgRot: V3;
  cardTint: C3; blobCol: string; blobOpacity: number;
  key: KeySpec;
};

// v3 presets: lifted blue-violet shade floor, gentler saturation (world desat 0.12 + TONE sat),
// neutral-warm highlights, and a visible key light in frame (sun / dusk sun / moon).
const LIGHTS: Record<LightName, LightPreset> = {
  day: {
    az: 44, el: 40,
    lit: [1.66, 1.62, 1.52], shade: [0.46, 0.50, 0.64], lift: [0.038, 0.042, 0.070],
    lambert: 0.55, sideK: 0.84, term: 0.24, sat: 0.86,
    fog: "#c7d4e4", fogNear: 70, fogFar: 520,
    sunCol: "#fff1d8", sunI: 3.0, bias: -0.0004, normalBias: 0.035,
    bg: "day", bgIntensity: 0.92, bgRot: [0.02, 0.04, 0],
    cardTint: [1.03, 1.01, 0.98], blobCol: "#2a2438", blobOpacity: 0.42,
    key: { kind: "sun", u: 0.52, v: 0.66, size: 7.0, color: "#fff3cf", haloColor: "#ffe2a0", haloSize: 30, haloOp: 0.50, hot: 2.2 },
  },
  dusk: {
    az: 58, el: 12,
    lit: [1.96, 1.56, 1.18], shade: [0.44, 0.38, 0.60], lift: [0.042, 0.036, 0.068],
    lambert: 0.52, sideK: 0.83, term: 0.22, sat: 0.86,
    fog: "#d99a80", fogNear: 62, fogFar: 470,
    sunCol: "#ffc48c", sunI: 2.7, bias: -0.0005, normalBias: 0.04,
    bg: "dusk", bgIntensity: 0.95, bgRot: [0.04, 0.16, 0],
    cardTint: [1.04, 0.97, 0.90], blobCol: "#2b1c32", blobOpacity: 0.44,
    key: { kind: "sun", u: 0.50, v: 0.40, size: 11.0, color: "#ffcf8f", haloColor: "#ff9f5a", haloSize: 46, haloOp: 0.66, hot: 2.4 },
  },
  night: {
    az: -40, el: 38,
    lit: [0.66, 0.76, 1.08], shade: [0.23, 0.27, 0.46], lift: [0.042, 0.048, 0.078],
    lambert: 0.5, sideK: 0.82, term: 0.24, sat: 0.88,
    fog: "#161d3a", fogNear: 52, fogFar: 380,
    sunCol: "#b2c6ff", sunI: 2.0, bias: -0.0005, normalBias: 0.04,
    bg: "night", bgIntensity: 1.0, bgRot: [0.0, 0.5, 0],
    cardTint: [1.0, 1.0, 1.05], blobCol: "#0a0c20", blobOpacity: 0.52,
    key: { kind: "moon", u: -0.34, v: 0.64, size: 6.0, color: "#f4f2e4", haloColor: "#bcd0ff", haloSize: 34, haloOp: 0.58, hot: 2.0 },
  },
};

// emissive material colours per light: [sRGB hex, linear multiplier] — >1.2 blooms
const EMISSIVE_CFG: Record<LightName, Record<string, [string, number]>> = {
  day: {
    E_Window: ["#46587a", 1.0], E_Lamp: ["#d8cfb8", 1.0], E_Core: ["#7df0a0", 1.10],
    E_Rune: ["#6fe89a", 1.05], E_Clock: ["#ffb054", 1.28], E_ClockFace: ["#e9dcb8", 0.85],
    E_Wreck: ["#9ad8b0", 1.0], text: ["#ffc266", 1.34],
  },
  dusk: {
    E_Window: ["#ffb566", 1.75], E_Lamp: ["#ffd68a", 2.0], E_Core: ["#86ffa8", 1.9],
    E_Rune: ["#7cf5a2", 1.7], E_Clock: ["#ffae4e", 1.85], E_ClockFace: ["#ffe2a0", 1.25],
    E_Wreck: ["#9ae0b4", 1.15], text: ["#ffc66a", 1.8],
  },
  night: {
    E_Window: ["#ffcf80", 2.4], E_Lamp: ["#ffd88c", 2.7], E_Core: ["#7dffa4", 2.7],
    E_Rune: ["#72ffa0", 2.2], E_Clock: ["#ffb04c", 2.5], E_ClockFace: ["#ffd992", 1.45],
    E_Wreck: ["#9ae6b8", 1.4], text: ["#ffcc74", 2.5],
  },
};

const GLOW_CFG: Record<LightName, { core: number; pylon: number; outer: number; sign: number; lamp: number; castle: number; rune: number; string: number }> = {
  day: { core: 0.36, pylon: 0.26, outer: 0.20, sign: 0.18, lamp: 0.0, castle: 0.0, rune: 0.08, string: 0.0 },
  dusk: { core: 0.58, pylon: 0.46, outer: 0.38, sign: 0.32, lamp: 0.50, castle: 0.34, rune: 0.22, string: 0.62 },
  night: { core: 0.84, pylon: 0.72, outer: 0.62, sign: 0.54, lamp: 0.90, castle: 0.70, rune: 0.36, string: 0.95 },
};

// festoon strings crossing the plaza: [start xyz, end xyz, sag, bulb count]
const STRING_LINES: { a: V3; b: V3; sag: number; n: number }[] = [
  { a: [-25, 12.2, 9.5], b: [25, 11.8, 8.5], sag: 1.5, n: 17 },
  { a: [-25, 12.6, -3.0], b: [25, 12.2, -4.0], sag: 1.7, n: 17 },
  { a: [-24, 12.4, 15.5], b: [24, 12.0, 14.8], sag: 1.4, n: 15 },
  { a: [-27, 11.4, -21.0], b: [27, 11.6, -21.5], sag: 1.4, n: 17 },
];

const CLOCK_PIVOT: V3 = [MX, 14.3, MZ + 0.5];
const LAMP_AT: [number, number][] = [[-12.5, 2.0], [12.5, 2.0], [-21.5, -13.0], [22.5, -13.5], [-6.0, 15.0], [8.0, 15.0]];

// ============================================================================
//  Canvas helpers
// ============================================================================
function detailCanvas(img: HTMLImageElement, contrast: number, mean: number): THREE.CanvasTexture {
  const N = 512;
  const c = document.createElement("canvas");
  c.width = c.height = N;
  const ctx = c.getContext("2d") as CanvasRenderingContext2D;
  ctx.drawImage(img, 0, 0, N, N);
  const id = ctx.getImageData(0, 0, N, N);
  const px = id.data;
  const lum = new Float32Array(N * N);
  let sum = 0;
  for (let i = 0; i < N * N; i++) {
    const l = (0.2126 * px[i * 4] + 0.7152 * px[i * 4 + 1] + 0.0722 * px[i * 4 + 2]) / 255;
    lum[i] = l; sum += l;
  }
  const avg = sum / (N * N);
  for (let i = 0; i < N * N; i++) {
    let v = mean + (lum[i] - avg) * contrast;
    v = Math.max(0.2, Math.min(1, v));
    const b = Math.round(v * 255);
    px[i * 4] = b; px[i * 4 + 1] = b; px[i * 4 + 2] = b; px[i * 4 + 3] = 255;
  }
  ctx.putImageData(id, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

async function loadDetailTextures(): Promise<Record<string, THREE.CanvasTexture>> {
  const loader = new THREE.TextureLoader();
  const keys = Array.from(new Set(Object.values(TEX_RULES).map((r) => r.t)));
  const imgs: Record<string, HTMLImageElement> = {};
  await Promise.all(keys.map(async (k) => {
    const t = await loader.loadAsync(staticFile(TEX_SRC[k]));
    imgs[k] = t.image as HTMLImageElement;
    t.dispose();
  }));
  const cache: Record<string, THREE.CanvasTexture> = {};
  const out: Record<string, THREE.CanvasTexture> = {};
  for (const [mat, r] of Object.entries(TEX_RULES)) {
    const c = r.c ?? 1.1, m = r.m ?? 0.78;
    const ck = `${r.t}_${c}_${m}`;
    if (!cache[ck]) cache[ck] = detailCanvas(imgs[r.t], c, m);
    out[mat] = cache[ck];
  }
  return out;
}

function softTex(): THREE.CanvasTexture {
  const S = 128;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const x = c.getContext("2d") as CanvasRenderingContext2D;
  const g = x.createRadialGradient(S / 2, S / 2, 1, S / 2, S / 2, S / 2);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.35, "rgba(255,255,255,0.62)");
  g.addColorStop(0.72, "rgba(255,255,255,0.16)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g;
  x.fillRect(0, 0, S, S);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function burstTex(): THREE.CanvasTexture {
  const S = 256;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const x = c.getContext("2d") as CanvasRenderingContext2D;
  x.translate(S / 2, S / 2);
  const g = x.createRadialGradient(0, 0, 2, 0, 0, S * 0.46);
  g.addColorStop(0, "rgba(255,255,255,0.95)");
  g.addColorStop(0.25, "rgba(255,255,255,0.55)");
  g.addColorStop(0.6, "rgba(255,255,255,0.16)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g;
  x.beginPath(); x.arc(0, 0, S * 0.47, 0, 6.2832); x.fill();
  // rays
  x.strokeStyle = "rgba(255,255,255,0.9)";
  x.lineCap = "round";
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + (i % 2) * 0.09;
    const r0 = S * (i % 2 ? 0.12 : 0.16);
    const r1 = S * (i % 3 === 0 ? 0.5 : 0.38);
    x.lineWidth = i % 2 ? 5 : 8;
    x.beginPath();
    x.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
    x.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
    x.stroke();
  }
  x.strokeStyle = "rgba(255,255,255,0.55)";
  x.lineWidth = 6;
  x.beginPath(); x.arc(0, 0, S * 0.3, 0, 6.2832); x.stroke();
  x.setTransform(1, 0, 0, 1, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function keyDiscTex(kind: "sun" | "moon"): THREE.CanvasTexture {
  const S = 256;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const x = c.getContext("2d") as CanvasRenderingContext2D;
  x.translate(S / 2, S / 2);
  const R = S * 0.36;
  if (kind === "sun") {
    const g = x.createRadialGradient(-R * 0.18, -R * 0.2, R * 0.08, 0, 0, R);
    g.addColorStop(0, "#fffdf0");
    g.addColorStop(0.55, "#fff1c2");
    g.addColorStop(0.9, "#ffd682");
    g.addColorStop(1, "#ffc45f");
    x.fillStyle = g;
  } else {
    const g = x.createRadialGradient(-R * 0.2, -R * 0.25, R * 0.05, 0, 0, R);
    g.addColorStop(0, "#ffffff");
    g.addColorStop(0.6, "#f4f1e2");
    g.addColorStop(1, "#d9d8d2");
    x.fillStyle = g;
  }
  // slightly wobbly hand-painted disc
  x.beginPath();
  for (let i = 0; i <= 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const rr = R * (1 + 0.018 * Math.sin(a * 7 + 1.3) + 0.012 * Math.sin(a * 13));
    const px = Math.cos(a) * rr, py = Math.sin(a) * rr;
    if (i === 0) x.moveTo(px, py); else x.lineTo(px, py);
  }
  x.closePath();
  x.fill();
  if (kind === "moon") {
    x.fillStyle = "rgba(164,168,178,0.34)";
    for (const [mx, my, mr] of [[-0.22, -0.16, 0.19], [0.22, 0.08, 0.15], [0.02, -0.3, 0.09], [-0.12, 0.28, 0.11]] as [number, number, number][]) {
      x.beginPath(); x.arc(mx * R, my * R, mr * R, 0, 6.2832); x.fill();
    }
  } else {
    x.strokeStyle = "rgba(255,196,95,0.5)";
    x.lineCap = "round";
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * 6.2832 + 0.2;
      x.lineWidth = 2 + (i % 3);
      x.beginPath();
      x.moveTo(Math.cos(a) * R * 0.7, Math.sin(a) * R * 0.7);
      x.lineTo(Math.cos(a) * R * 0.94, Math.sin(a) * R * 0.94);
      x.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function ringTex(): THREE.CanvasTexture {
  const S = 256;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const x = c.getContext("2d") as CanvasRenderingContext2D;
  const g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0.0, "rgba(255,255,255,0)");
  g.addColorStop(0.56, "rgba(255,255,255,0)");
  g.addColorStop(0.66, "rgba(255,255,255,0.22)");
  g.addColorStop(0.78, "rgba(255,255,255,0.95)");
  g.addColorStop(0.86, "rgba(255,255,255,0.4)");
  g.addColorStop(0.94, "rgba(255,255,255,0.08)");
  g.addColorStop(1.0, "rgba(255,255,255,0)");
  x.fillStyle = g;
  x.fillRect(0, 0, S, S);
  // broken ink-arc dashes around the ring
  x.strokeStyle = "rgba(255,255,255,0.85)";
  x.lineCap = "round";
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * 6.2832 + 0.1;
    x.lineWidth = i % 3 === 0 ? 6 : 3;
    x.beginPath();
    x.arc(S / 2, S / 2, S * (i % 2 ? 0.45 : 0.415), a, a + 0.16);
    x.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Hand-drawn rising aura (white flame tongues, tinted per hero in three). */
function auraTex(): THREE.CanvasTexture {
  const W = 256, H = 384;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const x = c.getContext("2d") as CanvasRenderingContext2D;
  x.globalCompositeOperation = "lighter";
  // base glow at the feet
  const g0 = x.createRadialGradient(W / 2, H * 0.8, 6, W / 2, H * 0.76, H * 0.36);
  g0.addColorStop(0, "rgba(255,255,255,0.95)");
  g0.addColorStop(0.4, "rgba(255,255,255,0.42)");
  g0.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g0;
  x.fillRect(0, 0, W, H);
  // flame tongues: [baseX (-1..1 of half width), baseY (0..1 of H), halfWidth, tip height, sway]
  const tongues: [number, number, number, number, number][] = [
    [-0.62, 0.78, 0.16, 0.32, -0.18], [0.62, 0.78, 0.16, 0.32, 0.18],
    [-0.36, 0.74, 0.2, 0.62, -0.08], [0.34, 0.74, 0.21, 0.58, 0.09],
    [-0.08, 0.7, 0.24, 0.86, 0.03], [0.12, 0.72, 0.19, 0.74, -0.05],
    [0.0, 0.76, 0.15, 1.02, 0.0], [-0.2, 0.8, 0.12, 0.5, -0.1], [0.22, 0.8, 0.12, 0.48, 0.1],
  ];
  for (const [bx, by, hw, th, sway] of tongues) {
    const px = W / 2 + bx * W * 0.5;
    const py = by * H;
    const tipX = W / 2 + (bx + sway) * W * 0.5;
    const tipY = Math.max(6, py - th * H * 0.72);
    const g = x.createLinearGradient(0, py, 0, tipY);
    g.addColorStop(0, "rgba(255,255,255,0.78)");
    g.addColorStop(0.45, "rgba(255,255,255,0.42)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = g;
    x.beginPath();
    x.moveTo(px - hw * W, py);
    x.bezierCurveTo(px - hw * W * 0.9, py - (py - tipY) * 0.42, tipX - hw * W * 0.15, tipY + (py - tipY) * 0.3, tipX, tipY);
    x.bezierCurveTo(tipX + hw * W * 0.2, tipY + (py - tipY) * 0.34, px + hw * W * 0.95, py - (py - tipY) * 0.4, px + hw * W, py);
    x.quadraticCurveTo(px, py + hw * H * 0.22, px - hw * W, py);
    x.closePath();
    x.fill();
    // hot inner tongue
    const g2 = x.createLinearGradient(0, py, 0, tipY + (py - tipY) * 0.3);
    g2.addColorStop(0, "rgba(255,255,255,0.65)");
    g2.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = g2;
    x.beginPath();
    x.moveTo(px - hw * W * 0.45, py);
    x.quadraticCurveTo(tipX, tipY + (py - tipY) * 0.45, px + hw * W * 0.45, py);
    x.closePath();
    x.fill();
  }
  // sparks
  let s = 4411;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  for (let i = 0; i < 22; i++) {
    const sx = W * (0.16 + rnd() * 0.68), sy = H * (0.14 + rnd() * 0.62), sr = 2 + rnd() * 4;
    x.fillStyle = `rgba(255,255,255,${0.35 + rnd() * 0.5})`;
    x.beginPath(); x.arc(sx, sy, sr, 0, 6.2832); x.fill();
  }
  x.globalCompositeOperation = "source-over";
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function paperBg(x: CanvasRenderingContext2D, W: number, H: number, a: string, b: string) {
  const g = x.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, a); g.addColorStop(1, b);
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  // painted parchment blotches + fibres
  let s = 77;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  for (let i = 0; i < 70; i++) {
    const bx = rnd() * W, by = rnd() * H, r = 30 + rnd() * 110;
    const bg = x.createRadialGradient(bx, by, 2, bx, by, r);
    const dark = rnd() < 0.55;
    bg.addColorStop(0, dark ? "rgba(120,84,40,0.07)" : "rgba(255,246,220,0.11)");
    bg.addColorStop(1, "rgba(120,84,40,0)");
    x.fillStyle = bg; x.fillRect(bx - r, by - r, r * 2, r * 2);
  }
  x.strokeStyle = "rgba(80,50,24,0.07)";
  for (let i = 0; i < 90; i++) {
    x.lineWidth = 1 + rnd() * 1.2;
    const bx = rnd() * W, by = rnd() * H;
    x.beginPath(); x.moveTo(bx, by); x.lineTo(bx + (rnd() - 0.5) * 70, by + (rnd() - 0.5) * 26); x.stroke();
  }
}

function inkText(x: CanvasRenderingContext2D, txt: string, cx: number, y: number, size: number, fill: string, stroke = 12, font = "'Arial Black', 'Segoe UI Black', Impact, sans-serif") {
  x.font = `900 ${size}px ${font}`;
  x.textAlign = "center";
  x.textBaseline = "middle";
  x.lineJoin = "round";
  x.lineWidth = stroke;
  x.strokeStyle = "#1b1220";
  x.strokeText(txt, cx, y);
  x.fillStyle = fill;
  x.fillText(txt, cx, y);
}

function makeBoardCanvas(kind: "tournament" | "plan"): HTMLCanvasElement {
  const W = 768, H = 1024;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const x = c.getContext("2d") as CanvasRenderingContext2D;
  x.clearRect(0, 0, W, H);
  // soft drop shadow then wooden backing with alpha outside
  const r = 28;
  const rr = (px: number, py: number, w: number, h: number, rad: number) => {
    x.beginPath();
    x.moveTo(px + rad, py); x.arcTo(px + w, py, px + w, py + h, rad); x.arcTo(px + w, py + h, px, py + h, rad);
    x.arcTo(px, py + h, px, py, rad); x.arcTo(px, py, px + w, py, rad); x.closePath();
  };
  x.fillStyle = "rgba(10,6,18,0.45)";
  rr(40, 46, 700, 940, r); x.fill();
  // legs / post behind
  x.fillStyle = "#3a2618"; x.fillRect(W / 2 - 26, 900, 52, 124);
  x.strokeStyle = "#1b1220"; x.lineWidth = 10; x.strokeRect(W / 2 - 26, 900, 52, 124);
  // wooden frame
  rr(28, 24, 712, 940, r);
  const wg = x.createLinearGradient(0, 24, 740, 964);
  wg.addColorStop(0, "#a8703f"); wg.addColorStop(0.5, "#8a562e"); wg.addColorStop(1, "#6e421f");
  x.fillStyle = wg; x.fill();
  x.lineWidth = 16; x.strokeStyle = "#1b1220"; x.stroke();
  // frame grain
  x.save(); rr(34, 30, 700, 928, 22); x.clip();
  x.strokeStyle = "rgba(40,22,10,0.28)";
  for (let i = 0; i < 42; i++) {
    x.lineWidth = 2 + (i % 3);
    const yy = 24 + i * 23;
    x.beginPath(); x.moveTo(0, yy); x.bezierCurveTo(240, yy + 8, 520, yy - 9, 768, yy + 4); x.stroke();
  }
  x.restore();
  // parchment sheet
  x.save(); rr(64, 62, 640, 862, 12); x.clip();
  if (kind === "tournament") paperBg(x, W, H, "#f7e8c2", "#dcc188"); else paperBg(x, W, H, "#f2ead8", "#d6cbb4");
  x.restore();
  rr(64, 62, 640, 862, 12); x.lineWidth = 10; x.strokeStyle = "#1b1220"; x.stroke();

  if (kind === "tournament") {
    inkText(x, "WORLD", 384, 148, 96, "#ff8a2a", 16);
    inkText(x, "MARTIAL ARTS", 384, 232, 57, "#1f4d3a", 11);
    inkText(x, "TOURNAMENT", 384, 304, 70, "#e4432c", 15);
    x.strokeStyle = "#1b1220"; x.lineWidth = 9; x.lineCap = "round";
    x.beginPath(); x.moveTo(120, 356); x.quadraticCurveTo(384, 380, 648, 350); x.stroke();
    // four-star ball (orange orb, red stars)
    const cx = 384, cy = 520, R = 126;
    const og = x.createRadialGradient(cx - 38, cy - 44, 10, cx, cy, R);
    og.addColorStop(0, "#ffe48a"); og.addColorStop(0.55, "#ffb02e"); og.addColorStop(1, "#e26a1d");
    x.beginPath(); x.arc(cx, cy, R, 0, 6.2832); x.fillStyle = og; x.fill();
    x.lineWidth = 14; x.strokeStyle = "#1b1220"; x.stroke();
    x.strokeStyle = "rgba(255,240,190,0.75)"; x.lineWidth = 8;
    x.beginPath(); x.arc(cx, cy, R - 24, Math.PI * 1.08, Math.PI * 1.42); x.stroke();
    const star = (sx: number, sy: number, sr: number) => {
      x.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const rx = Math.cos(a) * (i % 2 ? sr * 0.44 : sr), ry = Math.sin(a) * (i % 2 ? sr * 0.44 : sr);
        if (i === 0) x.moveTo(sx + rx, sy + ry); else x.lineTo(sx + rx, sy + ry);
      }
      x.closePath(); x.fillStyle = "#d9261c"; x.fill(); x.lineWidth = 5; x.strokeStyle = "#7a120c"; x.stroke();
    };
    star(cx - 46, cy - 36, 32); star(cx + 42, cy - 42, 30); star(cx - 38, cy + 46, 29); star(cx + 48, cy + 40, 32);
    // ribbon
    x.save(); x.translate(384, 716); x.rotate(-0.025);
    x.fillStyle = "#256b55"; rr(-300, -38, 600, 76, 10); x.fill();
    x.lineWidth = 10; x.strokeStyle = "#1b1220"; x.stroke();
    inkText(x, "OPEN TO ALL UNIVERSES", 0, 4, 37, "#fff3cf", 8);
    x.restore();
    // bottom burst: TODAY!
    x.save(); x.translate(384, 836);
    const pts: [number, number][] = [];
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * 6.2832;
      const rr2 = i % 2 === 0 ? 1 : 0.78;
      pts.push([Math.cos(a) * 210 * rr2, Math.sin(a) * 58 * rr2]);
    }
    x.beginPath(); pts.forEach(([px, py], i) => (i === 0 ? x.moveTo(px, py) : x.lineTo(px, py))); x.closePath();
    x.fillStyle = "#ffd24a"; x.fill(); x.lineWidth = 9; x.strokeStyle = "#1b1220"; x.stroke();
    inkText(x, "TODAY!", 0, 4, 64, "#d9261c", 12);
    x.restore();
  } else {
    inkText(x, "THE PLAN", 384, 142, 98, "#1f3f6b", 16);
    inkText(x, "SIX STEPS TO STOP DOOM", 384, 222, 37, "#c03224", 8);
    x.strokeStyle = "#1b1220"; x.lineWidth = 9; x.lineCap = "round";
    x.beginPath(); x.moveTo(100, 262); x.quadraticCurveTo(384, 282, 668, 258); x.stroke();
    const rows: [string, string, boolean][] = [
      ["1", "FIND DOOM", true],
      ["2", "TEAM UP", true],
      ["3", "STOP THE MACHINE", true],
      ["4", "PROTECT THE CITY", true],
      ["5", "HIT HIM TOGETHER", true],
      ["6", "CALL GOKU?", false],
    ];
    rows.forEach(([num, txt, done], i) => {
      const y = 336 + i * 88;
      // bullet
      x.beginPath(); x.arc(128, y, 34, 0, 6.2832);
      x.fillStyle = i === 5 ? "#d9261c" : "#256b55"; x.fill();
      x.lineWidth = 8; x.strokeStyle = "#1b1220"; x.stroke();
      inkText(x, num, 128, y + 2, 42, "#fff6df", 2);
      x.font = "900 50px 'Arial Black', 'Segoe UI Black', Impact, sans-serif";
      x.textAlign = "left"; x.textBaseline = "middle";
      x.lineJoin = "round"; x.lineWidth = 7; x.strokeStyle = "#1b1220";
      x.strokeText(txt, 192, y + 2);
      x.fillStyle = i === 5 ? "#c03224" : "#22182c";
      x.fillText(txt, 192, y + 2);
      if (i === 5) {
        // big red circle around step 6 and a question doodle
        x.strokeStyle = "#d9261c"; x.lineWidth = 10;
        x.beginPath(); x.ellipse(432, y, 244, 36, -0.02, 0, 6.2832); x.stroke();
      } else {
        // tick
        x.strokeStyle = "#1f6b4f"; x.lineWidth = 10; x.lineCap = "round";
        x.beginPath(); x.moveTo(672, y - 14); x.lineTo(690, y + 4); x.lineTo(724, y - 30); x.stroke();
      }
    });
    // bottom note
    x.save(); x.translate(384, 886); x.rotate(-0.02);
    inkText(x, "— CAP", 0, 0, 46, "#1b1220", 4);
    x.restore();
  }
  // painted tape corners
  x.fillStyle = "rgba(238,224,188,0.82)";
  for (const [tx, ty, ang] of [[92, 82, -0.6], [676, 82, 0.6], [92, 904, 0.55], [676, 904, -0.55]] as [number, number, number][]) {
    x.save(); x.translate(tx, ty); x.rotate(ang); x.fillRect(-38, -14, 76, 28); x.restore();
  }
  return c;
}

/** Painted equirect night sky (moon, stars, cloud bands) — browser only. */
function makeNightSky(): THREE.CanvasTexture {
  const W = 2048, H = 1024;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const x = c.getContext("2d") as CanvasRenderingContext2D;
  const g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0.0, "#060a22");
  g.addColorStop(0.22, "#0c1436");
  g.addColorStop(0.40, "#1a2452");
  g.addColorStop(0.5, "#3b3a70");
  g.addColorStop(0.56, "#2a2a55");
  g.addColorStop(0.72, "#0c1028");
  g.addColorStop(1.0, "#070a18");
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);
  // horizon glow
  const hg = x.createRadialGradient(W * 0.5, H * 0.5, 10, W * 0.5, H * 0.5, W * 0.55);
  hg.addColorStop(0, "rgba(255,150,120,0.28)");
  hg.addColorStop(0.4, "rgba(160,110,170,0.16)");
  hg.addColorStop(1, "rgba(20,30,80,0)");
  x.fillStyle = hg;
  x.fillRect(0, 0, W, H);
  // stars in the upper hemisphere (deterministic hash)
  let s = 1932;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  for (let i = 0; i < 1100; i++) {
    const u = rnd() * W, v = rnd() * H * 0.52;
    const fade = Math.min(1, (H * 0.52 - v) / 90) * (0.35 + rnd() * 0.65);
    const r = rnd() < 0.08 ? 2.6 : rnd() < 0.35 ? 1.6 : 1.0;
    x.fillStyle = rnd() < 0.22 ? `rgba(255,225,190,${fade})` : `rgba(220,232,255,${fade})`;
    x.beginPath(); x.arc(u, v, r, 0, 6.2832); x.fill();
  }
  // moon + halo
  const mx = W * 0.60, my = H * 0.28;
  const halo = x.createRadialGradient(mx, my, 8, mx, my, 190);
  halo.addColorStop(0, "rgba(255,244,214,0.55)");
  halo.addColorStop(0.25, "rgba(200,210,255,0.22)");
  halo.addColorStop(1, "rgba(120,140,255,0)");
  x.fillStyle = halo;
  x.fillRect(mx - 220, my - 220, 440, 440);
  x.fillStyle = "#f4eeda";
  x.beginPath(); x.arc(mx, my, 46, 0, 6.2832); x.fill();
  x.fillStyle = "rgba(190,186,170,0.5)";
  x.beginPath(); x.arc(mx - 14, my - 10, 10, 0, 6.2832); x.fill();
  x.beginPath(); x.arc(mx + 16, my + 12, 14, 0, 6.2832); x.fill();
  x.beginPath(); x.arc(mx + 4, my - 24, 7, 0, 6.2832); x.fill();
  // cloud bands around the horizon
  for (let i = 0; i < 46; i++) {
    const cx = rnd() * W, cy = H * (0.40 + rnd() * 0.14);
    const rx = 70 + rnd() * 190, ry = 10 + rnd() * 22;
    const cg = x.createRadialGradient(cx, cy, 2, cx, cy, rx);
    const warm = rnd() < 0.4;
    cg.addColorStop(0, warm ? "rgba(190,140,180,0.22)" : "rgba(90,110,180,0.26)");
    cg.addColorStop(1, "rgba(40,50,110,0)");
    x.save(); x.translate(cx, cy); x.scale(1, ry / rx); x.translate(-cx, -cy);
    x.fillStyle = cg;
    x.beginPath(); x.arc(cx, cy, rx, 0, 6.2832); x.fill();
    x.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ============================================================================
//  World-space UV projection (the GLB is exported without UVs)
// ============================================================================
function projectUV(geo: THREE.BufferGeometry, tile: number) {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const nor = geo.attributes.normal as THREE.BufferAttribute | undefined;
  const count = pos.count;
  const uv = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const nx = nor ? Math.abs(nor.getX(i)) : 0, ny = nor ? Math.abs(nor.getY(i)) : 0, nz = nor ? Math.abs(nor.getZ(i)) : 1;
    let u: number, v: number;
    if (ny >= nx && ny >= nz) { u = x / tile; v = z / tile; }
    else if (nx >= nz) { u = z / tile; v = y / tile; }
    else { u = x / tile; v = y / tile; }
    uv[i * 2] = u; uv[i * 2 + 1] = v;
  }
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
}

// ============================================================================
//  Hero cards (billboard painted cast)
// ============================================================================
const ATLAS_W = H_CELL_W * H_ATLAS_COLS, ATLAS_H = H_CELL_H * H_ATLAS_ROWS;
type Region = { x: number; y: number; w: number; h: number };
type Pack = {
  tex: THREE.CanvasTexture; mat: THREE.MeshBasicMaterial; twinMat: THREE.MeshBasicMaterial;
  geos: Record<HeroFrame, THREE.BufferGeometry>;
};
const PACK_CACHE: Partial<Record<HeroId, Pack>> = {};

function cardGeo(r: Region, aw: number, ah: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(1, 1);
  g.translate(0, 0.5, 0);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const u0 = r.x / aw, u1 = (r.x + r.w) / aw;
  const vTop = 1 - r.y / ah, vBot = 1 - (r.y + r.h) / ah;
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i), v = uv.getY(i);
    uv.setXY(i, u0 + u * (u1 - u0), vBot + v * (vTop - vBot));
  }
  uv.needsUpdate = true;
  return g;
}

function getPack(id: HeroId): Pack {
  const hit = PACK_CACHE[id];
  if (hit) return hit;
  const { canvas, regions } = makeHeroAtlas(id, { polish: true });
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: false, alphaTest: 0.4, side: THREE.DoubleSide, fog: true });
  const twinMat = new THREE.MeshBasicMaterial({
    map: tex, alphaTest: 0.5, side: THREE.DoubleSide, colorWrite: false, depthWrite: false, depthTest: false, fog: false,
  });
  const geos = {} as Record<HeroFrame, THREE.BufferGeometry>;
  for (const f of HERO_FRAMES) geos[f] = cardGeo(regions[f], ATLAS_W, ATLAS_H);
  const pack = { tex, mat, twinMat, geos };
  PACK_CACHE[id] = pack;
  return pack;
}

export type HeroSpot = {
  hero: HeroId;
  x: number; z: number; y?: number; h: number;
  flip?: boolean; frame: HeroFrame;
  scale?: number; lift?: number; lean?: number; dx?: number;
  flash?: number; tint?: C3; blink?: boolean; phase?: number;
};

export type GhostSpot = {
  hero: HeroId;
  x: number; z: number; y?: number; h: number;
  flip?: boolean; frame: HeroFrame;
  opacity: number; color: C3;
  scale?: number; lift?: number; lean?: number; dx?: number;
};

type CardSlot = { mesh: THREE.Mesh; twin: THREE.Mesh; blob: THREE.Mesh; contact: THREE.Mesh };
type GhostSlot = { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial };

class HeroCast {
  private slots: CardSlot[] = [];
  private ghosts: GhostSlot[] = [];
  private group = new THREE.Group();
  private blobMat: THREE.MeshBasicMaterial;
  private contactMat: THREE.MeshBasicMaterial;
  private qTwin = new THREE.Quaternion();
  private eTwin = new THREE.Euler();
  private sd = new THREE.Vector3();
  private blobGeo: THREE.PlaneGeometry;
  readonly lastPos: THREE.Vector3[] = [];
  readonly lastH: number[] = [];
  readonly lastHero: (HeroId | null)[] = [];
  readonly lastOn: boolean[] = [];

  constructor() {
    this.blobGeo = new THREE.PlaneGeometry(1, 1);
    this.blobGeo.rotateX(-Math.PI / 2);
    const st = softTex();
    this.blobMat = new THREE.MeshBasicMaterial({ map: st, transparent: true, depthWrite: false, depthTest: false, opacity: 0.36, color: 0x1a1a32, fog: true });
    this.contactMat = new THREE.MeshBasicMaterial({ map: st, transparent: true, depthWrite: false, depthTest: false, opacity: 0.48, color: 0x1a1a32, fog: true });
    const doom = getPack("doom");
    for (let i = 0; i < 4; i++) {
      const mesh = new THREE.Mesh(doom.geos.stand, doom.mat);
      mesh.frustumCulled = false; mesh.layers.set(NOINK); mesh.renderOrder = 10; mesh.visible = false;
      const twin = new THREE.Mesh(doom.geos.stand, doom.twinMat);
      twin.frustumCulled = false; twin.layers.set(NOINK); twin.castShadow = true; twin.receiveShadow = false; twin.renderOrder = -2; twin.visible = false;
      const blob = new THREE.Mesh(this.blobGeo, this.blobMat);
      blob.frustumCulled = false; blob.layers.set(NOINK); blob.renderOrder = 5; blob.visible = false;
      const contact = new THREE.Mesh(this.blobGeo, this.contactMat);
      contact.frustumCulled = false; contact.layers.set(NOINK); contact.renderOrder = 4; contact.visible = false;
      this.group.add(mesh, twin, blob, contact);
      this.slots.push({ mesh, twin, blob, contact });
      this.lastPos.push(new THREE.Vector3());
      this.lastH.push(0);
      this.lastHero.push(null);
      this.lastOn.push(false);
    }
    // additive afterimage pool for anime fly-in / clash shots
    for (let i = 0; i < 8; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: doom.tex, transparent: true, alphaTest: 0.02, side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending, depthWrite: false, fog: false, color: 0x000000,
      });
      const mesh = new THREE.Mesh(doom.geos.stand, mat);
      mesh.frustumCulled = false; mesh.layers.set(NOINK); mesh.renderOrder = 9; mesh.visible = false;
      this.group.add(mesh);
      this.ghosts.push({ mesh, mat });
    }
  }
  getGroup() { return this.group; }

  setBlob(light: LightPreset) {
    this.blobMat.color.set(light.blobCol);
    this.contactMat.color.set(light.blobCol);
    this.blobMat.opacity = light.blobOpacity;
    this.contactMat.opacity = Math.min(0.82, light.blobOpacity * 1.32);
  }

  update(spots: HeroSpot[], tau: number, cam: THREE.Camera, sunDir: THREE.Vector3, light: LightPreset, globalTint?: C3, ghostSpots: GhostSpot[] = []) {
    this.setBlob(light);
    const camQ = cam.quaternion;
    this.sd.set(-sunDir.x, 0, -sunDir.z);
    if (this.sd.lengthSq() < 1e-5) this.sd.set(0, 0, 1);
    this.sd.normalize();
    const sdX = this.sd.x, sdZ = this.sd.z;
    const yawBlob = Math.atan2(sdX, sdZ);
    this.eTwin.set(0, Math.atan2(sunDir.x, sunDir.z), 0);
    this.qTwin.setFromEuler(this.eTwin);
    const gt = globalTint ?? light.cardTint;
    const n = Math.min(spots.length, this.slots.length);
    for (let i = 0; i < this.slots.length; i++) {
      const c = this.slots[i];
      const on = i < n;
      c.mesh.visible = on; c.twin.visible = on; c.blob.visible = on; c.contact.visible = on;
      this.lastOn[i] = on;
      if (!on) { this.lastHero[i] = null; continue; }
      const s = spots[i];
      const pack = getPack(s.hero);
      const phase = s.phase ?? i * 0.8;
      let fr: HeroFrame = s.frame;
      if (s.blink !== false && (fr === "stand" || fr === "stare")) {
        const bt = (tau + phase * 0.37 + i * 0.31) % 3.3;
        if (bt < 0.1) fr = "blink";
      }
      c.mesh.geometry = pack.geos[fr]; c.mesh.material = pack.mat;
      c.twin.geometry = pack.geos[fr]; c.twin.material = pack.twinMat;
      const k = 1 + (s.flash ?? 0) * 0.5;
      const st = s.tint ?? [1, 1, 1];
      pack.mat.color.setRGB(gt[0] * st[0] * k, gt[1] * st[1] * k, gt[2] * st[2] * k);

      const sc = s.scale ?? 1;
      const H = s.h * sc, W = H * (H_DESIGN_W / H_DESIGN_H), Hn = s.h;
      const flip = s.flip ? -1 : 1;
      const ground = s.y ?? 0.02;
      const px = s.x + (s.dx ?? 0);
      const bob = Math.sin(tau * 1.55 + phase) * 0.006 * Hn + (s.lift ?? 0);
      const sink = 0.0356 * H;
      c.mesh.position.set(px, ground - sink + bob, s.z);
      c.mesh.quaternion.copy(camQ);
      c.mesh.rotateZ(s.lean ?? 0);
      c.mesh.scale.set(flip * W, H, 1);
      this.lastPos[i].copy(c.mesh.position);
      this.lastH[i] = H;
      this.lastHero[i] = s.hero;

      c.twin.position.set(px, ground + 0.015 - sink, s.z);
      c.twin.quaternion.copy(this.qTwin);
      c.twin.scale.set(flip * W, H, 1);

      c.blob.position.set(px + sdX * Hn * 0.24, ground + 0.005, s.z + sdZ * Hn * 0.24);
      c.blob.rotation.set(0, yawBlob, 0);
      c.blob.scale.set(Hn * 0.62, 1, Hn * 1.42);
      c.contact.position.set(px, ground + 0.008, s.z);
      c.contact.rotation.set(0, yawBlob, 0);
      c.contact.scale.set(Hn * 0.6, 1, Hn * 0.38);
    }
    // afterimages (additive, no shadows)
    const ng = Math.min(ghostSpots.length, this.ghosts.length);
    for (let i = 0; i < this.ghosts.length; i++) {
      const gh = this.ghosts[i];
      if (i >= ng) { gh.mesh.visible = false; continue; }
      const s = ghostSpots[i];
      const pack = getPack(s.hero);
      const sc = s.scale ?? 1;
      const H = s.h * sc, W = H * (H_DESIGN_W / H_DESIGN_H);
      const flip = s.flip ? -1 : 1;
      const ground = s.y ?? 0.02;
      const px = s.x + (s.dx ?? 0);
      gh.mesh.visible = true;
      gh.mesh.geometry = pack.geos[s.frame];
      gh.mat.map = pack.tex;
      gh.mat.color.setRGB(s.color[0] * s.opacity, s.color[1] * s.opacity, s.color[2] * s.opacity);
      gh.mesh.position.set(px, ground - 0.0356 * H + (s.lift ?? 0), s.z);
      gh.mesh.quaternion.copy(camQ);
      gh.mesh.rotateZ(s.lean ?? 0);
      gh.mesh.scale.set(flip * W, H, 1);
    }
  }
}

// ============================================================================
//  Frame look description
// ============================================================================
export type Burst = {
  x: number; y: number; z: number; t: number; size: number;
  color: C3; alpha?: number; seed?: number;
};
export type BoardKind = "none" | "tournament" | "plan";
export type BoardSpec = { x: number; y: number; z: number; h: number; tilt?: number };
export type RingSpec = { x: number; y: number; z: number; r: number; op: number; color: C3 };

export type FrameLook = {
  light: LightName;
  cast: HeroSpot[];
  ghosts?: GhostSpot[];
  wreck: boolean;
  wreckAge: number;       // seconds since the thud (when wreck is true)
  clockPulse: number;     // 0..1 countdown pulse
  corePulse: number;      // 0..1 reactor charge pulse
  bursts: Burst[];
  focusAt: V3;            // camera look target (returned for DOF)
  shadowAt: V3;           // sun shadow-box centre
  cardTint?: C3;
  board?: BoardKind;      // painted insert board (tournament poster / six-step plan)
  boardAt?: BoardSpec;
  boardTint?: number;
  auraG?: number;         // Goku golden aura strength 0..1.2
  auraD?: number;         // Doom emerald aura strength 0..1.2
  rings?: RingSpec[];     // additive ground rings
  keyBoost?: number;      // extra key-light brightness for celebration beats
  keyU?: number;          // override key light screen position (NDC-like half extents)
  keyV?: number;
  keyScale?: number;
  keyOp?: number;
};

type BoardSlot = { mesh: THREE.Mesh; twin: THREE.Mesh; mat: THREE.MeshBasicMaterial };

type Glow = { s: THREE.Sprite; m: THREE.SpriteMaterial; w: number; h: number };
type Emissive = { mat: THREE.MeshBasicMaterial; kind: string };
type StringGlow = { s: THREE.Sprite; m: THREE.SpriteMaterial; base: number; phase: number };

// ============================================================================
//  DoomWorld
// ============================================================================
export class DoomWorld {
  public root = new THREE.Group();
  private skyDay: THREE.Texture;
  private skyGolden: THREE.Texture;
  private skyNight: THREE.Texture;
  private fog = new THREE.Fog("#c2d4ea", 62, 480);
  private sun = new THREE.DirectionalLight(0xffffff, 2.6);
  private cast = new HeroCast();
  private castGroup: THREE.Group;

  private worldGroup = new THREE.Group();
  private machine: THREE.Mesh[] = [];
  private wreck: THREE.Mesh[] = [];
  private clockText!: THREE.Mesh;
  private emissives: Emissive[] = [];
  private ematCache: Record<string, THREE.MeshBasicMaterial> = {};
  private matCache: Record<string, THREE.Material> = {};
  private detailTex: Record<string, THREE.CanvasTexture>;
  private soft: THREE.CanvasTexture;
  private glows: Record<string, Glow> = {};
  private runeFloor: THREE.Mesh;
  private runeMat: THREE.MeshBasicMaterial;
  private motes: { s: THREE.Sprite; m: THREE.SpriteMaterial }[] = [];
  private smokes: { s: THREE.Sprite; m: THREE.SpriteMaterial; seed: number; off: number; anchor: number }[] = [];
  private embers: { s: THREE.Sprite; m: THREE.SpriteMaterial; seed: number; off: number; anchor: number }[] = [];
  private bursts: { s: THREE.Sprite; m: THREE.SpriteMaterial }[] = [];
  private burstGroup = new THREE.Group();
  private keyDisc!: THREE.Sprite;
  private keyHalo!: THREE.Sprite;
  private keyDiscMat!: THREE.SpriteMaterial;
  private keyHaloMat!: THREE.SpriteMaterial;
  private keyDiscTex!: Record<"sun" | "moon", THREE.CanvasTexture>;
  private keyKind: "sun" | "moon" | "" = "";
  private boards: Partial<Record<"tournament" | "plan", BoardSlot>> = {};
  private stringWires: THREE.Line[] = [];
  private stringGlows: StringGlow[] = [];
  private auraGold: { s: THREE.Sprite; m: THREE.SpriteMaterial }[] = [];
  private auraGreen: { s: THREE.Sprite; m: THREE.SpriteMaterial }[] = [];
  private rings: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial }[] = [];
  private t = 0;

  // scratch
  private camDir = new THREE.Vector3();
  private camRight = new THREE.Vector3();
  private sunDir = new THREE.Vector3();
  private focus = new THREE.Vector3();
  private shadowTarget = new THREE.Vector3();
  private tmpC = new THREE.Color();
  private tmpV = new THREE.Vector3();

  constructor(gltf: { scene: THREE.Object3D }, detailTex: Record<string, THREE.CanvasTexture>, skyDay: THREE.Texture, skyGolden: THREE.Texture, skyNight: THREE.Texture) {
    this.skyDay = skyDay; this.skyGolden = skyGolden; this.skyNight = skyNight;
    this.detailTex = detailTex;
    this.soft = softTex();
    this.castGroup = this.cast.getGroup();

    // ---------- process the Blender GLB ----------
    gltf.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!(mesh as THREE.Mesh).isMesh) return;
      const nm = mesh.name || "";
      const origMat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.Material | undefined;
      const matName = origMat?.name ?? "";
      const isClock = nm === "clocktext";
      let group: "world" | "machine" | "wreck" | "clock" = "world";
      if (nm.startsWith("machine__")) group = "machine";
      else if (nm.startsWith("wreck__")) group = "wreck";
      else if (isClock) group = "clock";
      if (isClock) {
        const tm = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: true });
        this.emissives.push({ mat: tm, kind: "text" });
        mesh.material = tm;
        mesh.layers.set(NOINK);
        mesh.castShadow = false; mesh.receiveShadow = false;
        this.clockText = mesh;
      } else if (EMISSIVE_SET.has(matName)) {
        const em = this.emissiveMat(matName);
        mesh.material = em;
        mesh.layers.set(NOINK);
        mesh.castShadow = false; mesh.receiveShadow = false;
      } else {
        const rule = TEX_RULES[matName];
        if (rule) projectUV(mesh.geometry as THREE.BufferGeometry, rule.s);
        else if (!(mesh.geometry as THREE.BufferGeometry).attributes.uv) projectUV(mesh.geometry as THREE.BufferGeometry, 6);
        mesh.material = this.worldMat(matName);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      }
      if (group === "machine") this.machine.push(mesh);
      else if (group === "wreck") { this.wreck.push(mesh); mesh.visible = false; }
    });
    this.worldGroup.add(gltf.scene);
    this.root.add(this.worldGroup);

    // ---------- sun + shadow ----------
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.near = 1; sc.far = 230; sc.left = -44; sc.right = 44; sc.top = 50; sc.bottom = -40;
    sc.updateProjectionMatrix();
    this.sun.shadow.radius = 2;
    this.root.add(this.sun, this.sun.target);

    // ---------- additive glows ----------
    this.addGlow("core", MX, 7.4, MZ + 2.1, 11, 11, "#7dffa0");
    this.addGlow("coreHot", MX, 7.4, MZ + 2.4, 4.8, 4.8, "#dcffe4");
    this.addGlow("pylonL", MX - 7.4, 7.15, MZ + 3.1, 3.8, 3.8, "#8dffa8");
    this.addGlow("pylonR", MX + 7.4, 7.15, MZ + 3.1, 3.8, 3.8, "#8dffa8");
    this.addGlow("outerL", MX - 10.6, 4.6, MZ - 1.1, 2.6, 2.6, "#8dffa8");
    this.addGlow("outerR", MX + 10.6, 4.6, MZ - 1.1, 2.6, 2.6, "#8dffa8");
    this.addGlow("sign", MX, 14.35, MZ + 1.3, 12.4, 6.4, "#ffb65a");
    LAMP_AT.forEach(([lx, lz], i) => this.addGlow(`lamp${i}`, lx, 5.12, lz, 2.8, 2.8, "#ffd27a"));
    this.addGlow("castle", -4.0, 29.4, -49.0, 3.6, 3.6, "#ffd98a");
    this.addGlow("wreck", MX, 2.2, MZ + 1.6, 6.6, 6.6, "#8dffb0");

    // rune floor glow
    this.runeMat = new THREE.MeshBasicMaterial({
      map: this.soft, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false, color: 0x6cffa0,
    });
    const rg = new THREE.PlaneGeometry(1, 1);
    rg.rotateX(-Math.PI / 2);
    this.runeFloor = new THREE.Mesh(rg, this.runeMat);
    this.runeFloor.position.set(MX, 1.56, MZ);
    this.runeFloor.scale.set(13, 1, 13);
    this.runeFloor.layers.set(NOINK);
    this.runeFloor.renderOrder = 2;
    this.root.add(this.runeFloor);

    // ---------- energy motes (intact machine) ----------
    for (let i = 0; i < 22; i++) {
      const m = new THREE.SpriteMaterial({
        map: this.soft, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false, color: 0x8dffa8,
      });
      const s = new THREE.Sprite(m);
      s.layers.set(NOINK); s.renderOrder = 6; s.visible = false;
      this.root.add(s);
      this.motes.push({ s, m });
    }

    // ---------- wreck smoke + embers ----------
    const ANCHORS: V3[] = [
      [MX - 2.4, 1.3, MZ + 1.8], [MX + 0.2, 1.9, MZ + 1.8], [MX + 2.8, 1.4, MZ + 1.4],
      [MX - 4.2, 1.4, MZ + 0.6], [MX + 4.4, 1.4, MZ + 2.4], [MX - 0.8, 1.2, MZ + 3.2],
    ];
    for (let i = 0; i < 26; i++) {
      const seed = (i * 0.6180339 + 0.17) % 1;
      const m = new THREE.SpriteMaterial({ map: this.soft, transparent: true, depthWrite: false, fog: false, color: 0x6f7da8, opacity: 0 });
      const s = new THREE.Sprite(m);
      s.layers.set(NOINK); s.renderOrder = 7; s.visible = false;
      this.root.add(s);
      this.smokes.push({ s, m, seed, off: ((i * 0.37) % 1 + seed * 0.2) % 1, anchor: i % ANCHORS.length });
    }
    for (let i = 0; i < 10; i++) {
      const seed = (i * 0.754877 + 0.31) % 1;
      const m = new THREE.SpriteMaterial({
        map: this.soft, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false,
        color: i % 3 === 0 ? 0x9dffc0 : 0xffb052, opacity: 0,
      });
      const s = new THREE.Sprite(m);
      s.layers.set(NOINK); s.renderOrder = 8; s.visible = false;
      this.root.add(s);
      this.embers.push({ s, m, seed, off: (i * 0.41) % 1, anchor: i % ANCHORS.length });
    }
    this.wreckAnchors = ANCHORS;

    // ---------- burst pool ----------
    const bt = burstTex();
    for (let i = 0; i < 14; i++) {
      const m = new THREE.SpriteMaterial({
        map: bt, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, transparent: true, fog: false, color: 0xffffff, opacity: 0,
      });
      const s = new THREE.Sprite(m);
      s.layers.set(NOINK); s.renderOrder = 20; s.visible = false;
      this.burstGroup.add(s);
      this.bursts.push({ s, m });
    }
    this.root.add(this.burstGroup);

    // ---------- visible key light: sun / moon disc + round halo ----------
    this.keyDiscTex = { sun: keyDiscTex("sun"), moon: keyDiscTex("moon") };
    this.keyHaloMat = new THREE.SpriteMaterial({
      map: this.soft, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, depthTest: true, fog: false, opacity: 0,
    });
    this.keyHalo = new THREE.Sprite(this.keyHaloMat);
    this.keyHalo.layers.set(NOINK); this.keyHalo.renderOrder = 1; this.keyHalo.visible = false;
    this.keyDiscMat = new THREE.SpriteMaterial({ map: this.keyDiscTex.sun, transparent: true, depthWrite: false, depthTest: true, fog: false });
    this.keyDisc = new THREE.Sprite(this.keyDiscMat);
    this.keyDisc.layers.set(NOINK); this.keyDisc.renderOrder = 2; this.keyDisc.visible = false;
    this.root.add(this.keyHalo, this.keyDisc);

    // ---------- festoon string lights across the plaza ----------
    const wireMat = new THREE.LineBasicMaterial({ color: 0x241a2c, fog: true });
    let bulbI = 0;
    for (const line of STRING_LINES) {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 28; i++) {
        const u = i / 28;
        pts.push(new THREE.Vector3(
          line.a[0] + (line.b[0] - line.a[0]) * u,
          line.a[1] + (line.b[1] - line.a[1]) * u - line.sag * 4 * u * (1 - u),
          line.a[2] + (line.b[2] - line.a[2]) * u,
        ));
      }
      const wire = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wireMat);
      wire.layers.set(NOINK); wire.visible = false;
      this.root.add(wire);
      this.stringWires.push(wire);
      for (let k = 0; k < line.n; k++) {
        const u = (k + 0.5) / line.n;
        const x = line.a[0] + (line.b[0] - line.a[0]) * u;
        const y = line.a[1] + (line.b[1] - line.a[1]) * u - line.sag * 4 * u * (1 - u) - 0.24;
        const z = line.a[2] + (line.b[2] - line.a[2]) * u;
        const m = new THREE.SpriteMaterial({
          map: this.soft, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false,
          color: k % 3 === 0 ? 0xffc46a : k % 3 === 1 ? 0xffd98f : 0xff9e6a, opacity: 0,
        });
        const s = new THREE.Sprite(m);
        s.position.set(x, y, z);
        s.layers.set(NOINK); s.renderOrder = 5; s.visible = false;
        this.root.add(s);
        this.stringGlows.push({ s, m, base: 1.05 + (bulbI % 3) * 0.18, phase: bulbI * 1.37 });
        bulbI++;
      }
    }

    // ---------- painted insert boards (tournament poster, six-step plan) ----------
    const boardGeo = new THREE.PlaneGeometry(0.75, 1);
    for (const kind of ["tournament", "plan"] as const) {
      const tex = new THREE.CanvasTexture(makeBoardCanvas(kind));
      tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.5, side: THREE.DoubleSide, fog: true });
      const twinMat = new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide, colorWrite: false, depthWrite: false, depthTest: false, fog: false });
      const mesh = new THREE.Mesh(boardGeo, mat);
      mesh.frustumCulled = false; mesh.layers.set(NOINK); mesh.renderOrder = 9; mesh.visible = false;
      const twin = new THREE.Mesh(boardGeo, twinMat);
      twin.frustumCulled = false; twin.layers.set(NOINK); twin.castShadow = true; twin.receiveShadow = false; twin.renderOrder = -2; twin.visible = false;
      this.root.add(mesh, twin);
      this.boards[kind] = { mesh, twin, mat };
    }

    // ---------- aura pools (golden Goku, emerald Doom) ----------
    const at = auraTex();
    for (const [pool, hex] of [[this.auraGold, 0xffb53c], [this.auraGreen, 0x5fe27f]] as [{ s: THREE.Sprite; m: THREE.SpriteMaterial }[], number][]) {
      for (let i = 0; i < 4; i++) {
        const m = new THREE.SpriteMaterial({
          map: at, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, depthTest: true, fog: false, color: hex, opacity: 0,
        });
        const s = new THREE.Sprite(m);
        s.layers.set(NOINK); s.renderOrder = 3; s.visible = false;
        this.root.add(s);
        pool.push({ s, m });
      }
    }

    // ---------- additive ground rings ----------
    const rgTex = ringTex();
    for (let i = 0; i < 4; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: rgTex, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, depthTest: true, fog: false, color: 0xffffff, opacity: 0,
      });
      const g = new THREE.PlaneGeometry(1, 1);
      g.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(g, mat);
      mesh.layers.set(NOINK); mesh.renderOrder = 4; mesh.visible = false;
      this.root.add(mesh);
      this.rings.push({ mesh, mat });
    }

    // ---------- cast ----------
    this.root.add(this.castGroup);
  }

  private wreckAnchors: V3[] = [];

  private addGlow(name: string, x: number, y: number, z: number, w: number, h: number, hex: string) {
    const m = new THREE.SpriteMaterial({
      map: this.soft, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false, color: hex, opacity: 0,
    });
    const s = new THREE.Sprite(m);
    s.position.set(x, y, z);
    s.scale.set(w, h, 1);
    s.layers.set(NOINK);
    s.renderOrder = 6;
    this.root.add(s);
    this.glows[name] = { s, m, w, h };
  }

  private worldMat(matName: string): THREE.Material {
    if (this.matCache[matName]) return this.matCache[matName];
    const base = MAT_SRGB[matName] ?? [0.72, 0.72, 0.72];
    const col = new THREE.Color().setRGB(base[0], base[1], base[2], THREE.SRGBColorSpace);
    if (base[3]) col.multiplyScalar(base[3]);
    const m = new THREE.MeshLambertMaterial({ color: col, map: this.detailTex[matName] ?? null });
    twoTone(m, 1);
    this.matCache[matName] = m;
    return m;
  }

  private emissiveMat(matName: string): THREE.MeshBasicMaterial {
    if (this.ematCache[matName]) return this.ematCache[matName];
    const m = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: true });
    this.ematCache[matName] = m;
    this.emissives.push({ mat: m, kind: matName });
    return m;
  }

  private applyEmissive(light: LightName) {
    const cfg = EMISSIVE_CFG[light];
    for (const e of this.emissives) {
      const c = cfg[e.kind] ?? ["#ffffff", 1];
      this.tmpC.set(c[0]);
      e.mat.color.setRGB(this.tmpC.r * c[1], this.tmpC.g * c[1], this.tmpC.b * c[1]);
    }
  }

  update(look: FrameLook, frame: number, tau: number, cam: THREE.PerspectiveCamera, scene: THREE.Scene): THREE.Vector3 {
    const L = LIGHTS[look.light] ?? LIGHTS.day;

    // ---------- sky, fog, sun ----------
    scene.background = L.bg === "day" ? this.skyDay : L.bg === "dusk" ? this.skyGolden : this.skyNight;
    scene.backgroundIntensity = L.bgIntensity;
    scene.backgroundRotation.set(L.bgRot[0], L.bgRot[1], L.bgRot[2]);
    this.fog.color.set(L.fog); this.fog.near = L.fogNear; this.fog.far = L.fogFar;
    scene.fog = this.fog;

    cam.getWorldDirection(this.camDir);
    this.camRight.crossVectors(this.camDir, UP).normalize();
    const az = THREE.MathUtils.degToRad(L.az), el = THREE.MathUtils.degToRad(L.el);
    this.sunDir.set(0, 0, 0)
      .addScaledVector(this.camDir, -Math.cos(el) * Math.cos(az))
      .addScaledVector(this.camRight, -Math.cos(el) * Math.sin(az))
      .addScaledVector(UP, Math.sin(el))
      .normalize();
    this.shadowTarget.set(...look.shadowAt);
    this.sun.target.position.copy(this.shadowTarget);
    this.sun.position.copy(this.shadowTarget).addScaledVector(this.sunDir, 80);
    const kb = Math.max(0.6, look.keyBoost ?? 1);
    this.sun.intensity = L.sunI * kb;
    this.sun.color.set(L.sunCol);
    this.sun.shadow.bias = L.bias;
    this.sun.shadow.normalBias = L.normalBias;

    // ---------- visible key light (sun / moon) painted into the sky at a fixed screen point ----------
    const K = L.key;
    if (this.keyKind !== K.kind) {
      this.keyKind = K.kind;
      this.keyDiscMat.map = this.keyDiscTex[K.kind];
      this.keyDiscMat.needsUpdate = true;
    }
    const KDIST = 300;
    const halfH = KDIST * Math.tan(THREE.MathUtils.degToRad(cam.fov * 0.5));
    const halfW = halfH * (cam.aspect || 0.5625);
    const ku = look.keyU ?? K.u, kv = look.keyV ?? K.v;
    const kScale = (look.keyScale ?? 1) * (0.94 + 0.06 * kb);
    this.keyHalo.position.copy(cam.position).addScaledVector(this.camDir, KDIST)
      .addScaledVector(this.camRight, ku * halfW * 0.86)
      .addScaledVector(UP, kv * halfH * 0.86);
    this.keyHalo.scale.set(K.haloSize * 3.0 * kScale, K.haloSize * 3.0 * kScale, 1);
    this.keyHaloMat.color.set(K.haloColor);
    this.keyHaloMat.opacity = Math.min(1, K.haloOp * (look.keyOp ?? 1) * (0.9 + 0.1 * Math.sin(tau * 1.15)));
    this.keyHalo.visible = this.keyHaloMat.opacity > 0.01;
    this.keyDisc.position.copy(this.keyHalo.position);
    const ks = K.size * 3.0 * kScale;
    this.keyDisc.scale.set(ks, ks, 1);
    this.keyDiscMat.opacity = Math.min(1, (look.keyOp ?? 1) * 1.0);
    this.keyDisc.visible = this.keyDiscMat.opacity > 0.01;

    TONE.uLitCol.value.set(...L.lit);
    TONE.uShadeCol.value.set(...L.shade);
    TONE.uShadeLift.value.set(...L.lift);
    TONE.uLambert.value = L.lambert;
    TONE.uSideK.value = L.sideK;
    TONE.uTerm.value = L.term;
    TONE.uSat.value = L.sat;
    TONE.uBounce.value.set(0, 0, 0);
    this.applyEmissive(look.light);

    // ---------- machine / wreck visibility ----------
    const wreck = look.wreck;
    for (const m of this.machine) m.visible = !wreck;
    for (const m of this.wreck) m.visible = wreck;
    if (this.clockText) this.clockText.visible = !wreck;
    const clk = Math.max(0, look.clockPulse);
    const cp = Math.max(0, look.corePulse);
    if (this.clockText && !wreck) {
      const sc = 1 + 0.15 * clk;
      this.clockText.scale.setScalar(sc);
      this.clockText.position.set(CLOCK_PIVOT[0] * (1 - sc), CLOCK_PIVOT[1] * (1 - sc), CLOCK_PIVOT[2] * (1 - sc));
    }

    // ---------- glows ----------
    const gc = GLOW_CFG[look.light];
    const pulseCore = 0.95 + 0.05 * Math.sin(tau * 5.2) + 0.35 * cp;
    const g = this.glows;
    const setG = (name: string, op: number, w: number, h: number, visible = true) => {
      const gl = g[name]; if (!gl) return;
      gl.s.visible = visible && op > 0.002;
      gl.m.opacity = Math.min(1, op);
      gl.s.scale.set(w, h, 1);
    };
    const coreVis = !wreck;
    setG("core", gc.core * pulseCore, 11 * (1 + 0.12 * cp + 0.03 * Math.sin(tau * 4.1)), 11 * (1 + 0.12 * cp + 0.03 * Math.sin(tau * 4.1)), coreVis);
    setG("coreHot", gc.core * 1.05 * (0.9 + 0.45 * cp), 4.8 * (1 + 0.18 * cp), 4.8 * (1 + 0.18 * cp), coreVis);
    setG("pylonL", gc.pylon * (1 + 0.22 * cp), 3.8 * (1 + 0.06 * Math.sin(tau * 6.1)), 3.8 * (1 + 0.06 * Math.sin(tau * 6.1)), coreVis);
    setG("pylonR", gc.pylon * (1 + 0.22 * cp), 3.8 * (1 + 0.06 * Math.sin(tau * 6.1 + 1.4)), 3.8 * (1 + 0.06 * Math.sin(tau * 6.1 + 1.4)), coreVis);
    setG("outerL", gc.outer * (1 + 0.2 * cp), 2.6, 2.6, coreVis);
    setG("outerR", gc.outer * (1 + 0.2 * cp), 2.6, 2.6, coreVis);
    setG("sign", gc.sign * (1 + 0.85 * clk), 12.4 * (1 + 0.05 * clk), 6.4 * (1 + 0.1 * clk), coreVis);
    for (let i = 0; i < LAMP_AT.length; i++) {
      const f = 0.9 + 0.1 * Math.sin(tau * 8.6 + i * 2.1);
      setG(`lamp${i}`, gc.lamp * f, 2.8, 2.8, true);
    }
    setG("castle", gc.castle, 3.6, 3.6, true);
    const age = Math.max(0, look.wreckAge);
    if (wreck) {
      const ef = 0.72 + 0.28 * Math.sin(tau * 4.4);
      setG("wreck", 0.5 * ef * (0.6 + 0.4 * gc.core / 0.88), 6.6, 6.6, true);
    } else {
      setG("wreck", 0, 6.6, 6.6, false);
    }
    this.runeFloor.visible = coreVis;
    this.runeMat.opacity = Math.min(1, gc.rune * (1 + 0.35 * cp));
    this.tmpC.set("#6cffa0");
    this.runeMat.color.copy(this.tmpC);

    // ---------- festoon string lights ----------
    const strBase = gc.string;
    const svis = strBase > 0.01;
    for (const wire of this.stringWires) wire.visible = svis;
    for (const sg of this.stringGlows) {
      const tw = 0.72 + 0.28 * Math.sin(tau * 5.6 + sg.phase);
      sg.m.opacity = Math.min(1, strBase * 0.85 * tw + 0.02);
      const sz = sg.base * (0.9 + 0.14 * tw);
      sg.s.scale.set(sz, sz, 1);
      sg.s.visible = svis;
    }

    // ---------- painted insert boards ----------
    for (const kind of ["tournament", "plan"] as const) {
      const b = this.boards[kind];
      if (!b) continue;
      const on = look.board === kind;
      b.mesh.visible = on; b.twin.visible = on;
      if (!on) continue;
      const spec = look.boardAt ?? (kind === "tournament" ? { x: -1.0, y: 0.02, z: 6.5, h: 10.0 } : { x: 0.5, y: 0.02, z: 5.5, h: 9.5 });
      const H = spec.h, W = H * 0.75;
      const cy = spec.y + H * 0.5;
      b.mesh.position.set(spec.x, cy, spec.z);
      b.mesh.quaternion.copy(cam.quaternion);
      if (spec.tilt) b.mesh.rotateZ(spec.tilt);
      b.mesh.scale.set(W, H, 1);
      const gt = look.cardTint ?? L.cardTint;
      const tk = look.boardTint ?? 1;
      b.mat.color.setRGB(gt[0] * tk, gt[1] * tk, gt[2] * tk);
      b.twin.position.set(spec.x, cy, spec.z);
      b.twin.rotation.set(0, Math.atan2(this.sunDir.x, this.sunDir.z), 0);
      b.twin.scale.set(W, H, 1);
    }

    // ---------- motes (intact) ----------
    const coreLin = 0.25 + 0.75 * (gc.core / 0.88);
    for (let i = 0; i < this.motes.length; i++) {
      const mt = this.motes[i];
      if (wreck) { mt.s.visible = false; continue; }
      const u = ((tau * 0.16 + i / this.motes.length) % 1 + 1) % 1;
      const a = i * 2.399 + tau * 0.42;
      const rad = 2.2 + 3.8 * u;
      const x = MX + Math.cos(a) * rad * 0.82;
      const y = 2.6 + u * 10.8 + 0.25 * Math.sin(a * 2.0);
      const z = MZ + 1.2 + Math.sin(a) * rad * 0.3;
      const sz = (0.55 + u * 1.15) * (1 + 0.25 * cp);
      mt.s.position.set(x, y, z);
      mt.s.scale.set(sz, sz, 1);
      mt.m.opacity = Math.sin(Math.PI * u) ** 0.7 * (0.2 + 0.5 * coreLin) * (1 + 0.4 * cp);
      mt.s.visible = mt.m.opacity > 0.01;
    }

    // ---------- wreck smoke + embers ----------
    for (let i = 0; i < this.smokes.length; i++) {
      const sm = this.smokes[i];
      if (!wreck) { sm.s.visible = false; continue; }
      const life = 2.6 + 1.9 * sm.seed;
      const u = ((age / life + sm.off) % 1 + 1) % 1;
      const an = this.wreckAnchors[sm.anchor];
      const drift = (sm.seed - 0.5) * 2.6;
      sm.s.position.set(
        an[0] + drift * u + 0.5 * Math.sin(u * 5 + sm.seed * 9),
        an[1] + 0.6 + u * (7.6 + 3.6 * sm.seed),
        an[2] + 0.8 * u + 0.4 * Math.cos(u * 4 + sm.seed * 7),
      );
      const sz = 1.7 + 6.2 * Math.sqrt(u);
      sm.s.scale.set(sz * (0.9 + 0.25 * sm.seed), sz, 1);
      sm.m.opacity = 0.5 * (Math.min(1, u * 7) * Math.pow(1 - u, 1.25));
      sm.m.color.set(look.light === "night" ? "#66759f" : look.light === "dusk" ? "#8d6f8e" : "#a8a3ae");
      sm.s.visible = sm.m.opacity > 0.01;
    }
    for (let i = 0; i < this.embers.length; i++) {
      const em = this.embers[i];
      if (!wreck) { em.s.visible = false; continue; }
      const life = 0.9 + 0.9 * em.seed;
      const u = ((age / life + em.off) % 1 + 1) % 1;
      const an = this.wreckAnchors[em.anchor];
      em.s.position.set(
        an[0] + (em.seed - 0.5) * 3.2 + Math.sin(u * 7 + i * 2.1) * 0.55,
        an[1] + 0.3 + u * (3.6 + 2.6 * em.seed),
        an[2] + 0.9 + (em.seed - 0.5) * 1.6,
      );
      const sz = 0.36 + 0.5 * (1 - u) + 0.12 * Math.sin(tau * 20 + i);
      em.s.scale.set(sz, sz, 1);
      em.m.opacity = Math.sin(Math.PI * Math.min(1, u * 1.15)) ** 0.8 * (0.7 + 0.3 * Math.sin(tau * 17 + i * 1.7));
      em.s.visible = em.m.opacity > 0.01;
    }

    // ---------- bursts ----------
    for (let i = 0; i < this.bursts.length; i++) {
      const b = this.bursts[i];
      const spec = look.bursts[i];
      if (!spec) { b.s.visible = false; continue; }
      const t = Math.max(0, Math.min(1, spec.t));
      b.s.visible = true;
      b.s.position.set(spec.x, spec.y, spec.z);
      const sz = spec.size * (0.4 + 0.8 * Math.sqrt(t));
      b.s.scale.set(sz, sz, 1);
      b.m.color.setRGB(spec.color[0], spec.color[1], spec.color[2]);
      b.m.opacity = Math.pow(1 - t, 1.45) * (spec.alpha ?? 1);
      b.m.rotation = (spec.seed ?? i * 0.7) * 1.3 + t * 0.7;
    }

    // ---------- additive ground rings ----------
    for (let i = 0; i < this.rings.length; i++) {
      const rg = this.rings[i];
      const spec = look.rings?.[i];
      if (!spec || spec.op <= 0.005) { rg.mesh.visible = false; continue; }
      rg.mesh.visible = true;
      rg.mesh.position.set(spec.x, spec.y, spec.z);
      rg.mesh.scale.set(spec.r * 2, 1, spec.r * 2);
      rg.mat.color.setRGB(spec.color[0], spec.color[1], spec.color[2]);
      rg.mat.opacity = Math.min(1, spec.op);
    }

    // ---------- cast + energy auras ----------
    this.cast.update(look.cast, tau, cam, this.sunDir, L, look.cardTint, look.ghosts ?? []);
    const aG = Math.max(0, look.auraG ?? 0), aD = Math.max(0, look.auraD ?? 0);
    for (const a of this.auraGold) a.s.visible = false;
    for (const a of this.auraGreen) a.s.visible = false;
    let nG = 0, nD = 0;
    for (let i = 0; i < this.cast.lastOn.length; i++) {
      if (!this.cast.lastOn[i]) continue;
      const hero = this.cast.lastHero[i];
      const strength = hero === "goku" ? aG : hero === "doom" ? aD : 0;
      if (strength <= 0.01) continue;
      const pool = hero === "goku" ? this.auraGold : this.auraGreen;
      const idx = hero === "goku" ? nG++ : nD++;
      if (idx >= pool.length) continue;
      const a = pool[idx];
      const H = this.cast.lastH[i];
      const base = this.cast.lastPos[i];
      const fl = 0.5 + 0.5 * Math.sin(tau * 9.0 + i * 1.7);
      const grow = (0.9 + 0.16 * Math.min(1, strength)) * (1 + 0.04 * fl);
      a.s.visible = true;
      a.s.position.set(base.x + this.camDir.x * 0.55, base.y + H * (0.5 + 0.03 * fl), base.z + this.camDir.z * 0.55);
      a.s.scale.set(H * 1.02 * grow, H * 1.46 * grow, 1);
      a.m.opacity = Math.min(1, 0.86 * strength * (0.86 + 0.14 * fl));
    }

    this.focus.set(...look.focusAt);
    return this.focus;
  }
}

// ============================================================================
//  Loader
// ============================================================================
export { DoomWorld as DoomWorldRick };
export async function loadDoomWorldRick(): Promise<DoomWorld> {
  const texLoader = new THREE.TextureLoader();
  const gltfLoader = new GLTFLoader();
  const [detailTex, gltf, skyDay, skyGolden] = await Promise.all([
    loadDetailTextures(),
    gltfLoader.loadAsync(staticFile("models/doomstadt.glb")),
    texLoader.loadAsync(staticFile("sky/sky_day.jpg")),
    texLoader.loadAsync(staticFile("sky/sky_golden.jpg")),
  ]);
  for (const s of [skyDay, skyGolden]) {
    s.mapping = THREE.EquirectangularReflectionMapping;
    s.colorSpace = THREE.SRGBColorSpace;
  }
  const skyNight = makeNightSky();
  return new DoomWorld(gltf as unknown as { scene: THREE.Object3D }, detailTex, skyDay, skyGolden, skyNight);
}
