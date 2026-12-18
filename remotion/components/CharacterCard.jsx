import React, {useLayoutEffect, useRef} from 'react';
import {useCurrentFrame} from 'remotion';
import {drawCharacterCard} from '../../canvas2d/illustrations/character_card.js';

// Hand-drawn character card, flat to camera, with a subtle idle bob.
export const CharacterCard = ({spec, width, height, style}) => {
  const frame = useCurrentFrame();
  const ref = useRef(null);
  useLayoutEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    drawCharacterCard(canvas.getContext('2d'), spec, 600, 900);
  }, [spec]);

  const phase = (spec?.seed ?? 0) * 0.7;
  const bob = Math.sin(frame / 9 + phase) * 2.2;
  const sway = Math.sin(frame / 15 + phase) * 0.5;
  return (
    <canvas
      ref={ref}
      width={600}
      height={900}
      style={{
        position: 'absolute',
        width,
        height,
        transform: `translateY(${bob}px) rotate(${sway}deg)`,
        transformOrigin: '50% 100%',
        ...style,
      }}
    />
  );
};
