import React from 'react';
import {AbsoluteFill, useCurrentFrame} from 'remotion';
import {CanvasBackdrop} from '../components/CanvasBackdrop.jsx';
import {CharacterCard} from '../components/CharacterCard.jsx';
import {Captions} from '../components/Captions.jsx';
import {GrainOverlay} from '../components/GrainOverlay.jsx';

// 640x360, 90-frame smoke test for the Canvas 2D pipeline.
export const TestCard = () => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{backgroundColor: '#141018', overflow: 'hidden'}}>
      <CanvasBackdrop width={640} height={360} palette="day" seed={7} />
      <CharacterCard
        spec={{seed: 3, mood: 'smile', hat: 'cap', prop: 'shovel', palette: {shirt: '#c8503c', hat: '#2f5d50'}}}
        width={148}
        height={222}
        style={{left: 46, bottom: 4, position: 'absolute'}}
      />
      <CharacterCard
        spec={{seed: 11, mood: 'shout', hat: 'beanie', prop: 'flag', flip: true,
          palette: {shirt: '#3f6f9c', hat: '#9c3f4a', accent: '#e0b14e'}}}
        width={148}
        height={222}
        style={{left: 440, bottom: 4, position: 'absolute'}}
      />
      <Captions
        captions={[{from: 8, to: 86, text: `Test card — canvas pipeline OK (frame ${frame})`}]}
        fontSize={22}
      />
      <GrainOverlay width={640} height={360} seed={7} />
    </AbsoluteFill>
  );
};
