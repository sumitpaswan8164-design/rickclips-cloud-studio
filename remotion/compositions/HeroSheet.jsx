import React, {useEffect, useRef, useState} from 'react';
import {AbsoluteFill, getInputProps, useVideoConfig} from 'remotion';
import {makeHeroAtlas, HERO_IDS, H_CELL_W, H_CELL_H, H_ATLAS_COLS, H_ATLAS_ROWS} from '../three/heroes.ts';

// Art preview sheet: renders one hero's 4x4 frame atlas in the browser so the
// painted cards can be inspected as a still before wiring them into 3D.
export const HeroSheet = () => {
  const props = getInputProps();
  const hero = props.hero || 'doom';
  const polish = props.polish === true;
  const {width, height} = useVideoConfig();
  const ref = useRef(null);
  const [done, setDone] = useState(false);
  useEffect(() => {
    const atlas = makeHeroAtlas(hero, {polish});
    const c = ref.current;
    if (!c) return;
    c.width = atlas.canvas.width;
    c.height = atlas.canvas.height;
    const ctx = c.getContext('2d');
    // checkerboard so transparent card edges are visible
    ctx.fillStyle = '#e8dfc9';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(atlas.canvas, 0, 0);
    setDone(true);
  }, [hero, polish]);
  return (
    <AbsoluteFill style={{background: '#e8dfc9'}}>
      <canvas ref={ref} style={{width: width, height: height, objectFit: 'contain'}} />
      {done ? null : null}
    </AbsoluteFill>
  );
};
export const HERO_SHEET_W = H_CELL_W * H_ATLAS_COLS;
export const HERO_SHEET_H = H_CELL_H * H_ATLAS_ROWS;
void HERO_IDS;
