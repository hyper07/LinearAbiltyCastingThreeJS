// Small maths shared by the bird kit and Feather Lab (src/shared/feather/bird/util.ts
// re-exports these: one source). Pure, node-importable. After ttillberg's
// codevember-2026/12 "Feather" (MIT, src/shared/feather/LICENSE).

/** Seeded random in [0, 1). */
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

export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const saturate = (x) => clamp(x, 0, 1);
export const lerp = (a, b, t) => a + (b - a) * t;
export const DEG = Math.PI / 180;

export function smoothstep(a, b, x) {
  const t = saturate((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

/** Uniform Catmull-Rom through scalar keys, t in [0, n-1]. Ends are clamped. */
export function catmull(keys, t) {
  const n = keys.length;
  const tt = clamp(t, 0, n - 1);
  const i = Math.min(Math.floor(tt), n - 2);
  const f = tt - i;
  const p0 = keys[Math.max(i - 1, 0)];
  const p1 = keys[i];
  const p2 = keys[i + 1];
  const p3 = keys[Math.min(i + 2, n - 1)];
  return 0.5 * (2 * p1 + (-p0 + p2) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (-p0 + 3 * p1 - 3 * p2 + p3) * f * f * f);
}

/** Frame-rate independent exponential approach. */
export function damp(current, target, lambda, dt) {
  return lerp(current, target, 1 - Math.exp(-lambda * dt));
}

/** damp for an angle, radians: turns the short way round */
export function dampAngle(current, target, lambda, dt) {
  return current + Math.atan2(Math.sin(target - current), Math.cos(target - current)) * (1 - Math.exp(-lambda * dt));
}

function hash1(i, seed) {
  let h = (i * 374761393 + seed * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth 1D value noise in [-1, 1]. */
export function noise1(x, seed = 0) {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return lerp(hash1(i, seed), hash1(i + 1, seed), u) * 2 - 1;
}

/** Random in [a, b]. */
export const rand = (rng, a, b) => a + (b - a) * rng();

/** Skewed hold-time sampler: mostly short, sometimes long. */
export function randSkew(rng, min, max, power = 2) {
  return min + (max - min) * Math.pow(rng(), power);
}

/** Critically-damped-ish spring with adjustable damping ratio (freq in Hz). */
export class Spring {
  constructor(freq = 6, zeta = 0.5) {
    this.freq = freq;
    this.zeta = zeta;
    this.x = 0;
    this.v = 0;
  }
  step(target, dt) {
    const w = this.freq * Math.PI * 2;
    // semi-implicit, sub-stepped for stability at 20 fps
    const n = Math.max(1, Math.ceil(dt * this.freq * 8));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      this.v += (-w * w * (this.x - target) - 2 * this.zeta * w * this.v) * h;
      this.x += this.v * h;
    }
    return this.x;
  }
  kick(impulse) {
    this.v += impulse;
  }
}

/** Wrap an angle to (-π, π]. */
export const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * Monotone cubic (Fritsch–Carlson / PCHIP) through keys at uneven xs: smooth, passes every
 * key, never overshoots between two (a keyed outline never bulges past its keys). Ends are
 * clamped. Returns f(x).
 */
export function pchip(xs, ys) {
  const n = xs.length;
  if (n === 1) return () => ys[0];
  const h = [], d = [];
  for (let i = 0; i < n - 1; i++) {
    h.push(xs[i + 1] - xs[i]);
    d.push((ys[i + 1] - ys[i]) / h[i]);
  }
  const m = new Array(n);
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (d[i - 1] * d[i] <= 0) m[i] = 0;
    else {
      const w1 = 2 * h[i] + h[i - 1], w2 = h[i] + 2 * h[i - 1];
      m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
    }
  }
  // the ends: a flat start/finish where the first/last step turns (no overshoot)
  if (n > 2) {
    if (d[0] * d[1] <= 0) m[0] = 0;
    if (d[n - 2] * d[n - 3] <= 0) m[n - 1] = 0;
  }
  return (x) => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0;
    while (i < n - 2 && x > xs[i + 1]) i++;
    const t = (x - xs[i]) / h[i], t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h[i] * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h[i] * m[i + 1];
  };
}
