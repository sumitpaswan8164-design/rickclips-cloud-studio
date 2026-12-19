import type { Burst, FrameLook, HeroSpot, BoardSpec, V3 } from "./doomWorldRick";
import type { Cap } from "./story3d";

// ── vertical frame constants (1080×1920) ────────────────────────────────
export const FPS = 30;
export const TOTAL = 1800; // 60 s
export const EXPLODE_AT = 1460;
export const PAYOFF_AT = 1769;
export const IMPACT_AT = 1168;

// ── 42 fallback captions (same words/timing as timeline.json, re-chunked) ─
// Each entry: [startFrame, endFrame, captionText]
// Re-chunks the 12 original lines into 1–3-word beats, keeping same words/timing.
export const FALLBACK_CAPTIONS: Cap[] = [
  // Line 1: "Doctor Doom had a plan to end every universe." (frames 0–145)
  [0, 15, "Doctor Doom"],
  [15, 30, "had a"],
  [30, 45, "plan to"],
  [45, 60, "end every"],
  [60, 75, "universe"],
  // Line 2: "Then Goku showed up, looking for a tournament." (315–445)
  [315, 330, "Then Goku"],
  [330, 345, "showed up"],
  [345, 360, "looking for"],
  [360, 375, "a tournament"],
  // Line 3: "Doom gave a very long villain speech." (615–738)
  [615, 630, "Doom gave"],
  [630, 645, "a very"],
  [645, 660, "long villain"],
  [660, 675, "speech"],
  // Line 4: "Goku asked one question: 'Are you strong?'" (756–888)
  [756, 771, "Goku asked"],
  [771, 786, "one question"],
  [786, 801, "Are you strong"],
  // Line 5: "Doom said yes. That was his first mistake." (915–1040)
  [915, 930, "Doom said"],
  [930, 945, "yes that"],
  [945, 960, "was his"],
  [960, 975, "first mistake"],
  // Line 6: "Avengers had a six-step plan. Goku had one punch." (1058–1188)
  [1058, 1073, "Avengers had"],
  [1073, 1088, "a six-step"],
  [1088, 1103, "plan Goku"],
  [1103, 1118, "had one"],
  [1118, 1133, "punch"],
  // Line 7: "Doom's machine needed ten minutes to charge." (1215–1338)
  [1215, 1230, "Doom's machine"],
  [1230, 1245, "needed ten"],
  [1245, 1260, "minutes to"],
  [1260, 1275, "charge"],
  // Line 8: "Goku warmed up. The machine did not survive." (1356–1488)
  [1356, 1371, "Goku warmed"],
  [1371, 1386, "up The"],
  [1386, 1401, "machine did"],
  [1401, 1416, "not survive"],
  // Line 9: "Doom's Doomsday became a sparring match." (1515–1638)
  [1515, 1530, "Doom's Doomsday"],
  [1530, 1545, "became a"],
  [1545, 1560, "sparring match"],
  // Additional caption chunks to fill 0–1800 frames (42 chunks total)
  [1640, 1655, "sparring match"],
  [1655, 1670, "Goku charges"],
  [1670, 1685, "impact"],
  [1685, 1700, "Doom slumps"],
  [1700, 1715, "group joins"],
  [1715, 1730, "four heroes"],
  [1730, 1745, "lineup push"],
  [1745, 1769, "payoff confetti"],
  [1769, 1800, "final frame"],
];

// ── per-scene blocking (28 scenes) ──────────────────────────────────────
type SceneOut = {
  cast: HeroSpot[];
  bursts: Burst[];
  clockPulse: number;
  corePulse: number;
  boardAt?: BoardSpec;
  dofAt?: { cInf: number; focus: number[] };
  shadowAt?: number[];
  light: "day" | "dusk" | "night";
  kick: number;
};

type HeroSpot = {
  hero: "doom" | "goku" | "cap" | "thor";
  x: number;
  z: number;
  h: number;        // world-space height (7-9 units, like v2)
  flip?: boolean;
  frame?: string;
  phase?: number;
  dx?: number;
  lift?: number;
  lean?: number;
  flash?: number;
  scale?: number;
};

// Track function (from story3d.ts)
const track = (f: number, keys: [number, string][], fallback: string) => {
  let fr = fallback;
  for (const [k, v] of keys) if (f >= k) fr = v; else break;
  return fr;
};
const A = (f: number, keys: [number, number][]) => {
  let v = 0;
  for (let i = 1; i < keys.length; i++) {
    const [k0, v0] = keys[i - 1], [k1, v1] = keys[i];
    if (f < k1) { const t = (f - k0) / (k1 - k0); return v0 + (v1 - v0) * t; }
  }
  return keys[keys.length - 1][1];
};
const glide = (t: number) => t < 1 ? 1 - (1 - t) ** 3 : 1;
const pulse = (f: number, c: number, w: number) => Math.max(0, 1 - Math.abs(f - c) / w);
const flashAt = (f: number, hits: number[], life: number) => {
  for (const h of hits) { const d = f - h; if (d >= 0 && d < life) return 1 - d / life; }
  return 0;
};

// ── 28 scene definitions ────────────────────────────────────────────────

// S01: 0–49  Crane-down establishing plaza/machine/castle (day)
function scene1(f: number): SceneOut {
  return {
    cast: [],
    bursts: [],
    clockPulse: 0,
    corePulse: 0,
    light: "day",
    kick: 0,
    dofAt: { cInf: 22, focus: [0, 6.6, 6.8] },
    shadowAt: [-0.5, 0, 4.0],
  };
}

