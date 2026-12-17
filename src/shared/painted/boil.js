/**
 * The boil: hand-drawn linework that wobbles a little, redrawn 12 times a second.
 * Pure (no DOM) so it is testable and shared by the stage and the tests.
 *
 * - The stream of randomness is reseeded from the boil frame (floor(t · boil)), so a drawing
 *   holds for two frames at 24 fps and then re-boils, like animation on twos.
 * - boilSeed(key) restarts the stream from (key, boil frame). Call it before each separate
 *   element (a background layer, a prop, a character part): a moving thing that uses more or
 *   less randomness can then never shift the stream for what is drawn after it (the jitter bug).
 * - hash(i) is for things that must NOT boil (star positions, tuft heights): stable forever.
 */

/** FNV-1a over a string: a 32-bit seed. */
export function fnv1a(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** The seed for an element: its key and the boil frame it is drawn in. */
export const seedFor = (key, boilFrame) => fnv1a(`${key}|${boilFrame}`);

/** The boil frame for a time: changes `boil` times a second. */
export const boilFrame = (t, boil = 12) => Math.floor(t * boil + 1e-6);

/** mulberry32: a small fast PRNG, 0..1. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A boil stream: { seed(key), random(), jit(a), gauss() } bound to a boil frame.
 * The stage owns one and moves its frame each render.
 */
export function createBoil(boil = 12) {
  let frame = 0;
  let rnd = mulberry32(seedFor('frame', 0));
  const api = {
    boil,
    get frame() { return frame; },
    setTime(t) { frame = boilFrame(t, boil); rnd = mulberry32(seedFor('frame', frame)); },
    seed(key) { rnd = mulberry32(seedFor(key, frame)); },
    random: () => rnd(),
    /** ± a, from the boil stream. */
    jit: (a) => (rnd() * 2 - 1) * a,
    /** A rough normal (sum of three uniforms), mean 0, sd ≈ 1. */
    gauss: () => (rnd() + rnd() + rnd() - 1.5) * 2,
  };
  return api;
}
