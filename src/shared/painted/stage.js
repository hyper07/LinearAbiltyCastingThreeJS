/**
 * The painted stage: a Canvas 2D engine for hand-painted cartoon frames.
 * After ClaudeAnimationBase's core.js (MIT, vendor/claude-animation-base/), rebuilt without
 * p5 or p5.brush: flat washes, bleeding watercolour fills, hatching and tapered ink outlines
 * that boil 12 times a second, additive glow, a paper texture under everything and paper
 * grain multiplied over the top. No 3D projection anywhere.
 *
 *   import { createPaintedStage, paint, inkLine, glow, boilSeed, ellPts, PAL } from '/src/shared/painted/index.js';
 *   const stage = createPaintedStage(canvas, { w: 1920, h: 1080, fps: 24, bpm: 120 });
 *   stage.render(t, (t) => {                    // a frame is a pure function of t
 *     boilSeed('sky'); paint(rectPts(-50, -50, 2020, 1180), { wash: PAL.sky, ink: null });
 *     boilSeed('hill'); paint(ellPts(960, 1100, 1300, 380, 40, 2), { wash: PAL.sap, fill: PAL.teal, fillOp: 90 });
 *   });
 *
 * Drawing calls (paint, inkLine, glow, camBegin…) act on the stage that is rendering, so
 * scene and character code reads like the original kit's. A stage renders one frame at a
 * time; nothing carries over between frames.
 */
import { createBoil } from './boil.js';
import { clamp, lerp, TAU, hash } from '../motion/acting.js';

/* ------------------------------------------------------------------ palette and colour */

/** The kit's soft palette: never pure black or white (ink and cream stand in for them). */
export const PAL = {
  paper: '#F3EBDC', ink: '#2B2233', cream: '#FFF5E2',
  night: '#1F2550', indigo: '#2F3C7A', violet: '#7B5CA8', sky: '#8EC3E6', teal: '#3A9C98', sap: '#6E9F58',
  ochre: '#E8AA38', rose: '#E27A92', clay: '#D97757', clayDk: '#A84D33', clayLt: '#F2A283',
  // the plush cast (Dumpling): apricot fur, cream belly, rosy inner ears
  fur: '#EFA77C', furDk: '#C97A55', furLt: '#FAD0B0', belly: '#FCEBD6', blush: '#F28C9E',
};

const RGB = new Map();
export function rgbOf(hex) {
  let v = RGB.get(hex);
  if (!v) {
    const h = hex.replace('#', '');
    const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
    v = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    RGB.set(hex, v);
  }
  return v;
}
export const rgba = (hex, a = 1) => {
  const [r, g, b] = rgbOf(hex);
  return `rgba(${r},${g},${b},${clamp(a)})`;
};
/** Mix two hex colours in RGB (k = 0 → a, 1 → b). */
export function mixCol(a, b, k) {
  const pa = rgbOf(a), pb = rgbOf(b), kk = clamp(k);
  const c = (i) => Math.round(lerp(pa[i], pb[i], kk));
  return '#' + ((1 << 24) + (c(0) << 16) + (c(1) << 8) + c(2)).toString(16).slice(1);
}

/* ------------------------------------------------------------------ the current stage */

let S = null;
/** The stage that is rendering (or null). */
export const currentStage = () => S;
const need = () => {
  if (!S) throw new Error('painted: draw calls only work inside stage.render(t, draw)');
  return S;
};

/** Restart the boil stream for one element (see boil.js). */
export const boilSeed = (key) => S && S.boil.seed(String(key));
/** ± a from the boil stream (0 outside a render). */
export const jit = (a) => (S ? S.boil.jit(a) : 0);
/** 0..1 from the boil stream. */
export const random = () => (S ? S.boil.random() : 0.5);
/** The time being rendered. */
export const now = () => (S ? S.t : 0);
/** Canvas size of the rendering stage (default 1920 × 1080). */
export const W = () => (S ? S.w : 1920);
export const H = () => (S ? S.h : 1080);

/* ------------------------------------------------------------------ rhythm (bpm from the stage) */

