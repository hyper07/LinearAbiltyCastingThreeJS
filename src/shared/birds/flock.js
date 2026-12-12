// Flocking (Reynolds boids) with species spacing: pure, node-importable.
// createFlockSim({ count, spacing, … }) → { pos, vel (Float32Array xyz), step(dt), … }
// The three.js side (createFlock in flight.js) puts a bird on each boid.
//
// Rules, each a steering acceleration (m/s²), summed then capped:
//   separation  away from any neighbour closer than `spacing` (∝ 1/d)
//   alignment   toward the mean heading of neighbours within `view`
//   cohesion    toward their centre
//   bounds      back inside a sphere/box round `centre`; floor and ceiling
//   wander      a slow private drift, so the flock never locks into a ring
// Speeds are clamped to [minSpeed, maxSpeed] — a bird can't hang in the air.
import { mulberry32, clamp } from './math.js';

export const FLOCK_DEFAULTS = {
  count: 30,
  spacing: 1.2, // m, the gap a bird keeps (species: sparrow ≈ .6, swallow ≈ 2.5, macaw ≈ 2)
  view: 4.5, // neighbour radius, m (≈ 3–4 × spacing)
  separation: 6,
  alignment: 1.6,
  cohesion: 0.9,
  bounds: 2.2,
  wander: 0.8,
  maxAccel: 14,
  minSpeed: 5,
  maxSpeed: 11,
  centre: [0, 8, 0],
  radius: [22, 5, 22], // box half extents (or a number for a sphere)
  floor: 2,
  ceiling: 30,
  seed: 3,
};

