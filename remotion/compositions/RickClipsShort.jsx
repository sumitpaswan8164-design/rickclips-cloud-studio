import React from 'react';
import {AbsoluteFill, useCurrentFrame, useVideoConfig} from 'remotion';
import {CanvasBackdrop} from '../components/CanvasBackdrop.jsx';
import {CharacterCard} from '../components/CharacterCard.jsx';
import {Scene3D} from '../components/Scene3D.jsx';
import {Captions} from '../components/Captions.jsx';
import {TitleCard} from '../components/TitleCard.jsx';
import {GrainOverlay} from '../components/GrainOverlay.jsx';
import {AudioTrack} from '../components/AudioTrack.jsx';

// Demo timeline used when no --props file is passed. 6 x 300 = 1800 frames.
export const DEMO_TIMELINE = {
  slug: 'demo',
  title: 'THE DEMO SHORT',
  fps: 30,
  width: 1920,
  height: 1080,
  scenes: [
    {id: 's1', kind: 'canvas', palette: 'day', title: 'Opening', caption: 'You see, the whole town had one problem.', from: 0, to: 300},
    {id: 's2', kind: '3d', palette: 'day', camera: 'push', title: 'The town', caption: 'Nobody agreed on what to do about it.', from: 300, to: 600},
    {id: 's3', kind: 'canvas', palette: 'dusk', title: 'The plan', caption: 'So they called a meeting. It went badly.', from: 600, to: 900},
    {id: 's4', kind: '3d', palette: 'dusk', camera: 'orbit', title: 'The attempt', caption: 'The first plan lasted four minutes.', from: 900, to: 1200},
    {id: 's5', kind: 'canvas', palette: 'night', title: 'The twist', caption: 'Then somebody had a much worse idea.', from: 1200, to: 1500},
    {id: 's6', kind: '3d', palette: 'night', camera: 'pull', title: 'The payoff', caption: 'And that is how the town got its nickname.', from: 1500, to: 1800},
  ],
  captions: [
    {from: 15, to: 140, text: 'You see, the whole town had one problem.'},
    {from: 160, to: 290, text: 'Nobody agreed on it.'},
    {from: 320, to: 470, text: 'So they called a meeting.'},
    {from: 490, to: 590, text: 'It went badly.'},
    {from: 620, to: 760, text: 'The first plan lasted four minutes.'},
    {from: 780, to: 890, text: 'Then somebody had a much worse idea.'},
    {from: 920, to: 1060, text: 'And that is how the town got its nickname.'},
    {from: 1080, to: 1190, text: 'Nobody talks about it.'},
    {from: 1220, to: 1360, text: 'But the sign is still there.'},
    {from: 1380, to: 1490, text: 'Right where they left it.'},
    {from: 1520, to: 1660, text: 'So next time you pass through...'},
    {from: 1680, to: 1785, text: '...say hello to the mayor.'},
  ],
  audio: null,
};

const DEFAULT_CAST = [
  {seed: 3, mood: 'smile', hat: 'cap', prop: 'shovel', x: 0.08, h: 0.62, palette: {shirt: '#c8503c', hat: '#2f5d50'}},
  {seed: 11, mood: 'shout', hat: 'beanie', prop: 'flag', flip: true, x: 0.62, h: 0.62,
   palette: {shirt: '#3f6f9c', hat: '#9c3f4a', accent: '#e0b14e'}},
];

const CastLayer = ({cast, height, width, castHeight}) => {
  const list = (cast && cast.length ? cast : DEFAULT_CAST).slice(0, 4);
  return list.map((c, i) => {
    const ch = (c.h ?? 0.62) * (castHeight ?? height);
    const cw = (ch * 600) / 900;
    const left = (c.x ?? 0.15 + i * 0.45) * width;
    const bottom = (c.bottom ?? 0.0) * height;
    return (
      <CharacterCard
        key={i}
        spec={c}
        width={cw}
        height={ch}
        style={{left, bottom, position: 'absolute'}}
      />
    );
  });
};

export const RickClipsShort = (props) => {
  // `--props=timeline.json` passes the timeline fields at the top level, while
  // callers embedding the component can pass {timeline, castHeight}. Accept both.
  const timeline = props.timeline ?? (Array.isArray(props.scenes) ? props : null);
  const castHeight = props.castHeight;
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const tl = timeline && timeline.scenes && timeline.scenes.length ? timeline : DEMO_TIMELINE;
  const scenes = tl.scenes;
  const scene = scenes.find((s) => frame >= s.from && frame < s.to) || scenes[scenes.length - 1];
  const local = Math.max(0, frame - scene.from);
  const t = local / fps;
  const seed = scene.seed ?? 7;

  return (
    <AbsoluteFill style={{backgroundColor: '#141018', overflow: 'hidden'}}>
      {scene.kind === 'title' ? (
        <TitleCard title={scene.title || tl.title || 'RickClips'} subtitle={scene.caption} palette={scene.palette} />
      ) : scene.kind === '3d' ? (
        <Scene3D
          width={width}
          height={height}
          palette={scene.palette || 'day'}
          camera={scene.camera || 'push'}
          seed={seed}
          t={t}
          moveDuration={scene.moveDuration ?? Math.min(6, (scene.to - scene.from) / fps / 2.2)}
        />
      ) : (
        <>
          <CanvasBackdrop width={width} height={height} palette={scene.palette || 'day'} seed={seed} />
          <CastLayer cast={scene.cast} height={height} width={width} castHeight={castHeight} />
        </>
      )}

      {scene.kind === '3d' && scene.cast ? (
        <CastLayer cast={scene.cast} height={height} width={width} castHeight={castHeight} />
      ) : null}

      <Captions captions={tl.captions || []} fontSize={Math.round(width * 0.033)} />
      <GrainOverlay width={width} height={height} seed={7} />
      <AudioTrack audio={tl.audio} />
    </AbsoluteFill>
  );
};
