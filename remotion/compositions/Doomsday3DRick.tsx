// "What if Goku was in Avengers: Doomsday?" — Rick's Clips 9:16 vertical restyle.
// One Blender-built set (public/models/doomstadt.glb) rendered in three.js, with
// painted billboard hero cards (Dr. Doom, Goku, Captain America, Thor) in the
// Rick's Clips style. Post: InkPass -> lens blur -> bloom -> NEUTRAL tone
// map -> Rick grade -> grain. Captions: 1–3 word beats at ~71% height.
// Audio comes from the v3 timeline.
import React, { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { AbsoluteFill, cancelRender, continueRender, delayRender, getInputProps, useCurrentFrame, useVideoConfig } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import { EffectComposer } from "@react-three/postprocessing";
import { BlendFunction, BloomEffect, ToneMappingEffect, ToneMappingMode } from "postprocessing";
import { DoomWorldRick, loadDoomWorldRick } from "../three/doomWorldRick.ts";
import { InkPass, noInkFallback } from "../three/ink.ts";
import { LensBlur, GrainEffect } from "../three/lensblur.ts";
import { GradeEffect, GRADES_RICK, GRADE_STRENGTH_RICK, gradeForRick } from "../three/grade.ts";
import { camAt, captionAt, dofAt, storyAt, FALLBACK_CAPTIONS, TOTAL, IMPACT_AT, FX_AT } from "../three/storyRick.ts";
import { AudioTrack } from "../components/AudioTrack.jsx";

const PostToggles = { all: true, ink: true, lens: true, bloom: true, grade: true };
const toggles = () => ({
  all: true, ink: true, lens: true, bloom: true, grade: true,
  ...((getInputProps() as { post?: Partial<PostToggles> }).post ?? {}),
});

// Vertical 1080×1920 bloom: adapt mip size for portrait aspect
const makeBloom = () => {
  const b = new BloomEffect({ blendFunction: BlendFunction.ADD, intensity: 0.45, luminanceThreshold: 1.05, luminanceSmoothing: 0.2, mipmapBlur: true, levels: 6, radius: 0.45 });
  const mip = b.mipmapBlurPass;
  const setSize = mip.setSize.bind(mip);
  mip.setSize = (w: number, h: number) => setSize(Math.round((1920 * h) / Math.max(w, 1)), 1920); // swapped for vertical
  return b;
};

const fwd = new THREE.Vector3(), fpt = new THREE.Vector3();

const useWorld = () => {
  const [world, setWorld] = useState<DoomWorldRick | null>(null);
  const [handle] = useState(() => delayRender("doomsday-3d-rick world"));
  useEffect(() => {
    let alive = true;
    loadDoomWorldRick()
      .then((w) => { if (alive) { setWorld(w); continueRender(handle); } })
      .catch((e) => { console.error("Doomstadt Rick load failed", e); cancelRender(e as Error); });
    return () => { alive = false; };
  }, [handle]);
  return world;
};

// AnimeOverlay: 2D canvas layer for speed lines, impact stars, lightning, local flashes, smear, confetti
const AnimeOverlay: React.FC<{ frame: number; width: number; height: number }> = ({ frame, width, height }) => {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const [ctx, setCtx] = useState<CanvasRenderingContext2D | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const c = canvas.getContext("2d", { alpha: true });
    if (c) setCtx(c);
  }, []);

  if (!ctx) return <canvas ref={canvasRef} width={width} height={height} style={{ position: "absolute", top: 0, left: 0, pointerEvents: "none" }} />;

  // Clear
  ctx.clearRect(0, 0, width, height);

  // Draw all active FX for this frame
  for (const fx of FX_AT) {
    const d = frame - fx.at;
    if (d < 0 || d >= fx.dur) continue;
    const t = d / fx.dur;
    const p = fx.params ?? {};

    ctx.save();
    ctx.globalCompositeOperation = "lighter";

    switch (fx.type) {
      case "speedLines": {
        const count = p.count ?? 24;
        const color = p.color ?? [1, 0.9, 0.4];
        const dir = p.dir ?? "radial";
        const cx = width * 0.5, cy = height * 0.5;
        ctx.strokeStyle = `rgba(${Math.round(color[0]*255)},${Math.round(color[1]*255)},${Math.round(color[2]*255)},${0.7 * (1 - t)})`;
        ctx.lineWidth = 1.5;
        for (let i = 0; i < count; i++) {
          const a = (i / count) * Math.PI * 2;
          const len = 60 + t * 120;
          const startR = dir === "radial" ? 20 : 0;
          const sx = cx + Math.cos(a) * startR;
          const sy = cy + Math.sin(a) * startR;
          const ex = cx + Math.cos(a) * len;
          const ey = cy + Math.sin(a) * len;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(ex, ey);
          ctx.stroke();
        }
        break;
      }
      case "impact": {
        const color = p.color ?? [1, 1, 0.9];
        const rays = p.rays ?? 16;
        const cx = width * 0.5, cy = height * 0.5;
        ctx.strokeStyle = `rgba(${Math.round(color[0]*255)},${Math.round(color[1]*255)},${Math.round(color[2]*255)},${0.9 * (1 - t)})`;
        ctx.lineWidth = 2;
        for (let i = 0; i < rays; i++) {
          const a = (i / rays) * Math.PI * 2;
          const len = 30 + t * 80;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
          ctx.stroke();
        }
        if (p.ring) {
          ctx.strokeStyle = `rgba(${Math.round(color[0]*255)},${Math.round(color[1]*255)},${Math.round(color[2]*255)},${0.6 * (1 - t)})`;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(cx, cy, 40 + t * 120, 0, Math.PI * 2);
          ctx.stroke();
        }
        break;
      }
      case "lightning": {
        const color = p.color ?? [0.3, 1, 0.6];
        const branches = p.branches ?? 6;
        const cx = width * 0.5, cy = height * 0.5;
        ctx.strokeStyle = `rgba(${Math.round(color[0]*255)},${Math.round(color[1]*255)},${Math.round(color[2]*255)},${0.8 * (1 - t)})`;
        ctx.lineWidth = 1.2;
        for (let i = 0; i < branches; i++) {
          ctx.beginPath();
          let x = cx + (Math.random() - 0.5) * 80;
          let y = cy;
          ctx.moveTo(x, y);
          for (let j = 0; j < 8; j++) {
            x += (Math.random() - 0.5) * 30;
            y -= 20 + Math.random() * 40;
            ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
        break;
      }
      case "flash": {
        const color = p.color ?? [1, 1, 0.9];
        const radius = p.radius ?? 0.2;
        const cx = width * 0.5, cy = height * 0.5;
        const r = Math.min(width, height) * radius * (1 - t);
        const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
        grad.addColorStop(0, `rgba(${Math.round(color[0]*255)},${Math.round(color[1]*255)},${Math.round(color[2]*255)},${0.9 * (1 - t)})`);
        grad.addColorStop(1, `rgba(${Math.round(color[0]*255)},${Math.round(color[1]*255)},${Math.round(color[2]*255)},0)`);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, width, height);
        break;
      }
      case "smear": {
        const color = p.color ?? [1, 0.9, 0.4];
        const dir = p.dir ?? "swerve";
        const cx = width * 0.5, cy = height * 0.5;
        ctx.strokeStyle = `rgba(${Math.round(color[0]*255)},${Math.round(color[1]*255)},${Math.round(color[2]*255)},${0.7 * (1 - t)})`;
        ctx.lineWidth = 2;
        const angle = dir === "swerve" ? t * Math.PI * 0.5 : dir === "whip" ? t * Math.PI : 0;
        const len = 60 + t * 100;
        ctx.beginPath();
        ctx.moveTo(cx - Math.cos(angle) * len * 0.5, cy - Math.sin(angle) * len * 0.5);
        ctx.lineTo(cx + Math.cos(angle) * len * 0.5, cy + Math.sin(angle) * len * 0.5);
        ctx.stroke();
        break;
      }
      case "confetti": {
        const color = p.color ?? [1, 0.92, 0.7];
        const count = p.count ?? 80;
        for (let i = 0; i < count; i++) {
          const x = Math.random() * width;
          const y = -20 + t * (height + 40);
          const w = 4 + Math.random() * 6;
          const h = 4 + Math.random() * 6;
          const rot = Math.random() * Math.PI * 2;
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(rot);
          ctx.fillStyle = `rgba(${Math.round(color[0]*255)},${Math.round(color[1]*255)},${Math.round(color[2]*255)},${0.8 * (1 - t * 0.5)})`;
          ctx.fillRect(-w/2, -h/2, w, h);
          ctx.restore();
        }
        break;
      }
    }
    ctx.restore();
  }

  return <canvas ref={canvasRef} width={width} height={height} style={{ position: "absolute", top: 0, left: 0, pointerEvents: "none" }} />;
};