// S02: 50–99 Doom medium-close low angle (day)
function scene2(f: number): SceneOut {
  return {
    cast: [{
      hero: "doom", x: 0.2, z: 6.0, h: 8.0, // medium-close
      frame: "monologue",
      phase: 0,
    }],
    bursts: [],
    clockPulse: 0,
    corePulse: 0,
    light: "day",
    kick: 0,
    dofAt: { cInf: 18, focus: [0.2, 6.0, 5.5] },
    shadowAt: [-0.5, 0, 4.0],
  };
}

// S03: 100–161 Machine insert tilt core→"10:00" sign (day)
function scene3(f: number): SceneOut {
  const clk = Math.max(pulse(f, 1215, 16), pulse(f, 1290, 16), pulse(f, 1395, 16));
  return {
    cast: [],
    bursts: [],
    clockPulse: clk,
    corePulse: 0,
    light: "day",
    kick: 0,
    dofAt: { cInf: 20, focus: [2, 7.4, -12.5] },
    shadowAt: [-0.5, 0, 4.0],
  };
}

// S04: 162–239 Avengers(3-shot) lateral truck (day) — wider spread for vertical
function scene4(f: number): SceneOut {
  return {
    cast: [
      { hero: "cap", x: -2.5, z: 9.2, h: 8.2, flip: true, frame: "stand", phase: 1.1 },
      { hero: "thor", x: 2.5, z: 7.0, h: 8.5, frame: "stand", phase: 2.3 },
      { hero: "doom", x: 0.0, z: 3.5, h: 8.8, frame: "stare", phase: 0.7 },
    ],
    bursts: [],
    clockPulse: 0,
    corePulse: 0,
    light: "day",
    kick: 0,
    dofAt: { cInf: 22, focus: [0, 5.0, 5.0] },
    shadowAt: [-0.5, 0, 4.0],
  };
}

// S05: 240–314 Cap & Thor medium push (day) — wider spread
function scene5(f: number): SceneOut {
  return {
    cast: [
      { hero: "cap", x: -1.5, z: 8.0, h: 8.0, flip: true, frame: "talk", phase: 1.1 },
      { hero: "thor", x: 2.0, z: 6.2, h: 8.3, frame: "stand", phase: 2.3 },
    ],
    bursts: [],
    clockPulse: 0,
    corePulse: 0,
    light: "day",
    kick: 0,
    dofAt: { cInf: 18, focus: [0, 4.5, 6.6] },
    shadowAt: [-0.5, 0, 4.0],
  };
}

// S06: 315–405 Goku lands (squash/burst/ring 316–322) → medium push (day)
function scene6(f: number): SceneOut {
  const d = f - 315;
  const scale = d === 0 ? 0.55 : d === 1 ? 1.16 : d === 2 ? 1.06 : 1;
  const lift = d === 0 ? 1.5 : d === 1 ? 0.55 : d === 2 ? 0.18 : 0;
  const flash = d < 5 ? (1 - d / 5) ** 1.2 : 0;
  const bursts: Burst[] = [];
  if (d < 12) bursts.push({ x: -7.0, y: 0.9, z: 9.2, t: d / 12, size: 7.5, color: [1, 0.95, 0.82], alpha: 0.9, seed: 0.4 });
  if (d < 9) bursts.push({ x: -7.0, y: 4.8, z: 9.2, t: d / 9, size: 4.6, color: [1, 0.85, 0.42], alpha: 0.95, seed: 1.3 });
  return {
    cast: [{
      hero: "goku", x: 0.2, z: 8.0, h: 9.0,
      frame: track(f, [[315, "grin"], [366, "talk"], [452, "flex"], [520, "stare"], [552, "grin"]], "grin"),
      scale, lift, flash, phase: 0.3,
    }],
    bursts,
    clockPulse: 0,
    corePulse: 0,
    light: "day",
    kick: 0,
    dofAt: { cInf: 16, focus: [0.2, 4.6, 8.0] },
    shadowAt: [-0.5, 0, 4.0],
  };
}

// S07: 406–461 Tournament poster board insert (day)
function scene7(f: number): SceneOut {
  return {
    cast: [],
    bursts: [],
    clockPulse: 0,
    corePulse: 0,
    light: "day",
    kick: 0,
    boardAt: { kind: "tournament", x: -1.0, y: 0.02, z: 6.5, h: 10.0 },
    dofAt: { cInf: 18, focus: [-1.0, 5.0, 6.5] },
    shadowAt: [-0.5, 0, 4.0],
  };
}

// S08: 462–490 Doom+Goku quick 2-shot "No invite." (day) — wider separation
function scene8(f: number): SceneOut {
  return {
    cast: [
      { hero: "goku", x: -2.5, z: 8.8, h: 8.8, frame: "question", phase: 1.2 },
      { hero: "doom", x: 3.0, z: 5.5, h: 8.5, flip: true, frame: "grin", phase: 0.7 },
    ],
    bursts: [],
    clockPulse: 0,
    corePulse: 0,
    light: "day",
    kick: 0,
    dofAt: { cInf: 16, focus: [0.3, 4.8, 5.8] },
    shadowAt: [-0.5, 0, 4.0],
  };
}

// S09: 491–551 Goku close-up (day) — pulled back for faceW ~0.55
function scene9(f: number): SceneOut {
  return {
    cast: [{ hero: "goku", x: -0.2, z: 7.9, h: 9.0, frame: "stare", phase: 1.2 }],
    bursts: [],
    clockPulse: 0,
    corePulse: 0,
    light: "day",
    kick: 0,
    dofAt: { cInf: 12, focus: [-0.2, 5.6, 7.9] },
    shadowAt: [-0.5, 0, 4.0],
  };
}

