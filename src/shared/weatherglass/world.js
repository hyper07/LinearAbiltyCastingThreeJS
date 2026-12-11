// The map: one slab of land 62 × 44 in the box. A range of stepped mountains
// along the back with a plateau that pours a two-step waterfall into a plunge
// pool; the river winds from the pool across the meadow, under a footbridge,
// into a lake at the front right with a little wooded island; a cabin with a
// pond on the front-left meadow; the bears' cave in the eastern mountain.
// `heightAt` is the one source of truth: the terrain mesh, the trees, the
// animals and the weather all ask it.

import { fbm2, ridged2, noise2, smoothstep } from './noise.js';

export const MAP = { W: 62, D: 44, X0: -31, X1: 31, Z0: -22, Z1: 22, BOTTOM: -7.5 };

export const LAKE = { x: 17.5, z: 16.4, rx: 10.8, rz: 8.4, y: 1.25 };
export const ISLE = { x: 21.8, z: 14.0, r: 2.0 };
export const POND = { x: -23, z: 14.5, r: 2.4, y: 1.7 };
export const CABIN = { x: -16.5, z: 6.5, rot: 0.35 };
export const CAVE = { x: 16.5, z: -11.2, face: -0.35 };
export const FALLS = { x: -3.2, zTop: -13.4, zFoot: -10.3, yTop: 10.6, yMid: 5.0, yFoot: 2.75 };
// the two drops as arcs off their lips (y0, z0 → y1, z1); z goes as √t, so each
// sheet leaves its lip moving forward and then falls nearly straight
export const FALL_ARCS = [
  { y0: 10.75, z0: -13.55, y1: 5.0, z1: -12.2, w: 1.15, dx: 0 },
  { y0: 5.0, z0: -11.5, y1: 2.55, z1: -10.2, w: 1.45, dx: 0.1 },
];
/** Height of the falling water at z (on the falls' line), or null off the falls. */
function fallWaterY(z) {
  for (const a of FALL_ARCS) {
    if (z >= a.z0 && z <= a.z1) { const t = ((z - a.z0) / (a.z1 - a.z0)) ** 2; return a.y0 + (a.y1 - a.y0) * t; }
  }
  return null;
}
export const POOL = { x: -3.0, z: -8.6, r: 2.4, y: 2.55 };

// Catmull-Rom through the control points, so rivers and paths curve.
function smoothLine(pts, per = 8) {
  const out = [];
  const P = (i) => pts[Math.max(0, Math.min(pts.length - 1, i))];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    for (let k = 0; k < per; k++) {
      const t = k / per, t2 = t * t, t3 = t2 * t;
      out.push(p1.map((_, c) => 0.5 * ((2 * p1[c]) + (-p0[c] + p2[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t3)));
    }
  }
  out.push(pts[pts.length - 1].slice());
  return out;
}

// the river, plunge pool to lake mouth, with its water height at each point
export const RIVER = smoothLine([
  [-3.0, -8.6, 2.55], [-2.2, -6.0, 2.42], [-0.4, -3.4, 2.25], [1.2, -1.2, 2.05], [0.6, 1.4, 1.9],
  [2.2, 3.6, 1.72], [5.0, 4.8, 1.55], [8.0, 7.4, 1.4], [9.4, 10.6, 1.28],
]);
// the stream on the plateau, spring to the lip of the falls
export const STREAM = smoothLine([[-5.4, -19.5, 11.0], [-4.6, -17.2, 10.85], [-3.6, -15.2, 10.7], [-3.2, -13.6, 10.6]]);
export const BRIDGE = { x: 0.9, z: 0.4, rot: -0.15 };
// the footpath: cabin door → bridge → lake shore
export const PATH = smoothLine([[-15.1, 9.3], [-14.2, 11.0], [-11.2, 9.0], [-6.8, 4.2], [-3.4, 2.0], [-0.6, 0.6], [2.6, -0.2], [6.0, 0.6], [9.0, 2.2]]);

function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz)));
  const qx = ax + dx * t, qz = az + dz * t;
  return { d: Math.hypot(px - qx, pz - qz), t };
}