const beatLen = () => 60 / (S?.bpm ?? 120);
/** Beat position (float beats since the stage's offset). */
export const bpOf = (t) => (t - (S?.offset ?? 0)) / beatLen();
export const beatN = (t) => Math.floor(bpOf(t));
/** 1 exactly on each beat, decaying after. */
export const pulse = (t, k = 6) => Math.exp(-(bpOf(t) - Math.floor(bpOf(t))) * k);
/** The same on eighth notes. */
export const pulse2 = (t, k = 6) => { const b = bpOf(t) * 2; return Math.exp(-(b - Math.floor(b)) * k); };
/** Seconds per beat for the rendering stage. */
export const BEAT = () => beatLen();
/** Deterministic camera shake [dx, dy], changing at 24 fps. */
export const shakeXY = (t, amt) => {
  const f = Math.floor(t * 24);
  return [(hash(f * 1.7) - 0.5) * 2 * amt, (hash(f * 2.3 + 9) - 0.5) * 2 * amt];
};

/* ------------------------------------------------------------------ transforms */

export const push = () => need().ctx.save();
export const pop = () => need().ctx.restore();
export const translate = (x, y) => need().ctx.translate(x, y);
export const rotate = (a) => need().ctx.rotate(a);
export const scale = (x, y = x) => need().ctx.scale(x, y);

/** World point (cx, cy) lands at screen centre. One level only; always pair with camEnd(). */
export function camBegin(cx, cy, zoom = 1, rot = 0) {
  const s = need();
  cx ??= s.w / 2; cy ??= s.h / 2;
  s.ctx.save();
  s.ctx.translate(s.w / 2, s.h / 2); s.ctx.rotate(rot); s.ctx.scale(zoom, zoom); s.ctx.translate(-cx, -cy);
  s.cam = s.lastCam = { cx, cy, zoom, rot, w: s.w, h: s.h };
}
export function camEnd() { const s = need(); s.ctx.restore(); s.cam = null; }
/** World → screen while a camera is active (or for a given camera). Aim irises with it. */
export function toScreen(x, y, cam = S?.cam) {
  if (!cam) return [x, y];
  const w = cam.w ?? S?.w ?? 1920, h = cam.h ?? S?.h ?? 1080;
  const c = Math.cos(cam.rot), s = Math.sin(cam.rot), dx = (x - cam.cx) * cam.zoom, dy = (y - cam.cy) * cam.zoom;
  return [w / 2 + dx * c - dy * s, h / 2 + dx * s + dy * c];
}

/* ------------------------------------------------------------------ geometry */

