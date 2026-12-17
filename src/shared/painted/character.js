/**
 * Dumpling — the painted kit's own character: a small apricot plush with one tall ear and one
 * floppy ear, a cream belly patch with stitches, stubby feet, paw nubs and a pom tail. Built on
 * the techniques of ClaudeAnimationBase's character rig (MIT), drawn fresh for this platform's
 * kids-plush look (never reuse another brand's mascot here).
 *
 *   dumpling(x, y, u, options)   (x, y) = the ground point between the feet; u = size unit.
 *   Dumpling is about 9u wide and 8.4u tall (12u with the tall ear).
 *     wide 10–16 · medium 20–28 (the usual acting size) · close-up 40–70 · extreme close-up 90+
 *
 * Options (all optional; they compose by spreading — put the emotion first, the pose after it):
 *   pose:   dx, dy (in u; −dy = up), sq (squash; negative stretches), rot (pivots at the feet), flip, sx, sy,
 *           aL, aR (paw angles: 0 = straight out, + up, − down; rest ≈ −.95), walk (leg phase), noShadow
 *   ears:   earL, earR (radians, + = outward), earUp 0..1 (the floppy ear stands up), earDroop 0..1 (both droop)
 *   view:   front | q | side | qback | back (drawn key views; flip to face left). smear 0..1 + smearDir ±1 / 0
 *   face:   eyes (a name or [left, right]), mouth, lookX/lookY (−1..1), squint 0..1, blush 0..1, gloom 0..1,
 *           puff 0..1 (fur stands on end), seed (blink timing; give every character its own)
 *   colour: tint (pale, flush, blue, rosy, green, gold, or hex) + tintK, or col / dk / lt
 *   extras: hat, emote + emoteK + emoteAge, draw(u, sw) (body space), armL(u, sw) / armR(u, sw) (at the paw),
 *           hold() (world space, drawn in front of the body and behind the near paws: a hugged prop)
 *   boil:   boilKey (a stable id for its boil seeds; defaults to call order)
 *
 * Body-local coordinates, front view: body x −4.5u..4.5u, y −8.35u..−0.55u (centre (0, −4.45u));
 * eyes (±1.75u, −5.5u); nose (0, −4.9u); mouth (0, −4.4u); paws pivot at (±3.9u, −4.1u), 1.9u long;
 * ears rise from (±1.9u, −7.4u).
 */
import {
  paint, inkLine, glow, PAL, push, pop, translate, rotate, scale, jit, mixCol, ellPts, rectPts, starPts, heartPts,
  ribbon, through, boilSeed, now, currentStage, bpOf, pulse, pulse2, beatN, BEAT,
} from './stage.js';
import { emote as drawEmote, EMOTE_TOP } from './emotes.js';
import { clamp, lerp, frac, ease, easeOut, seg, hash, arcPt, TAU, spinView, actedTimeline } from '../motion/acting.js';

/* ------------------------------------------------------------------ views */

// rx: body half-width. bump: muzzle bump [angle, size]. face: eye x list [[x, which]], nose/mouth x, fw (feature
// squeeze), blush xs. belly: [cx, rx, ry] or null. ears: [x, which, outSign, far]. arms: [pivotX, dir, which, layer]
// (layer 0 behind the body, 1 in front, 2 behind and in shadow). feet: [x, far, fwd]. tail: [x, y] or null.
const VIEWS = {
  front: { rx: 4.5, bump: null, face: { eyes: [[-1.75, 0], [1.75, 1]], nose: 0, mouth: 0, fw: 1, blush: [-3, 3] }, belly: [0, 2.7, 2.2],
    ears: [[-1.9, 'L', -1, 0], [1.9, 'R', 1, 0]], arms: [[-3.9, -1, 'L', 1], [3.9, 1, 'R', 1]], feet: [[-2, 0, 0], [2, 0, 0]], tail: null, hat: 0, hw: 1, feetFront: true },
  q: { rx: 4.35, bump: [-0.1, 0.35], face: { eyes: [[-0.25, 0], [2.5, 1]], nose: 1.5, mouth: 1.5, fw: 0.8, blush: [-1.5, 3.55] }, belly: [1.1, 2.2, 2.1],
    ears: [[2.0, 'R', 1, 1], [-0.9, 'L', -1, 0]], arms: [[3.85, 1, 'R', 2], [-3.8, -1, 'L', 1]], feet: [[2.3, 1, 0.3], [-1.6, 0, 0.3]], tail: null, hat: 0.5, hw: 0.95, feetFront: true },
  side: { rx: 3.8, bump: [-0.12, 0.75], face: { eyes: [[2.25, 0]], nose: 4.25, mouth: 3.8, fw: 0.6, blush: [2.35] }, belly: [1.9, 1.4, 2.0],
    ears: [[0.6, 'R', -1, 1], [-0.2, 'L', -1, 0]], arms: [[0.7, 1, 'L', 1]], feet: [[-0.6, 1, 0.6], [0.7, 0, 0.6]], tail: [-3.75, -2.3], hat: 0.2, hw: 0.8, feetFront: true },
  qback: { rx: 4.35, bump: null, face: null, belly: null,
    ears: [[-1.3, 'R', -1, 1], [1.4, 'L', 1, 0]], arms: [[-3.85, -1, 'R', 2], [3.8, 1, 'L', 1]], feet: [[-1.8, 1, -0.3], [1.9, 0, -0.3]], tail: [-2.3, -2.4], hat: -0.4, hw: 0.95, feetFront: false },
  back: { rx: 4.5, bump: null, face: null, belly: null,
    ears: [[-1.9, 'R', -1, 0], [1.9, 'L', 1, 0]], arms: [[-3.9, -1, 'R', 0], [3.9, 1, 'L', 0]], feet: [[-2, 0, 0], [2, 0, 0]], tail: [0, -2.4], hat: 0, hw: 1, feetFront: false },
};
export const VIEW_NAMES = Object.keys(VIEWS);
export { spinView };
export { turn } from '../motion/acting.js';

/* ------------------------------------------------------------------ colour */

export const TINT = { pale: '#F6E6D2', flush: '#E23E36', blue: '#6D86BE', rosy: '#EF8EA8', green: '#98B25E', gold: '#F0BE46' };
export function tintCols(o) {
  const c = { col: o.col || PAL.fur, dk: o.dk || PAL.furDk, lt: o.lt || PAL.furLt };
  const tc = o.tint && (TINT[o.tint] || o.tint), k = clamp(o.tintK ?? 1);
  if (!tc || k <= 0) return c;
  return { col: mixCol(c.col, tc, 0.55 * k), dk: mixCol(c.dk, mixCol(tc, PAL.ink, 0.35), 0.5 * k), lt: mixCol(c.lt, mixCol(tc, '#FFFFFF', 0.4), 0.45 * k) };
}

/* ------------------------------------------------------------------ shapes */

