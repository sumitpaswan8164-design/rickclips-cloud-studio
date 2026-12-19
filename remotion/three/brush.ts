// Hand-drawn brush-ink kit for character cards (emus + people), Canvas2D only so it
// runs in the browser (three.js CanvasTexture) and in node-canvas for fast art previews.
// Rules ported from the reference study: wobbly closed curves, variable-width ink
// (heavy on the bottom-right side, thin top-left), flat matte fills, paper grain.
export type Pt = [number, number];
export type Ctl = [number, number] | [number, number, 1];

export const INK = "#1b1220";

export const rng = (seed: number) => {
  let a = (Math.floor(seed * 9301 + 49297) >>> 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

export const hsh = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const smooth = (t: number) => { const u = clamp(t, 0, 1); return u * u * (3 - 2 * u); };

/** additive RGBA colour mixing (hex or [r,g,b] 0..255) */
export const mixCol = (a: string | number[], b: string | number[], t: number): string => {
  const A = typeof a === "string" ? hex(a) : a, B = typeof b === "string" ? hex(b) : b;
  const c = [0, 1, 2].map((i) => Math.round(lerp(A[i], B[i], t)));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
};
export const hex = (h: string): number[] => {
  const s = h.replace("#", "");
  return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
};
export const shade = (h: string, k: number): string => {
  // k < 0 darken toward plum ink, k > 0 lighten toward warm cream
  return k < 0 ? mixCol(h, [27, 18, 32], -k) : mixCol(h, [255, 238, 208], k);
};

/** centripetal Catmull-Rom through control points; [x,y,1] marks a corner (no tangent through it). */
export function curve(pts: Ctl[], closed = true, seg = 8): Pt[] {
  const n = pts.length;
  if (n < 2) return [];
  const P = pts.map((p) => [p[0], p[1], p.length > 2 && (p as number[])[2] === 1] as [number, number, boolean]);
  const out: Pt[] = [];
  const at = (i: number): [number, number, boolean] => (closed ? P[((i % n) + n) % n] : P[clamp(i, 0, n - 1)]);
  const m = closed ? n : n - 1;
  for (let i = 0; i < m; i++) {
    const p1 = at(i), p2 = at(i + 1);
    if (Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) < 1e-5) continue;
    const p0 = p1[2] ? p1 : at(i - 1);
    const p3 = p2[2] ? p2 : at(i + 2);
    const d01 = Math.max(1e-4, Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) ** 0.5);
    const d12 = Math.max(1e-4, Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) ** 0.5);
    const d23 = Math.max(1e-4, Math.hypot(p3[0] - p2[0], p3[1] - p2[1]) ** 0.5);
    const t0 = 0, t1 = t0 + d01, t2 = t1 + d12, t3 = t2 + d23;
    for (let k = 0; k < seg; k++) {
      const t = t1 + ((t2 - t1) * k) / seg;
      const a1 = ((t1 - t) / (t1 - t0)) * p0[0] + ((t - t0) / (t1 - t0)) * p1[0];
      const a1y = ((t1 - t) / (t1 - t0)) * p0[1] + ((t - t0) / (t1 - t0)) * p1[1];
      const a2 = ((t2 - t) / (t2 - t1)) * p1[0] + ((t - t1) / (t2 - t1)) * p2[0];
      const a2y = ((t2 - t) / (t2 - t1)) * p1[1] + ((t - t1) / (t2 - t1)) * p2[1];
      const a3 = ((t3 - t) / (t3 - t2)) * p2[0] + ((t - t2) / (t3 - t2)) * p3[0];
      const a3y = ((t3 - t) / (t3 - t2)) * p2[1] + ((t - t2) / (t3 - t2)) * p3[1];
      const b1 = ((t2 - t) / (t2 - t0)) * a1 + ((t - t0) / (t2 - t0)) * a2;
      const b1y = ((t2 - t) / (t2 - t0)) * a1y + ((t - t0) / (t2 - t0)) * a2y;
      const b2 = ((t3 - t) / (t3 - t1)) * a2 + ((t - t1) / (t3 - t1)) * a3;
      const b2y = ((t3 - t) / (t3 - t1)) * a2y + ((t - t1) / (t3 - t1)) * a3y;
      const cx = ((t2 - t) / (t2 - t1)) * b1 + ((t - t1) / (t2 - t1)) * b2;
      const cy = ((t2 - t) / (t2 - t1)) * b1y + ((t - t1) / (t2 - t1)) * b2y;
      out.push([cx, cy]);
    }
  }
  if (!closed) out.push([P[n - 1][0], P[n - 1][1]]);
  return out;
}

