import React from 'react';
import {Composition, registerRoot} from 'remotion';
import {RickClipsShort} from './compositions/RickClipsShort.jsx';
import {TestCard} from './compositions/TestCard.jsx';
import {ThreeTest} from './compositions/ThreeTest.jsx';
import {HeroSheet} from './compositions/HeroSheet.jsx';
import {Doomsday3D} from './compositions/Doomsday3D.jsx';
import {Doomsday3DRick} from './compositions/Doomsday3DRick.tsx';

// Output contract: 1920x1080, 30 fps, 1800 frames (60.0 s).
const Root = () => (
  <>
    <Composition
      id="Doomsday3D"
      component={Doomsday3D}
      durationInFrames={1800}
      fps={30}
      width={1920}
      height={1080}
    />
    <Composition
      id="Doomsday3DRick"
      component={Doomsday3DRick}
      durationInFrames={1800}
      fps={30}
      width={1080}
      height={1920}
    />
    <Composition
      id="RickClipsShort"
      component={RickClipsShort}
      durationInFrames={1800}
      fps={30}
      width={1920}
      height={1080}
    />
    <Composition
      id="TestCard"
      component={TestCard}
      durationInFrames={90}
      fps={30}
      width={640}
      height={360}
    />
    <Composition
      id="ThreeTest"
      component={ThreeTest}
      durationInFrames={60}
      fps={30}
      width={640}
      height={360}
    />
    <Composition
      id="HeroSheet"
      component={HeroSheet}
      durationInFrames={1}
      fps={30}
      width={1728}
      height={2592}
    />
  </>
);

registerRoot(Root);
