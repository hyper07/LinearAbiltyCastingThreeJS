/**
 * Toon sea — the pure maths (no three.js, no DOM), so node tests and the
 * browser run the very same numbers.
 *
 *  - The swell: a sum of directional, crest-sharpened sines. The GPU heightmap
 *    pass (ocean.js) evaluates exactly this function from the uniforms that
 *    waveUniformData() packs, so a boat that asks heightAt() on the CPU rides
 *    the same surface the player sees.
 *  - The sailing polar: how fast a boat goes at each angle to the true wind
 *    (a no-go zone into the wind, fastest on a beam reach).
 *  - Small angle helpers (compass convention: 0 = north = -Z, π/2 = east = +X).
 *
 * Technique after Robin Payot's Three.js ocean (MIT): its heightmap shader sums
 * sines per axis; ours sums directional waves around the wind with a crest
 * sharpening term and an exact analytic gradient.
 */

export const TAU = Math.PI * 2;

/** Wrap an angle to (-π, π]. */
export function wrapAngle(a) {
  a = ((a + Math.PI) % TAU + TAU) % TAU - Math.PI;
  return a === -Math.PI ? Math.PI : a;
}

/** Signed shortest difference b - a. */
export const angleDiff = (a, b) => wrapAngle(b - a);

/** Compass heading (0 = north/-Z, clockwise) → unit forward vector in x/z. */
export function headingVector(h) {
  return { x: Math.sin(h), z: -Math.cos(h) };
}

/** Unit vector in x/z → compass heading. */
export function vectorHeading(x, z) {
  return Math.atan2(x, -z);
}

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Frame-rate independent exponential approach. */
export const damp = (a, b, rate, dt) => b + (a - b) * Math.exp(-rate * dt);

// ---------------------------------------------------------------- the swell

/**
 * The wave set, relative to the wind: angle offset (rad), wavelength (m),
 * amplitude share, crest sharpness (1 = plain sine) and a phase seed. The
 * longest swell runs with the wind; shorter seas fan out either side.
 */
export const WAVE_SET = [
  { angle: 0.0, length: 46, share: 0.36, sharp: 1.6, phase: 0.0 },
  { angle: 0.55, length: 31, share: 0.22, sharp: 1.9, phase: 1.7 },
  { angle: -0.48, length: 23, share: 0.17, sharp: 2.0, phase: 4.1 },
  { angle: 1.05, length: 15, share: 0.1, sharp: 1.4, phase: 2.6 },
  { angle: -1.2, length: 11.5, share: 0.08, sharp: 1.3, phase: 5.3 },
  { angle: 0.22, length: 8.2, share: 0.07, sharp: 1.2, phase: 0.9 }
];
export const WAVE_COUNT = WAVE_SET.length;

const meanCache = new Map();
/** Mean of ((1 + sin θ) / 2)^k over a period, so each wave averages to zero height. */
export function sharpMean(k) {
  const key = Math.round(k * 1000);
  if (meanCache.has(key)) return meanCache.get(key);
  const n = 720;
  let s = 0;
  for (let i = 0; i < n; i++) s += Math.pow(0.5 + 0.5 * Math.sin(((i + 0.5) / n) * TAU), k);
  const m = s / n;
  meanCache.set(key, m);
  return m;
}

/**
 * Build the concrete waves for a sea state.
 * @param {object} s
 * @param {number} s.windAngle  direction the waves travel (rad, compass)
 * @param {number} s.amplitude  overall wave height scale (m, ~ half the crest-to-trough of the main swell)
 * @param {number} [s.speed=1]  time scale
 * @param {number} [s.choppiness=1] multiplies sharpness
 */
export function buildWaves({ windAngle = 0, amplitude = 0.6, speed = 1, choppiness = 1 } = {}) {
  return WAVE_SET.map((w) => {
    const a = windAngle + w.angle;
    const d = headingVector(a);
    const k = TAU / w.length;
    const omega = Math.sqrt(9.81 * k) * speed; // deep-water dispersion
    const sharp = 1 + (w.sharp - 1) * choppiness;
    return { dx: d.x, dz: d.z, k, amp: amplitude * w.share * 2, omega, phase: w.phase, sharp, mean: sharpMean(sharp) };
  });
}

/** Height of the swell at (x, z), time t. */
export function waveHeight(waves, x, z, t) {
  let h = 0;
  for (let i = 0; i < waves.length; i++) {
    const w = waves[i];
    const th = w.k * (w.dx * x + w.dz * z) - w.omega * t + w.phase;
    const s = Math.max(0.5 + 0.5 * Math.sin(th), 1e-4);
    h += w.amp * (Math.pow(s, w.sharp) - w.mean);
  }
  return h;
}