export function rectPts(x, y, w, h, j = 0) {
  return [[x + jit(j), y + jit(j)], [x + w / 2 + jit(j), y + jit(j) * 0.5], [x + w + jit(j), y + jit(j)],
    [x + w + jit(j) * 0.5, y + h / 2], [x + w + jit(j), y + h + jit(j)], [x + w / 2 + jit(j), y + h + jit(j) * 0.5],
    [x + jit(j), y + h + jit(j)], [x + jit(j) * 0.5, y + h / 2]];
}
export function ellPts(cx, cy, rx, ry, n = 28, j = 0, rot = 0) {
  const p = [];
  for (let i = 0; i < n; i++) {
    const a = rot + (i / n) * TAU;
    p.push([cx + Math.cos(a) * rx + jit(j), cy + Math.sin(a) * ry + jit(j)]);
  }
  return p;
}
/** A rounded rectangle. */
export function rrPts(x, y, w, h, r, j = 0) {
  const p = [], n = 5;
  const corner = (cx, cy, a0) => { for (let i = 0; i <= n; i++) { const a = a0 + (i / n) * Math.PI / 2; p.push([cx + Math.cos(a) * r + jit(j), cy + Math.sin(a) * r + jit(j)]); } };
  corner(x + w - r, y + r, -Math.PI / 2); corner(x + w - r, y + h - r, 0); corner(x + r, y + h - r, Math.PI / 2); corner(x + r, y + r, Math.PI);
  return p;
}
export function starPts(cx, cy, r, inner = 0.38, n = 4, rot = -Math.PI / 2) {
  const p = [];
  for (let i = 0; i < n * 2; i++) { const a = rot + (i * Math.PI) / n, q = i % 2 ? r * inner : r; p.push([cx + Math.cos(a) * q, cy + Math.sin(a) * q]); }
  return p;
}
/** A heart about 2r wide centred at (cx, cy). */
export function heartPts(cx, cy, r, n = 22) {
  const p = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    p.push([cx + 16 * Math.sin(a) ** 3 * r / 16, cy - (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) * r / 16]);
  }
  return p;
}
/** A smooth open curve through the points (Catmull-Rom), n samples per span. */
export function through(P, n = 6) {
  if (P.length < 3) return P.slice();
  const out = [];
  for (let i = 0; i < P.length - 1; i++) {
    const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)];
    for (let k = 0; k < n; k++) out.push(cr(p0, p1, p2, p3, k / n));
  }
  out.push(P[P.length - 1]);
  return out;
}
/** A smooth closed curve through the points. */
export function throughClosed(P, n = 4) {
  const m = P.length;
  if (m < 3) return P.slice();
  const out = [];
  for (let i = 0; i < m; i++) {
    const p0 = P[(i - 1 + m) % m], p1 = P[i], p2 = P[(i + 1) % m], p3 = P[(i + 2) % m];
    for (let k = 0; k < n; k++) out.push(cr(p0, p1, p2, p3, k / n));
  }
  return out;
}
function cr(p0, p1, p2, p3, u) {
  const u2 = u * u, u3 = u2 * u;
  return [0, 1].map((d) => 0.5 * (2 * p1[d] + (p2[d] - p0[d]) * u + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * u2 + (3 * p1[d] - p0[d] - 3 * p2[d] + p3[d]) * u3));
}
/** A tapered ribbon along a path (w0 wide at the start, w1 at the end) as ONE closed outline: tails, vines, noodly arms. */
export function ribbon(P, w0, w1 = w0) {
  const C = through(P), n = C.length, L = [], R = [];
  for (let i = 0; i < n; i++) {
    const a = C[Math.max(0, i - 1)], b = C[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1;
    const w = lerp(w0, w1, i / Math.max(1, n - 1)) / 2;
    L.push([C[i][0] - (dy / d) * w, C[i][1] + (dx / d) * w]);
    R.push([C[i][0] + (dy / d) * w, C[i][1] - (dx / d) * w]);
  }
  return L.concat(R.reverse());
}

/* ------------------------------------------------------------------ brushes */

/**
 * Brushes: width per unit of `sw` (world px), opacity, how much the width wanders, end taper,
 * and bristles (dry brush). 'ink' is the outline brush; 'inkfine' for detail; 'dry' bristly.
 */
export const BRUSHES = {
  ink: { w: 4.4, a: 0.93, wander: 0.22, taper: [0.55, 0.35], jitter: 0.12 },
  inkfine: { w: 2.4, a: 0.9, wander: 0.15, taper: [0.6, 0.4], jitter: 0.08 },
  dry: { w: 8, a: 0.4, wander: 0.3, taper: [0.5, 0.2], jitter: 0.2, bristles: 6 },
  pencil: { w: 1.4, a: 0.6, wander: 0.2, taper: [0.8, 0.6], jitter: 0.1 },
  charcoal: { w: 2.6, a: 0.45, wander: 0.4, taper: [0.7, 0.5], jitter: 0.25, bristles: 3 },
  marker: { w: 6, a: 0.75, wander: 0.05, taper: [0.95, 0.9], jitter: 0.04 },
};
BRUSHES.HB = BRUSHES.pencil; BRUSHES['2B'] = BRUSHES.charcoal; BRUSHES.pen = BRUSHES.inkfine;

function pathLen(P, closed) {
  let L = 0;
  for (let i = 1; i < P.length; i++) L += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
  if (closed && P.length > 2) L += Math.hypot(P[0][0] - P[P.length - 1][0], P[0][1] - P[P.length - 1][1]);
  return L;
}
/** Resample a path at a spacing (world units). */
function resample(P, step, closed) {
  const pts = closed ? P.concat([P[0]]) : P;
  const out = [pts[0]];
  let carry = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let s = step - carry;
    while (s <= d) { const k = s / d; out.push([lerp(a[0], b[0], k), lerp(a[1], b[1], k)]); s += step; }
    carry = d - (s - step);
  }
  if (!closed) out.push(pts[pts.length - 1]);
  return out;
}

