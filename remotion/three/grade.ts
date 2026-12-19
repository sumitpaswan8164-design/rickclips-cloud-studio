// Colour grade for the Emu War short — Australian Wheatbelt palette
// Same Effect structure as bridge, re-fitted for harsh spring sun + golden hour.
import { Effect, BlendFunction } from "postprocessing";
import { Uniform, Vector3, Vector2 } from "three";

const frag = /* glsl */ `
uniform float gradeKy[7];
uniform float gradeKm[7];
uniform vec3 gradeSat;      // x = shadows, y = mids, z = highlights
uniform vec3 gradeTintS;    // zero-luma RGB offsets (sRGB-encoded units)
uniform vec3 gradeTintM;
uniform vec3 gradeTintH;
uniform vec2 gradeVig;      // x = strength k, y = start radius r0
uniform float gradeAmount;

vec3 gradeEncode(vec3 c) {   // linear -> sRGB
  c = clamp(c, 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
}
vec3 gradeDecode(vec3 c) {   // sRGB -> linear
  return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), c));
}
float gradeHermite(float v, float x0, float x1, float y0, float y1, float m0, float m1) {
  float h = x1 - x0, t = (v - x0) / h, t2 = t * t, t3 = t2 * t;
  return (2.0 * t3 - 3.0 * t2 + 1.0) * y0 + (t3 - 2.0 * t2 + t) * h * m0 + (-2.0 * t3 + 3.0 * t2) * y1 + (t3 - t2) * h * m1;
}
float gradeCurve(float v) {
  v = clamp(v, 0.0, 1.0);
  if (v < 0.1)  return gradeHermite(v, 0.0, 0.1, gradeKy[0], gradeKy[1], gradeKm[0], gradeKm[1]);
  if (v < 0.25) return gradeHermite(v, 0.1, 0.25, gradeKy[1], gradeKy[2], gradeKm[1], gradeKm[2]);
  if (v < 0.5)  return gradeHermite(v, 0.25, 0.5, gradeKy[2], gradeKy[3], gradeKm[2], gradeKm[3]);
  if (v < 0.75) return gradeHermite(v, 0.5, 0.75, gradeKy[3], gradeKy[4], gradeKm[3], gradeKm[4]);
  if (v < 0.9)  return gradeHermite(v, 0.75, 0.9, gradeKy[4], gradeKy[5], gradeKm[4], gradeKm[5]);
  return gradeHermite(v, 0.9, 1.0, gradeKy[5], gradeKy[6], gradeKm[5], gradeKm[6]);
}

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec3 src = gradeEncode(inputColor.rgb);
  vec3 c = vec3(gradeCurve(src.r), gradeCurve(src.g), gradeCurve(src.b));
  const vec3 W = vec3(0.2126, 0.7152, 0.0722);
  float y = dot(c, W);
  float wS = 1.0 - smoothstep(0.0, 0.55, y);
  float wH = smoothstep(0.45, 1.0, y);
  float wM = 1.0 - wS - wH;
  float s = gradeSat.y + (gradeSat.x - gradeSat.y) * wS + (gradeSat.z - gradeSat.y) * wH;
  c = vec3(y) + s * (c - vec3(y));
  c += wS * gradeTintS + wM * gradeTintM + wH * gradeTintH;
  vec2 p = uv * 2.0 - 1.0;
  float r = length(p) * 0.70710678;
  c *= 1.0 - gradeVig.x * smoothstep(gradeVig.y, 1.0, r);
  c = clamp(c, 0.0, 1.0);
  outputColor = vec4(gradeDecode(mix(src, c, gradeAmount)), inputColor.a);
}`;

// BT.709 zero-luma chroma basis (sRGB-encoded units): unit Cb and unit Cr as RGB offsets with Y' unchanged
const E_CB: [number, number, number] = [0.0, -0.18733, 1.8556];
const E_CR: [number, number, number] = [1.5748, -0.46813, 0.0];
export const tintRGB = (cb: number, cr: number) =>
  new Vector3(cb * E_CB[0] + cr * E_CR[0], cb * E_CB[1] + cr * E_CR[1], cb * E_CB[2] + cr * E_CR[2]);