export function createFlockSim(options = {}) {
  const o = { ...FLOCK_DEFAULTS, ...options };
  if (options.spacing && !options.view) o.view = Math.max(4.5, options.spacing * 4);
  const n = o.count;
  const rng = mulberry32(o.seed);
  const pos = new Float32Array(n * 3);
  const vel = new Float32Array(n * 3);
  const acc = new Float32Array(n * 3);
  const wanderA = new Float32Array(n);
  const rad = Array.isArray(o.radius) ? o.radius : [o.radius, o.radius, o.radius];
  for (let i = 0; i < n; i++) {
    pos[i * 3] = o.centre[0] + (rng() * 2 - 1) * rad[0] * 0.5;
    pos[i * 3 + 1] = clamp(o.centre[1] + (rng() * 2 - 1) * rad[1] * 0.5, o.floor + 0.5, o.ceiling - 0.5);
    pos[i * 3 + 2] = o.centre[2] + (rng() * 2 - 1) * rad[2] * 0.5;
    const a = rng() * Math.PI * 2;
    const sp = (o.minSpeed + o.maxSpeed) / 2;
    vel[i * 3] = Math.cos(a) * sp;
    vel[i * 3 + 1] = 0;
    vel[i * 3 + 2] = Math.sin(a) * sp;
    wanderA[i] = rng() * Math.PI * 2;
  }

  /** Steering accelerations for every boid (no integration): exposed for tests. */
  function forces(out = acc) {
    const sp2 = o.spacing * o.spacing;
    const v2 = o.view * o.view;
    for (let i = 0; i < n; i++) {
      const ix = i * 3;
      let sx = 0, sy = 0, sz = 0, ax = 0, ay = 0, az = 0, cx = 0, cy = 0, cz = 0, m = 0;
      for (let j = 0; j < n; j++) {
        if (j === i) continue;
        const jx = j * 3;
        const dx = pos[jx] - pos[ix], dy = pos[jx + 1] - pos[ix + 1], dz = pos[jx + 2] - pos[ix + 2];
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > v2) continue;
        m++;
        ax += vel[jx]; ay += vel[jx + 1]; az += vel[jx + 2];
        cx += pos[jx]; cy += pos[jx + 1]; cz += pos[jx + 2];
        if (d2 < sp2 && d2 > 1e-8) {
          const d = Math.sqrt(d2);
          const k = (o.spacing - d) / (o.spacing * d); // grows as they close
          sx -= dx * k; sy -= dy * k; sz -= dz * k;
        }
      }
      let fx = sx * o.separation, fy = sy * o.separation, fz = sz * o.separation;
      if (m > 0) {
        fx += (ax / m - vel[ix]) * o.alignment * 0.5;
        fy += (ay / m - vel[ix + 1]) * o.alignment * 0.5;
        fz += (az / m - vel[ix + 2]) * o.alignment * 0.5;
        fx += (cx / m - pos[ix]) * o.cohesion * 0.4;
        fy += (cy / m - pos[ix + 1]) * o.cohesion * 0.4;
        fz += (cz / m - pos[ix + 2]) * o.cohesion * 0.4;
      }
      // bounds: a soft wall that grows past the edge of the box
      for (let k = 0; k < 3; k++) {
        const off = (pos[ix + k] - o.centre[k]) / rad[k];
        if (Math.abs(off) > 0.8) {
          const push = -(off - Math.sign(off) * 0.8) * o.bounds * 4;
          if (k === 0) fx += push; else if (k === 1) fy += push; else fz += push;
        }
      }
      if (pos[ix + 1] < o.floor + 1.5) fy += (o.floor + 1.5 - pos[ix + 1]) * o.bounds * 3;
      if (pos[ix + 1] > o.ceiling - 1.5) fy -= (pos[ix + 1] - o.ceiling + 1.5) * o.bounds * 3;
      // wander: steer a little left or right of the current heading
      const h = Math.atan2(vel[ix + 2], vel[ix]) + Math.sin(wanderA[i]) * 0.6;
      fx += Math.cos(h) * o.wander;
      fz += Math.sin(h) * o.wander;
      const f = Math.hypot(fx, fy, fz);
      const cap = f > o.maxAccel ? o.maxAccel / f : 1;
      out[ix] = fx * cap; out[ix + 1] = fy * cap; out[ix + 2] = fz * cap;
    }
    return out;
  }

  const sim = {
    options: o,
    count: n,
    pos,
    vel,
    acc,
    forces,
    step(dt) {
      const h = Math.min(dt, 1 / 20);
      forces(acc);
      for (let i = 0; i < n; i++) {
        const ix = i * 3;
        wanderA[i] += (rng() - 0.5) * 2 * h;
        vel[ix] += acc[ix] * h; vel[ix + 1] += acc[ix + 1] * h; vel[ix + 2] += acc[ix + 2] * h;
        // flight is mostly level: vertical speed is held to a fraction of the horizontal
        const hs = Math.hypot(vel[ix], vel[ix + 2]);
        vel[ix + 1] = clamp(vel[ix + 1], -hs * 0.5, hs * 0.45);
        const s = Math.hypot(vel[ix], vel[ix + 1], vel[ix + 2]);
        const c = s < o.minSpeed ? o.minSpeed / Math.max(s, 1e-6) : s > o.maxSpeed ? o.maxSpeed / s : 1;
        vel[ix] *= c; vel[ix + 1] *= c; vel[ix + 2] *= c;
        pos[ix] += vel[ix] * h; pos[ix + 1] += vel[ix + 1] * h; pos[ix + 2] += vel[ix + 2] * h;
      }
      return sim;
    },
    /** nearest-neighbour distance for boid i (m) */
    nearest(i) {
      let best = Infinity;
      for (let j = 0; j < n; j++) {
        if (j === i) continue;
        const d = Math.hypot(pos[j * 3] - pos[i * 3], pos[j * 3 + 1] - pos[i * 3 + 1], pos[j * 3 + 2] - pos[i * 3 + 2]);
        if (d < best) best = d;
      }
      return best;
    },
    /** polarisation: |mean heading| 0 (milling) … 1 (all aligned) */
    polarisation() {
      let x = 0, y = 0, z = 0;
      for (let i = 0; i < n; i++) {
        const s = Math.hypot(vel[i * 3], vel[i * 3 + 1], vel[i * 3 + 2]) || 1;
        x += vel[i * 3] / s; y += vel[i * 3 + 1] / s; z += vel[i * 3 + 2] / s;
      }
      return Math.hypot(x, y, z) / n;
    },
  };
  return sim;
}