/**
 * One brush stroke along a path: a filled, tapered ribbon whose width wanders and whose
 * edge boils. closed strokes keep their weight all round with a soft swell; open ones taper.
 */
function brushStroke(ctx, P, sw, col, brushName, closed) {
  if (!P || P.length < 2 || !(sw > 0)) return;
  const B = BRUSHES[brushName] || BRUSHES.ink;
  const width = B.w * sw;
  const L = pathLen(P, closed);
  if (L < 0.5) return;
  const step = clamp(width * 0.9, 1.2, 14);
  const R = resample(P, Math.min(step, L / 4), closed);
  const n = R.length;
  if (n < 2) return;
  const ph = random() * TAU, ph2 = random() * TAU;
  const draw = (offsetK, wK, alpha) => {
    const left = [], right = [];
    for (let i = 0; i < n; i++) {
      const s = i / Math.max(1, n - 1);
      const a = R[closed ? (i - 1 + n) % n : Math.max(0, i - 1)], b = R[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
      const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1, nx = -dy / d, ny = dx / d;
      let p = 1 + B.wander * (0.6 * Math.sin(s * TAU * (closed ? 2 : 1.3) + ph) + 0.4 * Math.sin(s * TAU * 5.1 + ph2));
      if (!closed) {
        const t0 = B.taper[0], t1 = B.taper[1];
        p *= s < 0.15 ? lerp(t0, 1, s / 0.15) : s > 0.8 ? lerp(1, t1, (s - 0.8) / 0.2) : 1;
      }
      const w = (width * p * wK) / 2;
      const j = width * B.jitter;
      const cx = R[i][0] + nx * offsetK * width + jit(j), cy = R[i][1] + ny * offsetK * width + jit(j);
      left.push([cx + nx * w, cy + ny * w]);
      right.push([cx - nx * w, cy - ny * w]);
    }
    ctx.beginPath();
    ctx.moveTo(left[0][0], left[0][1]);
    for (let i = 1; i < n; i++) ctx.lineTo(left[i][0], left[i][1]);
    if (closed) { ctx.closePath(); ctx.moveTo(right[n - 1][0], right[n - 1][1]); for (let i = n - 2; i >= 0; i--) ctx.lineTo(right[i][0], right[i][1]); ctx.closePath(); }
    else { for (let i = n - 1; i >= 0; i--) ctx.lineTo(right[i][0], right[i][1]); ctx.closePath(); }
    ctx.fillStyle = rgba(col, alpha);
    ctx.fill(closed ? 'evenodd' : 'nonzero');
  };
  if (B.bristles) {
    for (let k = 0; k < B.bristles; k++) draw((k / (B.bristles - 1) - 0.5) * 0.8, 0.28 + 0.2 * random(), B.a * (0.6 + 0.4 * random()));
  } else {
    draw(0, 1, B.a);
    draw(jit(0.08), 0.45, B.a * 0.25);   // a darker core where the pigment pools
  }
}

/* ------------------------------------------------------------------ watercolour */

/** Midpoint displacement of a closed polygon: depth passes, each edge split and pushed off-line. */
function deform(P, depth, amt) {
  let poly = P;
  for (let d = 0; d < depth; d++) {
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      out.push(a);
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const g = (random() + random() - 1) * Math.min(amt, len * 0.4);
      const nx = -(b[1] - a[1]) / (len || 1), ny = (b[0] - a[0]) / (len || 1);
      out.push([(a[0] + b[0]) / 2 + nx * g + jit(amt * 0.3), (a[1] + b[1]) / 2 + ny * g + jit(amt * 0.3)]);
    }
    poly = out;
    amt *= 0.6;
  }
  return poly;
}
/** An evenly spaced closed outline (24–96 points): soft bleeding edges need dense, even vertices. */
function even(P) {
  const per = pathLen(P, true);
  const n = Math.round(clamp(per / 14, 24, 140));
  const R = resample(P, per / n, true);
  return R.length > 3 ? R.slice(0, -1) : P;
}
function tracePoly(ctx, P) {
  ctx.beginPath();
  ctx.moveTo(P[0][0], P[0][1]);
  for (let i = 1; i < P.length; i++) ctx.lineTo(P[i][0], P[i][1]);
  ctx.closePath();
}
function bbox(P) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of P) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0, r: Math.max(1, Math.min(x1 - x0, y1 - y0) / 2) };
}