/** hand wobble: displace a dense polyline along its normal with layered slow waves. */
export function wobble(pts: Pt[], amp: number, seed: number, closed = false, waves = 2.5): Pt[] {
  const n = pts.length;
  if (n < 2 || amp === 0) return pts;
  const r = rng(seed * 7.31 + 1.7);
  const ph = [r() * 6.283, r() * 6.283, r() * 6.283, r() * 6.283];
  const L = [0];
  for (let i = 1; i < n; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const tot = L[n - 1] || 1;
  const out: Pt[] = new Array(n);
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1];
    const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
    const u = L[i] / tot;
    const env = closed ? 1 : Math.sin(Math.PI * clamp(u, 0, 1)) ** 0.6;
    const d = amp * env * (
      0.58 * Math.sin(6.2832 * waves * u + ph[0]) +
      0.3 * Math.sin(6.2832 * waves * 2.17 * u + ph[1]) +
      0.2 * Math.sin(6.2832 * waves * 4.31 * u + ph[2]) +
      0.12 * Math.sin(6.2832 * waves * 9.1 * u + ph[3])
    );
    out[i] = [pts[i][0] - ty * d, pts[i][1] + tx * d];
  }
  return out;
}

/** quick wobbly closed blob from control points (curve + wobble in one go). */
export function blob(pts: Ctl[], amp = 1.6, seed = 1, seg = 7, closed = true): Pt[] {
  return wobble(curve(pts, closed, seg), amp, seed, closed);
}

/** smooth ellipse polyline (optionally elliptical harmonics for an organic egg). */
export function oval(cx: number, cy: number, rx: number, ry: number, n = 28, rot = 0, harm: [number, number][] = []): Pt[] {
  const out: Pt[] = [];
  const c = Math.cos(rot), s = Math.sin(rot);
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2;
    let m = 1;
    for (const [h, amp] of harm) m += amp * Math.cos(h * a + h * 1.3);
    const x = rx * m * Math.cos(a), y = ry * m * Math.sin(a);
    out.push([cx + x * c - y * s, cy + x * s + y * c]);
  }
  return out;
}

export const tracePath = (ctx: any, pts: Pt[], closed = true) => {
  if (!pts.length) return;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  if (closed) ctx.closePath();
};

