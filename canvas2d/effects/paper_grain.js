// Canvas 2D post effects: paper grain, vignette, ink border.
// All deterministic; grain is cached per size/seed.

import {mulberry32} from '../illustrations/character_card.js';

const grainCache = new Map();

export function makeGrainCanvas(width, height, seed = 7, strength = 26) {
  const key = `${width}x${height}:${seed}:${strength}`;
  if (grainCache.has(key)) return grainCache.get(key);
  const c = typeof OffscreenCanvas !== 'undefined'
    ? new OffscreenCanvas(width, height)
    : Object.assign(document.createElement('canvas'), {width, height});
  const g = c.getContext('2d');
  const img = g.createImageData(width, height);
  const rng = mulberry32(seed);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 128 + (rng() - 0.5) * strength * 2;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 22;
  }
  g.putImageData(img, 0, 0);
  grainCache.set(key, c);
  return c;
}

export function drawPaperGrain(ctx, width, height, seed = 7, alpha = 0.35) {
  const c = makeGrainCanvas(Math.max(2, Math.floor(width / 2)), Math.max(2, Math.floor(height / 2)), seed);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.globalCompositeOperation = 'multiply';
  ctx.drawImage(c, 0, 0, width, height);
  ctx.restore();
}

export function drawVignette(ctx, width, height, strength = 0.28) {
  const vg = ctx.createRadialGradient(width / 2, height * 0.48, height * 0.25,
    width / 2, height * 0.55, width * 0.75);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, `rgba(18,10,6,${strength})`);
  ctx.save();
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}

export function drawInkBorder(ctx, width, height, margin = 26, seed = 7) {
  const rng = mulberry32(seed);
  ctx.save();
  ctx.strokeStyle = 'rgba(27,22,34,0.85)';
  ctx.lineWidth = 10;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  const step = 60;
  for (let x = margin; x <= width - margin; x += step) {
    const y = margin + (rng() - 0.5) * 5;
    if (x === margin) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  for (let y = margin; y <= height - margin; y += step) {
    const x = width - margin + (rng() - 0.5) * 5;
    ctx.lineTo(x, y);
  }
  for (let x = width - margin; x >= margin; x -= step) {
    const y = height - margin + (rng() - 0.5) * 5;
    ctx.lineTo(x, y);
  }
  for (let y = height - margin; y >= margin; y -= step) {
    const x = margin + (rng() - 0.5) * 5;
    ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}