/**
 * A watercolour fill on a scratch layer: layered, deformed copies at low opacity (bleeding
 * edges), pigment speckle lifted out (tex) and a darker rim where the pigment dried (border).
 */
function watercolour(s, P, o) {
  const { ctx, scratch: sc } = s;
  const box = bbox(P);
  const m = ctx.getTransform();
  // the screen-space bounds this fill can touch
  const pad = box.r * (o.bleed ?? 0.1) * 2.2 + 12;
  const corners = [[box.x0 - pad, box.y0 - pad], [box.x1 + pad, box.y0 - pad], [box.x1 + pad, box.y1 + pad], [box.x0 - pad, box.y1 + pad]]
    .map(([x, y]) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f]);
  const sb = bbox(corners);
  const cw = sc.canvas.width, ch = sc.canvas.height;
  const X0 = Math.max(0, Math.floor(sb.x0)), Y0 = Math.max(0, Math.floor(sb.y0));
  const X1 = Math.min(cw, Math.ceil(sb.x1)), Y1 = Math.min(ch, Math.ceil(sb.y1));
  if (X1 <= X0 || Y1 <= Y0) return;
  sc.setTransform(1, 0, 0, 1, 0, 0);
  sc.globalCompositeOperation = 'source-over';
  sc.globalAlpha = 1;
  sc.clearRect(X0, Y0, X1 - X0, Y1 - Y0);
  sc.setTransform(m);
  const bleed = (o.bleed ?? 0.1) * box.r * 0.9;
  const base = deform(even(P), 1, bleed * 0.5);
  const layers = s.quality === 'draft' ? 4 : 9;
  const op = (o.fillOp ?? 170) / 255;
  sc.fillStyle = rgba(o.fill, clamp((op * 2.4) / layers, 0.02, 1));
  for (let i = 0; i < layers; i++) {
    tracePoly(sc, deform(base, s.quality === 'draft' ? 1 : 2, bleed * (0.35 + 0.45 * random())));
    sc.fill();
  }
  // pigment texture: lift speckles out of the wash
  const tex = o.tex ?? 0.4;
  if (tex > 0.02 && s.speckle) {
    sc.setTransform(1, 0, 0, 1, 0, 0);
    sc.globalCompositeOperation = 'destination-out';
    sc.globalAlpha = clamp(tex * 0.55);
    sc.fillStyle = s.speckle;
    sc.fillRect(X0, Y0, X1 - X0, Y1 - Y0);
    sc.globalAlpha = 1;
    sc.setTransform(m);
  }
  // dried edge: a darker rim inside the shape
  const border = o.border ?? 0.35;
  if (border > 0.02) {
    sc.globalCompositeOperation = 'source-atop';
    sc.strokeStyle = rgba(mixCol(o.fill, PAL.ink, 0.25), border * 0.35 * clamp(op * 1.5));
    sc.lineWidth = Math.max(1.5, box.r * 0.06);
    tracePoly(sc, base);
    sc.stroke();
  }
  sc.globalCompositeOperation = 'source-over';
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(sc.canvas, X0, Y0, X1 - X0, Y1 - Y0, X0, Y0, X1 - X0, Y1 - Y0);
  ctx.restore();
}