const Inner: React.FC<{ world: DoomWorldRick; frame: number }> = ({ world, frame }) => {
  const { camera, scene, gl, advance } = useThree();
  const on = useMemo(toggles, []);
  const fx = useMemo(() => ({
    ink: new InkPass(scene, camera as THREE.PerspectiveCamera, { widthNear: 9.0, widthFar: 5.9 }),
    lens: new LensBlur({ maxCoC: 24, nearScale: 1.2 }),
    bloom: makeBloom(),
    tone: new ToneMappingEffect({ mode: ToneMappingMode.NEUTRAL }),
    grade: new GradeEffect(GRADES_RICK.dayRick, GRADE_STRENGTH_RICK.dayRick),
    // grain: new GrainEffect({ amount: 0.002, cellPx: 1.5 }), // disabled - grain from LensBlur
  }), [camera, scene]);
  useEffect(() => () => fx.ink.dispose(), [fx]);

  const post = useMemo(() => (
    <EffectComposer multisampling={0}>
      {on.ink ? <primitive object={fx.ink} dispose={null} /> : null}
      {on.lens ? <primitive object={fx.lens.pre} dispose={null} /> : null}
      {on.lens ? <primitive object={fx.lens.main} dispose={null} /> : null}
      {on.bloom ? <primitive object={fx.bloom} dispose={null} /> : null}
      <primitive object={fx.tone} dispose={null} />
      {on.grade ? <primitive object={fx.grade} dispose={null} /> : null}
    </EffectComposer>
  ), [fx, on]);

  const cam = camera as THREE.PerspectiveCamera;
  const key = camAt(frame);
  cam.position.set(...key.pos);
  cam.fov = key.fov;
  cam.updateProjectionMatrix();
  cam.up.set(0, 1, 0);
  cam.lookAt(fpt.set(...key.look));
  if (key.roll) cam.rotateZ(key.roll);

  const look = storyAt(frame);
  fpt.copy(world.update(look, frame, frame / 30, cam, scene));
  noInkFallback(world.root);

  const d = dofAt(frame);
  cam.getWorldDirection(fwd);
  fpt.set(...d.focus);
  fx.lens.focus = Math.max(0.3, fpt.sub(cam.position).dot(fwd));
  fx.lens.cInf = d.cInf;
  // Map storyAt light tag to Rick grade tag
  const rickLight = look.light === "day" ? "dayRick" : look.light === "dusk" ? "duskRick" : "nightRick";
  gradeForRick(fx.grade, rickLight);

  useEffect(() => {
    const h = delayRender("doomsday-3d-rick first composited frame");
    let raf = 0, n = 0;
    const tick = () => {
      advance(performance.now());
      n++;
      if (gl.info.render.calls === 0 && n < 12) raf = requestAnimationFrame(tick);
      else continueRender(h);
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); continueRender(h); };
  }, [advance, gl]);

  return (
    <>
      <primitive object={world.root} dispose={null} />
      {on.all ? post : null}
    </>
  );
};