export function fillPoly(ctx: any, pts: Pt[], color: string, alpha = 1) {
  ctx.save();
  if (alpha < 1) ctx.globalAlpha *= alpha;
  tracePath(ctx, pts, true);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

export type BrushOpts = {
  color?: string;
  closed?: boolean;
  min?: number;   // width multiplier on thin side (default 0.55)
  max?: number;   // width multiplier on heavy side (default 1.85)
  dir?: Pt;       // heavy side direction, default bottom-right
  swell?: number; // slow hand-pressure swell amplitude (default 0.07)
  taper?: number; // open strokes: taper length fraction (default 0.16)
  alpha?: number;
  wobble?: number; // small local jitter amplitude in px
  seed?: number;
};

/** variable-width brush ink stroke built from filled quads + round joints (no ctx.stroke). */
export function brushStroke(ctx: any, src: Pt[], width: number, o: BrushOpts = {}) {
  let P = src;
  const closed = o.closed ?? false;
  if (closed && P.length > 2) {
    const a = P[0], b = P[P.length - 1];
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-3) P = P.slice(0, -1);
  }
  const n = P.length;
  if (n < 2) return;
  const dir = o.dir ?? [0.6, 0.8];
  const mn = o.min ?? 0.55, mx = o.max ?? 1.85;
  // cumulative length
  const L = [0];
  for (let i = 1; i <= n; i++) L.push(L[i - 1] + Math.hypot(P[i % n][0] - P[i - 1][0], P[i % n][1] - P[i - 1][1]));
  const tot = L[n] || 1;
  // outward normals for closed, plain normals for open
  let area = 0;
  if (closed) for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
  const sgn = area > 0 ? 1 : -1;
  const rr = rng((o.seed ?? 1) * 5.7 + 2.3);
  const press = rr() * 6.283;
  const cyc = Math.max(1, Math.round(tot / (width * 24)));
  const wob = o.wobble ?? 0;
  const wph = [rr() * 6.28, rr() * 6.28];
  const A: Pt[] = new Array(n), R: number[] = new Array(n);
  for (let i = 0; i < n; i++) {
    const pm = P[(i - 1 + n) % n], pp = P[(i + 1) % n];
    let tx = pp[0] - pm[0], ty = pp[1] - pm[1];
    const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
    let nx = ty * sgn, ny = -tx * sgn; // outward for closed (screen coords)
    if (!closed) { nx = ty; ny = -tx; }
    let s: number;
    if (closed) s = nx * dir[0] + ny * dir[1];
    else s = Math.abs(nx * dir[0] + ny * dir[1]) * 0.62;
    let t = clamp((s + 0.15) / 1.0, 0, 1);
    t = t * t * (3 - 2 * t);
    const u = L[i] / tot;
    let w = closed
      ? width * (mn + (mx - mn) * t) * (1 + (o.swell ?? 0.07) * Math.sin(u * 6.2832 * cyc + press))
      : width * (0.72 + 0.55 * t) * Math.pow(clamp(Math.min(u, 1 - u) / (o.taper ?? 0.16), 0.22, 1), 0.55);
    if (!closed) w *= 0.92 + 0.08 * Math.sin(u * 6.2832 * 2 + press);
    const j = wob ? wob * Math.sin(6.2832 * 3 * u + wph[0]) : 0;
    A[i] = [P[i][0] + (closed ? nx : 0) * j, P[i][1] + (closed ? ny : 0) * j];
    R[i] = w * 0.5;
  }
  ctx.save();
  ctx.fillStyle = o.color ?? INK;
  if (o.alpha != null) ctx.globalAlpha *= o.alpha;
  ctx.beginPath();
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const j = (i + 1) % n;
    const a = A[i], b = A[j], ra = R[i], rb = R[j];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const ll = Math.hypot(dx, dy);
    if (ll > 1e-4) {
      const nx = -dy / ll, ny = dx / ll;
      ctx.moveTo(a[0] + nx * ra, a[1] + ny * ra);
      ctx.lineTo(b[0] + nx * rb, b[1] + ny * rb);
      ctx.lineTo(b[0] - nx * rb, b[1] - ny * rb);
      ctx.lineTo(a[0] - nx * ra, a[1] - ny * ra);
      ctx.closePath();
    }
  }
  ctx.fill();
  // joints in a second fill (same winding rules would cancel where opposite-wound quads overlap)
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const p = A[i], r = R[i];
    ctx.moveTo(p[0] + r, p[1]);
    ctx.arc(p[0], p[1], r, 0, 6.2832);
  }
  ctx.fill();
  ctx.restore();
}

/** filled shape with wobbly brush ink outline (the basic painted part). */
export function inked(
  ctx: any, pts: Pt[], fill: string, lw = 8, o: BrushOpts & { alpha?: number } = {}
) {
  ctx.save();
  if (o.alpha != null) ctx.globalAlpha *= o.alpha;
  tracePath(ctx, pts, true);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();
  brushStroke(ctx, pts, lw, {
    closed: true, color: o.color ?? INK, min: o.min, max: o.max, dir: o.dir,
    swell: o.swell, seed: o.seed, wobble: o.wobble, alpha: o.alpha,
  });
}