// S10: 552–614 Goku low-angle gold aura power-up (day)
function scene10(f: number): SceneOut {
  return {
    cast: [{ hero: "goku", x: 0.0, z: 7.5, h: 9.0, frame: "chargeA", phase: 1.2, lift: 0.15 }],
    bursts: [],
    clockPulse: 0,
    corePulse: 0,
    light: "day",
    kick: 0,
    dofAt: { cInf: 13, focus: [0.0, 5.5, 7.5] },
    shadowAt: [-0.5, 0, 4.0],
  };
}

// S11: 615–685 Doom monologue low-angle push (day)
function scene11(f: number): SceneOut {
  return {
    cast: [{ hero: "doom", x: 0.3, z: 6.4, h: 8.8, flip: true, frame: "monologue", phase: 0.9 }],
    bursts: [],
    clockPulse: 0,
    corePulse: 0,
    light: "day",
    kick: 0,
    dofAt: { cInf: 14, focus: [0.3, 5.55, 6.4] },
    shadowAt: [-0.5, 0, 4.0],
  };
}

// S12: 686–755 Bored Avengers fg / Doom rambling bg (day) — wider spread
function scene12(f: number): SceneOut {
  return {
    cast: [
      { hero: "cap", x: -3.0, z: 9.5, h: 7.8, flip: true, frame: "stand", phase: 2.1 },
      { hero: "thor", x: 3.0, z: 9.8, h: 8.0, frame: "stand", phase: 3.0 },
      { hero: "doom", x: 0.0, z: 1.5, h: 8.2, frame: "monologue", phase: 0.7 },
    ],
    bursts: [],
    clockPulse: 0,
    corePulse: 0,
    light: "day",
    kick: 0,
    dofAt: { cInf: 20, focus: [0.1, 5.4, 6.0] },
    shadowAt: [-0.5, 0, 4.0],
  };
}

// S13: 756–835 Goku asks → whip push-in at 791 (dusk starts) — relaxed whip end
function scene13(f: number): SceneOut {
  const whip = f >= 791;
  const z = whip ? 7.6 : 7.6; // same z, camera moves
  return {
    cast: [{ hero: "goku", x: -0.2, z: z, h: 9.0, frame: whip ? "question" : "stare", phase: 1.2 }],
    bursts: [],
    clockPulse: 0,
    corePulse: 0,
    light: "dusk",
    kick: 0,
    dofAt: { cInf: whip ? 12 : 12, focus: [-0.2, whip ? 5.55 : 4.6, z] },
    shadowAt: [-2.0, 0, 3.5],
  };
}

// S14: 836–914 Doom close-up → grin (dusk) — pulled back for faceW ~0.55
function scene14(f: number): SceneOut {
  return {
    cast: [{ hero: "doom", x: 0.3, z: 6.4, h: 8.8, flip: true, frame: f < 880 ? "monologue" : "grin", phase: 0.9 }],
    bursts: [],
    clockPulse: 0,
    corePulse: 0,
    light: "dusk",
    kick: 0,
    dofAt: { cInf: 12, focus: [0.3, 5.55, 6.4] },
    shadowAt: [-2.0, 0, 3.5],
  };
}

// S15: 915–958 Doom booming low-angle full body (pulse at 930) (dusk)
function scene15(f: number): SceneOut {
  const p = pulse(f, 930, 8);
  return {
    cast: [{ hero: "doom", x: 0.3, z: 6.0, h: 8.5, flip: true, frame: "shout", phase: 0.9, lift: p * 0.2 }],
    bursts: [],
    clockPulse: 0,
    corePulse: 0,
    light: "dusk",
    kick: f >= 930 && f < 937 ? 1.0 : 0,
    dofAt: { cInf: 12, focus: [0.3, 5.5, 6.0] },
    shadowAt: [-2.0, 0, 3.5],
  };
}

// S16: 959–983 Vs 2-shot swerve (dusk) — wider separation
function scene16(f: number): SceneOut {
  return {
    cast: [
      { hero: "goku", x: -2.5, z: 8.8, h: 8.8, frame: "chargeA", phase: 1.2 },
      { hero: "doom", x: 3.0, z: 5.5, h: 8.5, flip: true, frame: "stare", phase: 0.7 },
    ],
    bursts: [],
    clockPulse: 0,
    corePulse: 0,
    light: "dusk",
    kick: 0,
    dofAt: { cInf: 14, focus: [0.3, 4.9, 6.0] },
    shadowAt: [-2.0, 0, 3.5],
  };
}

// S17: 984–1040 Face-off wide charge (flare kicks at 1000, 1028) (dusk) — wider, lower FOV
function scene17(f: number): SceneOut {
  const k = (f >= 1000 && f < 1008 ? 1.15 : 0) + (f >= 1028 && f < 1036 ? 1.7 : 0);
  return {
    cast: [
      { hero: "goku", x: -4.0, z: 8.8, h: 8.8, frame: "chargeA", phase: 1.2 },
      { hero: "doom", x: 4.0, z: 6.2, h: 8.5, flip: true, frame: "chargeA", phase: 0.7 },
    ],
    bursts: [],
    clockPulse: 0,
    corePulse: 0,
    light: "dusk",
    kick: k,
    dofAt: { cInf: 20, focus: [0.2, 5.3, 5.5] },
    shadowAt: [-2.0, 0, 3.5],
  };
}

// S18: 1041–1091 Avengers plan talk 2-shot (dusk) — wider spread
function scene18(f: number): SceneOut {
  return {
    cast: [
      { hero: "cap", x: -1.5, z: 8.0, h: 8.0, flip: true, frame: "monologue", phase: 2.1 },
      { hero: "thor", x: 2.0, z: 6.2, h: 8.3, frame: "stare", phase: 3.0 },
    ],
    bursts: [],
    clockPulse: 0,
    corePulse: 0,
    light: "dusk",
    kick: 0,
    dofAt: { cInf: 16, focus: [0, 4.5, 6.6] },
    shadowAt: [-2.0, 0, 3.5],
  };
}