/** The body silhouette: a soft squircle, a touch wider at the bottom, a muzzle bump, fur that can stand up. */
function bodyPts(V, u, puff = 0, n = 44) {
  const ry = 3.9, cy = -4.45, e = 2 / 2.5, pts = [];
  const ph = currentStage()?.t ?? 0;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU, c = Math.cos(a), s = Math.sin(a);
    let x = V.rx * Math.sign(c) * Math.abs(c) ** e * (1 + 0.06 * s), y = ry * Math.sign(s) * Math.abs(s) ** e;
    let r = 1;
    if (V.bump) { const d = Math.atan2(Math.sin(a - V.bump[0]), Math.cos(a - V.bump[0])); r += (V.bump[1] / V.rx) * Math.exp(-((d / 0.42) ** 2)); }
    if (puff > 0 && s < 0.6) r += puff * 0.09 * Math.abs(Math.sin(a * 11 + 0.5)) ** 3 * (1 + 0.3 * Math.sin(ph * 30 + i));
    x *= r; y *= r;
    pts.push([x * u + jit(u * 0.05), (cy + y) * u + jit(u * 0.05)]);
  }
  return pts;
}
/** A capsule along a 3-point spine: width w0 at the root to w1, with a rounded tip. */
function capsule(P, w0, w1) {
  const C = through(P, 5), n = C.length, L = [], R = [];
  for (let i = 0; i < n; i++) {
    const a = C[Math.max(0, i - 1)], b = C[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1;
    const w = lerp(w0, w1, i / (n - 1)) / 2;
    L.push([C[i][0] - (dy / d) * w, C[i][1] + (dx / d) * w]);
    R.push([C[i][0] + (dy / d) * w, C[i][1] - (dx / d) * w]);
  }
  const tip = C[n - 1], prev = C[n - 2], ang = Math.atan2(tip[1] - prev[1], tip[0] - prev[0]), cap = [];
  for (let k = 1; k < 6; k++) { const a = ang + Math.PI / 2 - (k / 6) * Math.PI; cap.push([tip[0] + Math.cos(a) * w1 / 2, tip[1] + Math.sin(a) * w1 / 2]); }
  return L.concat(cap, R.reverse());
}

/* ------------------------------------------------------------------ the character */

/** Draw Dumpling at (x, y) with size unit u. See the header for the options. */
export function dumpling(x, y, u, o = {}) {
  const st = currentStage();
  const id = o.boilKey ?? (st ? (st.charN = (st.charN || 0) + 1) : 1);
  const rs = (part) => boilSeed(`dumpling ${id} ${part}`);
  const T = now();
  x += (o.dx || 0) * u;
  const V = VIEWS[o.view] || VIEWS.front;
  const dy = (o.dy || 0) * u, sq = o.sq || 0, sm = clamp(o.smear || 0);
  const sw = clamp(u / 15, 0.45, 2.4) * (o.swMul || 1), J = u * 0.06;
  const { col, dk, lt } = tintCols(o), far = mixCol(dk, PAL.ink, 0.25);
  const seed = o.seed || 0;

  rs('shadow');
  if (!o.noShadow) {
    const f = 1 - Math.min(0.5, Math.abs(o.dy || 0) * 0.06), w = V.rx / 4.5;
    paint(ellPts(x, y + u * 0.1, u * 4.8 * f * w, u * 0.85 * f, 22), { fill: PAL.ink, fillOp: 80, bleed: 0.25, tex: 0.3, border: 0.1, ink: null });
  }
  if (sm > 0.05) smearTrail(x, y + dy, u, V, sm, o.smearDir ?? (o.flip ? -1 : 1), col);

  const outer = st ? st.ctx.getTransform() : null;
  push();
  translate(x, y + dy);
  if (o.rot) rotate(o.rot);
  scale((o.flip ? -1 : 1) * (o.sx ?? 1) * (1 + sq * 0.6) * (1 + sm * 0.3), (o.sy ?? 1) * (1 - sq));

  // ears first: they rise from behind the head
  const earSway = 0.05 * Math.sin(T * 2.1 + seed * 1.7);
  for (const [ex, which, out, isFar] of V.ears) { rs('ear' + which); ear(u, sw, ex, which, out, isFar, o, col, dk, far, V, earSway); }

  const arm = ([px, dir, which, layer]) => {
    rs('arm' + which);
    const a = which === 'L' ? (o.aL ?? -0.95) : (o.aR ?? -0.95), hook = which === 'L' ? o.armL : o.armR;
    const len = 1.9 * u, vx = dir * Math.cos(a), vy = -Math.sin(a);
    push(); translate(px * u, -4.1 * u);
    const shade = layer === 2 ? mixCol(col, dk, 0.45) : col;
    paint(capsule([[0, 0], [vx * len * 0.5, vy * len * 0.5], [vx * len, vy * len]], 1.35 * u, 1.1 * u), { wash: shade, washOp: 255, ink: PAL.ink, sw: sw * 0.8 });
    if (hook) { translate(vx * len, vy * len); rotate(Math.atan2(vy, vx)); if (dir < 0) scale(1, -1); hook(u, sw); }
    pop();
  };
  const feet = () => V.feet.forEach(([fx, isFar, fwd], i) => {
    rs('foot' + i);
    let lift = 0, sx = 0;
    if (o.walk != null) {
      const ph = (o.walk + (i ? 0.5 : 0)) * TAU;
      if (o.view === 'side' || o.view === 'q' || o.view === 'qback') { sx = Math.sin(ph) * 0.7; lift = Math.max(0, Math.cos(ph)) * 0.7; }
      else lift = Math.max(0, Math.sin(ph)) * 0.6;
    }
    paint(ellPts((fx + fwd + sx) * u, (-0.45 - lift) * u, (1.35 + Math.abs(fwd) * 0.4) * u, 0.62 * u, 16, J * 0.4), { wash: isFar ? far : dk, washOp: 255, ink: PAL.ink, sw: sw * 0.8 });
  });

  V.arms.filter((a) => a[3] !== 1).forEach(arm);
  if (!V.feetFront) feet();

  // the body: one shape, one outline
  rs('body');
  const body = bodyPts(V, u, o.puff || 0);
  paint(body, { wash: col, washOp: 255, ink: null });
  paint(ellPts((V.face ? -1.3 : -1.6) * u, -6.3 * u, 2.6 * u, 1.5 * u, 18, J * 2, -0.25), { fill: lt, fillOp: 120, bleed: 0.2, tex: 0.8, border: 0.6, ink: null });
  paint(ellPts(0, -1.7 * u, V.rx * 0.85 * u, 1.3 * u, 18, J), { fill: dk, fillOp: 110, bleed: 0.06, tex: 0.7, border: 0.5, ink: null });
  if (V.belly) {
    const [bx, brx, bry] = V.belly;
    paint(ellPts(bx * u, -2.95 * u, brx * u, bry * u, 22, J * 0.6), { wash: PAL.belly, washOp: 255, ink: null });
    for (let k = 0; k < 7; k++) {   // stitches round the belly patch: it's a plush
      const a = Math.PI * (1.15 + k * 0.1), sx0 = bx * u + Math.cos(a) * brx * u * 0.86, sy0 = -2.95 * u + Math.sin(a) * bry * u * 0.86;
      inkLine([[sx0, sy0], [sx0 + Math.cos(a + 1.57) * u * 0.32, sy0 + Math.sin(a + 1.57) * u * 0.32]], sw * 0.4, mixCol(PAL.belly, PAL.ink, 0.45), 'inkfine', 0);
    }
  }
  if (!V.face) inkLine([[0, -8.1 * u], [jit(u * 0.04), -5.4 * u], [0, -2.6 * u]].map(([a, b]) => [a + (o.view === 'qback' ? -1.1 * u : 0), b]), sw * 0.45, mixCol(col, PAL.ink, 0.4), 'inkfine', 0.5);   // the back seam
  paint(body, { ink: PAL.ink, sw });
  fuzz(u, sw, V, o, col);
  if (o.gloom > 0.02) gloomMark(u, sw, V, o.gloom);
  if (V.tail) tail(u, sw, V.tail, o);   // the pom sits on the back, over the body

  if (V.face) {
    const F = V.face;
    if (o.blush) blush(u, sw, F, o.blush === true ? 1 : o.blush);
    rs('eyes'); eyes(u, o, sw, F, sm, T);
    rs('nose'); nose(u, sw, F);
    rs('mouth'); push(); translate(F.mouth * u, 0); scale(F.fw, 1); mouth(u, o.mouth, sw, T); pop();
  }
  if (V.feetFront) feet();
  if (o.hold && outer) { rs('hold'); st.ctx.save(); st.ctx.setTransform(outer); o.hold(); st.ctx.restore(); }   // held props: in front of the body, behind the near paws
  V.arms.filter((a) => a[3] === 1).forEach(arm);
  rs('hat'); push(); translate(V.hat * u, 0); scale(V.hw, 1); hat(u, o.hat, sw, o); pop();
  rs('draw'); if (o.draw) o.draw(u, sw);
  pop();

  rs('emote');
  if (o.emote) {
    const top = EMOTE_TOP.includes(o.emote), dir = o.flip ? -1 : 1;
    const ex = top ? x + dir * V.hat * u : x + dir * (V.rx + 1.9) * u, ey = y + dy + (top ? -13.2 : -9.6) * u * (1 - sq);
    drawEmote(o.emote, ex, ey, u * 0.9, o.emoteK ?? 1, o.emoteAge ?? T);
  }
  rs('after');   // whatever is drawn next must not depend on this pose
}

function ear(u, sw, ex, which, out, isFar, o, col, dk, far, V, sway) {
  const tall = which === 'L';
  const len = (tall ? 4.4 : 3.9) * u, droop = clamp(o.earDroop || 0);
  const up = clamp(o.earUp ?? 0);
  const extra = (which === 'L' ? o.earL : o.earR) || 0;
  const lean = (tall ? 0.12 : 0.28) + droop * 1.15 + extra + sway * (tall ? 1 : 1.6);
  const bend = tall ? 0.15 * (1 - up) + droop * 0.3 : lerp(1.75, 0.2, up) + droop * 0.4;
  const th = out * lean, th2 = th + out * bend;
  const B = [ex * u, -7.2 * u];
  const M = [B[0] + Math.sin(th) * len * 0.55, B[1] - Math.cos(th) * len * 0.55];
  const Tp = [M[0] + Math.sin(th2) * len * 0.45, M[1] - Math.cos(th2) * len * 0.45];
  const shade = isFar ? mixCol(col, dk, 0.5) : col;
  paint(capsule([B, M, Tp], 1.8 * u, 1.15 * u), { wash: shade, washOp: 255, ink: PAL.ink, sw: sw * 0.85 });
  if (V.face && !isFar) {   // the rosy inside, seen from the front
    const k0 = 0.3, k1 = 0.9, P0 = [lerp(B[0], M[0], k0 * 1.8), lerp(B[1], M[1], k0 * 1.8)];
    const P2 = [lerp(M[0], Tp[0], k1 - 0.15), lerp(M[1], Tp[1], k1 - 0.15)];
    paint(capsule([P0, M, P2], 0.8 * u, 0.5 * u), { wash: PAL.blush, washOp: 200, ink: null });
  }
}

function tail(u, sw, [tx, ty], o) {
  const pts = ellPts(tx * u, ty * u, 1.15 * u, 1.05 * u, 18).map(([px, py], i) => [px + (i % 2 ? 0.12 * u : -0.05 * u), py + (i % 2 ? 0.1 * u : 0)]);
  paint(pts, { wash: PAL.belly, washOp: 255, ink: PAL.ink, sw: sw * 0.75 });
}

/** A few short fuzz strokes round the top of the silhouette: plush, not plastic. Positions are stable (hash). */
function fuzz(u, sw, V, o, col) {
  const n = 9;
  for (let i = 0; i < n; i++) {
    const a = Math.PI * (1.12 + (i / (n - 1)) * 0.76) + (hash(i + 3) - 0.5) * 0.1, c = Math.cos(a), s = Math.sin(a);
    const e = 2 / 2.5, x0 = V.rx * Math.sign(c) * Math.abs(c) ** e * u, y0 = (-4.45 + 3.9 * Math.sign(s) * Math.abs(s) ** e) * u;
    const L = (0.35 + 0.25 * hash(i * 7) + (o.puff || 0) * 0.6) * u;
    inkLine([[x0 - c * 0.1 * u, y0 - s * 0.1 * u], [x0 + c * L + jit(u * 0.05), y0 + s * L]], sw * 0.4, mixCol(col, PAL.ink, 0.55), 'inkfine', 0);
  }
}

function smearTrail(x, y, u, V, k, dir, col) {
  const sides = dir === 0 ? [-1, 1] : [-dir];
  for (const s of sides) for (let i = 0; i < 4; i++) {
    const yy = y - (7.2 - i * 1.6) * u, x0 = x + s * (V.rx - 0.5) * u, len = (3 + 3 * hash(i + 7 * s)) * u * k;
    inkLine([[x0, yy], [x0 + s * len * 0.5, yy + jit(u * 0.1)], [x0 + s * len, yy]], 2.2 * k, col, 'dry', 0.3);
    if (i % 2) inkLine([[x0 + s * len * 0.3, yy + 0.5 * u], [x0 + s * len * 1.1, yy + 0.5 * u]], 0.6, PAL.ink, 'inkfine', 0);
  }
}

function gloomMark(u, sw, V, g) {
  paint(ellPts(0, -7.4 * u, V.rx * 0.55 * u, 0.85 * u, 20, u * 0.05), { fill: PAL.indigo, fillOp: 80 * g, bleed: 0.15, tex: 0.5, border: 0.2, ink: null });
  const n = 4;
  for (let i = 0; i < n; i++) { const gx = lerp(-V.rx * 0.4, V.rx * 0.4, i / (n - 1)) * u; inkLine([[gx, -8 * u], [gx + jit(u * 0.05), (-8 + 2.4 * g * (0.7 + 0.3 * hash(i))) * u]], sw * 0.4, PAL.ink, 'inkfine', 0); }
}

function blush(u, sw, F, b) {
  for (const bx of F.blush) {
    paint(ellPts(bx * u, -4.45 * u, u * 0.85 * F.fw, u * 0.45, 14), { fill: PAL.blush, fillOp: 190 * clamp(b), bleed: 0.2, ink: null });
    if (b > 0.6) for (let k = 0; k < 3; k++) inkLine([[(bx - 0.45 + k * 0.38) * u, -4.2 * u], [(bx - 0.25 + k * 0.38) * u, -4.7 * u]], sw * 0.4, mixCol(PAL.blush, PAL.ink, 0.3), 'inkfine', 0);
  }
}

function nose(u, sw, F) {
  push(); translate(F.nose * u, -4.95 * u); scale(F.fw, 1);
  paint([[-0.42 * u, -0.18 * u], [0.42 * u, -0.18 * u], [0, 0.28 * u]], { wash: PAL.rose, ink: PAL.ink, sw: sw * 0.45, curv: 0.6 });
  pop();
}

/* ------------------------------------------------------------------ eyes */

export const EYES = ['normal', 'look', 'wide', 'happy', 'closed', 'sleepy', 'wink', 'narrow', 'angry', 'determined', 'sad', 'teary', 'cry', 'squeeze', 'shine', 'scared', 'blank', 'spark', 'heart', 'x', 'swirl', 'dot'];

function eyes(u, o, sw, F, smear, T) {
  const kinds = Array.isArray(o.eyes) ? o.eyes : o.eyes === 'wink' ? ['happy', 'normal'] : [o.eyes || 'normal', o.eyes || 'normal'];
  const sqz = clamp(o.squint || 0);
  for (const [ex, which] of F.eyes) {
    push(); translate(ex * u, -5.5 * u); scale(F.fw * (1 + sqz * 0.12), 1);
    if (smear > 0.5 || sqz > 0.85) inkLine([[-0.6 * u, 0.05 * u], [0.6 * u, 0.05 * u]], sw * 1.1, PAL.ink, 'ink', 0);
    else { scale(1, 1 - sqz * 0.9); eye(kinds[which], which ? 1 : -1, u, o, sw, T); }
    pop();
  }
}

function eye(e, s, u, o, sw, T) {
  const lx = (o.lookX || 0) * u * 0.35, ly = (o.lookY || 0) * u * 0.3;
  const bead = (w, h, glints = 1) => {
    paint(ellPts(lx, ly, w * u, h * u, 16), { wash: PAL.ink, ink: null });
    if (u > 8) {
      paint(ellPts(lx - w * 0.38 * u, ly - h * 0.38 * u, u * 0.2 * w * 2, u * 0.24 * w * 2, 10), { wash: PAL.cream, washOp: 235, ink: null });
      if (glints > 1) paint(ellPts(lx + w * 0.35 * u, ly + h * 0.4 * u, u * 0.1 * w * 2, u * 0.1 * w * 2, 8), { wash: PAL.cream, ink: null });
    }
  };
  const blinkOn = ['normal', 'look', 'wide'].includes(e) && ((T * 0.9 + (o.seed || 0) * 1.7) % 3.3) < 0.12;
  if (blinkOn) { inkLine([[-0.6 * u, 0.1 * u], [0, 0.3 * u], [0.6 * u, 0.1 * u]], sw, PAL.ink, 'ink', 0.5); return; }
  const line = (pts, w = 1.2, c = 0.3) => inkLine(pts.map(([a, b]) => [a * u, b * u]), sw * w, PAL.ink, 'ink', c);
  switch (e) {
    case 'normal': case 'look': bead(0.52, 0.68); break;
    case 'wide': bead(0.7, 0.92, 2); break;
    case 'happy': line([[-0.65, 0.35], [0, -0.35], [0.65, 0.35]]); break;
    case 'closed': line([[-0.65, 0], [0, 0.35], [0.65, 0]], 1.1, 0.5); break;
    case 'sleepy':
      paint([[-0.55 * u + lx, 0.05 * u], [0.55 * u + lx, 0.05 * u], [0.4 * u + lx, 0.5 * u], [-0.4 * u + lx, 0.5 * u]], { wash: PAL.ink, ink: null, curv: 0.4 });
      line([[-0.7, 0.02], [0, -0.08], [0.7, 0.05]], 1, 0.4); break;
    case 'narrow': paint(ellPts(lx, ly + 0.1 * u, 0.58 * u, 0.28 * u, 12), { wash: PAL.ink, ink: null }); break;
    case 'angry': case 'determined': {   // the top cut slants DOWN toward the middle
      const hi = e === 'angry' ? 0.7 : 0.45;
      paint([[-0.55, s < 0 ? -0.6 : -0.6 + hi], [0.55, s < 0 ? -0.6 + hi : -0.6], [0.5, 0.55], [0, 0.7], [-0.5, 0.55]].map(([a, b]) => [a * u + lx, b * u + ly]), { wash: PAL.ink, ink: null, curv: 0.2 });
      if (e === 'determined' && u > 8) paint(ellPts(lx - 0.15 * u, ly + 0.1 * u, u * 0.15, u * 0.18, 8), { wash: PAL.cream, ink: null });
      break;
    }
    case 'sad': case 'teary': {   // the top slants UP toward the middle (worried)
      paint([[-0.52, s < 0 ? -0.15 : -0.75], [0.52, s < 0 ? -0.75 : -0.15], [0.5, 0.55], [0, 0.7], [-0.5, 0.55]].map(([a, b]) => [a * u + lx, b * u + ly]), { wash: PAL.ink, ink: null, curv: 0.2 });
      if (u > 8) paint(ellPts(lx - 0.15 * u, ly + 0.05 * u, u * 0.15, u * 0.2, 8), { wash: PAL.cream, ink: null });
      if (e === 'teary') {
        const w = Math.sin(T * 9 + s) * 0.05 * u;
        paint(ellPts(0, 0.78 * u + w, 0.75 * u, 0.3 * u, 14), { wash: PAL.sky, washOp: 210, ink: PAL.ink, sw: sw * 0.4 });
      }
      break;
    }
    case 'cry': {   // squeezed shut, tears running down and drops flicking off
      line([[-0.7, 0.35], [-0.2, -0.05], [0.25, 0.12], [0.7, -0.15]].map(([a, b]) => [a * -s, b]), 1.2, 0.3);
      const R = [];
      for (let k = 0; k <= 5; k++) R.push([(s * 0.4 + Math.sin(T * 8 + k * 1.3 + s) * 0.1 * k / 5) * u, (0.3 + k * 0.6) * u]);
      paint(ribbon(R, 0.35 * u, 0.65 * u), { wash: PAL.sky, washOp: 230, ink: PAL.ink, sw: sw * 0.4 });
      for (let k = 0; k < 2; k++) {
        const ph = frac(T * 1.8 + k * 0.5 + (s > 0 ? 0.25 : 0)), p = arcPt([s * 0.7 * u, 0.1 * u], [s * 3 * u, 1.6 * u], 1.4 * u, ph);
        paint(ellPts(p[0], p[1], 0.18 * u * (1 - ph * 0.5), 0.25 * u * (1 - ph * 0.5), 8), { wash: PAL.sky, ink: PAL.ink, sw: sw * 0.3 });
      }
      break;
    }
    case 'squeeze': line([[-0.45 * -s, -0.5], [0.45 * -s, 0], [-0.45 * -s, 0.5]], 1.2, 0); break;   // > <
    case 'shine':
      paint(ellPts(lx * 0.6, ly * 0.6, u * 0.68, u * 0.9, 16), { wash: PAL.ink, ink: null });
      paint(ellPts(lx * 0.6 - 0.22 * u, ly * 0.6 - 0.35 * u, u * 0.27, u * 0.32, 10), { wash: PAL.cream, ink: null });
      paint(ellPts(lx * 0.6 + 0.22 * u, ly * 0.6 + 0.38 * u, u * 0.12, u * 0.12, 8), { wash: PAL.cream, ink: null });
      break;
    case 'scared':
      paint(ellPts(0, 0, u * 0.8, u * 0.95, 16), { wash: PAL.cream, ink: PAL.ink, sw: sw * 0.6 });
      paint(ellPts((o.lookX || 0) * u * 0.25 + Math.sin(T * 40) * 0.04 * u, 0.08 * u, u * 0.26, u * 0.34, 10), { wash: PAL.ink, ink: null });
      break;
    case 'blank': paint(ellPts(0, 0, u * 0.7, u * 0.88, 14), { wash: PAL.cream, ink: PAL.ink, sw: sw * 0.7 }); break;
    case 'spark':
      paint(ellPts(0, 0, u * 1.3, u * 1.3, 18), { fill: PAL.ochre, fillOp: 90, bleed: 0.3, ink: null });
      paint(starPts(0, 0, u * 1.15 * (1 + 0.12 * Math.sin(T * 14))), { wash: PAL.cream, ink: PAL.ink, sw: sw * 0.55 });
      break;
    case 'heart': paint(heartPts(0, 0.05 * u, u * 0.8 * (1 + 0.1 * pulse(T))), { wash: '#E2476E', ink: PAL.ink, sw: sw * 0.5 }); break;
    case 'x': line([[-0.6, -0.6], [0.6, 0.6]], 1, 0); line([[0.6, -0.6], [-0.6, 0.6]], 1, 0); break;
    case 'swirl': {
      const sp = [];
      for (let k = 0; k < 16; k++) { const a = k * 0.7 + T * 6 * s, r = k * 0.05 * u; sp.push([Math.cos(a) * r, Math.sin(a) * r]); }
      inkLine(sp, sw * 0.6, PAL.ink, 'inkfine', 0.6); break;
    }
    case 'dot': paint(ellPts(lx * 0.5, ly * 0.5, u * 0.3, u * 0.36, 12), { wash: PAL.ink, ink: null }); break;
    default: bead(0.52, 0.68);
  }
}

/* ------------------------------------------------------------------ mouths */

export const MOUTHS = ['cat', 'smile', 'grin', 'o', 'O', 'flat', 'wobble', 'frown', 'smirk', 'laugh', 'open', 'wail', 'teeth', 'tongue', 'pout', 'yawn', 'puff'];

function mouth(u, m, sw, T) {
  if (!m) return;
  const P = (pts) => pts.map(([a, b]) => [a * u, b * u]), dark = '#5A2433';
  const line = (pts, w = 0.75, c = 0.6) => inkLine(P(pts), sw * w, PAL.ink, 'ink', c);
  switch (m) {
    case 'cat': line([[-0.75, -4.5], [-0.38, -4.15], [0, -4.45], [0.38, -4.15], [0.75, -4.5]], 0.7, 0.5); break;
    case 'smile': line([[-0.7, -4.5], [0, -4.1], [0.7, -4.5]]); break;
    case 'frown': line([[-0.65, -4.1], [0, -4.45], [0.65, -4.1]]); break;
    case 'o': paint(ellPts(0, -4.25 * u, u * 0.32, u * 0.36, 12), { wash: dark, ink: PAL.ink, sw: sw * 0.45 }); break;
    case 'O': paint(ellPts(0, -4.05 * u, u * 0.6, u * 0.75, 14), { wash: dark, ink: PAL.ink, sw: sw * 0.6 }); break;
    case 'grin': paint(P([[-1, -4.5], [1, -4.5], [0.65, -3.75], [-0.65, -3.75]]), { wash: dark, ink: PAL.ink, sw: sw * 0.6, curv: 0.3 }); break;
    case 'flat': line([[-0.55, -4.3], [0.55, -4.3]], 0.75, 0); break;
    case 'wobble': line([[-0.8, -4.3], [-0.4, -4.55], [0, -4.3], [0.4, -4.55], [0.8, -4.3]], 0.65, 0.3); break;
    case 'smirk': line([[-0.6, -4.3], [0.15, -4.25], [0.75, -4.6]], 0.75, 0.5); break;
    case 'laugh':
      paint(P([[-1.1, -4.6], [1.1, -4.6], [0.8, -3.8], [0, -3.35], [-0.8, -3.8]]), { wash: dark, ink: PAL.ink, sw: sw * 0.6, curv: 0.4 });
      paint(ellPts(0, -3.75 * u, 0.55 * u, 0.25 * u, 12), { wash: PAL.rose, ink: null }); break;
    case 'open':
      paint(ellPts(0, -4.1 * u, u * 0.6, u * 0.5, 14), { wash: dark, ink: PAL.ink, sw: sw * 0.6 });
      paint(ellPts(0, -3.85 * u, u * 0.36, u * 0.16, 10), { wash: PAL.rose, ink: null }); break;
    case 'wail': {
      const w = Math.sin(T * 30) * 0.05;
      paint(P([[-1.2, -4.4 + w], [-0.4, -4.75], [0.4, -4.75 - w], [1.2, -4.4], [0.95, -3.4], [-0.95, -3.4]]), { wash: dark, ink: PAL.ink, sw: sw * 0.6, curv: 0.3 });
      paint(ellPts(0, -3.65 * u, 0.6 * u, 0.2 * u, 12), { wash: PAL.rose, ink: null }); break;
    }
    case 'teeth':   // two buck teeth under a little smile
      line([[-0.75, -4.45], [0, -4.2], [0.75, -4.45]], 0.7, 0.5);
      paint(P([[-0.36, -4.22], [0.36, -4.22], [0.34, -3.75], [-0.34, -3.75]]), { wash: PAL.cream, ink: PAL.ink, sw: sw * 0.45 });
      inkLine(P([[0, -4.2], [0, -3.78]]), sw * 0.35, PAL.ink, 'inkfine', 0); break;
    case 'tongue':
      paint(P([[0.05, -4.25], [0.6, -4.25], [0.58, -3.8], [0.32, -3.62], [0.08, -3.8]]), { wash: PAL.rose, ink: PAL.ink, sw: sw * 0.45, curv: 0.5 });
      line([[-0.7, -4.5], [0, -4.15], [0.7, -4.45]]); break;
    case 'pout': line([[-0.38, -4.15], [0, -4.42], [0.38, -4.15]], 0.9, 0.6); break;
    case 'yawn':
      paint(ellPts(0, -4.0 * u, u * 0.5, u * 0.85, 14), { wash: dark, ink: PAL.ink, sw: sw * 0.6 });
      paint(ellPts(0, -3.45 * u, u * 0.3, u * 0.2, 10), { wash: PAL.rose, ink: null }); break;
    case 'puff':   // cheeks full of air, lips pursed (blowing)
      paint(ellPts(0, -4.25 * u, u * 0.2, u * 0.22, 10), { wash: dark, ink: PAL.ink, sw: sw * 0.4 });
      for (const s of [-1, 1]) inkLine(P([[s * 1.9, -4.9], [s * 2.25, -4.4], [s * 1.95, -3.9]]), sw * 0.5, PAL.ink, 'inkfine', 0.6);
      break;
    default: break;
  }
}

/* ------------------------------------------------------------------ hats */

export const HATS = ['party', 'crown', 'beanie', 'bow', 'flower', 'leaf', 'headphones', 'wizard', 'top', 'halo', 'cap', 'scarf'];

function hat(u, h, sw) {
  if (!h) return;
  const P = (pts) => pts.map(([a, b]) => [a * u, b * u]);
  switch (h) {
    case 'party':
      paint(P([[-1.3, -8.1], [0, -12.1], [1.3, -8.1]]), { wash: PAL.rose, fill: PAL.violet, fillOp: 50, ink: PAL.ink, sw: sw * 0.8 });
      paint(ellPts(0, -12.1 * u, u * 0.6, u * 0.6, 12), { wash: PAL.ochre, ink: PAL.ink, sw: sw * 0.6 }); break;
    case 'crown':
      paint(P([[-1.9, -7.9], [-1.9, -10.1], [-0.95, -9.0], [0, -10.4], [0.95, -9.0], [1.9, -10.1], [1.9, -7.9]]), { wash: '#F2C53D', fill: PAL.ochre, fillOp: 90, ink: PAL.ink, sw: sw * 0.8 });
      for (const gx of [-0.95, 0, 0.95]) paint(ellPts(gx * u, -8.6 * u, u * 0.25, u * 0.25, 8), { wash: gx ? PAL.teal : PAL.rose, ink: null }); break;
    case 'beanie': {   // a knit cap pulled between the ears
      const d = [];
      for (let i = 0; i <= 12; i++) { const a = Math.PI + (i / 12) * Math.PI; d.push([Math.cos(a) * 2.6 * u, -7.8 * u + Math.sin(a) * 2.0 * u]); }
      paint(d, { wash: PAL.teal, fill: PAL.sky, fillOp: 60, ink: PAL.ink, sw: sw * 0.8 });
      paint(rectPts(-2.8 * u, -8.25 * u, 5.6 * u, 0.9 * u), { wash: mixCol(PAL.teal, PAL.ink, 0.2), ink: PAL.ink, sw: sw * 0.7 });
      paint(ellPts(0, -10.1 * u, 0.7 * u, 0.7 * u, 12), { wash: PAL.cream, ink: PAL.ink, sw: sw * 0.6 }); break;
    }
    case 'bow':   // on the tall ear's root
      for (const s of [-1, 1]) paint(P([[-1.9, -7.9], [-1.9 + s * 1.3, -8.8], [-1.9 + s * 1.3, -7.0]]), { wash: PAL.rose, ink: PAL.ink, sw: sw * 0.6, curv: 0.3 });
      paint(ellPts(-1.9 * u, -7.9 * u, 0.4 * u, 0.4 * u, 10), { wash: '#E2476E', ink: PAL.ink, sw: sw * 0.5 }); break;
    case 'flower': {
      const fx = 1.6 * u, fy = -8.0 * u;
      for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + 0.3; paint(ellPts(fx + Math.cos(a) * 0.6 * u, fy + Math.sin(a) * 0.6 * u, 0.48 * u, 0.48 * u, 10), { wash: PAL.cream, ink: PAL.ink, sw: sw * 0.4 }); }
      paint(ellPts(fx, fy, 0.4 * u, 0.4 * u, 10), { wash: PAL.ochre, ink: PAL.ink, sw: sw * 0.4 }); break;
    }
    case 'leaf':
      inkLine(P([[0.1, -8.2], [0.25, -9.1]]), sw * 0.6, mixCol(PAL.sap, PAL.ink, 0.3), 'ink', 0);
      paint(P([[0.25, -9.1], [1.4, -10.1], [2.4, -9.4], [1.3, -8.7]]), { wash: PAL.sap, ink: PAL.ink, sw: sw * 0.6, curv: 0.6 });
      inkLine(P([[0.35, -9.1], [2.1, -9.45]]), sw * 0.35, mixCol(PAL.sap, PAL.ink, 0.5), 'inkfine', 0.3); break;
    case 'headphones':
      inkLine(P([[-4.2, -5.6], [-3.6, -8.6], [0, -9.4], [3.6, -8.6], [4.2, -5.6]]), sw * 2.2, PAL.ink, 'ink', 0.6);
      for (const s of [-1, 1]) paint(ellPts(s * 4.35 * u, -5.8 * u, 0.85 * u, 1.35 * u, 14), { wash: PAL.violet, ink: PAL.ink, sw: sw * 0.7 }); break;
    case 'wizard':
      paint(P([[-2.4, -7.9], [0.7, -13.4], [2.4, -7.9]]), { wash: PAL.indigo, fill: PAL.violet, fillOp: 80, ink: PAL.ink, sw: sw * 0.8 });
      paint(starPts(0.2 * u, -9.9 * u, u * 0.75, 0.4, 5), { wash: PAL.ochre, ink: null }); break;
    case 'top':
      paint(rectPts(-1.7 * u, -11.6 * u, 3.4 * u, 3.6 * u), { wash: PAL.ink, ink: null });
      paint(rectPts(-1.7 * u, -8.9 * u, 3.4 * u, 0.7 * u), { wash: '#C8324A', ink: null });
      paint(rectPts(-2.7 * u, -8.3 * u, 5.4 * u, 0.7 * u), { wash: PAL.ink, ink: null }); break;
    case 'halo': {
      const pts = ellPts(0, -12.8 * u, 2.4 * u, 0.6 * u, 22);
      glow(0, -12.8 * u, 3 * u, '#FFD27A', 0.5);
      paint(pts, { ink: PAL.ochre, sw: sw * 1.4 }); break;
    }
    case 'cap':
      paint(P([[-2.7, -7.9], [-2.4, -9.6], [0, -10.3], [2.4, -9.6], [2.7, -7.9]]), { wash: '#D8394E', ink: PAL.ink, sw: sw * 0.8, curv: 0.4 });
      paint(P([[1.2, -8.2], [4.6, -8.0], [4.4, -7.5], [1.2, -7.6]]), { wash: mixCol('#D8394E', PAL.ink, 0.25), ink: PAL.ink, sw: sw * 0.7, curv: 0.3 }); break;
    case 'scarf':   // a knitted scarf round the neck line, one tail hanging
      paint(P([[-3.9, -3.9], [0, -3.55], [3.9, -3.9], [4.1, -3.0], [0, -2.7], [-4.1, -3.0]]), { wash: '#D8394E', ink: PAL.ink, sw: sw * 0.7, curv: 0.3 });
      paint(P([[2.0, -3.1], [3.0, -3.1], [3.3, -0.9], [2.3, -0.9]]), { wash: mixCol('#D8394E', PAL.ink, 0.15), ink: PAL.ink, sw: sw * 0.6 });
      for (let k = 0; k < 3; k++) inkLine(P([[2.4 + k * 0.35, -0.9], [2.4 + k * 0.35, -0.5]]), sw * 0.5, '#D8394E', 'inkfine', 0); break;
    default: break;
  }
}