export const KX = [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1];
export function monoTangents(ky: number[]): number[] {
  const n = KX.length, h: number[] = [], d: number[] = [], m = new Array(n).fill(0);
  for (let k = 0; k < n - 1; k++) { h.push(KX[k + 1] - KX[k]); d.push((ky[k + 1] - ky[k]) / h[k]); }
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let k = 1; k < n - 1; k++) {
    if (d[k - 1] * d[k] <= 0) { m[k] = 0; continue; }
    const w1 = 2 * h[k] + h[k - 1], w2 = h[k] + 2 * h[k - 1];
    m[k] = (w1 + w2) / (w1 / d[k - 1] + w2 / d[k]);
  }
  return m;
}

export type GradeParams = {
  ky: number[];
  sat: [number, number, number];
  tintS: [number, number]; tintM: [number, number]; tintH: [number, number];
  vig: [number, number];
};

export class GradeEffect extends Effect {
  constructor(p: GradeParams, amount = 1) {
    super("GradeEffect", frag, {
      blendFunction: BlendFunction.NORMAL,
      uniforms: new Map<string, Uniform>([
        ["gradeKy", new Uniform(p.ky.slice())],
        ["gradeKm", new Uniform(monoTangents(p.ky))],
        ["gradeSat", new Uniform(new Vector3(...p.sat))],
        ["gradeTintS", new Uniform(tintRGB(...p.tintS))],
        ["gradeTintM", new Uniform(tintRGB(...p.tintM))],
        ["gradeTintH", new Uniform(tintRGB(...p.tintH))],
        ["gradeVig", new Uniform(new Vector2(...p.vig))],
        ["gradeAmount", new Uniform(amount)],
      ]),
    });
  }
  set(p: GradeParams, q?: GradeParams, t = 0) {
    const L = (a: number, b: number) => a + (b - a) * t;
    const r: GradeParams = q ? {
      ky: p.ky.map((v, i) => L(v, q.ky[i])),
      sat: [L(p.sat[0], q.sat[0]), L(p.sat[1], q.sat[1]), L(p.sat[2], q.sat[2])],
      tintS: [L(p.tintS[0], q.tintS[0]), L(p.tintS[1], q.tintS[1])], tintM: [L(p.tintM[0], q.tintM[0]), L(p.tintM[1], q.tintM[1])],
      tintH: [L(p.tintH[0], q.tintH[0]), L(p.tintH[1], q.tintH[1])], vig: [L(p.vig[0], q.vig[0]), L(p.vig[1], q.vig[1])],
    } : p;
    const u = this.uniforms;
    u.get("gradeKy")!.value = r.ky.slice();
    u.get("gradeKm")!.value = monoTangents(r.ky);
    (u.get("gradeSat")!.value as Vector3).set(...r.sat);
    u.get("gradeTintS")!.value = tintRGB(...r.tintS);
    u.get("gradeTintM")!.value = tintRGB(...r.tintM);
    u.get("gradeTintH")!.value = tintRGB(...r.tintH);
    (u.get("gradeVig")!.value as Vector2).set(...r.vig);
  }
  get amount() { return this.uniforms.get("gradeAmount")!.value as number; }
  set amount(v: number) { this.uniforms.get("gradeAmount")!.value = v; }
}

// --- Australian Wheatbelt presets ---
// Day: harsh spring sun, lifted shadows (no crushed blacks), warm wheat mids, pale blue sky
export const GRADE_DAY: GradeParams = {
  ky: [0.015, 0.1, 0.29, 0.58, 0.84, 0.96, 1],     // crisp S, lifted toe (no crushed ink)
  sat: [1.03, 1.07, 1.02],                            // gentle colour pop, sky-blue shadows
  tintS: [0.034, 0.006],                              // shadows: blue-violet
  tintM: [-0.002, 0.004],                             // mids: faint warm
  tintH: [-0.008, 0.012],                             // highlights: warm cream
  vig: [0.2, 0.42],
};

// Golden: warm sunset, blue-violet shadows, orange highlights
export const GRADE_GOLDEN: GradeParams = {
  ky: [0.01, 0.09, 0.27, 0.56, 0.82, 0.94, 1],
  sat: [0.98, 1.03, 1.0],                             // warm gold without going neon
  tintS: [0.04, 0.022],                              // shadows: blue-violet
  tintM: [0.005, 0.004],                              // mids: warm
  tintH: [-0.006, 0.012],                              // highlights: orange
  vig: [0.22, 0.4],
};

