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
 * spec: {seed, mood:'smile'|'flat'|'shout'|'wink',
 *        hat:'cap'|'beanie'|'hood'|'none',
 *        hair:'spiky'|'short'|'none', hairColor, aura:boolean,
 *        palette:{skin,shirt,pants,hat,accent},
 *        prop:'shovel'|'flag'|'shield'|'hammer'|'orb'|'snacks'|'none',
 *        flip:boolean}
 */
export function drawCharacterCard(ctx, spec = {}, width = 600, height = 900) {
  const seed = spec.seed ?? 7;
  const rng = mulberry32(seed);
  const pal = {...DEFAULT, ...(spec.palette || {})};
  const mood = spec.mood || 'smile';
  const hat = spec.hat || 'cap';
  const prop = spec.prop || 'none';
  const hair = spec.hair || 'none';
  const hairColor = spec.hairColor || '#18151f';
  const aura = Boolean(spec.aura);
  const outfit = spec.outfit || 'overalls';

  ctx.save();
  ctx.clearRect(0, 0, width, height);
  const s = Math.min(width / 600, height / 900);
  ctx.translate((width - 600 * s) / 2, (height - 900 * s) / 2);
  ctx.scale(s, s);
  if (spec.flip) {
    ctx.translate(600, 0);
    ctx.scale(-1, 1);
  }

  // power-up aura (behind the whole figure)
  if (aura) {
    const arng = mulberry32(seed + 99);
    ctx.save();
    ctx.globalAlpha = 0.88;
    ctx.fillStyle = pal.accent;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 7;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    const cy = 520;
    const spikes = 11;
    for (let i = 0; i <= spikes * 2; i++) {
      const a = Math.PI * 0.78 + (i / (spikes * 2)) * Math.PI * 1.44;
      const rr = i % 2 === 0 ? 330 + arng() * 55 : 245 + arng() * 20;
      const x = 300 + Math.cos(a) * rr;
      const y = cy + Math.sin(a) * rr * 0.95;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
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

  // outfit details
  if (outfit === 'gi') {
    // blue undershirt V at the collar
    ctx.save();
    ctx.fillStyle = pal.pants;
    ctx.beginPath();
    ctx.moveTo(238, 412);
    ctx.quadraticCurveTo(300, 452, 362, 412);
    ctx.lineTo(348, 500);
    ctx.quadraticCurveTo(300, 530, 252, 500);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.stroke();
    // sash / belt
    ctx.fillStyle = pal.pants;
    blob(ctx, [[228, 586], [372, 586], [366, 628], [234, 628]], rng, 2);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.restore();
  } else {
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
  }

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

  // hood (drawn behind the head so the face stays visible)
  if (hat === 'hood') {
    ctx.save();
    ctx.fillStyle = pal.hat;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 9;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(300, 56);
    ctx.bezierCurveTo(430, 62, 512, 170, 500, 318);
    ctx.bezierCurveTo(494, 400, 448, 446, 400, 468);
    ctx.lineTo(200, 468);
    ctx.bezierCurveTo(152, 446, 106, 400, 100, 318);
    ctx.bezierCurveTo(88, 170, 170, 62, 300, 56);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = pal.hatShade;
    ctx.beginPath();
    ctx.ellipse(440, 300, 120, 250, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.restore();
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

  // hair
  if (hair === 'spiky') {
    ctx.save();
    ctx.fillStyle = hairColor;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 9;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(166, 268);
    ctx.lineTo(134, 176);
    ctx.lineTo(206, 196);
    ctx.lineTo(186, 82);
    ctx.lineTo(250, 142);
    ctx.lineTo(278, 34);
    ctx.lineTo(316, 134);
    ctx.lineTo(362, 44);
    ctx.lineTo(366, 146);
    ctx.lineTo(448, 82);
    ctx.lineTo(408, 184);
    ctx.lineTo(474, 170);
    ctx.lineTo(430, 268);
    ctx.quadraticCurveTo(408, 220, 384, 200);
    ctx.lineTo(350, 186);
    ctx.lineTo(318, 204);
    ctx.lineTo(280, 188);
    ctx.lineTo(238, 204);
    ctx.lineTo(198, 198);
    ctx.quadraticCurveTo(182, 222, 166, 268);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else if (hair === 'short') {
    ctx.save();
    ctx.fillStyle = hairColor;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 9;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.arc(300, headCy, 150, Math.PI * 1.02, Math.PI * 1.98);
    ctx.quadraticCurveTo(420, headCy - 82, 370, headCy - 98);
    ctx.quadraticCurveTo(335, headCy - 106, 300, headCy - 82);
    ctx.quadraticCurveTo(260, headCy - 106, 220, headCy - 96);
    ctx.quadraticCurveTo(176, headCy - 80, 150, headCy - 14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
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
  } else if (prop === 'shield') {
    const sx = 448;
    const sy = 590;
    ctx.save();
    ctx.fillStyle = pal.accent;
    wobbleCircle(ctx, sx, sy, 86, rng, 0.02, 30);
    ctx.fill();
    stroke(ctx, 7);
    ctx.fillStyle = '#efe9dc';
    wobbleCircle(ctx, sx, sy, 62, mulberry32(seed + 5), 0.02, 26);
    ctx.fill();
    stroke(ctx, 5);
    ctx.fillStyle = pal.shirt;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rr = i % 2 === 0 ? 32 : 14;
      const px = sx + Math.cos(a) * rr;
      const py = sy + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    stroke(ctx, 4);
    ctx.restore();
  } else if (prop === 'hammer') {
    ctx.save();
    ctx.strokeStyle = INK;
    ctx.lineCap = 'round';
    ctx.lineWidth = 16;
    ctx.beginPath();
    ctx.moveTo(448, 712);
    ctx.lineTo(486, 486);
    ctx.stroke();
    ctx.strokeStyle = '#8a6a44';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(448, 712);
    ctx.lineTo(486, 486);
    ctx.stroke();
    ctx.translate(486, 470);
    ctx.rotate(-0.28);
    ctx.fillStyle = '#9aa3ab';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.rect(-74, -42, 148, 78);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#c3cbd1';
    ctx.fillRect(-74, -42, 148, 22);
    ctx.strokeRect(-74, -42, 148, 22);
    ctx.restore();
  } else if (prop === 'orb') {
    const ox = 446;
    const oy = 556;
    ctx.save();
    const glow = ctx.createRadialGradient(ox, oy, 8, ox, oy, 88);
    glow.addColorStop(0, pal.accent);
    glow.addColorStop(0.45, pal.accent + '88');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(ox, oy, 88, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = pal.accent;
    wobbleCircle(ctx, ox, oy, 36, rng, 0.08, 24);
    ctx.fill();
    stroke(ctx, 6);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(ox - 10, oy - 11, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (prop === 'snacks') {
    ctx.save();
    ctx.translate(448, 636);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 6;
    ctx.lineJoin = 'round';
    ctx.fillStyle = '#d94b3d';
    ctx.beginPath();
    ctx.moveTo(-42, -34); ctx.lineTo(42, -34); ctx.lineTo(30, 74); ctx.lineTo(-30, 74);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = '#f2e6d8';
    for (let i = -1; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(-36 + i * 24, -34); ctx.lineTo(-24 + i * 24, 74);
      ctx.lineTo(-10 + i * 24, 74); ctx.lineTo(-22 + i * 24, -34);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    ctx.fillStyle = '#f6dc7a';
    for (const [px, py, pr] of [[-28, -48, 17], [0, -58, 20], [28, -46, 17], [-14, -66, 14], [16, -70, 15], [4, -44, 16]]) {
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.restore();
}