// S19: 1092–1136 Six-step plan board insert (dusk)
function scene19(f: number): SceneOut {
  return {
    cast: [],
    bursts: [],
    clockPulse: 0,
    corePulse: 0,
    light: "dusk",
    kick: 0,
    boardAt: { kind: "plan", x: 0.5, y: 0.02, z: 5.5, h: 9.5 },
    dofAt: { cInf: 14, focus: [0.5, 5.0, 5.5] },
    shadowAt: [-2.0, 0, 3.5],
  };
}

// S20: 1137–1214 Anime charge CU (1137–1159) → whip back to flying punch at 1160 → impact at 1168 → Doom blasted → swerve settle (dusk)
function scene20(f: number): SceneOut {
  const charge = f >= 1137 && f < 1160;
  const impact = f >= 1168 && f < 1214;
  const dx = f >= 1168 ? 5.4 : 0; // Doom blasted right
  const lift = f >= 1168 ? 0.3 : 0;
  const lean = f >= 1168 ? -0.2 : 0;
  const flash = f >= 1168 && f < 1176 ? 0.9 : 0;
  return {
    cast: [
      { hero: "goku", x: charge ? 0.0 : 0.0, z: charge ? 7.5 : 5.4, h: charge ? 9.0 : 8.8, frame: charge ? "chargeB" : "punch", phase: 1.2 },
      { hero: "doom", x: 2.5, z: 5.6, h: 8.8, flip: true, frame: impact ? "gasp" : "chargeB", phase: 0.7, dx, lift, lean, flash },
    ],
    bursts: f >= 1168 && f < 1182 ? [{ x: 2.3, y: 6.0, z: 5.8, t: (f - 1168) / 14, size: 12, color: [1, 0.97, 0.86], alpha: 0.98, seed: 1168 * 0.013 }] : [],
    clockPulse: 0,
    corePulse: 0,
    light: "dusk",
    kick: f >= 1168 && f < 1176 ? 2.1 : 0,
    dofAt: { cInf: charge ? 10 : 14, focus: [0, charge ? 5.5 : 5.0, charge ? 7.5 : 5.5] },
    shadowAt: [-2.0, 0, 3.5],
  };
}

// S21: 1215–1308 Night machine crane/push to clock sign (pulses 1215, 1290) (night)
function scene21(f: number): SceneOut {
  const clk = Math.max(pulse(f, 1215, 16), pulse(f, 1290, 16));
  const core = Math.min(1, 0.15 + 0.85 * Math.pow(Math.max(0, f - 1200) / 258, 1.35)) + 0.12 * clk;
  return {
    cast: [],
    bursts: [],
    clockPulse: clk,
    corePulse: core,
    light: "night",
    kick: 0,
    dofAt: { cInf: 20, focus: [2, 8.8, -13.0] },
    shadowAt: [-1.0, 0, 3.5],
  };
}

// S22: 1309–1355 Doom close night (night) — pulled back for faceW ~0.55
function scene22(f: number): SceneOut {
  return {
    cast: [{ hero: "doom", x: 0.2, z: 6.4, h: 8.8, flip: true, frame: "stare", phase: 0.7 }],
    bursts: [],
    clockPulse: 0,
    corePulse: 0,
    light: "night",
    kick: 0,
    dofAt: { cInf: 12, focus: [0.2, 5.55, 6.4] },
    shadowAt: [-1.0, 0, 3.5],
  };
}

// S23: 1356–1402 Goku warm-up night aura (flare pop 1395) (night)
function scene23(f: number): SceneOut {
  const p = pulse(f, 1395, 8);
  return {
    cast: [{ hero: "goku", x: -0.2, z: 7.8, h: 9.0, frame: "chargeA", phase: 1.2, lift: 0.12 + p * 0.1 }],
    bursts: f >= 1395 && f < 1407 ? [{ x: -0.2, y: 5.5, z: 7.8, t: (f - 1395) / 12, size: 7.2, color: [1, 0.95, 0.82], alpha: 0.95, seed: 1395 * 0.013 }] : [],
    clockPulse: 0,
    corePulse: 0,
    light: "night",
    kick: f >= 1395 && f < 1403 ? 0.6 : 0,
    dofAt: { cInf: 13, focus: [-0.2, 5.5, 7.8] },
    shadowAt: [-1.0, 0, 3.5],
  };
}

// S24: 1403–1487 Machine charge → incoming gold Goku ghost streak (1438–1459) → explosion/wreck swap at 1460 + swerve aftermath (night)
function scene24(f: number): SceneOut {
  const streak = f >= 1438 && f < 1460;
  const explode = f >= 1460;
  return {
    cast: streak ? [{ hero: "goku", x: 0.0, z: 7.5, h: 9.0, frame: "chargeB", phase: 1.2, lift: 0.2 }] : [],
    bursts: explode ? [
      { x: 2.0, y: 8.6, z: -12.0, t: (f - 1460) / 13, size: 30, color: [1, 1, 0.94], alpha: 1, seed: 0.2 },
      { x: 2.0, y: 4.6, z: -11.2, t: (f - 1460) / 15, size: 22, color: [0.5, 1, 0.7], alpha: 0.85, seed: 0.8 },
    ] : [],
    clockPulse: 0,
    corePulse: explode ? 0 : 0.9,
    light: "night",
    kick: explode ? 2.6 : 0,
    dofAt: { cInf: explode ? 16 : 18, focus: [2.0, 8.0, -12.0] },
    shadowAt: [-1.0, 0, 3.5],
  };
}

