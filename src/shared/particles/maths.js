/**
 * Pure maths for the GPU particle emitter (src/shared/particles/emitter.js):
 * the CPU mirror of what the vertex shader computes, plus spawn shapes and the
 * ring-buffer bookkeeping. No three.js — tests and tools use it directly.
 *
 * The approach is ShaderParticleEngine's (squarefeet, MIT): every particle is
 * a handful of per-instance attributes written once at birth, and the vertex
 * shader derives position, size, colour and opacity from age alone — one draw
 * call, no per-frame CPU work per particle. Modernised: age comes from a
 * global time uniform minus a stored birth time (SPE re-uploaded ages every
 * frame), values over life are 4-key uniforms per emitter instead of
 * per-particle attributes, and particles are instanced camera-facing quads
 * instead of gl.POINTS (no point-size cap, works on the WebGPU backend too).
 */

/** Deterministic PRNG (mulberry32) → () => [0, 1). */
export function rng(seed = 1) {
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
 * Piecewise-linear value over normalised life t ∈ [0, 1] through 4 evenly
 * spaced keys (t = 0, 1/3, 2/3, 1) — the shader's getOverLife().
 */
export function overLife(keys, t) {
  const k = Array.isArray(keys) ? keys : [keys, keys, keys, keys];
  const x = Math.max(0, Math.min(1, t)) * 3;
  const i = Math.min(2, Math.floor(x));
  const f = x - i;
  return k[i] + (k[i + 1] - k[i]) * f;
}

/** Widen a scalar, a 2-array (start, end) or a 4-array into 4 keys. */
export function keys4(v) {
  if (!Array.isArray(v)) return [v, v, v, v];
  if (v.length === 4) return v.slice();
  if (v.length === 2) return [v[0], v[0] + (v[1] - v[0]) / 3, v[0] + ((v[1] - v[0]) * 2) / 3, v[1]];
  if (v.length === 3) return [v[0], v[1], v[1], v[2]];
  return [v[0], v[0], v[0], v[0]];
}

/**
 * Position at `age` seconds: p0 + v·g(age) + ½·a·age², where drag k damps the
 * launch velocity exponentially (g = (1 − e^(−k·age)) / k, or age when k = 0).
 * Same expression as the vertex shader.
 */
export function positionAt(p0, v, a, drag, age) {
  const g = drag > 1e-6 ? (1 - Math.exp(-drag * age)) / drag : age;
  const h = 0.5 * age * age;
  return [p0[0] + v[0] * g + a[0] * h, p0[1] + v[1] * g + a[1] * h, p0[2] + v[2] * g + a[2] * h];
}

/** Is a particle born at `birth` with `life` seconds alive at `time`? */
export const aliveAt = (birth, life, time) => time >= birth && time - birth <= life;

/** A random unit vector. */
export function unitVector(rand) {
  const z = rand() * 2 - 1;
  const t = rand() * Math.PI * 2;
  const r = Math.sqrt(1 - z * z);
  return [r * Math.cos(t), z, r * Math.sin(t)];
}

/**
 * Spawn offset and direction for a shape.
 *   { type: 'point' }
 *   { type: 'sphere', radius, surface }       direction = outward
 *   { type: 'box', size: [x, y, z] }           direction = random
 *   { type: 'disc', radius }                   on the XZ plane, direction = outward + up
 *   { type: 'cone', angle (deg), radius }      around +Y, direction inside the cone
 * Returns { offset: [x, y, z], dir: [x, y, z] (unit) }.
 */
export function spawnShape(shape = { type: 'point' }, rand = Math.random) {
  const type = shape.type ?? 'point';
  if (type === 'sphere') {
    const d = unitVector(rand);
    const r = (shape.radius ?? 1) * (shape.surface ? 1 : Math.cbrt(rand()));
    return { offset: d.map((c) => c * r), dir: d };
  }
  if (type === 'box') {
    const s = shape.size ?? [1, 1, 1];
    return { offset: s.map((c) => (rand() - 0.5) * c), dir: unitVector(rand) };
  }
  if (type === 'disc') {
    const t = rand() * Math.PI * 2;
    const r = (shape.radius ?? 1) * Math.sqrt(rand());
    const dir = [Math.cos(t), shape.lift ?? 0.6, Math.sin(t)];
    const l = Math.hypot(...dir);
    return { offset: [Math.cos(t) * r, 0, Math.sin(t) * r], dir: dir.map((c) => c / l) };
  }
  if (type === 'cone') {
    const half = ((shape.angle ?? 25) * Math.PI) / 180;
    const cosA = 1 - rand() * (1 - Math.cos(half));
    const sinA = Math.sqrt(1 - cosA * cosA);
    const t = rand() * Math.PI * 2;
    const dir = [sinA * Math.cos(t), cosA, sinA * Math.sin(t)];
    const r = (shape.radius ?? 0) * Math.sqrt(rand());
    return { offset: [Math.cos(t) * r, 0, Math.sin(t) * r], dir };
  }
  return { offset: [0, 0, 0], dir: unitVector(rand) };
}

/**
 * Ring-buffer allocation: `count` new slots from `cursor` in a pool of
 * `capacity` → { slots: [[start, length], …] (one or two runs), cursor }.
 * The oldest particles are overwritten first, as in a fixed pool.
 */
export function allocate(cursor, count, capacity) {
  const n = Math.min(count, capacity);
  if (n <= 0) return { slots: [], cursor };
  const first = Math.min(n, capacity - cursor);
  const slots = [[cursor, first]];
  if (n > first) slots.push([0, n - first]);
  return { slots, cursor: (cursor + n) % capacity };
}

/** Continuous emission: how many to spawn this frame for `rate`/s, keeping the fraction. */
export function emitCount(rate, dt, carry = 0) {
  const want = rate * dt + carry;
  const n = Math.floor(want);
  return { count: n, carry: want - n };
}

/** Sprite-sheet frame for normalised life t: frame index and its uv offset/scale (cols × rows, top-left first). */
export function spriteFrame(t, cols, rows, frames = cols * rows, loops = 1) {
  const f = Math.floor(((Math.max(0, Math.min(0.9999, t)) * loops) % 1) * frames);
  const col = f % cols;
  const row = Math.floor(f / cols);
  return { frame: f, offset: [col / cols, 1 - (row + 1) / rows], scale: [1 / cols, 1 / rows] };
}
