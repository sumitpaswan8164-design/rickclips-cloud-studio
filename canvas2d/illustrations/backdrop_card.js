// Canvas 2D painted backdrop: sky, sun, clouds, layered hills, town, ground.
// Pure Canvas API, deterministic. Design space 1920 x 1080.

import {mulberry32} from './character_card.js';

const PALETTES = {
  day: {
    skyTop: '#6fb6e8', skyBottom: '#cfe7f2', sun: '#fff3c4', sunGlow: 'rgba(255,243,196,0.35)',
    hillFar: '#7e9c86', hillMid: '#5f8168', hillNear: '#47654e',
    ground: '#b59455', groundShade: '#987844', road: '#8a7a68',
    cloud: '#f7fbfd', town: '#6d5a4a', roof: '#7c4436',
  },
  dusk: {
    skyTop: '#3f4f8f', skyBottom: '#f2a45c', sun: '#ffd9a0', sunGlow: 'rgba(255,180,110,0.4)',
    hillFar: '#5a4a63', hillMid: '#46394f', hillNear: '#332a3b',
    ground: '#7a5a3c', groundShade: '#5e442d', road: '#5a4a42',
    cloud: '#f6c9a6', town: '#3a2f33', roof: '#4a2a2a',
  },
  night: {
    skyTop: '#0b1230', skyBottom: '#243a63', sun: '#e8eeff', sunGlow: 'rgba(220,230,255,0.25)',
    hillFar: '#1d2a3a', hillMid: '#16202e', hillNear: '#101823',
    ground: '#2c2a24', groundShade: '#1f1e19', road: '#2a2a2e',
    cloud: '#7c8aa8', town: '#141820', roof: '#1c1c24',
  },
};

function cloud(ctx, x, y, scale, rng, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.beginPath();
  const lobes = 4 + Math.floor(rng() * 3);
  for (let i = 0; i < lobes; i++) {
    const lx = (i - lobes / 2) * 38 * scale;
    const ly = (rng() - 0.5) * 18 * scale;
    const r = (30 + rng() * 24) * scale;
    ctx.moveTo(lx + r, ly);
    ctx.arc(lx, ly, r, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.restore();
}

function hillLayer(ctx, y, amp, color, rng, w, h) {
  ctx.beginPath();
  ctx.moveTo(-40, h);
  ctx.lineTo(-40, y);
  const steps = 12;
  for (let i = 0; i <= steps; i++) {
    const x = -40 + ((w + 80) * i) / steps;
    const yy = y - Math.sin((i / steps) * Math.PI * 1.6 + rng() * 0.8) * amp - rng() * 14;
    ctx.lineTo(x, yy);
  }
  ctx.lineTo(w + 40, h);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

export function drawBackdrop(ctx, spec = {}, width = 1920, height = 1080) {
  const seed = spec.seed ?? 7;
  const rng = mulberry32(seed);
  const pal = PALETTES[spec.palette || 'day'] || PALETTES.day;
  const horizon = height * 0.58;

  ctx.save();
  ctx.clearRect(0, 0, width, height);

  // sky
  const sky = ctx.createLinearGradient(0, 0, 0, horizon + 120);
  sky.addColorStop(0, pal.skyTop);
  sky.addColorStop(1, pal.skyBottom);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, horizon + 140);

  // sun / moon
  const sx = width * (0.18 + (seed % 5) * 0.12);
  const sy = height * 0.18;
  const sr = spec.palette === 'night' ? 46 : 64;
  ctx.fillStyle = pal.sunGlow;
  for (let i = 3; i >= 1; i--) {
    ctx.beginPath();
    ctx.arc(sx, sy, sr + i * 26, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = pal.sun;
  ctx.beginPath();
  ctx.arc(sx, sy, sr, 0, Math.PI * 2);
  ctx.fill();

  // clouds
  const nClouds = spec.palette === 'night' ? 3 : 6;
  for (let i = 0; i < nClouds; i++) {
    cloud(ctx, rng() * width, height * (0.06 + rng() * 0.26), 0.8 + rng() * 1.4,
      rng, pal.cloud);
  }

  // hills
  hillLayer(ctx, horizon - 40, 70, pal.hillFar, rng, width, height);
  hillLayer(ctx, horizon + 10, 46, pal.hillMid, mulberry32(seed + 1), width, height);
  hillLayer(ctx, horizon + 58, 28, pal.hillNear, mulberry32(seed + 2), width, height);

  // town silhouette
  ctx.save();
  ctx.translate(width * 0.5, horizon + 40);
  const townRng = mulberry32(seed + 3);
  for (let i = 0; i < 9; i++) {
    const bw = 60 + townRng() * 90;
    const bh = 50 + townRng() * 90;
    const bx = -width * 0.34 + i * (width * 0.085) + townRng() * 20;
    ctx.fillStyle = pal.town;
    ctx.fillRect(bx, -bh, bw, bh);
    ctx.fillStyle = pal.roof;
    ctx.beginPath();
    ctx.moveTo(bx - 8, -bh);
    ctx.lineTo(bx + bw / 2, -bh - 34);
    ctx.lineTo(bx + bw + 8, -bh);
    ctx.closePath();
    ctx.fill();
    // lit window
    ctx.fillStyle = spec.palette === 'night' ? 'rgba(255,214,120,0.75)' : 'rgba(255,255,255,0.18)';
    ctx.fillRect(bx + bw * 0.2, -bh * 0.65, bw * 0.16, bh * 0.18);
  }
  ctx.restore();

  // ground
  const ground = ctx.createLinearGradient(0, horizon + 70, 0, height);
  ground.addColorStop(0, pal.ground);
  ground.addColorStop(1, pal.groundShade);
  ctx.fillStyle = ground;
  ctx.fillRect(0, horizon + 60, width, height - horizon - 60);

  // road
  ctx.fillStyle = pal.road;
  ctx.beginPath();
  ctx.moveTo(width * 0.42, horizon + 60);
  ctx.lineTo(width * 0.58, horizon + 60);
  ctx.lineTo(width * 0.78, height);
  ctx.lineTo(width * 0.22, height);
  ctx.closePath();
  ctx.fill();

  // ground texture strokes
  ctx.strokeStyle = 'rgba(40,30,20,0.18)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 260; i++) {
    const gx = rng() * width;
    const gy = horizon + 70 + rng() * (height - horizon - 70);
    const len = 6 + rng() * 18;
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx + (rng() - 0.5) * 6, gy - len);
    ctx.stroke();
  }

  // foreground grass tufts
  ctx.strokeStyle = 'rgba(30,40,22,0.35)';
  ctx.lineWidth = 4;
  for (let i = 0; i < 90; i++) {
    const gx = rng() * width;
    const gy = height - rng() * height * 0.22;
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.quadraticCurveTo(gx + 8, gy - 22, gx + (rng() - 0.5) * 30, gy - 44);
    ctx.stroke();
  }

  // warm vignette
  const vg = ctx.createRadialGradient(width / 2, height * 0.45, height * 0.2,
    width / 2, height * 0.55, width * 0.8);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(20,12,8,0.22)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, width, height);

  ctx.restore();
}

export const BACKDROP_PALETTES = PALETTES;