function hatchFill(s, P, h) {
  const { ctx } = s;
  const box = bbox(P);
  const d = Math.max(2, h.d ?? 12), a = h.a ?? 0.6, rand = h.o?.rand ?? 0.15, grad = h.o?.gradient ?? 0;
  ctx.save();
  tracePoly(ctx, P);
  ctx.clip();
  const cx = (box.x0 + box.x1) / 2, cy = (box.y0 + box.y1) / 2, R = Math.hypot(box.w, box.h) / 2 + d;
  const ca = Math.cos(a), sa = Math.sin(a);
  for (let k = -R; k <= R; k += d) {
    const off = k + jit(d * rand);
    const fade = grad ? 1 - grad * ((k + R) / (2 * R)) : 1;
    if (fade <= 0.05) continue;
    const p0 = [cx + ca * -R - sa * off, cy + sa * -R + ca * off], p1 = [cx + ca * R - sa * off, cy + sa * R + ca * off];
    brushStroke(ctx, [p0, [lerp(p0[0], p1[0], 0.5) + jit(2), lerp(p0[1], p1[1], 0.5) + jit(2)], p1], (h.w ?? 1) * fade, h.c ?? PAL.ink, h.b ?? 'pencil', false);
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ paint */

/**
 * paint(pts, o): one painted shape.
 *   wash, washOp     flat colour (opacity 0–255): characters, props, anything solid
 *   fill, fillOp, bleed, tex, border   watercolour fill: skies, hills, shading, shadows
 *   hatch: { d, a, o: { rand, gradient }, b, c, w }   hatching (texture, sparingly)
 *   ink, sw, br      outline colour (default PAL.ink), weight (~.4–2), brush. ink: null = no outline
 *   curv             0..1: smooth the outline through the points
 */
export function paint(pts, o = {}) {
  const s = need();
  if (!pts || pts.length < 3) return;
  for (const p of pts) if (!Number.isFinite(p[0]) || !Number.isFinite(p[1])) throw new Error('painted: NaN in a point list');
  const P = o.curv ? throughClosed(pts, 3) : pts;
  const { ctx } = s;
  if (o.wash) {
    tracePoly(ctx, P);
    ctx.fillStyle = rgba(o.wash, (o.washOp ?? 255) / 255);
    ctx.fill();
    // the pigment pools a little at the edge of a wash
    ctx.strokeStyle = rgba(mixCol(o.wash, PAL.ink, 0.3), 0.16 * ((o.washOp ?? 255) / 255));
    ctx.lineWidth = 2.2;
    ctx.stroke();
  }
  if (o.fill) watercolour(s, P, o);
  if (o.hatch) hatchFill(s, P, o.hatch);
  if (o.ink !== null) brushStroke(ctx, P, o.sw ?? 1, o.ink || PAL.ink, o.br || 'ink', true);
}

/** inkLine(pts, sw, colour, brush = 'ink', curvature): one open brush line. */
export function inkLine(pts, sw = 1, col = PAL.ink, br = 'ink', curv = 0.5) {
  const s = need();
  if (!pts || pts.length < 2) return;
  const P = curv > 0 && pts.length > 2 ? through(pts, Math.max(2, Math.round(2 + curv * 6))) : pts;
  brushStroke(s.ctx, P, sw, col, br, false);
}

/**
 * glow(x, y, r, colour, a): ADDED light for anything that shines (lamps, magic, fireflies).
 * Paint mixes like pigment (yellow over blue turns green), so light is the one non-paint mark.
 * It lands on what is painted so far, under what comes after, and under the paper grain.
 * Strong on dark grounds, barely there on light ones — as real light would be.
 */
export function glow(x, y, r, col = '#FFC766', a = 1) {
  const s = need();
  if (a <= 0 || r < 1) return;
  const { ctx } = s;
  const rr = r * (1 + jit(0.03));
  const g = ctx.createRadialGradient(x, y, 0, x, y, rr);
  const A = 0.6 * clamp(a);
  [[0, 1], [0.18, 0.8], [0.45, 0.32], [0.75, 0.08], [1, 0]].forEach(([st, k]) => g.addColorStop(st, rgba(col, A * k)));
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = g;
  ctx.fillRect(x - rr, y - rr, rr * 2, rr * 2);
  ctx.restore();
}

/* ------------------------------------------------------------------ full-frame effects (screen space) */

/** A full-frame flash (k 0..1). */
export function flash(k, col = '#FFFDF6') {
  const s = need();
  if (k <= 0.01) return;
  s.ctx.save(); s.ctx.setTransform(s.scale, 0, 0, s.scale, 0, 0);
  s.ctx.fillStyle = rgba(col, clamp(k)); s.ctx.fillRect(-10, -10, s.w + 20, s.h + 20);
  s.ctx.restore();
}
/** Paint everything OUTSIDE a star-shaped hole (irises, keyholes, shaped reveals). Screen space. */
export function irisShape(pts, col = PAL.ink, far = 4000) {
  const n = pts.length;
  let cx = 0, cy = 0;
  for (const p of pts) { cx += p[0]; cy += p[1]; }
  cx /= n; cy /= n;
  const out = (p) => { const dx = p[0] - cx, dy = p[1] - cy, d = Math.hypot(dx, dy) || 1; return [cx + (dx / d) * far, cy + (dy / d) * far]; };
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n], ex = (b[0] - a[0]) * 0.06, ey = (b[1] - a[1]) * 0.06;
    const a2 = [a[0] - ex, a[1] - ey], b2 = [b[0] + ex, b[1] + ey];
    paint([a2, b2, out(b2), out(a2)], { wash: col, washOp: 255, ink: null });
  }
  // a boiling ink rim on the hole
  paint(pts, { ink: mixCol(col, PAL.ink, 0.5), sw: 1.4 });
}
/** A round iris at (cx, cy) of radius r (screen space); closed below 4 px. */
export function iris(cx, cy, r, col = PAL.ink) {
  const s = need();
  if (r < 4) paint(rectPts(-60, -60, s.w + 120, s.h + 120), { wash: col, ink: null });
  else irisShape(ellPts(cx, cy, r, r, 40, r * 0.01), col);
}