/* ------------------------------------------------------------------ emotions */

// Each emotion is a face, a colour and a way of moving, every one alive and locked to the beat.
// take = how big the reaction is when Dumpling switches INTO it; fade = the emote is a one-off;
// lead = where the eyes go first (the acted timeline moves the gaze before the face changes).
const _b = (t) => { const bp = bpOf(t), s1 = Math.sin(bp * Math.PI); return { bp, s1, ab: Math.abs(s1), hit: pulse(t), s2: Math.sin(bp * TAU), f: frac(bp) }; };
export const EMO = {
  neutral: { eyes: 'normal', mouth: 'cat', take: 0.3, body: (t) => { const b = _b(t); return { dy: -0.25 * b.ab, sq: 0.03 * b.hit, aL: -0.9 + 0.06 * b.s1, aR: -0.95 - 0.05 * b.s1 }; } },
  happy: { eyes: 'happy', mouth: 'smile', blush: 0.4, earUp: 0.5, take: 0.6, body: (t) => { const b = _b(t); return { dy: -1.1 * b.ab, sq: 0.1 * b.hit, aL: -0.3 + 0.45 * b.s1, aR: -0.35 - 0.4 * b.s1, earL: 0.08 * b.s1 }; } },
  excited: { eyes: 'wide', mouth: 'open', emote: 'spark', earUp: 1, take: 1, body: (t) => { const b = _b(t), h = Math.abs(b.s2); return { dy: -2.2 * h, sq: 0.16 * pulse2(t) - 0.06 * h, aL: 0.9 + 0.5 * Math.sin(b.bp * TAU * 2), aR: 0.8 - 0.45 * Math.sin(b.bp * TAU * 2 + 0.4) }; } },
  laugh: { eyes: 'squeeze', mouth: 'laugh', blush: 0.5, earUp: 0.6, take: 0.8, body: (t) => { const c = Math.abs(Math.sin(t * TAU * 5)); return { dy: -0.45 * c, sq: 0.08 * c - 0.04, rot: -0.06 + 0.03 * Math.sin(t * TAU * 5), aL: -0.4 + 0.15 * c, aR: -0.2 + 0.1 * c }; } },
  love: { eyes: 'heart', mouth: 'cat', blush: 0.9, tint: 'rosy', tintK: 0.4, emote: 'hearts', earUp: 0.3, take: 0.7, body: (t) => { const b = _b(t), s = Math.sin((b.bp * Math.PI) / 2); return { rot: 0.07 * s, dx: 0.4 * s, dy: -0.5 * b.ab, sq: 0.05 * b.hit, aL: 0.4 + 0.12 * b.s1, aR: 0.35 - 0.12 * b.s1 }; } },
  shy: { eyes: 'look', mouth: 'wobble', blush: 1, earDroop: 0.35, take: 0.3, lead: { lookX: -0.7, lookY: 0.8 }, body: (t) => { const b = _b(t), s = Math.sin((b.bp * Math.PI) / 2); return { lookX: -0.7, lookY: 0.8, sq: 0.06, rot: -0.05 + 0.02 * s, dx: 0.15 * s, aL: -0.2 + 0.1 * Math.sin(t * TAU * 1.5), aR: -0.35 - 0.08 * Math.sin(t * TAU * 1.5) }; } },
  proud: { eyes: 'closed', mouth: 'smile', tint: 'gold', tintK: 0.25, emote: 'spark', earUp: 1, take: 0.5, body: (t) => { const b = _b(t); return { sq: -0.1 - 0.03 * b.ab, dy: -0.3 * b.hit, aL: -0.2, aR: -0.25, rot: 0.02 * b.s1 }; } },
  smug: { eyes: 'narrow', mouth: 'smirk', take: 0.4, body: (t) => { const b = _b(t), s = Math.sin((b.bp * Math.PI) / 2); return { lookX: 0.4, rot: -0.06 + 0.03 * s, dy: -0.2 * b.ab, aL: -0.6, aR: 0.2 + 0.15 * s }; } },
  relieved: { eyes: 'closed', mouth: 'smile', emote: 'sweat', take: 0.4, body: (t) => { const b = _b(t), br = Math.sin(t * TAU * 0.35); return { sq: 0.05 + 0.05 * br, dy: -0.15 * b.ab, aL: -1.05 + 0.1 * br, aR: -1.0 + 0.1 * br, earDroop: 0.2 }; } },
  curious: { eyes: 'wide', mouth: 'o', emote: '?', earUp: 0.8, take: 0.5, lead: { lookX: 0.6, lookY: -0.5 }, body: (t) => { const b = _b(t); return { lookX: 0.6, lookY: -0.5, rot: 0.08 + 0.02 * b.s1, dy: -0.2 * b.ab, aL: -0.7, aR: -0.3 + 0.1 * b.s2, earL: 0.1 }; } },
  hopeful: { eyes: 'shine', mouth: 'cat', blush: 0.4, earUp: 0.7, take: 0.5, lead: { lookY: -0.6 }, body: (t) => { const b = _b(t); return { sq: -0.06 - 0.02 * b.ab, dy: -0.25 * b.ab, lookY: -0.6, aL: 0.55 + 0.05 * b.s1, aR: 0.5 - 0.06 * b.s1, rot: 0.03 * Math.sin((b.bp * Math.PI) / 2) }; } },
  sad: { eyes: 'sad', mouth: 'frown', tint: 'blue', tintK: 0.3, gloom: 0.3, emote: 'cloud', earDroop: 0.85, take: 0.3, lead: { lookY: 0.6 }, body: (t) => { const b = _b(t), s = Math.sin((b.bp * Math.PI) / 4); return { sq: 0.08 + 0.02 * s, rot: 0.03 * s, aL: -1.25, aR: -1.2, lookY: 0.5 }; } },
  cry: { eyes: 'cry', mouth: 'wail', tint: 'blue', tintK: 0.2, earDroop: 1, take: 0.8, body: (t) => { const b = _b(t), sob = Math.sin(b.f * Math.PI) * Math.exp(-b.f * 2); return { sq: 0.14 * sob - 0.02, dy: -0.6 * sob, aL: 0.9 + 0.15 * Math.sin(t * TAU * 6), aR: 0.85 - 0.15 * Math.sin(t * TAU * 6 + 0.5), rot: 0.03 * b.s1 }; } },
  grumpy: { eyes: 'narrow', mouth: 'pout', earDroop: 0.3, take: 0.4, body: (t) => { const b = _b(t); return { lookX: -0.4, sq: 0.06, rot: -0.04, aL: 0.15, aR: 0.1, dy: -0.1 * b.hit, earL: -0.15 }; } },
  angry: { eyes: 'angry', mouth: 'teeth', tint: 'flush', tintK: 0.45, emote: 'anger', puff: 0.3, take: 0.8, body: (t) => { const b = _b(t); return { dx: 0.1 * Math.sin(t * TAU * 18), sq: 0.12 * b.hit, aL: -0.4 + 0.1 * b.hit, aR: -0.45 + 0.1 * b.hit, earL: -0.35, earR: -0.25 }; } },
  furious: { eyes: 'angry', mouth: 'wail', tint: 'flush', tintK: 0.85, emote: 'steam', puff: 1, take: 1.2, body: (t) => { const b = _b(t); return { dx: 0.2 * Math.sin(t * TAU * 20), rot: 0.025 * Math.sin(t * TAU * 13), sq: 0.18 * b.hit, dy: -0.7 * Math.sin(b.f * Math.PI) * (1 - b.f), aL: 1 + 0.2 * Math.sin(t * TAU * 9), aR: 0.95 - 0.2 * Math.sin(t * TAU * 9 + 0.7), earL: -0.5, earR: -0.4 }; } },
  scared: { eyes: 'scared', mouth: 'wobble', tint: 'pale', tintK: 0.6, emote: 'sweat', puff: 0.7, earUp: 1, take: 1.1, body: (t) => ({ dx: 0.1 * Math.sin(t * TAU * 22), sq: -0.06, aL: 0.9 + 0.08 * Math.sin(t * TAU * 17), aR: 0.95 + 0.08 * Math.sin(t * TAU * 19), lookX: 0.6 * Math.sign(Math.sin(t * 2.3)) }) },
  surprised: { eyes: 'wide', mouth: 'O', emote: '!', fade: true, earUp: 1, take: 1.3, body: (t) => { const b = _b(t); return { sq: -0.12, dy: -0.3 - 0.15 * b.ab, aL: 1.0 + 0.05 * b.s2, aR: 0.9 - 0.05 * b.s2 }; } },
  confused: { eyes: ['narrow', 'wide'], mouth: 'wobble', emote: '?', take: 0.6, body: (t) => { const b = _b(t); return { rot: 0.1 * Math.sin((b.bp * Math.PI) / 4), aL: -0.9, aR: 1.3 + 0.15 * Math.sin(t * TAU * 3), dy: -0.15 * b.ab, earR: 0.2 }; } },
  thinking: { eyes: 'look', mouth: 'flat', emote: 'dots', take: 0.4, lead: { lookX: 0.5, lookY: -0.8 }, body: (t) => { const b = _b(t); return { lookX: 0.5, lookY: -0.8, rot: 0.05, aR: 0.75, aL: -0.8 + 0.2 * Math.sin(b.f * Math.PI), dy: -0.1 * b.ab }; } },
  idea: { eyes: 'shine', mouth: 'grin', emote: 'bulb', earUp: 1, take: 1.1, body: (t) => { const b = _b(t); return { dy: -0.9 * b.ab, sq: -0.05 + 0.1 * b.hit, aR: 1.45 + 0.1 * b.s2, aL: -0.5 + 0.2 * b.s1 }; } },
  determined: { eyes: 'determined', mouth: 'flat', take: 0.7, body: (t) => { const b = _b(t), p1 = Math.sin(b.f * Math.PI), p2 = Math.abs(Math.cos(b.f * Math.PI)); return { rot: 0.06, sq: -0.04 + 0.06 * b.hit, dy: -0.3 * b.ab, aL: -0.4 + 0.6 * p1, aR: -0.4 + 0.6 * p2, earL: -0.1 }; } },
  sleepy: { eyes: 'sleepy', mouth: 'o', emote: 'zzz', earDroop: 0.6, take: 0.2, body: (t) => { const br = Math.sin(t * TAU * 0.3); return { sq: 0.06 + 0.05 * br, rot: 0.05 * Math.sin(t * 0.8), aL: -1.1, aR: -1.05 }; } },
  asleep: { eyes: 'closed', mouth: 'cat', emote: 'zzz', earDroop: 0.75, take: 0.15, body: (t) => { const br = Math.sin(t * TAU * 0.25); return { sq: 0.1 + 0.06 * br, rot: 0.06, aL: -1.15, aR: -1.1, dy: 0 }; } },
  bored: { eyes: 'narrow', mouth: 'flat', earDroop: 0.5, take: 0.2, body: (t) => { const f = frac(bpOf(t) / 4), sigh = f < 0.3 ? ease(f / 0.3) : 1 - ease((f - 0.3) / 0.7); return { lookX: -0.3, lookY: 0.4, sq: 0.08 - 0.14 * sigh, rot: -0.04, aL: -1.1 + 0.05 * Math.sin(t * 2), aR: -1.15 - 0.05 * Math.sin(t * 2) }; } },
  nervous: { eyes: 'look', mouth: 'wobble', tint: 'pale', tintK: 0.2, emote: 'sweat', take: 0.5, body: (t) => { const b = _b(t); return { lookX: beatN(t) % 2 ? 0.8 : -0.8, dx: 0.3 * b.s1, sq: 0.04, aL: -0.5 + 0.2 * Math.sin(t * TAU * 5), aR: -0.5 + 0.2 * Math.sin(t * TAU * 5 + 1), earDroop: 0.3 }; } },
  dizzy: { eyes: 'swirl', mouth: 'wobble', emote: 'stars', take: 0.7, body: (t) => { const a = t * TAU * 0.8; return { rot: 0.12 * Math.sin(a), dx: 0.7 * Math.sin(a), dy: -0.3 * Math.abs(Math.cos(a)), aL: 0.2 + 0.6 * Math.sin(a * 1.3), aR: 0.2 - 0.6 * Math.sin(a * 1.3 + 0.3), earDroop: 0.4 }; } },
  starstruck: { eyes: 'spark', mouth: 'open', tint: 'gold', tintK: 0.25, earUp: 1, take: 1, body: (t) => { const b = _b(t), h = Math.abs(b.s2); return { dy: -1.5 * h, sq: 0.1 * pulse2(t), aL: 1.0 + 0.35 * Math.sin(b.bp * TAU * 2), aR: 1.05 + 0.3 * Math.sin(b.bp * TAU * 2 + 0.5) }; } },
  ko: { eyes: 'x', mouth: 'wobble', tint: 'pale', tintK: 0.3, emote: 'stars', earDroop: 1, take: 1, body: (t) => ({ sq: 0.26 + 0.02 * Math.sin(t * 3), rot: 0.12, aL: -1.3, aR: -1.1 }) },
  playful: { eyes: 'wink', mouth: 'tongue', earUp: 0.6, take: 0.6, body: (t) => { const b = _b(t), side = beatN(t) % 2 ? 1 : -1, k = lerp(-side, side, easeOut(clamp(b.f * 3))); return { dx: 0.7 * k, dy: -1.3 * b.ab, rot: 0.1 * k, sq: 0.1 * b.hit, aL: 0.4 + 0.5 * k, aR: 0.4 - 0.5 * k }; } },
  blowing: { eyes: 'closed', mouth: 'puff', blush: 0.6, take: 0.5, body: (t) => { const b = _b(t); return { sq: -0.05 + 0.04 * Math.sin(t * TAU * 2), aL: 0.1, aR: 0.15, rot: 0.04 * b.s1 }; } },
};
export const EMOTIONS = Object.keys(EMO);

