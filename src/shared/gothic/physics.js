// The Foucault pendulum's physics, pure maths: no three.js, safe in node and
// workers. Moved verbatim out of src/shared/pendulum/pendulum.js (mrdoob's
// codevember-2026/18 "Pendulum", MIT — src/shared/pendulum/LICENSE), which
// imports it back, so Pendulum Lab runs on exactly this code.

export const GRAVITY = 9.81;
// Paris, where Foucault first showed the Earth turning (Panthéon, 1851).
export const LATITUDE = 48.85 * Math.PI / 180;
export const SIDEREAL_DAY = 86164.1;

// Complete elliptic integral of the first kind K(k), by the arithmetic-
// geometric mean.
export function ellipticK(k) {
  let a = 1, b = Math.sqrt(1 - k * k);
  for (let i = 0; i < 12 && Math.abs(a - b) > 1e-15; i++) [a, b] = [(a + b) / 2, Math.sqrt(a * b)];
  return Math.PI / (2 * a);
}

// Jacobi elliptic sn(u, k) by descending Landen / AGM (Abramowitz & Stegun
// 16.4).
export function jacobiSn(u, k) {
  if (k < 1e-9) return Math.sin(u);
  const a = [1], c = [k];
  let b = Math.sqrt(1 - k * k), n = 0;
  while (Math.abs(c[n]) > 1e-14 && n < 12) {
    a.push((a[n] + b) / 2); c.push((a[n] - b) / 2); b = Math.sqrt(a[n] * b); n++;
  }
  let phi = 2 ** n * a[n] * u;
  for (let i = n; i > 0; i--) phi = (phi + Math.asin(c[i] / a[i] * Math.sin(phi))) / 2;
  return Math.sin(phi);
}

// The bob can swing far (about 35° for an 18 m half-swing on a 31 m wire), so
// the swing is the exact solution of the pendulum equation θ'' = −(g/L)
// sin θ rather than the small-angle cosine: with k = sin(θ₀/2),
//   sin(θ/2) = k sn(K(k) − ω₀t, k),  period T = 4K(k)/ω₀,  ω₀ = √(g/L),
// starting at the far end of the swing. The swing plane can also turn as a
// Foucault pendulum's does, clockwise seen from above at 2π sin φ per
// sidereal day; `earth` speeds that up (2000 by default: a full turn in
// about a minute). `latitude` (radians) defaults to Paris's.
export function pendulumState(t, { length, amplitude, earth = 0, azimuth = Math.PI / 2, latitude = LATITUDE, gravity = GRAVITY }) {
  const theta0 = Math.asin(Math.min(.98, amplitude / length));
  const k = Math.sin(theta0 / 2), omega = Math.sqrt(gravity / length), K = ellipticK(k);
  const theta = 2 * Math.asin(Math.max(-1, Math.min(1, k * jacobiSn(K - omega * t, k))));
  const precession = -2 * Math.PI * Math.sin(latitude) / SIDEREAL_DAY * earth;
  return { theta, theta0, plane: azimuth + precession * t, period: 4 * K / omega };
}

// The swing plane's angle at time t (radians from x), turning clockwise seen
// from above (the northern hemisphere).
export function precessionAngle(t, { earth = 0, azimuth = Math.PI / 2, latitude = LATITUDE } = {}) {
  return azimuth - 2 * Math.PI * Math.sin(latitude) / SIDEREAL_DAY * earth * t;
}

// The small-angle period 2π√(L/g), for comparison: the exact one is longer.
export const smallAnglePeriod = (length, gravity = GRAVITY) => 2 * Math.PI * Math.sqrt(length / gravity);

// A tour `period` seconds round and the pendulums as one loop: the camera
// comes round to its start, and so must the pendulums, swing and plane. A
// pendulum is where it began after n half-swings with its plane turned
// through m half-turns if n + m is even (each half flips the bob's side). So
// the loop lasts n half-swings, the count nearest the tour's length, the
// earth's spin is nudged until the plane turns through m half-turns in it,
// and the tour plays a little faster or slower to fit. `length` is the wire
// from the anchor to the ball's centre.
export function loopTimingFor(period, { length, amplitude, earth, latitude = LATITUDE }) {
  const half = pendulumState(0, { length, amplitude, latitude }).period / 2;
  const halfTurnRate = 2 * Math.sin(latitude) / SIDEREAL_DAY; // half-turns a second per unit of earth
  let best = null;
  for (let n = Math.max(1, Math.floor(period / half) - 3); n <= Math.ceil(period / half) + 3; n++) {
    const duration = n * half, turns = earth * halfTurnRate * duration;
    for (const m of [Math.floor(turns), Math.ceil(turns)]) {
      if (m < 1 || (n + m) % 2) continue;
      const spin = m / (halfTurnRate * duration);
      const cost = Math.abs(Math.log(period / duration)) + Math.abs(Math.log(spin / earth));
      if (!best || cost < best.cost) best = { halfSwings: n, halfTurns: m, duration, earth: spin, tourSpeed: period / duration, cost };
    }
  }
  return best;
}

// Farthest the bob can swing in a plane at angle `plane` from the x axis
// without reaching the piers (clear half-width) or the end walls.
export function reach(plane, halfWidth, halfLength) {
  const c = Math.abs(Math.cos(plane)), s = Math.abs(Math.sin(plane));
  return Math.min(c > 1e-6 ? halfWidth / c : Infinity, s > 1e-6 ? halfLength / s : Infinity);
}

// The ball's centre for a swing angle and plane, as [x, y, z].
export function bobPoint(anchor, length, theta, plane, target = [0, 0, 0]) {
  const s = Math.sin(theta) * length;
  target[0] = anchor[0] + Math.cos(plane) * s; target[1] = anchor[1] - Math.cos(theta) * length; target[2] = anchor[2] + Math.sin(plane) * s;
  return target;
}

// The pendulum as Pendulum Lab drives it, at time `time` (seconds): the wire
// `length` from the anchor, the half-swing capped to what fits in `clear`
// ({ halfWidth, halfLength }, the room round the point under the anchor, less
// the ball's radius) in the plane's current direction.
export function foucaultState(time, { anchor, length, radius = 0, amplitude, earth = 0, azimuth = Math.PI / 2, latitude = LATITUDE, clear = null }) {
  const plane = precessionAngle(time, { earth, azimuth, latitude });
  const reachable = clear ? Math.min(amplitude, reach(plane, clear.halfWidth - radius, clear.halfLength - radius)) : amplitude;
  const state = pendulumState(time, { length, amplitude: reachable, earth, azimuth, latitude });
  return { ...state, amplitude: reachable, position: bobPoint(anchor, length, state.theta, state.plane) };
}
