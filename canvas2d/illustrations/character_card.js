// Canvas 2D hand-drawn character card generator.
// Pure Canvas API, deterministic from a seed. Used by the browser preview and
// by Remotion (same drawing code). Design space: 600 x 900.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const INK = '#1b1622';

function shade(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, ((n >> 16) & 255) + amount));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 255) + amount));
  const b = Math.max(0, Math.min(255, (n & 255) + amount));
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

function wobbleCircle(ctx, cx, cy, r, rng, wob = 0.035, n = 44) {
  ctx.beginPath();
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rr = r * (1 + (rng() - 0.5) * 2 * wob);
    const x = cx + Math.cos(a) * rr;
    const y = cy + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function blob(ctx, pts, rng, wob = 3) {
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = pts[i];
    const jx = x + (rng() - 0.5) * wob;
    const jy = y + (rng() - 0.5) * wob;
    if (i === 0) ctx.moveTo(jx, jy);
    else ctx.lineTo(jx, jy);
  }
  ctx.closePath();
}

function stroke(ctx, width = 7) {
  ctx.strokeStyle = INK;
  ctx.lineWidth = width;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();
}

function fillShade(ctx, pathFn, color, shadeColor) {
  ctx.save();
  pathFn();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.clip();
  ctx.fillStyle = shadeColor;
  ctx.beginPath();
  ctx.ellipse(420, 560, 260, 380, -0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

const DEFAULT = {
  skin: '#f2e6d8',
  shirt: '#c8503c',
  shirtShade: '#9e3a2c',
  pants: '#3a4a63',
  pantsShade: '#2b3749',
  hat: '#2f5d50',
  hatShade: '#244a40',
  accent: '#e0b14e',
};

/**
 * Draw one character card.
 * spec: {seed, mood:'smile'|'flat'|'shout'|'wink', hat:'cap'|'beanie'|'none',
 *        palette:{skin,shirt,pants,hat,accent}, prop:'shovel'|'flag'|'none',
 *        flip:boolean}
 */
export function drawCharacterCard(ctx, spec = {}, width = 600, height = 900) {
  const seed = spec.seed ?? 7;
  const rng = mulberry32(seed);
  const pal = {...DEFAULT, ...(spec.palette || {})};
  const mood = spec.mood || 'smile';
  const hat = spec.hat || 'cap';
  const prop = spec.prop || 'none';

  ctx.save();
  ctx.clearRect(0, 0, width, height);
  const s = Math.min(width / 600, height / 900);
  ctx.translate((width - 600 * s) / 2, (height - 900 * s) / 2);
  ctx.scale(s, s);
  if (spec.flip) {
    ctx.translate(600, 0);
    ctx.scale(-1, 1);
  }

  // ground shadow
  ctx.save();
  ctx.fillStyle = 'rgba(20,16,26,0.18)';
  ctx.beginPath();
  ctx.ellipse(300, 852, 165, 26, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // legs
  ctx.strokeStyle = INK;
  ctx.lineWidth = 17;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(252, 700); ctx.lineTo(240 + rng() * 10, 838);
  ctx.moveTo(348, 700); ctx.lineTo(360 + rng() * 10, 838);
  ctx.stroke();
  // boots
  ctx.fillStyle = '#2a2320';
  for (const [bx, by, ang] of [[236, 845, -0.08], [364, 845, 0.08]]) {
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(ang);
    blob(ctx, [[-38, -8], [34, -12], [44, 10], [-30, 14]], rng, 3);
    ctx.fill();
    stroke(ctx, 6);
    ctx.restore();
  }

  // body (bean)
  const bodyPts = [
    [232, 420], [300, 400], [368, 420], [392, 520],
    [380, 650], [300, 700], [220, 650], [208, 520],
  ];
  fillShade(ctx, () => blob(ctx, bodyPts, rng, 2), pal.shirt, pal.shirtShade);
  blob(ctx, bodyPts, mulberry32(seed + 1), 1);
  stroke(ctx, 8);

  // overall bib / belt detail
  ctx.save();
  ctx.fillStyle = pal.pants;
  blob(ctx, [[240, 560], [360, 560], [352, 690], [248, 690]], rng, 2);
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(250, 570); ctx.lineTo(350, 570);
  ctx.stroke();
  ctx.restore();

  // arms
  ctx.strokeStyle = INK;
  ctx.lineWidth = 16;
  ctx.beginPath();
  ctx.moveTo(224, 470);
  ctx.quadraticCurveTo(170, 560, 188, 620);
  ctx.moveTo(376, 470);
  ctx.quadraticCurveTo(430, 560, 412, 620);
  ctx.stroke();
  // hands
  for (const [hx, hy] of [[188, 626], [412, 626]]) {
    ctx.fillStyle = pal.skin;
    wobbleCircle(ctx, hx, hy, 22, rng, 0.06, 20);
    ctx.fill();
    stroke(ctx, 5);
  }

  // neck
  ctx.fillStyle = pal.skin;
  ctx.fillRect(280, 380, 40, 46);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(280, 390); ctx.lineTo(280, 420);
  ctx.moveTo(320, 390); ctx.lineTo(320, 420);
  ctx.stroke();

  // head
  const headCy = 282;
  const headR = 148;
  fillShade(ctx, () => wobbleCircle(ctx, 300, headCy, headR, rng, 0.03), pal.skin, '#d9c7b4');
  wobbleCircle(ctx, 300, headCy, headR, mulberry32(seed + 2), 0.025);
  stroke(ctx, 9);

  // ears
  for (const ex of [152, 448]) {
    ctx.fillStyle = pal.skin;
    wobbleCircle(ctx, ex, headCy + 18, 26, rng, 0.08, 18);
    ctx.fill();
    stroke(ctx, 5);
  }

  // eyes
  const eyeY = headCy - 22;
  const wink = mood === 'wink';
  for (const [i, ex] of [252, 348].entries()) {
    if (wink && i === 1) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(ex, eyeY, 20, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
      continue;
    }
    ctx.fillStyle = '#fff';
    wobbleCircle(ctx, ex, eyeY, 24, rng, 0.05, 20);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(ex + 3, eyeY + 3, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(ex - 1, eyeY - 2, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // brows
  ctx.strokeStyle = INK;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(226, eyeY - 42);
  ctx.quadraticCurveTo(252, eyeY - 54, 278, eyeY - 42);
  ctx.moveTo(322, eyeY - 42);
  ctx.quadraticCurveTo(348, eyeY - 54, 374, eyeY - 42);
  ctx.stroke();

  // nose
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(302, eyeY + 20);
  ctx.quadraticCurveTo(288, eyeY + 52, 306, eyeY + 54);
  ctx.stroke();

  // mouth
  ctx.strokeStyle = INK;
  ctx.fillStyle = '#7d2e2e';
  ctx.lineWidth = 6;
  if (mood === 'shout') {
    ctx.beginPath();
    ctx.ellipse(300, headCy + 78, 40, 30, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (mood === 'flat') {
    ctx.beginPath();
    ctx.moveTo(268, headCy + 78);
    ctx.quadraticCurveTo(300, headCy + 84, 332, headCy + 78);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(260, headCy + 66);
    ctx.quadraticCurveTo(300, headCy + 112, 340, headCy + 66);
    ctx.stroke();
  }

  // hat
  if (hat === 'cap') {
    ctx.fillStyle = pal.hat;
    ctx.beginPath();
    ctx.arc(300, headCy - 60, 132, Math.PI * 1.02, Math.PI * 1.98);
    ctx.quadraticCurveTo(300, headCy - 148, 300, headCy - 148);
    ctx.closePath();
    ctx.fill();
    stroke(ctx, 8);
    ctx.fillStyle = pal.hatShade;
    ctx.beginPath();
    ctx.ellipse(300, headCy - 62, 138, 18, 0, 0, Math.PI);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 6;
    ctx.stroke();
    // badge
    ctx.fillStyle = pal.accent;
    wobbleCircle(ctx, 300, headCy - 128, 16, rng, 0.1, 14);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.stroke();
  } else if (hat === 'beanie') {
    ctx.fillStyle = pal.hat;
    ctx.beginPath();
    ctx.arc(300, headCy - 52, 128, Math.PI, Math.PI * 2);
    ctx.lineTo(428, headCy - 46);
    ctx.lineTo(172, headCy - 46);
    ctx.closePath();
    ctx.fill();
    stroke(ctx, 8);
    ctx.fillStyle = pal.hatShade;
    ctx.fillRect(170, headCy - 66, 260, 26);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 6;
    ctx.strokeRect(170, headCy - 66, 260, 26);
    ctx.fillStyle = pal.accent;
    wobbleCircle(ctx, 300, headCy - 168, 18, rng, 0.12, 14);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.stroke();
  }

  // freckles / cheek marks
  ctx.fillStyle = 'rgba(120,60,50,0.35)';
  for (const [cx, cy] of [[214, headCy + 40], [386, headCy + 40]]) {
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(cx + (rng() - 0.5) * 22, cy + (rng() - 0.5) * 14, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // prop
  if (prop === 'shovel') {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(452, 700); ctx.lineTo(500, 470);
    ctx.stroke();
    ctx.fillStyle = '#8a7a63';
    blob(ctx, [[474, 470], [526, 486], [514, 540], [466, 522]], rng, 3);
    ctx.fill();
    stroke(ctx, 6);
  } else if (prop === 'flag') {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(452, 720); ctx.lineTo(452, 430);
    ctx.stroke();
    ctx.fillStyle = pal.accent;
    blob(ctx, [[452, 436], [560, 462], [452, 500]], rng, 3);
    ctx.fill();
    stroke(ctx, 6);
  }

  ctx.restore();
}
