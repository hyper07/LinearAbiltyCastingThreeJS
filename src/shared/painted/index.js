/**
 * The painted-animation kit: hand-painted 2D cartoon frames as pure functions of time.
 * Learnt from John Heibel's ClaudeAnimationBase (MIT; vendor/claude-animation-base/) and
 * rebuilt on Canvas 2D for this platform — no p5, no p5.brush, no WebGL. The rules and the
 * review loop are in knowledge/painted-animation.md (the `painted-animation` skill).
 *
 *   stage     createPaintedStage, paint, inkLine, glow, boilSeed, jit, random, camBegin/camEnd,
 *             toScreen, shapes (rectPts, ellPts, rrPts, starPts, heartPts, through, ribbon),
 *             flash, iris, irisShape, PAL, mixCol, rhythm (bpOf, beatN, pulse, pulse2), shakeXY
 *   timeline  createFilm, shotAt, holdAt, brushWipe, fadeFrom, WIPES
 *   motion    ease family, backOut, kick (alias spring), ring, arcPt, jump, take, anticipate,
 *             squash, sq, lagged, drag, overlap, detwin, onTwos, spinView, turn, actedTimeline
 *   emotes    emote(kind, x, y, s, k, age) — painted ! ? zzz sweat hearts bulb cloud …
 *   character dumpling(x, y, u, o), feel, emotions, move, dancer, stroll, EMO, EYES, MOUTHS, HATS
 */
export * from './stage.js';
export * from './timeline.js';
export * from './emotes.js';
export {
  dumpling, feel, emotions, move, dancer, stroll, tintCols, TINT, EMO, EMOTIONS, EYES, MOUTHS, HATS, MOVES, VIEW_NAMES,
} from './character.js';
export {
  TAU, clamp, lerp, frac, seg, wob, hash, ease, easeIn, easeOut, easeInOut, backOut, elasticOut, kf,
  kick, ring, arcPt, jump, take, anticipate, squash, lagged, drag, overlap, detwin, detwinAll,
  onTwos, KEY_VIEWS, spinView, turn, actedTimeline,
} from '../motion/acting.js';
export { kick as spring } from '../motion/acting.js';
export { boilFrame, seedFor, mulberry32, createBoil } from './boil.js';

/** Squash/stretch with volume (area) kept: sq(.2) → { sx, sy }. Clawd-style sq > 0 squashes. */
export { squash as sq } from '../motion/acting.js';