// Vertical caption: ~71% height (y ≈ 0.71), 1–3 word beats, white bold Arial Black, heavy black outline, hard swaps
const Caption: React.FC<{ text: string; frame: number; height: number }> = ({ text, frame, height }) => {
  // Auto-fit font size: clamp 66–100, base ~88–96 for 1080-wide frame
  // Estimator: wide chars (m/w) ≈0.95, narrow (i/l/I/1/.'/:) ≈0.33, space 0.3, default 0.66
  const estimateWidth = (str: string, fs: number) => {
    let w = 0;
    for (const ch of str) {
      if (ch === ' ') w += 0.3;
      else if ('mwMW'.includes(ch)) w += 0.95;
      else if ('ilI1.\':/'.includes(ch)) w += 0.33;
      else w += 0.66;
    }
    return w * fs;
  };
  let fs = 92;
  while (fs > 66 && estimateWidth(text, fs) > 980) fs--;
  while (fs < 100 && estimateWidth(text, fs) < 800 && fs < 96) fs++;
  const strokeW = Math.round(fs * 0.14);

  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <div
        style={{
          position: "absolute",
          left: "50%",
          top: "71%",
          transform: "translate(-50%, -50%)",
          color: "#ffffff",
          fontFamily: "'Arial Black', 'Segoe UI Black', Impact, sans-serif",
          fontSize: `${fs}px`,
          fontWeight: 900,
          lineHeight: 1.08,
          letterSpacing: "-0.5px",
          textAlign: "center",
          width: "92%",
          WebkitTextStroke: `${strokeW}px #000`,
          paintOrder: "stroke fill",
          textShadow: "0 3px 0 rgba(0,0,0,0.6), 0 0 18px rgba(0,0,0,0.9), 0 6px 14px rgba(0,0,0,0.5)",
        }}
      >
        {text}
      </div>
    </AbsoluteFill>
  );
};

export const Doomsday3DRick: React.FC = (props: any) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const world = useWorld();
  const tl = props?.timeline ?? (Array.isArray(props?.scenes) ? props : null);
  const caps = Array.isArray(tl?.captions) && tl.captions.length
    ? tl.captions.map((c: any) => [c.from, c.to, c.text] as [number, number, string])
    : FALLBACK_CAPTIONS;
  if (!world) return null;
  const flash = frame >= IMPACT_AT && frame < IMPACT_AT + 4 ? [1, 0.75, 0.45, 0.2][frame - IMPACT_AT] : 0;
  const cap = captionAt(frame, caps);
  const local = cap ? frame : 0;
  return (
    <AbsoluteFill style={{ background: "#0a0e22" }}>
      <ThreeCanvas
        width={width}
        height={height}
        shadows
        gl={{ antialias: false, stencil: false, powerPreference: "high-performance", toneMappingExposure: 1.0 }}
        camera={{ fov: 36, near: 0.2, far: 2000 }}
      >
        <Inner world={world} frame={frame} />
      </ThreeCanvas>
      <AnimeOverlay frame={frame} width={width} height={height} />
      {flash > 0 && <AbsoluteFill style={{ background: "#fff4dc", opacity: flash }} />}
      {cap && <Caption text={cap} frame={local} height={height} />}
      <AudioTrack audio={tl?.audio} />
    </AbsoluteFill>
  );
};

export const DOOMSDAY_FRAMES = TOTAL;