/** Distance to a polyline and the interpolated third value (the water height). */
export function polyDist(line, x, z) {
  let best = 1e9, val = line[0][2] ?? 0, along = 0, total = 0, bestAlong = 0;
  for (let i = 0; i < line.length - 1; i++) {
    const [ax, az, ay = 0] = line[i], [bx, bz, by = 0] = line[i + 1];
    const seg = Math.hypot(bx - ax, bz - az);
    const r = segDist(x, z, ax, az, bx, bz);
    if (r.d < best) { best = r.d; val = ay + (by - ay) * r.t; bestAlong = total + seg * r.t; }
    total += seg;
  }
  along = bestAlong;
  return { d: best, y: val, along, total };
}

const lakeR = (x, z) => Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz)
  + (noise2(x * 0.35, z * 0.35) - 0.5) * 0.18;

/** The mountains alone (before water is carved): 0 on the meadow. */
function mountains(x, z) {
  // the range rises behind z ≈ -6, with peaks along the back wall
  const back = smoothstep(-5.5, -13.5, z + (noise2(x * 0.18, 3.1) - 0.5) * 3.2);
  if (back <= 0) return 0;
  const r = ridged2(x * 0.075 + 4.1, z * 0.075 - 2.3, 5);
  // saddles and shoulders along the range, so it is peaks, not a wall
  const along = 0.45 + 0.85 * fbm2(x * 0.07 + 3.3, 7.7, 3);
  let h = back * (1.4 + r * 5.5) * along;
  // the peaks: steep cones broken up by ridged noise, so the summits are jagged
  const jag = ridged2(x * 0.22 + 7, z * 0.22 - 3, 4);
  const peak = (px, pz, ph, pr) => {
    const d = Math.hypot(x - px, (z - pz) * 1.1) / pr;
    if (d >= 1) return 0;
    const c = (1 - d) ** 1.15;
    return ph * c * (0.72 + jag * 0.5) + c * c * jag * 2.2;
  };
  h += peak(-17, -17.5, 15.5, 9.5) + peak(-8.5, -19.5, 9.5, 6.5) + peak(2.5, -19.8, 11, 7) + peak(12, -17.5, 16.5, 9.5) + peak(24.5, -15.5, 10.5, 8);
  // the waterfall plateau: a flat shelf behind the cliff, the cliff itself
  const shelfX = smoothstep(7.5, 4.5, Math.abs(x - FALLS.x));
  const shelfZ = smoothstep(-21.0, -19.6, z) * smoothstep(-11.6, -13.2, z);
  const shelf = shelfX * shelfZ;
  h = h * (1 - shelf) + FALLS.yTop * shelf;
  // a rock headwall behind the spring, so the plateau is a hanging valley, not a cut through the ridge
  h += shelfX * smoothstep(-19.4, -21.4, z) * (6.5 + jag * 3.0);
  // a mid ledge in the cliff where the fall breaks
  const ledge = smoothstep(2.2, 0.6, Math.abs(x - FALLS.x)) * smoothstep(-10.2, -11.4, z) * smoothstep(-12.8, -11.8, z);
  h = h * (1 - ledge) + FALLS.yMid * ledge;
  return h;
}