// Dusk: warm sunset, violet shadows, deeper contrast than day (Doomstadt shots 3-4)
export const GRADE_DUSK: GradeParams = {
  ky: [0.008, 0.085, 0.26, 0.56, 0.83, 0.95, 1],
  sat: [1.02, 1.08, 1.03],
  tintS: [0.045, 0.034],                              // shadows: violet-blue
  tintM: [0.01, 0.004],                               // mids: warm
  tintH: [-0.006, 0.016],                             // highlights: hot orange-cream
  vig: [0.26, 0.38],
};

// Night: moonlit blue world, lit windows and runes carry the warm/cool accents (shots 5-6)
export const GRADE_NIGHT: GradeParams = {
  ky: [0.0, 0.07, 0.2, 0.47, 0.77, 0.94, 1],
  sat: [1.04, 1.1, 1.04],
  tintS: [0.018, 0.058],                              // deep ink-blue shadows
  tintM: [0.022, 0.012],                              // mids lean indigo
  tintH: [0.006, 0.002],                              // highlights: moonlit
  vig: [0.36, 0.34],
};

export type LightTag = "day" | "golden" | "dusk" | "night";
export const GRADES: Record<LightTag, GradeParams> = {
  day: GRADE_DAY, golden: GRADE_GOLDEN, dusk: GRADE_DUSK, night: GRADE_NIGHT,
};
export const GRADE_STRENGTH: Record<LightTag, number> = { day: 1, golden: 1, dusk: 1, night: 1 };

export function gradeFor(fx: GradeEffect, light: LightTag) {
  const tag = fx as unknown as { _light?: string };
  if (tag._light !== light) { fx.set(GRADES[light]); tag._light = light; }
  fx.amount = GRADE_STRENGTH[light];
}

// ── Rick's Clips grade presets (vertical 9:16, measured targets) ─────────────
// Measured targets: mean ~110, p1≈23.5, p5≈39, p50≈104, p95≈199, ~28.5% <64, 0.5% >250
// sat median ~116, warm highlights +20, cool shadows −10 (shadow RGB≈35,29,43)
// grain ~3.8, vignette ~−26 (range −12..−58), one warm + one cool hue pair, no flat sky

export const GRADE_DAY_RICK: GradeParams = {
  ky: [0.022, 0.11, 0.30, 0.58, 0.84, 0.96, 1],       // lifted toe (p1~23.5), crisp S
  sat: [1.22, 1.25, 1.22],                             // higher sat for target 116
  tintS: [-0.015, -0.020],                             // shadows: reduce blue, add warm (shadow RGB≈35,29,43)
  tintM: [0.002, 0.004],                               // mids: near-neutral
  tintH: [-0.006, 0.010],                              // highlights: warm +20 (yellow-cream)
  vig: [0.04, 0.42],                                   // reduced vignette
};

export const GRADE_DUSK_RICK: GradeParams = {
  ky: [0.018, 0.10, 0.28, 0.56, 0.83, 0.95, 1],
  sat: [1.08, 1.12, 1.08],                             // reduced sat
  tintS: [-0.010, -0.015],                             // shadows: reduce blue-violet
  tintM: [0.006, 0.004],                               // mids: slight warm
  tintH: [-0.005, 0.012],                              // highlights: warm orange-cream
  vig: [0.04, 0.40],                                   // reduced vignette
};

export const GRADE_NIGHT_RICK: GradeParams = {
  ky: [0.008, 0.08, 0.22, 0.48, 0.78, 0.94, 1],
  sat: [1.02, 1.06, 1.02],                             // further reduced sat
  tintS: [-0.015, 0.005],                              // deep shadows, reduce blue
  tintM: [0.015, 0.008],                               // mids: indigo
  tintH: [0.004, 0.001],                               // highlights: moonlit cool
  vig: [0.01, 0.38],                                   // minimal vignette
};

export type LightTagRick = "dayRick" | "duskRick" | "nightRick";
export const GRADES_RICK: Record<LightTagRick, GradeParams> = {
  dayRick: GRADE_DAY_RICK,
  duskRick: GRADE_DUSK_RICK,
  nightRick: GRADE_NIGHT_RICK,
};
export const GRADE_STRENGTH_RICK: Record<LightTagRick, number> = { dayRick: 1, duskRick: 1, nightRick: 1 };

export function gradeForRick(fx: GradeEffect, light: LightTagRick) {
  const tag = fx as unknown as { _light?: string };
  if (tag._light !== light) { fx.set(GRADES_RICK[light]); tag._light = light; }
  fx.amount = GRADE_STRENGTH_RICK[light];
}