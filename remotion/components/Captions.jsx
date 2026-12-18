import React from 'react';
import {interpolate, useCurrentFrame} from 'remotion';

// Burned-in captions: white heavy sans, black outline, lower third.
export const Captions = ({captions = [], fontSize = 64}) => {
  const frame = useCurrentFrame();
  const active = captions.find((c) => frame >= c.from && frame < c.to);
  if (!active) return null;
  const local = frame - active.from;
  const opacity = interpolate(local, [0, 6], [0, 1], {extrapolateRight: 'clamp'});
  const y = interpolate(local, [0, 6], [14, 0], {extrapolateRight: 'clamp'});
  return (
    <div
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: '9%',
        display: 'flex',
        justifyContent: 'center',
        pointerEvents: 'none',
        opacity,
        transform: `translateY(${y}px)`,
      }}
    >
      <div
        style={{
          fontFamily: '"Arial Black", "Segoe UI Black", Impact, sans-serif',
          fontWeight: 900,
          fontSize,
          lineHeight: 1.1,
          color: '#fff',
          WebkitTextStroke: `${Math.round(fontSize * 0.12)}px #000`,
          paintOrder: 'stroke fill',
          textShadow: '0 4px 0 rgba(0,0,0,0.55)',
          textAlign: 'center',
          maxWidth: '84%',
          letterSpacing: '-0.5px',
        }}
      >
        {active.text}
      </div>
    </div>
  );
};