const BASE = { dy: 0, sq: 0, dx: 0, rot: 0, aL: -0.95, aR: -0.95, lookX: 0, lookY: 0, earL: 0, earR: 0, earUp: 0, earDroop: 0, puff: 0, blush: 0, gloom: 0, tintK: 0 };
const ACT = actedTimeline(EMO, {
  base: BASE,
  lags: { aL: 0.05, aR: 0.1, earL: 0.12, earR: 0.16, earUp: 0.14, earDroop: 0.1 },   // eyes lead, paws and ears overlap
});

/** One emotion, alive at time t: face, colour and motion. dumpling(x, y, u, feel('happy', t)). */
export function feel(name, t, over = {}) {
  const E = EMO[name] || EMO.neutral, out = {};
  for (const [k, v] of Object.entries(E)) if (k !== 'body' && k !== 'take' && k !== 'fade' && k !== 'lead') out[k] = v;
  return { ...out, ...(E.body ? E.body(t) : {}), ...over };
}

/**
 * An emotion timeline with ACTED changes: emotions(t, [[0, 'asleep'], [2.8, 'surprised', { lookX: .8 }], [4, 'happy']]).
 * The eyes lead, the face squints and swaps, a take fires, the body settles with overshoot, the paws and
 * ears overlap, the colour cross-fades and the new emote pops in. o.take scales every take.
 */
