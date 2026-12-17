/**
 * Shots, holds and transitions — after ClaudeAnimationBase's timeline.js (MIT).
 *
 *   const film = createFilm({ duration: 11.5, shots: [[0, shotA], [3.5, shotB], [7.4, shotC]] });
 *   stage.render(t, film.draw);           // each shot: fn(t, lt, dur), lt = time inside the shot
 *
 * A shot paints the WHOLE frame (background included) and is a pure function of t. Every seam
 * gets a transition: brushWipe (cut under full cover at p = .5), iris / irisShape, fadeFrom,
 * a match cut or a cut on action. shotAt() and holdAt() are pure and unit-tested.
 */
import { paint, PAL, push, pop, translate, rotate, scale, jit, mixCol, rectPts, W, H } from './stage.js';
import { clamp, lerp, ease, easeOut, hash } from '../motion/acting.js';

/** Which shot is on at t: { index, t0, lt, dur } (shots sorted by start; the last runs to duration). */
export function shotAt(shots, t, duration) {
  if (!shots.length) return null;
  let i = 0;
  while (i + 1 < shots.length && t >= shots[i + 1][0]) i++;
  const t0 = shots[i][0];
  const end = i + 1 < shots.length ? shots[i + 1][0] : duration;
  return { index: i, t0, lt: t - t0, dur: end - t0 };
}

/**
 * Holds: map film time through a list of [at, seconds] holds so the picture freezes (still
 * boiling) for a beat. Returns the action time. Use it to give a read its time without
 * re-timing every key after it: holdAt(t, [[5.3, .4]]) holds the pose at 5.3 for 0.4 s.
 */
export function holdAt(t, holds) {
  let shift = 0;
  for (const [at, len] of [...holds].sort((a, b) => a[0] - b[0])) {
    if (t - shift <= at) break;
    if (t - shift < at + len) return at;
    shift += len;
  }
  return t - shift;
}

/** A film: shots plus standalone loops (model sheets, tests). draw(t) picks the shot. */
export function createFilm({ duration, shots = [], loops = {} } = {}) {
  const list = [...shots].sort((a, b) => a[0] - b[0]);
  const film = {
    duration,
    shots: list,
    loops,
    loop: null,
    at: (t) => shotAt(list, t, duration),
    draw(t) {
      if (film.loop && loops[film.loop]) return loops[film.loop](t);
      const s = shotAt(list, t, duration);
      if (s) list[s.index][1](t, s.lt, s.dur);
    },
    length: () => (film.loop && loops[film.loop] ? loops[film.loop].len ?? 4 : duration),
  };
  return film;
}

/**
 * A brush wipe: fat paint strokes sweep across to cover the frame (p 0 → .5), then drag off
 * (.5 → 1). Cut under full cover. Call it last in both shots, in screen space:
 *   end of shot A:   if (lt > dur - .3) brushWipe((lt - (dur - .3)) / .6);
 *   start of shot B: if (lt < .3) brushWipe(.5 + lt / .6);
 */
export function brushWipe(p, cols = [PAL.clayDk, PAL.clay], { angle = -0.1, dir = 1 } = {}) {
  if (p <= 0 || p >= 1) return;
  const w = W(), h = H();
  const [c1, c2] = cols, n = 5, bh = (h + 420) / n + 40;
  push();
  translate(w / 2, h / 2); rotate(angle); if (dir < 0) scale(-1, 1); translate(-w / 2, -h / 2);
  for (let i = 0; i < n; i++) {
    const y0 = -230 + (i * (h + 420)) / n, d = [0, 0.14, 0.06, 0.18, 0.1][i];
    const q = p < 0.5 ? easeOut(clamp((p * 2 - d) / (1 - d))) : ease(clamp(((p - 0.5) * 2 - d) / (1 - d)));
    const x0 = p < 0.5 ? -300 : lerp(-300, w + 400, q), x1 = p < 0.5 ? lerp(-300, w + 400, q) : w + 400;
    if (x1 - x0 < 30) continue;
    const pts = [], rag = (k) => 40 + 50 * hash(i * 31 + k) + jit(12);
    for (let k = 0; k <= 8; k++) pts.push([lerp(x0, x1, k / 8), y0 + Math.sin(k * 0.9 + i) * 14 + jit(5)]);
    for (let k = 1; k < 9; k++) pts.push([x1 + rag(k) - 40, y0 + (bh * k) / 9]);
    for (let k = 8; k >= 0; k--) pts.push([lerp(x0, x1, k / 8), y0 + bh + Math.sin(k * 0.8 + i * 2) * 14 + jit(5)]);
    if (p >= 0.5) for (let k = 8; k > 0; k--) pts.push([x0 - rag(k + 20) + 40, y0 + (bh * k) / 9]);
    paint(pts, {
      wash: i % 2 ? c1 : c2, washOp: 255, fill: i % 2 ? c2 : c1, fillOp: 70, bleed: 0.05, tex: 0.8, border: 0.6, ink: null,
      hatch: { d: 44, a: 0, o: { rand: 0.6, gradient: 0.5 }, b: 'charcoal', c: i % 2 ? c2 : PAL.cream, w: 0.8 },
    });
  }
  pop();
}

/** Fade from (or to) a flat paper or ink colour: k 1 = covered, 0 = clear. Screen space. */
export function fadeFrom(k, col = PAL.paper) {
  if (k <= 0.01) return;
  paint(rectPts(-60, -60, W() + 120, H() + 120), { wash: col, washOp: 255 * clamp(k), ink: null });
}

/** The wipe colours for a mood, so both sides of a cut agree. */
export const WIPES = {
  clay: [PAL.clayDk, PAL.clay],
  night: [PAL.indigo, PAL.violet],
  dawn: [mixCol(PAL.ochre, PAL.rose, 0.4), PAL.ochre],
  meadow: [PAL.sap, mixCol(PAL.sap, PAL.teal, 0.5)],
};
