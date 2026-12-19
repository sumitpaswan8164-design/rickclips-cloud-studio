// "What if Goku was in Avengers: Doomsday?" — 3D remake (Doomstadt).
// One Blender-built set (public/models/doomstadt.glb) rendered in three.js, with
// painted billboard hero cards (Dr. Doom, Goku, Captain America, Thor) in the
// Emu War style. Post: InkPass -> lens blur pre + main -> bloom -> NEUTRAL tone
// map -> grade -> optional grain. Captions are HTML; audio comes from the timeline.
import React, { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { AbsoluteFill, cancelRender, continueRender, delayRender, getInputProps, useCurrentFrame, useVideoConfig } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import { EffectComposer } from "@react-three/postprocessing";
import { BlendFunction, BloomEffect, ToneMappingEffect, ToneMappingMode } from "postprocessing";
import { DoomWorld, loadDoomWorld } from "../three/doomWorld.ts";
import { InkPass, noInkFallback } from "../three/ink.ts";
import { LensBlur, GrainEffect } from "../three/lensblur.ts";
import { GradeEffect, GRADES, GRADE_STRENGTH, gradeFor } from "../three/grade.ts";
import { camAt, captionAt, dofAt, storyAt, FALLBACK_CAPTIONS, FLASH_AT, TOTAL } from "../three/story3d.ts";
import { AudioTrack } from "../components/AudioTrack.jsx";

type PostToggles = { all: boolean; ink: boolean; lens: boolean; pre: boolean; bloom: boolean; grade: boolean; grain: boolean };
const toggles = (): PostToggles => ({
  all: true, ink: true, lens: true, pre: true, bloom: true, grade: true, grain: false,
  ...((getInputProps() as { post?: Partial<PostToggles> }).post ?? {}),
});

const makeBloom = () => {
  const b = new BloomEffect({ blendFunction: BlendFunction.ADD, intensity: 0.38, luminanceThreshold: 1.2, luminanceSmoothing: 0.25, mipmapBlur: true, levels: 6, radius: 0.5 });
  const mip = b.mipmapBlurPass;
  const setSize = mip.setSize.bind(mip);
  mip.setSize = (w: number, h: number) => setSize(Math.round((1920 * w) / Math.max(h, 1)), 1920);
  return b;
};

const fwd = new THREE.Vector3(), fpt = new THREE.Vector3();

const useWorld = () => {
  const [world, setWorld] = useState<DoomWorld | null>(null);
  const [handle] = useState(() => delayRender("doomsday-3d world"));
  useEffect(() => {
    let alive = true;
    loadDoomWorld()
      .then((w) => { if (alive) { setWorld(w); continueRender(handle); } })
      .catch((e) => { console.error("Doomstadt load failed", e); cancelRender(e as Error); });
    return () => { alive = false; };
  }, [handle]);
  return world;
};

const Inner: React.FC<{ world: DoomWorld; frame: number }> = ({ world, frame }) => {
  const { camera, scene, gl, advance } = useThree();
  const on = useMemo(toggles, []);
  const fx = useMemo(() => ({
    ink: new InkPass(scene, camera as THREE.PerspectiveCamera, { widthNear: 9.0, widthFar: 5.9 }),
    lens: new LensBlur({ maxCoC: 24, nearScale: 1.2 }),
    bloom: makeBloom(),
    tone: new ToneMappingEffect({ mode: ToneMappingMode.NEUTRAL }),
    grade: new GradeEffect(GRADES.day, GRADE_STRENGTH.day),
    grain: new GrainEffect({ amount: 0.025, cellPx: 1.5 }),
  }), [camera, scene]);
  useEffect(() => () => fx.ink.dispose(), [fx]);

  const post = useMemo(() => (
    <EffectComposer multisampling={0}>
      {on.ink ? <primitive object={fx.ink} dispose={null} /> : null}
      {on.lens && on.pre ? <primitive object={fx.lens.pre} dispose={null} /> : null}
      {on.lens ? <primitive object={fx.lens.main} dispose={null} /> : null}
      {on.bloom ? <primitive object={fx.bloom} dispose={null} /> : null}
      <primitive object={fx.tone} dispose={null} />
      {on.grade ? <primitive object={fx.grade} dispose={null} /> : null}
      {on.grain ? <primitive object={fx.grain} dispose={null} /> : null}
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
  gradeFor(fx.grade, look.light);
  fx.grain.seed = frame;

  // The composer is created after @remotion/three's first advance(), so hold the
  // frame and keep advancing until it has actually drawn.
  useEffect(() => {
    const h = delayRender("doomsday-3d first composited frame");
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

const Caption: React.FC<{ text: string; frame: number; height: number }> = ({ text, frame, height }) => {
  const fs = Math.round(62 * (height / 1080));
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <div
        style={{
          position: "absolute",
          left: "50%",
          top: "72%",
          transform: "translate(-50%, -50%)",
          color: "#ffffff",
          fontFamily: "'Arial Black', 'Segoe UI Black', Impact, sans-serif",
          fontSize: `${fs}px`,
          fontWeight: 900,
          lineHeight: 1.08,
          letterSpacing: "-0.5px",
          textAlign: "center",
          width: "90%",
          WebkitTextStroke: `${Math.max(3, Math.round(fs * 0.1))}px #000`,
          paintOrder: "stroke fill",
          textShadow: "0 4px 0 rgba(0,0,0,0.55), 0 0 22px rgba(0,0,0,0.85), 0 8px 18px rgba(0,0,0,0.55)",
        }}
      >
        {text}
      </div>
    </AbsoluteFill>
  );
};

export const Doomsday3D: React.FC = (props: any) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const world = useWorld();
  const tl = props?.timeline ?? (Array.isArray(props?.scenes) ? props : null);
  const caps = Array.isArray(tl?.captions) && tl.captions.length
    ? tl.captions.map((c: any) => [c.from, c.to, c.text] as [number, number, string])
    : FALLBACK_CAPTIONS;
  if (!world) return null;
  const flash = frame >= FLASH_AT && frame < FLASH_AT + 4 ? [1, 0.75, 0.45, 0.2][frame - FLASH_AT] : 0;
  const cap = captionAt(frame, caps);
  const local = cap ? frame : 0;
  return (
    <AbsoluteFill style={{ background: "#0a0e22" }}>
      <ThreeCanvas
        width={width}
        height={height}
        shadows
        gl={{ antialias: false, stencil: false, powerPreference: "high-performance", toneMappingExposure: 1.0 }}
        camera={{ fov: 36, near: 0.2, far: 1500 }}
      >
        <Inner world={world} frame={frame} />
      </ThreeCanvas>
      {flash > 0 && <AbsoluteFill style={{ background: "#fff4dc", opacity: flash }} />}
      {cap && <Caption text={cap} frame={local} height={height} />}
      <AudioTrack audio={tl?.audio} />
    </AbsoluteFill>
  );
};

export const DOOMSDAY_FRAMES = TOTAL;
