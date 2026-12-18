import React, {useLayoutEffect, useRef} from 'react';
import * as THREE from 'three';
import {createTownScene} from '../../threejs/scenes/template_scene.js';

// three.js world rendered on a plain canvas inside Remotion.
// Deterministic: one update+render per frame, so DOM screenshots are stable.
export const Scene3D = ({
  width,
  height,
  palette = 'day',
  camera = 'push',
  seed = 7,
  t = 0,
  moveDuration = 4,
}) => {
  const ref = useRef(null);
  const rigRef = useRef(null);

  useLayoutEffect(() => {
    const canvas = ref.current;
    if (!canvas) return undefined;
    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
    });
    renderer.setPixelRatio(1);
    renderer.setSize(width, height, false);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    const rig = createTownScene(THREE, {
      palette,
      camera,
      seed,
      width,
      height,
      moveDuration,
    });
    rigRef.current = {renderer, ...rig};
    return () => {
      rig.dispose();
      renderer.dispose();
      rigRef.current = null;
    };
  }, [width, height, palette, camera, seed, moveDuration]);

  useLayoutEffect(() => {
    const r = rigRef.current;
    if (!r) return;
    r.update(t, Math.round(t * 30));
    r.renderer.render(r.scene, r.camera);
  }, [t]);

  return (
    <canvas
      ref={ref}
      width={width}
      height={height}
      style={{position: 'absolute', inset: 0, width: '100%', height: '100%'}}
    />
  );
};