// S25: 1488–1563 Doom at wreck shocked (night)
function scene25(f: number): SceneOut {
  return {
    cast: [{ hero: "doom", x: 0.0, z: 6.0, h: 8.5, flip: true, frame: "gasp", phase: 0.7 }],
    bursts: [],
    clockPulse: 0,
    corePulse: 0,
    light: "night",
    kick: 0,
    dofAt: { cInf: 14, focus: [0, 5.5, 6.0] },
    shadowAt: [-1.0, 0, 3.5],
  };
}

// S26: 1564–1637 Playful sparring 2-shot (night) — wider separation
function scene26(f: number): SceneOut {
  return {
    cast: [
      { hero: "goku", x: -2.5, z: 8.8, h: 8.8, frame: "flex", phase: 1.2 },
      { hero: "doom", x: 3.0, z: 5.8, h: 8.5, flip: true, frame: "stand", phase: 0.7 },
    ],
    bursts: [],
    clockPulse: 0,
    corePulse: 0,
    light: "night",
    kick: 0,
    dofAt: { cInf: 16, focus: [0.3, 4.7, 5.5] },
    shadowAt: [-1.0, 0, 3.5],
  };
}

// S27: 1638–1734 Cap/Thor with snacks (pop 1650) → group of 4 joins (night) — wide 4-shot
function scene27(f: number): SceneOut {
  const sp = f - 1650;
  const psc = sp < 0 ? 1 : sp === 0 ? 0.9 : sp === 1 ? 1.08 : sp === 2 ? 1.03 : 1;
  const plift = sp < 0 ? 0 : sp === 0 ? 0.85 : sp === 1 ? 0.38 : sp === 2 ? 0.12 : 0;
  const pflash = sp >= 0 && sp < 6 ? (1 - sp / 6) ** 1.2 : 0;
  return {
    cast: [
      { hero: "goku", x: -6.0, z: 9.5, h: 8.8, frame: track(f, [[1500, "flex"], [1570, "cheer"], [1610, "grin"], [1650, "snacks"]], "flex"), scale: psc, lift: plift, flash: pflash },
      { hero: "cap", x: -2.0, z: 9.8, h: 8.0, flip: true, frame: track(f, [[1500, "cheer"], [1560, "stand"], [1650, "snacks"]], "cheer"), scale: psc, lift: plift, flash: pflash },
      { hero: "thor", x: 2.0, z: 9.6, h: 8.2, frame: track(f, [[1500, "flex"], [1540, "cheer"], [1600, "grin"], [1650, "snacks"]], "flex"), scale: psc, lift: plift, flash: pflash },
      { hero: "doom", x: 6.0, z: 9.0, h: 8.5, flip: true, frame: track(f, [[1500, "slump"], [1548, "stare"], [1600, "stand"], [1650, "snacks"]], "slump"), scale: psc, lift: plift, flash: pflash },
    ],
    bursts: sp >= 0 && sp < 12 ? [
      { x: -11.1, y: 4.5, z: 8.4, t: sp / 12, size: 3.2, color: [1, 0.9, 0.62], alpha: 0.9, seed: -11.1 },
      { x: -2.8, y: 5.0, z: 8.4, t: sp / 12, size: 3.2, color: [1, 0.9, 0.62], alpha: 0.9, seed: -2.8 },
      { x: 0.8, y: 4.6, z: 8.4, t: sp / 12, size: 3.2, color: [1, 0.9, 0.62], alpha: 0.9, seed: 0.8 },
      { x: 6.6, y: 4.6, z: 8.4, t: sp / 12, size: 3.2, color: [1, 0.9, 0.62], alpha: 0.9, seed: 6.6 },
      { x: -1.4, y: 7.6, z: 8.6, t: sp / 12, size: 7.5, color: [1, 0.92, 0.7], alpha: 0.85, seed: 2.2 },
    ] : [],
    clockPulse: 0,
    corePulse: 0,
    light: "night",
    kick: sp >= 0 && sp < 6 ? 0.6 : 0,
    dofAt: { cInf: 20, focus: [0, 4.8, 9.5] },
    shadowAt: [-1.0, 0, 3.5],
  };
}

// S28: 1735–1800 Final 4-hero lineup push-in (payoff pop 1769, confetti) (night) — wide 4-shot
function scene28(f: number): SceneOut {
  const p = pulse(f, 1769, 8);
  return {
    cast: [
      { hero: "goku", x: -6.0, z: 9.5, h: 8.8, frame: "cheer", phase: 1.2, lift: p * 0.15 },
      { hero: "cap", x: -2.0, z: 9.8, h: 8.0, flip: true, frame: "cheer", phase: 2.1, lift: p * 0.15 },
      { hero: "thor", x: 2.0, z: 9.6, h: 8.2, frame: "cheer", phase: 3.0, lift: p * 0.15 },
      { hero: "doom", x: 6.0, z: 9.0, h: 8.5, flip: true, frame: "snacks", phase: 0.7, lift: p * 0.15 },
    ],
    bursts: f >= 1769 && f < 1781 ? [{ x: 0, y: 8.0, z: 9.5, t: (f - 1769) / 12, size: 10, color: [1, 0.92, 0.7], alpha: 0.9, seed: 3.3 }] : [],
    clockPulse: 0,
    corePulse: 0,
    light: "night",
    kick: f >= 1769 && f < 1777 ? 0.6 : 0,
    dofAt: { cInf: 18, focus: [0, 5.0, 9.5] },
    shadowAt: [-1.0, 0, 3.5],
  };
}

// Scene lookup table
const SCENES = [scene1, scene2, scene3, scene4, scene5, scene6, scene7, scene8, scene9, scene10,
  scene11, scene12, scene13, scene14, scene15, scene16, scene17, scene18, scene19, scene20,
  scene21, scene22, scene23, scene24, scene25, scene26, scene27, scene28];

