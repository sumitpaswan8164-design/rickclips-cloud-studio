import React from 'react';
import {Audio, Sequence, staticFile} from 'remotion';

// Optional audio layer: one music bed + timed SFX cues.
// Files must live under public/ (the orchestrator copies them there).
export const AudioTrack = ({audio}) => {
  if (!audio) return null;
  return (
    <>
      {audio.music ? <Audio src={staticFile(audio.music)} volume={audio.musicVolume ?? 0.8} /> : null}
      {(audio.sfx || []).map((s, i) => (
        <Sequence key={`${s.src}-${i}`} from={s.from} durationInFrames={s.duration ?? 90}>
          <Audio src={staticFile(s.src)} volume={s.volume ?? 0.6} />
        </Sequence>
      ))}
    </>
  );
};
