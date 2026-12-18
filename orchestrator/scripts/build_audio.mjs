// Generates a calm synth music bed and simple SFX hits with FFmpeg (no paid
// assets). Usage:
//   node orchestrator/scripts/build_audio.mjs --out public/audio/demo/bed.wav --seconds 64
//   node orchestrator/scripts/build_audio.mjs --sfx hit --out public/audio/demo/hit.wav
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {run} from './lib/shell.mjs';
import {ensureDir, parseArgs, log} from './lib/util.mjs';

export async function makeBed(outWav, seconds = 64) {
  ensureDir(path.dirname(outWav));
  const S = Math.max(4, Number(seconds) || 64);
  const fadeOut = (S - 2).toFixed(2);
  // FFmpeg's sine source peaks at ~0.125 (-21 dB mean for a bare tone), so
  // the four voices are summed near unity and scaled at the end for a bed
  // whose mean level is about -24 dBFS (calm, audible under captions).
  const graph =
    `[0:a]volume=1.0,tremolo=f=0.18:d=0.45[a];` +
    `[1:a]volume=0.6,tremolo=f=0.11:d=0.5[b];` +
    `[2:a]volume=0.4,tremolo=f=0.23:d=0.4[c];` +
    `[3:a]volume=0.8,tremolo=f=0.12:d=0.4[d];` +
    `[a][b][c][d]amix=inputs=4:normalize=0,` +
    `afade=t=in:d=2,afade=t=out:st=${fadeOut}:d=2,volume=0.62[out]`;
  const args = ['-y', '-v', 'error',
    '-f', 'lavfi', '-i', `sine=frequency=146.83:duration=${S}`,
    '-f', 'lavfi', '-i', `sine=frequency=220:duration=${S}`,
    '-f', 'lavfi', '-i', `sine=frequency=293.66:duration=${S}`,
    '-f', 'lavfi', '-i', `sine=frequency=73.42:duration=${S}`,
    '-filter_complex', graph, '-map', '[out]', '-ar', '48000', '-ac', '2', outWav];
  let r = await run('ffmpeg', args, {timeout: 120000});
  if (r.code !== 0) {
    // Fallback without tremolo (older ffmpeg builds)
    const g2 = `[0:a]volume=0.8[a];[1:a]volume=0.5[b];[2:a]volume=0.35[c];[3:a]volume=0.65[d];` +
      `[a][b][c][d]amix=inputs=4:normalize=0,afade=t=in:d=2,afade=t=out:st=${fadeOut}:d=2,volume=0.62[out]`;
    const args2 = [...args];
    args2[args2.indexOf('-filter_complex') + 1] = g2;
    r = await run('ffmpeg', args2, {timeout: 120000});
  }
  return {ok: r.code === 0 && fs.existsSync(outWav), stderr: r.stderr};
}

const SFX = {
  hit: {freq: 180, dur: 0.26},
  pop: {freq: 520, dur: 0.14},
  thud: {freq: 70, dur: 0.38},
};

export async function makeSfx(outWav, kind = 'hit') {
  const spec = SFX[kind] || SFX.hit;
  ensureDir(path.dirname(outWav));
  const graph = `sine=frequency=${spec.freq}:duration=${spec.dur},` +
    `afade=t=in:d=0.004,afade=t=out:st=${(spec.dur * 0.15).toFixed(3)}:d=${(spec.dur * 0.85).toFixed(3)},volume=0.6`;
  const r = await run('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', graph,
    '-ar', '48000', '-ac', '1', outWav], {timeout: 60000});
  return {ok: r.code === 0 && fs.existsSync(outWav), stderr: r.stderr};
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2));
  if (!args.out) {
    console.error('usage: --out file.wav [--seconds 64] | --sfx hit|pop|thud');
    process.exit(1);
  }
  const r = args.sfx ? await makeSfx(args.out, args.sfx) : await makeBed(args.out, args.seconds || 64);
  if (!r.ok) {
    console.error('[audio] failed:', r.stderr);
    process.exit(1);
  }
  log('audio written:', args.out);
}