// Light per scene (day=0-11, dusk=12-19, night=20-27)
const LIGHTS: ("day" | "dusk" | "night")[] = [
  "day", "day", "day", "day", "day", "day", "day", "day", "day", "day", "day", "day",
  "dusk", "dusk", "dusk", "dusk", "dusk", "dusk", "dusk", "dusk",
  "night", "night", "night", "night", "night", "night", "night", "night",
];

// ── camera ──
export type Cam = { pos: [number, number, number]; look: [number, number, number]; fov: number; roll: number };
type Key = { f: number; dur?: number; s: () => Cam };
const key = (f: number, dur: number | undefined, pos: Cam["pos"], look: Cam["look"], fov: number, roll = 0): Key => ({ f, dur, s: () => ({ pos, look, fov, roll }) });
const full = (c: Cam): Cam => ({ roll: 0, ...c });
const mix = (a: Cam, b: Cam, k: number): Cam => ({
  pos: a.pos.map((v, i) => v + (b.pos[i] - v) * k) as Cam["pos"],
  look: a.look.map((v, i) => v + (b.look[i] - v) * k) as Cam["look"],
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

// Camera keys for 28 shots (vertical 1080×1920) — refined for vertical framing
// Character world heights ~8-9. For 9:16, horizontal FOV = 2*atan(tan(vFOV/2)*0.5625)
// Need ~1.5-2x further camera distance vs 16:9 for same horizontal coverage
export const CAMS: Record<number, Key[]> = {
  1: [key(0, 0, [0.6, 5.8, 35.0], [0.3, 7.4, -8.0], 34), key(90, 84, [-0.3, 5.5, 33.5], [0.0, 7.5, -8.8], 33.6), key(190, 110, [-1.2, 5.4, 32.0], [-0.2, 7.6, -9.5], 33.2)],
  2: [key(300, 0, [0.5, 5.2, 26.0], [0.2, 5.8, 5.5], 31), key(320, 79, [0.3, 5.4, 24.0], [0.2, 5.8, 5.5], 30.5)],
  3: [key(600, 0, [2.4, 4.0, 6.0], [2.0, 6.4, -11.5], 37), key(650, 111, [2.0, 6.8, 1.6], [2.0, 13.0, -13.0], 35)],
  4: [key(900, 0, [-2.0, 5.0, 42.0], [0.0, 5.0, 5.5], 32), key(950, 149, [2.0, 5.1, 40.0], [0.05, 5.0, 5.5], 32)],
  5: [key(1200, 0, [0.3, 4.8, 38.0], [0.0, 4.5, 7.0], 31), key(1250, 64, [0.0, 4.9, 36.0], [0.0, 4.6, 7.2], 30.5)],
  6: [key(1500, 0, [0.9, 5.0, 38.0], [0.1, 4.6, 8.0], 32), key(1550, 105, [0.3, 5.0, 36.0], [0.2, 4.7, 8.0], 31.5)],
  7: [key(1800, 0, [-1.0, 5.0, 8.0], [-1.0, 5.0, 6.5], 35), key(1850, 61, [-0.8, 5.2, 7.0], [-1.0, 5.1, 6.5], 35)],
  8: [key(2100, 0, [0.3, 4.8, 40.0], [0.3, 4.8, 6.5], 33), key(2150, 40, [0.2, 4.9, 38.0], [0.2, 4.8, 6.5], 32.5)],
  9: [key(2400, 0, [0.1, 5.85, 32.0], [0.0, 5.6, 7.9], 29), key(2450, 101, [-0.15, 5.9, 30.0], [0.0, 5.65, 7.9], 28.5)],
  10: [key(2700, 0, [0.0, 4.0, 32.0], [0.0, 5.0, 7.0], 28), key(2750, 64, [0.0, 3.8, 30.0], [0.0, 5.2, 7.0], 27.5)],
  11: [key(3000, 0, [0.6, 5.85, 32.0], [0.3, 5.55, 6.4], 29), key(3050, 85, [-0.1, 5.9, 30.0], [0.3, 5.6, 6.4], 28.5)],
  12: [key(3300, 0, [0.1, 5.4, 42.0], [0.1, 5.4, 6.0], 34), key(3350, 55, [0.0, 5.6, 40.0], [0.1, 5.5, 5.5], 33.5)],
  13: [key(3600, 0, [-0.9, 4.9, 24.6], [-0.2, 4.6, 7.6], 36), key(3650, 35, [-0.5, 5.0, 23.4], [-0.2, 4.7, 7.6], 36), key(3685, 5, [0.0, 5.85, 32.0], [-0.2, 5.55, 7.6], 29), key(3690, 45, [0.0, 5.85, 30.0], [-0.2, 5.55, 7.6], 28.5)],
  14: [key(3900, 0, [0.6, 5.85, 32.0], [0.3, 5.55, 6.4], 29), key(3950, 74, [-0.1, 5.9, 30.0], [0.3, 5.6, 6.4], 28.5)],
  15: [key(4200, 0, [0.3, 4.5, 36.0], [0.3, 5.5, 6.0], 29), key(4220, 38, [0.3, 4.2, 33.0], [0.3, 5.8, 6.0], 27.5)],
  16: [key(4400, 0, [-1.6, 4.5, 40.0], [0.3, 4.9, 6.5], 35, -0.06), key(4450, 33, [1.4, 4.7, 38.0], [0.1, 4.9, 6.5], 34, 0.05)],
  17: [key(4600, 0, [0.0, 3.4, 42.0], [0.2, 5.3, 5.5], 38), key(4650, 56, [0.0, 3.8, 39.0], [0.2, 5.4, 5.8], 36)],
  18: [key(4900, 0, [0.2, 4.8, 38.0], [0.0, 4.5, 7.0], 32), key(4950, 51, [0.0, 5.0, 36.0], [0.0, 4.6, 7.2], 31.5)],
  19: [key(5100, 0, [0.5, 5.0, 8.0], [0.5, 5.0, 5.5], 35), key(5150, 36, [0.3, 5.2, 7.0], [0.5, 5.1, 5.5], 35)],
  20: [key(5300, 0, [0.0, 5.85, 17.2], [0.0, 5.55, 7.6], 33.5), key(5320, 23, [0.0, 4.5, 22.0], [0.0, 5.0, 5.5], 30), key(5328, 8, [0.0, 4.2, 20.8], [0.0, 5.2, 5.5], 29.5), key(5336, 78, [0.0, 4.0, 19.4], [0.0, 5.4, 5.5], 29)],
  21: [key(5600, 0, [5.2, 4.2, 8.5], [2.0, 8.8, -13.0], 37), key(5650, 30, [2.6, 7.0, 4.0], [2.0, 11.0, -13.0], 35.5), key(5680, 28, [2.0, 9.4, 1.0], [2.0, 13.9, -13.2], 34)],
  22: [key(5900, 0, [-0.8, 5.85, 32.0], [0.2, 5.55, 6.4], 29, 0.02), key(5950, 55, [0.5, 5.9, 30.0], [0.2, 5.6, 6.4], 28.5, -0.02)],
  23: [key(6100, 0, [-0.2, 4.2, 32.0], [-0.2, 5.0, 7.8], 28), key(6150, 52, [-0.2, 4.0, 30.0], [-0.2, 5.2, 7.8], 27.5)],
  24: [key(6300, 0, [2.0, 5.0, 10.0], [2.0, 8.0, -12.0], 35), key(6350, 47, [2.0, 4.5, 6.0], [2.0, 8.5, -12.0], 34), key(6397, 10, [2.2, 4.2, 4.5], [2.0, 8.5, -12.0], 33.5), key(6407, 80, [2.0, 4.2, 4.0], [2.0, 8.5, -12.0], 33.5)],
  25: [key(6600, 0, [0.0, 5.8, 32.0], [0.0, 5.5, 6.0], 29), key(6650, 63, [0.0, 5.9, 30.0], [0.0, 5.6, 6.0], 28.5)],
  26: [key(6900, 0, [0.3, 4.8, 40.0], [0.2, 4.7, 6.5], 32), key(6950, 87, [-0.2, 5.1, 38.0], [0.2, 4.85, 6.5], 31.5)],
  27: [key(7200, 0, [0.0, 5.0, 44.0], [0.0, 5.2, 9.5], 40), key(7250, 54, [0.0, 5.1, 42.0], [0.0, 5.25, 9.5], 39.5), key(7280, 20, [0.0, 5.2, 41.0], [0.0, 5.3, 9.5], 39)],
  28: [key(7500, 0, [0.0, 5.0, 41.0], [0.0, 5.2, 9.5], 39), key(7550, 50, [0.0, 5.1, 39.0], [0.0, 5.3, 9.5], 38.5)],
};

// ── Impact kicks (punch flurry, machine blowup, snack pop) ──
const KICKS: [number, number, number][] = [
  [930, 1.0, 7], [1000, 1.15, 7], [1028, 1.7, 8], [1168, 2.1, 9], [1460, 2.6, 10], [1650, 0.6, 6], [1769, 0.6, 6],
];
export const kickAt = (f: number) => {
  let a = 0;
  for (const [t0, g, n] of KICKS) {
    const d = Math.floor(f - t0 + 1e-6);
    if (d >= 0 && d < n) a += g * (d % 2 ? -1 : 1) * (1 - d / n) ** 1.6;
  }
  return a;
};

// Scene frame boundaries (28 shots from the plan)
const SCENE_BOUNDS = [
  [0, 50],      // S01
  [50, 100],    // S02
  [100, 162],   // S03
  [162, 240],   // S04
  [240, 315],   // S05
  [315, 406],   // S06
  [406, 462],   // S07
  [462, 491],   // S08
  [491, 552],   // S09
  [552, 615],   // S10
  [615, 686],   // S11
  [686, 756],   // S12
  [756, 836],   // S13
  [836, 915],   // S14
  [915, 959],   // S15
  [959, 984],   // S16
  [984, 1041],  // S17
  [1041, 1092], // S18
  [1092, 1137], // S19
  [1137, 1215], // S20
  [1215, 1309], // S21
  [1309, 1356], // S22
  [1356, 1403], // S23
  [1403, 1488], // S24
  [1488, 1564], // S25
  [1564, 1638], // S26
  [1638, 1735], // S27
  [1735, 1800], // S28
];

export const sceneOf = (f: number) => {
  for (let i = 0; i < SCENE_BOUNDS.length; i++) {
    const [start, end] = SCENE_BOUNDS[i];
    if (f >= start && f < end) return i;
  }
  return SCENE_BOUNDS.length - 1;
};

export const camAt = (f: number): Cam => {
  const scene = sceneOf(f);
  const c = run(CAMS[scene + 1], f);
  const a = kickAt(f);
  if (!a) return c;
  const d: [number, number, number] = [c.look[0] - c.pos[0], c.look[1] - c.pos[1], c.look[2] - c.pos[2]];
  const L = Math.hypot(...d), h = Math.hypot(d[0], d[2]) || 1;
  const m = 0.016 * Math.tan((c.fov * Math.PI) / 360) * L * a;
  return {
    ...c,
    roll: c.roll + 0.008 * a,
    look: [c.look[0] - (d[2] / h) * m, c.look[1] + 0.55 * m, c.look[2] + (d[0] / h) * m],
  };
};

// ── lens ──
export const dofAt = (f: number) => {
  const scene = sceneOf(f);
  const out = SCENES[scene](f);
  return out.dofAt ?? { cInf: 18, focus: [0, 6.6, 6.8] };
};

export function storyAt(f: number): FrameLook {
  const scene = sceneOf(f);
  const out = SCENES[scene](f);
  const wreck = f >= EXPLODE_AT;
  return {
    light: LIGHTS[scene],
    cast: out.cast,
    wreck,
    wreckAge: wreck ? (f - EXPLODE_AT) / FPS : 0,
    clockPulse: out.clockPulse,
    corePulse: out.corePulse,
    bursts: out.bursts,
    focusAt: out.dofAt?.focus ?? [0, 6.6, 6.8],
    shadowAt: out.shadowAt ?? [-0.5, 0, 4.0],
    boardAt: out.boardAt,
  };
}

// ── Anime overlay FX data ──
export type FxItem = { type: "speedLines" | "impact" | "lightning" | "flash" | "smear" | "confetti"; at: number; dur: number; params?: any };
export const FX_AT: FxItem[] = [
  { type: "speedLines", at: 552, dur: 62, params: { dir: "radial", color: [1, 0.9, 0.4], count: 32 } }, // S10 power-up
  { type: "speedLines", at: 791, dur: 9, params: { dir: "radial", color: [1, 0.7, 0.2], count: 24 } }, // S13 whip
  { type: "speedLines", at: 915, dur: 43, params: { dir: "radial", color: [1, 0.5, 0.1], count: 28 } }, // S15 Doom boom
  { type: "speedLines", at: 959, dur: 24, params: { dir: "radial", color: [1, 0.8, 0.3], count: 30 } }, // S16 swerve
  { type: "speedLines", at: 984, dur: 56, params: { dir: "radial", color: [1, 0.9, 0.4], count: 36 } }, // S17 charge
  { type: "speedLines", at: 1137, dur: 22, params: { dir: "radial", color: [1, 1, 0.8], count: 40 } }, // S20 charge CU
  { type: "speedLines", at: 1160, dur: 8, params: { dir: "horizontal", color: [1, 0.95, 0.7], count: 20 } }, // S20 punch launch smear
  { type: "speedLines", at: 1356, dur: 46, params: { dir: "radial", color: [1, 0.9, 0.4], count: 32 } }, // S23 warm-up
  { type: "speedLines", at: 1438, dur: 22, params: { dir: "streak", color: [1, 1, 0.7], count: 16 } }, // S24 ghost streak
  { type: "impact", at: 930, dur: 7, params: { x: 2.3, y: 6.0, color: [1, 0.97, 0.86], rays: 16 } },
  { type: "impact", at: 1000, dur: 7, params: { x: 2.7, y: 6.0, color: [1, 0.97, 0.86], rays: 18 } },
  { type: "impact", at: 1028, dur: 8, params: { x: 2.4, y: 6.3, color: [1, 0.69, 0.27], rays: 20 } },
  { type: "impact", at: 1168, dur: 9, params: { x: 3.3, y: 6.3, color: [1, 1, 0.9], rays: 24, ring: true } },
  { type: "impact", at: 1460, dur: 10, params: { x: 2.0, y: 8.6, color: [1, 1, 0.94], rays: 32, ring: true, big: true } },
  { type: "impact", at: 1769, dur: 12, params: { x: 0, y: 8.0, color: [1, 0.92, 0.7], rays: 20, confetti: true } },
  { type: "lightning", at: 930, dur: 7, params: { color: [0.3, 1, 0.6], branches: 6 } },
  { type: "lightning", at: 1000, dur: 7, params: { color: [1, 0.7, 0.2], branches: 8 } },
  { type: "lightning", at: 1028, dur: 8, params: { color: [1, 0.4, 0.1], branches: 10 } },
  { type: "lightning", at: 1168, dur: 9, params: { color: [1, 1, 0.7], branches: 12 } },
  { type: "lightning", at: 1460, dur: 10, params: { color: [1, 0.9, 0.3], branches: 16, big: true } },
  { type: "flash", at: 930, dur: 3, params: { color: [1, 0.97, 0.86], radius: 0.15 } },
  { type: "flash", at: 1000, dur: 3, params: { color: [1, 0.97, 0.86], radius: 0.15 } },
  { type: "flash", at: 1028, dur: 3, params: { color: [1, 0.69, 0.27], radius: 0.18 } },
  { type: "flash", at: 1168, dur: 4, params: { color: [1, 1, 0.9], radius: 0.22 } },
  { type: "flash", at: 1460, dur: 5, params: { color: [1, 1, 0.94], radius: 0.35 } },
  { type: "flash", at: 1769, dur: 4, params: { color: [1, 0.92, 0.7], radius: 0.18 } },
  { type: "smear", at: 959, dur: 7, params: { dir: "swerve", color: [1, 0.9, 0.4] } },
  { type: "smear", at: 1160, dur: 4, params: { dir: "whip", color: [1, 0.95, 0.7] } },
  { type: "smear", at: 1460, dur: 6, params: { dir: "explosion", color: [1, 1, 0.94] } },
  { type: "confetti", at: 1769, dur: 31, params: { color: [1, 0.92, 0.7], count: 120 } },
];

// ── captionAt helper ──
export const captionAt = (f: number, caps: Cap[] = FALLBACK_CAPTIONS) => {
  for (const [a, b, t] of caps) if (f >= a && f < b) return t;
  return "";
};

export { FALLBACK_CAPTIONS as CAPTIONS };