/* ------------------------------------------------------------------ paper */

function lcg(seed) { let v = seed; return () => (v = (v * 16807) % 2147483647) / 2147483647; }
const PAPER = new Map();
function makeCanvas(w, h) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas'); c.width = w; c.height = h; return c;
}
/** The paper (fibres and blotches) and the grain + vignette multiplied over each frame, made once per size. */
function paperFor(w, h, tone) {
  const key = `${w}x${h}${tone}`;
  if (PAPER.has(key)) return PAPER.get(key);
  const paper = makeCanvas(w, h), c = paper.getContext('2d'), rnd = lcg(11), sc = w / 1920;
  c.fillStyle = tone; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 70; i++) {
    const x = rnd() * w, y = rnd() * h, r = (120 + rnd() * 380) * sc, gr = c.createRadialGradient(x, y, 0, x, y, r), a = 0.045 * rnd();
    gr.addColorStop(0, `rgba(160,125,80,${a})`); gr.addColorStop(1, 'rgba(160,125,80,0)');
    c.fillStyle = gr; c.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  c.lineWidth = Math.max(0.6, sc);
  for (let i = 0; i < 1400; i++) {
    const x = rnd() * w, y = rnd() * h, l = (6 + rnd() * 26) * sc, a = rnd() * TAU;
    c.strokeStyle = `rgba(110,88,60,${0.035 + rnd() * 0.06})`;
    c.beginPath(); c.moveTo(x, y);
    c.quadraticCurveTo(x + Math.cos(a + 0.6) * l * 0.5, y + Math.sin(a + 0.6) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l);
    c.stroke();
  }
  const grain = makeCanvas(w, h), g = grain.getContext('2d'), r2 = lcg(5);
  const id = g.createImageData(w, h), d = id.data;
  for (let i = 0; i < d.length; i += 4) { const v = 255 - (r2() < 0.55 ? r2() * r2() * 34 : 0); d[i] = v; d[i + 1] = v - 1; d[i + 2] = v - 3; d[i + 3] = 255; }
  g.putImageData(id, 0, 0);
  const vg = g.createRadialGradient(w / 2, h / 2, h * 0.45, w / 2, h / 2, h * 1.05);
  vg.addColorStop(0, 'rgba(255,255,255,0)'); vg.addColorStop(1, 'rgba(120,95,70,.35)');
  g.fillStyle = vg; g.fillRect(0, 0, w, h);
  // pigment speckle for watercolour texture: sparse soft dots
  const sp = makeCanvas(256, 256), spc = sp.getContext('2d'), r3 = lcg(29);
  for (let i = 0; i < 900; i++) { const x = r3() * 256, y = r3() * 256, rr = 0.6 + r3() * 2.2; spc.fillStyle = `rgba(0,0,0,${0.15 + r3() * 0.5})`; spc.beginPath(); spc.arc(x, y, rr, 0, TAU); spc.fill(); }
  const v = { paper, grain, speckle: sp };
  PAPER.set(key, v);
  return v;
}