/** open brush line from control points (hand wobbled). */
export function brushLine(
  ctx: any, ctl: Ctl[], width: number, o: BrushOpts & { amp?: number; seg?: number } = {}
) {
  const cl = curve(ctl, false, o.seg ?? 6);
  const w = wobble(cl, o.amp ?? 1.2, o.seed ?? 3, false, 1.4);
  brushStroke(ctx, w, width, { ...o, closed: false });
}

/** fill + clip helper: run `draw` with the clip set to pts. */
export function within(ctx: any, pts: Pt[], draw: () => void) {
  ctx.save();
  tracePath(ctx, pts, true);
  ctx.clip();
  draw();
  ctx.restore();
}

/** overlay paper grain on the painted (non-transparent) pixels of a rect, in place. */
export function grainRect(ctx: any, x: number, y: number, w: number, h: number, amp: number, seed = 1) {
  const X = Math.max(0, Math.floor(x)), Y = Math.max(0, Math.floor(y));
  const W = Math.min(Math.ceil(w), Math.max(0, ctx.canvas.width - X));
  const H = Math.min(Math.ceil(h), Math.max(0, ctx.canvas.height - Y));
  if (W <= 0 || H <= 0) return;
  const img = ctx.getImageData(X, Y, W, H);
  const d = img.data;
  const r = rng(seed * 13.7 + 5.1);
  // low-frequency mottling + fine tooth
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 24) continue;
    const n = (r() - 0.5) * 2 * amp;
    d[i] = clamp(d[i] + n, 0, 255);
    d[i + 1] = clamp(d[i + 1] + n, 0, 255);
    d[i + 2] = clamp(d[i + 2] + n, 0, 255);
  }
  ctx.putImageData(img, X, Y);
}

/** soft paper mottling: large low-contrast blotches, computed in a coarse grid and smoothed. */
export function mottle(ctx: any, x: number, y: number, w: number, h: number, amp: number, seed = 1) {
  const X = Math.max(0, Math.floor(x)), Y = Math.max(0, Math.floor(y));
  const W = Math.min(Math.ceil(w), Math.max(0, ctx.canvas.width - X));
  const H = Math.min(Math.ceil(h), Math.max(0, ctx.canvas.height - Y));
  if (W <= 0 || H <= 0) return;
  const img = ctx.getImageData(X, Y, W, H);
  const d = img.data;
  const r = rng(seed * 7.77 + 3.3);
  const g = 36, gw = Math.ceil(W / g) + 2, gh = Math.ceil(H / g) + 2;
  const grid = new Float32Array(gw * gh);
  for (let i = 0; i < grid.length; i++) grid[i] = (r() - 0.5) * 2 * amp;
  for (let py = 0; py < H; py++) {
    const gy = py / g, iy = Math.floor(gy), fy = gy - iy;
    const sy = fy * fy * (3 - 2 * fy);
    for (let px = 0; px < W; px++) {
      const idx = (py * W + px) * 4;
      if (d[idx + 3] < 24) continue;
      const gx = px / g, ix = Math.floor(gx), fx = gx - ix;
      const sx = fx * fx * (3 - 2 * fx);
      const a = grid[iy * gw + ix], b = grid[iy * gw + ix + 1], c = grid[(iy + 1) * gw + ix], e = grid[(iy + 1) * gw + ix + 1];
      const n = lerp(lerp(a, b, sx), lerp(c, e, sx), sy);
      d[idx] = clamp(d[idx] + n, 0, 255);
      d[idx + 1] = clamp(d[idx + 1] + n, 0, 255);
      d[idx + 2] = clamp(d[idx + 2] + n, 0, 255);
    }
  }
  ctx.putImageData(img, X, Y);
}

/**
 * Painterly card finish, in place on the painted (non-transparent) pixels only:
 * woven canvas tooth + coarse paint blotches + fine pigment grain + a top-light gradient
 * (upper forms warm and lit, lower forms cooler and deeper) so flat fills read as lit 3D volumes.
 */
