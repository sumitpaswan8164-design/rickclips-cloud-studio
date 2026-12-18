import React from 'react';
import {AbsoluteFill, useCurrentFrame, useVideoConfig} from 'remotion';
import {Scene3D} from '../components/Scene3D.jsx';
import {Captions} from '../components/Captions.jsx';
import {GrainOverlay} from '../components/GrainOverlay.jsx';

// 640x360, 60-frame smoke test for the three.js world inside Remotion.
export const ThreeTest = () => {
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  return (
    <AbsoluteFill style={{backgroundColor: '#141018', overflow: 'hidden'}}>
      <Scene3D width={width} height={height} palette="day" camera="push" seed={7} t={frame / fps} moveDuration={1.4} />
      <Captions
        captions={[{from: 4, to: 58, text: `three.js world inside Remotion — frame ${frame}`}]}
        fontSize={22}
      />
      <GrainOverlay width={width} height={height} seed={7} ink={false} />
    </AbsoluteFill>
  );
};