/** Height and analytic gradient at (x, z): { h, dx, dz }. */
export function waveSample(waves, x, z, t) {
  let h = 0;
  let gx = 0;
  let gz = 0;
  for (let i = 0; i < waves.length; i++) {
    const w = waves[i];
    const th = w.k * (w.dx * x + w.dz * z) - w.omega * t + w.phase;
    const sn = Math.sin(th);
    const s = Math.max(0.5 + 0.5 * sn, 1e-4);
    const p = Math.pow(s, w.sharp);
    h += w.amp * (p - w.mean);
    // d/dθ (s^k) = k s^(k-1) · 0.5 cos θ
    const g = w.amp * w.sharp * (p / s) * 0.5 * Math.cos(th) * w.k;
    gx += g * w.dx;
    gz += g * w.dz;
  }
  return { h, dx: gx, dz: gz };
}

/** Unit surface normal at (x, z). */
export function waveNormal(waves, x, z, t) {
  const { dx, dz } = waveSample(waves, x, z, t);
  const l = Math.hypot(dx, 1, dz);
  return { x: -dx / l, y: 1 / l, z: -dz / l };
}

/** The largest crest height the set can reach (for normalising crest foam). */
export function waveMaxHeight(waves) {
  return waves.reduce((m, w) => m + w.amp * (1 - w.mean), 0);
}

/**
 * Pack waves for the GPU: two vec4 per wave —
 * A = (dx, dz, k, amp), B = (omega, phase, sharp, mean).
 */
export function waveUniformData(waves, outA = [], outB = []) {
  for (let i = 0; i < waves.length; i++) {
    const w = waves[i];
    outA[i] = [w.dx, w.dz, w.k, w.amp];
    outB[i] = [w.omega, w.phase, w.sharp, w.mean];
  }
  return { a: outA, b: outB };
}

// ---------------------------------------------------------------- the polar

/** Boat speed share by true wind angle (deg): no-go into the wind, best on a beam reach. */
export const POLAR = [
  [0, 0],
  [34, 0],
  [42, 0.42],
  [55, 0.72],
  [75, 0.93],
  [95, 1.0],
  [115, 0.96],
  [140, 0.84],
  [165, 0.74],
  [180, 0.7]
];
export const NO_GO_DEG = 40;

/** Speed share (0..1) at a true wind angle in degrees (0 = head to wind). */
export function polarSpeed(twaDeg) {
  const a = clamp(Math.abs(twaDeg), 0, 180);
  for (let i = 1; i < POLAR.length; i++) {
    const [a1, v1] = POLAR[i];
    if (a <= a1) {
      const [a0, v0] = POLAR[i - 1];
      const t = (a - a0) / (a1 - a0);
      return v0 + (v1 - v0) * t * t * (3 - 2 * t);
    }
  }
  return POLAR[POLAR.length - 1][1];
}

/** True wind angle in radians (0..π) between a heading and where the wind comes FROM. */
export function trueWindAngle(heading, windFrom) {
  return Math.abs(angleDiff(heading, windFrom));
}

/** Which side the wind is on: +1 starboard (from the right), -1 port. */
export function windSide(heading, windFrom) {
  return angleDiff(heading, windFrom) >= 0 ? 1 : -1;
}

/**
 * The boom angle (rad off the centreline) a well-trimmed sail sits at: close
 * in when beating, eased right out on a run.
 */
export function boomAngle(twa) {
  const deg = (twa * 180) / Math.PI;
  return (clamp((deg - 30) / 150, 0, 1) * 78 + 6) * (Math.PI / 180);
}

/**
 * One step of a small catboat: speed follows the polar toward a target and
 * the boat turns faster with way on. Pure and deterministic.
 *
 * @param {object} b      { heading, speed }   (rad, m/s) — returns a new object
 * @param {object} input  { steer: -1..1, trim: bool, sail: 0..1 (1 = full, 0 = luffed), boost: 0..1 }
 * @param {object} wind   { from: rad, strength: 0..1.5 }
 * @param {number} dt
 * @param {object} [cfg]
 */
export const BOAT_DEFAULTS = { maxSpeed: 9.5, trimBonus: 0.28, boostBonus: 0.45, accel: 0.55, drag: 0.35, turnRate: 1.15, minTurn: 0.38, drift: 0.7 };
export function stepBoat(b, input, wind, dt, cfg = BOAT_DEFAULTS) {
  const c = { ...BOAT_DEFAULTS, ...cfg };
  const twa = trueWindAngle(b.heading, wind.from);
  const share = polarSpeed((twa * 180) / Math.PI);
  const sail = clamp(input.sail ?? 1, 0, 1);
  const trim = input.trim && share > 0.05 ? c.trimBonus : 0;
  const boost = (input.boost ?? 0) * c.boostBonus;
  const target = Math.max(c.maxSpeed * (0.55 + 0.45 * clamp(wind.strength, 0, 1.6)) * share * sail * (1 + trim + boost), sail > 0.2 ? c.drift : 0);
  const rate = target > b.speed ? c.accel : c.drag + (1 - sail) * 0.9;
  const speed = damp(b.speed, target, rate, dt);
  const steerAuth = c.minTurn + (1 - c.minTurn) * clamp(speed / (c.maxSpeed * 0.6), 0, 1);
  const turn = clamp(input.steer ?? 0, -1, 1) * c.turnRate * steerAuth;
  return { heading: wrapAngle(b.heading + turn * dt), speed, twa, share, turn, target };
}
