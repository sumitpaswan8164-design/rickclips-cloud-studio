import React, {useLayoutEffect, useRef} from 'react';
import {drawPaperGrain, drawVignette, drawInkBorder} from '../../canvas2d/effects/paper_grain.js';

export const GrainOverlay = ({width, height, seed = 7, ink = true}) => {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, width, height);
    drawPaperGrain(ctx, width, height, seed, 0.35);
    drawVignette(ctx, width, height, 0.22);
    if (ink) drawInkBorder(ctx, width, height, 22, seed);
  }, [width, height, seed, ink]);
  return (
    <canvas
      ref={ref}
      width={width}
      height={height}
      style={{position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none'}}
    />
  );
};