/** Ground height at x, z (world units; the meadow sits at about 2). */
export function heightAt(x, z) {
  // the meadow: gentle swells, a rise toward the cabin knoll
  let h = 2.0 + (fbm2(x * 0.06 + 10, z * 0.06 - 4, 4) - 0.5) * 1.6;
  h += Math.max(0, 1 - Math.hypot(x + 19, z - 2) / 9) * 0.6;
  // a wooded hill on the right of the meadow
  h += Math.max(0, 1 - Math.hypot(x - 25, z + 3) / 7) ** 1.5 * 2.8;
  const m = mountains(x, z);
  // terraces: rock steps once the ground climbs, the stepped strata look
  if (m > 0.4) {
    // a faint step every so often, the strata showing through on the faces
    const step = 1.1;
    const t = m / step, f = t - Math.floor(t);
    const stepped = (Math.floor(t) + smoothstep(0.15, 0.85, f)) * step;
    h += m * 0.85 + stepped * 0.15;
  } else h += m;

  // the falls' slot: the water has worn a groove down the cliff, so both sheets run
  // in front of rock (a little ledge pool between them), never inside it
  const fx = Math.abs(x - FALLS.x);
  if (fx < 2.3 && z > -13.9 && z < -10.0) {
    let floor = null;
    const wy = fallWaterY(z);
    if (wy !== null) floor = wy - 0.75;
    else if (z > FALL_ARCS[0].z1 && z < FALL_ARCS[1].z0) floor = FALLS.yMid - 0.35;
    else if (z <= FALL_ARCS[0].z0) floor = FALLS.yTop - 0.15;
    if (floor !== null) h = h + (Math.min(h, floor) - h) * smoothstep(2.3, 1.05, fx);
  }

  // the plateau stream: a shallow channel to the falls' lip
  const st = polyDist(STREAM, x, z);
  if (st.d < 1.6) h = h + (Math.min(h, st.y - 0.3) - h) * smoothstep(1.6, 0.6, st.d);
  // the plunge pool and the river: water height minus a bed, with banks
  const pool = Math.hypot(x - POOL.x, z - POOL.z);
  if (pool < POOL.r + 1.6) h = h + (Math.min(h, POOL.y - 0.7) - h) * smoothstep(POOL.r + 1.6, POOL.r - 0.4, pool);
  const rv = polyDist(RIVER, x, z);
  if (rv.d < 3.4) {
    const bed = rv.y - 0.55 + smoothstep(0.2, 1.35, rv.d) * 0.4;
    const bank = Math.min(h, rv.y + 0.18 + rv.d * 0.4);
    h = h + (bank - h) * smoothstep(3.4, 1.6, rv.d);
    h = h + (Math.min(h, bed) - h) * smoothstep(1.6, 0.9, rv.d);
  }
  // the lake bowl, the island in it, the cabin pond
  const lr = lakeR(x, z);
  if (lr < 1.35) {
    const depth = smoothstep(1.12, 0.25, lr) * 3.4 + 0.25;
    h = h + (Math.min(h, LAKE.y - depth) - h) * smoothstep(1.35, 0.95, lr);
  }
  const ir = Math.hypot(x - ISLE.x, z - ISLE.z) / ISLE.r;
  if (ir < 1.4) h = Math.max(h, LAKE.y + 0.55 - ir * ir * 0.9 + (noise2(x, z) - 0.5) * 0.2);
  const pr = Math.hypot(x - POND.x, z - POND.z) / POND.r;
  if (pr < 1.5) h = h + (Math.min(h, POND.y - 0.55 * smoothstep(1.0, 0.2, pr) - 0.05) - h) * smoothstep(1.5, 0.95, pr);
  // the cabin's yard: flattened
  const cy = Math.hypot(x - CABIN.x, z - CABIN.z);
  if (cy < 5) h = h + (heightAtYard() - h) * smoothstep(5, 3.2, cy);
  // the cave mouth: a dark notch cut back into the mountain
  return h;
}

let yardH = null;
function heightAtYard() {
  if (yardH === null) yardH = 2.0 + (fbm2(CABIN.x * 0.06 + 10, CABIN.z * 0.06 - 4, 4) - 0.5) * 1.6 + 0.45;
  return yardH;
}

/** Water surface at x, z or null if dry (river, pool, lake, pond, stream). */
export function waterAt(x, z) {
  const ground = heightAt(x, z);
  const lr = lakeR(x, z);
  if (lr < 1.2 && ground < LAKE.y) return LAKE.y;
  const pr = Math.hypot(x - POND.x, z - POND.z) / POND.r;
  if (pr < 1.1 && ground < POND.y) return POND.y;
  const pool = Math.hypot(x - POOL.x, z - POOL.z);
  if (pool < POOL.r + 0.6 && ground < POOL.y) return POOL.y;
  const rv = polyDist(RIVER, x, z);
  if (rv.d < 1.5 && ground < rv.y) return rv.y;
  const st = polyDist(STREAM, x, z);
  if (st.d < 0.8 && ground < st.y) return st.y;
  return null;
}

/** What the ground is made of here: 0 meadow → 1 bare rock, from slope and height. */
export function rockiness(x, z) {
  const e = 0.35;
  const h = heightAt(x, z);
  const sx = heightAt(x + e, z) - heightAt(x - e, z), sz = heightAt(x, z + e) - heightAt(x, z - e);
  const slope = Math.hypot(sx, sz) / (2 * e);
  return Math.max(smoothstep(0.55, 1.1, slope), smoothstep(7.5, 10.5, h) * 0.8);
}

export function pathDist(x, z) { return polyDist(PATH, x, z).d; }
