import React, {useLayoutEffect, useRef} from 'react';
import {drawBackdrop} from '../../canvas2d/illustrations/backdrop_card.js';

// Full-frame Canvas 2D painted backdrop (redrawn only when inputs change).
export const CanvasBackdrop = ({width, height, palette = 'day', seed = 7}) => {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    drawBackdrop(ctx, {palette, seed}, width, height);
  }, [width, height, palette, seed]);
  return (
    <canvas
      ref={ref}
      width={width}
      height={height}
      style={{position: 'absolute', inset: 0, width: '100%', height: '100%'}}
    />
  );
};