/* ------------------------------------------------------------------ the stage */

/**
 * createPaintedStage(canvas, { w, h, fps, seed, boil, bpm, offset, scale, quality, paper, grain })
 *   w, h       the frame in world pixels (1920 × 1080: origin top-left, y down)
 *   scale      canvas pixels per world pixel (0.5 for a quick preview; the canvas is resized)
 *   quality    'high' (9 watercolour layers) or 'draft' (4) for live playback
 *   bpm/offset the beat every idle, bounce and dance follows (pulse, beatN)
 *   boil       boil drawings per second (12)
 * Returns { canvas, ctx, render(t, draw), renderSheet(times, opts), sheet canvas helpers, ... }.
 */
export function createPaintedStage(canvas, { w = 1920, h = 1080, fps = 24, seed = 1, boil = 12, bpm = 120, offset = 0, scale: sc = 1, quality = 'high', paper = PAL.paper, grain = true } = {}) {
  canvas.width = Math.round(w * sc);
  canvas.height = Math.round(h * sc);
  const ctx = canvas.getContext('2d');
  const scratchCanvas = makeCanvas(canvas.width, canvas.height);
  const P = paperFor(canvas.width, canvas.height, paper);
  const stage = {
    canvas, ctx, w, h, fps, seed, bpm, offset, scale: sc, quality, t: 0,
    boil: createBoil(boil),
    scratch: scratchCanvas.getContext('2d'),
    speckle: null,
    cam: null, lastCam: null,
    /** Render one frame: paper, draw(t), grain. Returns ms. */
    render(t, draw) {
      const t0 = performance.now();
      const prev = S;
      S = stage;
      stage.t = t;
      stage.cam = null; stage.lastCam = null; stage.charN = 0;
      stage.boil.setTime(t + seed * 1000);
      stage.speckle ??= ctx.createPattern(P.speckle, 'repeat');
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.drawImage(P.paper, 0, 0);
      ctx.setTransform(sc, 0, 0, sc, 0, 0);
      stage.boil.seed('frame');
      try {
        ctx.save();
        draw(t);
        ctx.restore();
      } finally {
        if (grain) {
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.globalCompositeOperation = 'multiply';
          ctx.drawImage(P.grain, 0, 0);
          ctx.globalCompositeOperation = 'source-over';
        }
        S = prev;
      }
      return performance.now() - t0;
    },
    /**
     * A contact sheet: renders each time and tiles it (with its time in the corner).
     * crop = [x, y, w, h] in frame px; at = [x, y, w, h] crops around a WORLD point through
     * each frame's camera (a foot, a prop on a moving shot). Returns { canvas, ms }.
     */
    renderSheet(times, draw, { cols = 3, cellW = 640, crop = null, at = null, label = true } = {}) {
      const [, , cw, ch] = at || crop || [0, 0, w, h];
      const cellH = Math.round((cellW * ch) / cw), rows = Math.ceil(times.length / cols);
      const out = makeCanvas(cols * cellW, rows * cellH), c = out.getContext('2d'), ms = [];
      for (let i = 0; i < times.length; i++) {
        ms.push(Math.round(stage.render(times[i], draw)));
        const x = (i % cols) * cellW, y = Math.floor(i / cols) * cellH;
        let cx = 0, cy = 0;
        if (at) { const p = toScreen(at[0], at[1], stage.lastCam); cx = p[0] - cw / 2; cy = p[1] - ch / 2; } else if (crop) { cx = crop[0]; cy = crop[1]; }
        c.drawImage(canvas, cx * sc, cy * sc, cw * sc, ch * sc, x, y, cellW, cellH);
        if (label) {
          c.fillStyle = 'rgba(0,0,0,.65)'; c.fillRect(x, y, 70, 22);
          c.fillStyle = '#fff'; c.font = '14px sans-serif'; c.fillText(`${times[i].toFixed(2)}s`, x + 6, y + 16);
        }
      }
      return { canvas: out, ms };
    },
  };
  return stage;
}