export function emotions(t, keys, o = {}) {
  const cur = ACT(t, keys, o);
  if (cur.prev && cur.age < 0.4) {
    const pi = cur.index - 1, prev = feel(keys[pi][1], t, keys[pi][2]);
    const a = tintCols(prev), b = tintCols(cur), kc = ease(seg(cur.age, 0, 0.3));
    cur.col = mixCol(a.col, b.col, kc); cur.dk = mixCol(a.dk, b.dk, kc); cur.lt = mixCol(a.lt, b.lt, kc); cur.tint = null;
  }
  return cur;
}

/* ------------------------------------------------------------------ moves (dances) */

export const MOVES = ['bounce', 'hop', 'roof', 'sway', 'spin', 'wave', 'walk', 'run', 'idle', 'stomp', 'shimmy', 'mix'];
/**
 * Beat-locked dances; returns pose offsets to spread into dumpling(). The two paws never twin:
 * the right one trails the left by a phase, and seed shifts a whole dancer's phase.
 */
export function move(style, t, seed = 0) {
  const bp = bpOf(t) + hash(seed + 0.5) * 0.25 * (seed ? 1 : 0), bi = Math.floor(bp), bf = bp - bi;
  const hit = Math.max(0, 1 - bf * 3.5), s1 = Math.sin(bp * Math.PI), s1b = Math.sin(bp * Math.PI - 0.35), ab = Math.abs(s1);
  const o = { dy: 0, sq: 0, aL: -0.95, aR: -0.95, rot: 0, dx: 0 };
  if (style === 'mix') style = ['bounce', 'roof', 'sway', 'spin', 'hop', 'wave'][(Math.floor(bp / 8) + seed) % 6];
  switch (style) {
    case 'bounce': o.dy = -ab * 1.5; o.sq = hit * 0.12; o.aL = -0.3 + s1; o.aR = -0.3 - s1b; break;
    case 'hop': o.dy = -ab * 3.6; o.sq = hit * 0.18; o.aL = 0.2 + ab * 0.9; o.aR = 0.1 + Math.abs(s1b) * 0.9; o.earDroop = 0.4 * (1 - ab); break;
    case 'roof': o.dy = -ab * 1.2; o.sq = hit * 0.1; o.aL = 1.2 + 0.3 * Math.sin(bp * TAU); o.aR = 1.15 + 0.3 * Math.sin(bp * TAU - 0.5); break;
    case 'sway': o.dx = s1 * 2.5; o.rot = s1 * 0.12; o.aL = 0.1 + 0.6 * s1; o.aR = 0.1 - 0.6 * s1b; o.sq = hit * 0.08; o.earL = -0.15 * s1; o.earR = 0.2 * s1b; break;
    case 'spin': {
      const ph = ((bi % 4) + 4) % 4 === 3 ? bf : 0;
      Object.assign(o, spinView(ph)); o.smear = ph > 0.1 && ph < 0.9 ? 0.5 : 0; o.smearDir = 0;
      o.dy = -Math.sin(ph * Math.PI) * 3 - ab; o.aL = 0.3 + ph; o.aR = 0.2 + ph; o.sq = hit * 0.1; break;
    }
    case 'wave': o.dy = -ab; o.aL = 1.1 + 0.5 * Math.sin(bp * TAU * 2); o.aR = -0.9; o.sq = hit * 0.08; break;
    case 'walk': o.walk = bp / 2; o.dy = -ab * 0.5; o.aL = -0.95 + 0.3 * s1; o.aR = -0.95 - 0.3 * s1; break;
    case 'run': o.walk = bp * 1.5; o.dy = -Math.abs(Math.sin(bp * TAU)); o.aL = -0.4 + 0.7 * Math.sin(bp * TAU * 1.5); o.aR = -0.4 - 0.7 * Math.sin(bp * TAU * 1.5); o.rot = -0.08; o.earDroop = 0.5; break;
    case 'idle': o.dy = -ab * 0.4; o.sq = hit * 0.05; break;
    case 'stomp': o.dy = -Math.max(0, Math.sin(bp * TAU)) * 1.3; o.sq = hit * 0.2; o.rot = (bi % 2 ? 1 : -1) * 0.06 * hit; o.aL = -0.6 + hit * 0.9; o.aR = -0.7 + hit * 0.8; break;
    case 'shimmy': o.dx = Math.sin(bp * TAU * 2) * 0.5; o.rot = Math.sin(bp * TAU * 2) * 0.05; o.aL = 0.6 + 0.4 * Math.sin(bp * TAU * 2); o.aR = 0.6 - 0.4 * Math.sin(bp * TAU * 2 - 0.4); o.dy = -ab * 0.4; break;
    default: break;
  }
  return o;
}
export function dancer(x, y, u, style, t, extra = {}) { dumpling(x, y, u, { ...move(style, t, extra.seed || 0), ...extra }); }

/** Walk from x0 to x1 between t0 and t1 for a character of unit u: eases in and out, side view while moving. */
export function stroll(t, t0, t1, x0, x1, u) {
  const x = lerp(x0, x1, ease(seg(t, t0, t1))), d = Math.abs(x - x0) / (3.2 * u), moving = t > t0 && t < t1;
  return { x, walk: d, view: moving ? 'side' : 'front', flip: x1 < x0, dy: moving ? -Math.abs(Math.sin(d * Math.PI)) * 0.4 : 0 };
}

/** The seconds per beat at the stage's bpm (handy for timing hits). */
export const beatSeconds = () => BEAT();