export function paintFinish(ctx: any, x: number, y: number, w: number, h: number, seed = 1, k = 1) {
  const X = Math.max(0, Math.floor(x)), Y = Math.max(0, Math.floor(y));
  const W = Math.min(Math.ceil(w), Math.max(0, ctx.canvas.width - X));
  const H = Math.min(Math.ceil(h), Math.max(0, ctx.canvas.height - Y));
  if (W <= 0 || H <= 0) return;
  const img = ctx.getImageData(X, Y, W, H);
  const d = img.data;
  const r = rng(seed * 13.7 + 5.1);
  const g = 44, gw = Math.ceil(W / g) + 2, gh = Math.ceil(H / g) + 2;
  const grid = new Float32Array(gw * gh);
  for (let i = 0; i < grid.length; i++) grid[i] = (r() - 0.5) * 2;
  const rowJ = new Float32Array(H), colJ = new Float32Array(W);
  for (let i = 0; i < H; i++) rowJ[i] = (r() - 0.5) * 2;
  for (let i = 0; i < W; i++) colJ[i] = (r() - 0.5) * 2;
  for (let py = 0; py < H; py++) {
    const gy = py / g, iy = Math.floor(gy), fy = gy - iy, sy = fy * fy * (3 - 2 * fy);
    const row0 = iy * gw, row1 = row0 + gw;
    const weaveY = Math.sin(py * 1.62 + rowJ[py] * 1.1);
    const grad = (0.5 - py / H) * 26; // +13 at the head, -13 at the feet
    for (let px = 0; px < W; px++) {
      const idx = (py * W + px) * 4;
      if (d[idx + 3] < 24) continue;
      const gx = px / g, ix = Math.floor(gx), fx = gx - ix, sx = fx * fx * (3 - 2 * fx);
      const bl = lerp(lerp(grid[row0 + ix], grid[row0 + ix + 1], sx), lerp(grid[row1 + ix], grid[row1 + ix + 1], sx), sy);
      const weave = weaveY * Math.sin(px * 1.62 + colJ[px] * 1.1);
      const grain = r() - 0.5;
      const lumK = 0.4 + 0.6 * Math.min(1, (d[idx] + d[idx + 1] + d[idx + 2]) * (1 / 430));
      // slubby threads: occasional heavier weave ridges
      const slub = weave > 0.86 ? 10 : weave < -0.86 ? -7 : 0;
      const tone = (bl * 17 + weave * 9 + slub + grain * 15 + grad) * lumK * k;
      d[idx] = clamp(d[idx] + tone * 1.05, 0, 255);
      d[idx + 1] = clamp(d[idx + 1] + tone * 0.99, 0, 255);
      d[idx + 2] = clamp(d[idx + 2] + tone * 0.88, 0, 255);
    }
  }
  ctx.putImageData(img, X, Y);
}

/** loose dry-brush scumble strokes, composited only onto already-painted pixels (source-atop). */
export function brushHatch(ctx: any, x: number, y: number, w: number, h: number, n: number, seed: number, colLight = "#fff0d6", colDark = "#2a170f", alpha = 0.1) {
  const r = rng(seed * 9.13 + 2.7);
  ctx.save();
  ctx.globalCompositeOperation = "source-atop";
  ctx.lineCap = "round";
  for (let i = 0; i < n; i++) {
    const px = x + r() * w, py = y + r() * h;
    const len = 18 + r() * 62;
    const ang = -Math.PI / 2 + (r() - 0.5) * 1.0;
    const bend = (r() - 0.5) * 22;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.quadraticCurveTo(
      px + Math.cos(ang) * len * 0.5 - Math.sin(ang) * bend,
      py + Math.sin(ang) * len * 0.5 + Math.cos(ang) * bend,
      px + Math.cos(ang) * len, py + Math.sin(ang) * len,
    );
    ctx.strokeStyle = r() > 0.46 ? colLight : colDark;
    ctx.globalAlpha = alpha * (0.45 + r() * 0.9);
    ctx.lineWidth = 2 + r() * 6;
    ctx.stroke();
  }
  ctx.restore();
}
