import React from 'react';
import {interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';

export const TitleCard = ({title, subtitle, palette = 'day'}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const pop = spring({frame, fps, config: {damping: 12, mass: 0.8}});
  const underline = interpolate(frame, [10, 34], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const bg = palette === 'night' ? '#141a2e' : palette === 'dusk' ? '#3c2a33' : '#213547';
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        background: `radial-gradient(circle at 50% 42%, ${bg} 0%, #0e0b12 100%)`,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        color: '#fff',
      }}
    >
      <div
        style={{
          fontFamily: '"Arial Black", "Segoe UI Black", Impact, sans-serif',
          fontWeight: 900,
          fontSize: 120,
          letterSpacing: '-2px',
          transform: `scale(${0.8 + pop * 0.2}) rotate(${(1 - pop) * -4}deg)`,
          textAlign: 'center',
          padding: '0 80px',
          WebkitTextStroke: '10px #000',
          paintOrder: 'stroke fill',
        }}
      >
        {title}
      </div>
      <svg width="620" height="28" viewBox="0 0 620 28" style={{marginTop: 12}}>
        <path
          d="M8 16 C 120 4, 240 24, 360 12 S 560 18, 612 10"
          fill="none"
          stroke="#ffcc4d"
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray="620"
          strokeDashoffset={620 * (1 - underline)}
        />
      </svg>
      {subtitle ? (
        <div style={{marginTop: 26, fontSize: 34, opacity: 0.85, fontFamily: 'Georgia, serif'}}>
          {subtitle}
        </div>
      ) : null}
    </div>
  );
};
