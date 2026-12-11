// The map: one slab of land 124 × 88 standing open on the table. The old
// valley sits at the back in the middle: a range of stepped mountains with a
// plateau that pours its waterfall into a plunge pool; the river winds from
// the pool across the meadow, under a footbridge, into a lake with a little
// wooded island; a cabin with a pond on the meadow. Around it the land runs on:
// the range carries on to both sides, forested foothills climb on the left, an
// eastern massif comes forward on the right with the bears' cave in its cliff,
// a trail leads there round the lake, the lake drains by a second river to the
// front edge, and the front is open country — a marsh, a rocky tor, a wooded
// hill. `heightAt` is the one source of truth: the terrain mesh, the trees,
// the animals and the weather all ask it.

import { fbm2, ridged2, noise2, smoothstep } from './noise.js';

export const MAP = { W: 124, D: 88, X0: -62, X1: 62, Z0: -44, Z1: 44, BOTTOM: -7.5 };
// the old 62 × 44 valley was moved back by this much; its noise is still
// sampled where it was, so the valley is the same land it always was
const DZ = -22;

export const LAKE = { x: 17.5, z: -5.6, rx: 10.8, rz: 8.4, y: 1.25 };
export const ISLE = { x: 21.8, z: -8.0, r: 2.0 };
export const POND = { x: -23, z: -7.5, r: 2.4, y: 1.7 };
export const CABIN = { x: -16.5, z: -15.5, rot: 0.35 };
export const FALLS = { x: -3.2, zTop: -35.4, zFoot: -32.3, yTop: 10.6, yMid: 5.0, yFoot: 2.75 };
// the fall: one sheet thrown off the lip, a projectile's path — it leaves level
// and drops ever steeper (y falls with the square of the way out) to the pool
export const FALL = { x: -3.2, y0: 10.72, z0: -35.55, y1: 2.6, z1: -32.0, w0: 1.2, w1: 2.05 };
/** Height of the falling water at z (on the falls' line), or null off the falls. */
function fallWaterY(z) {
  if (z < FALL.z0 || z > FALL.z1) return null;
  const w = (z - FALL.z0) / (FALL.z1 - FALL.z0);
  return FALL.y0 - (FALL.y0 - FALL.y1) * w * w;
}
export const POOL = { x: -3.0, z: -30.6, r: 2.4, y: 2.55 };
// the bears' cave: a mouth in the cliff of the eastern massif. `dir` is the way
// the mouth faces (x = sin, z = cos); W its half width, H its height, L how far
// the dark runs back before the throat
export const CAVE = { x: 44.5, z: -12.0, dir: -0.95, W: 2.25, H: 3.1, L: 3.8, y: 0 };
// a reedy marsh in the open country at the front
export const MARSH = { x: -7.5, z: 24.5, r: 3.6, y: 0 };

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
  // a box round the line, so a far-off point skips it at once
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (const [x, z] of out) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  out.box = [x0, z0, x1, z1];
  return out;
}
const shiftZ = (pts) => pts.map(([x, z, y]) => (y === undefined ? [x, z + DZ] : [x, z + DZ, y]));

// the river, plunge pool to lake mouth, with its water height at each point
export const RIVER = smoothLine(shiftZ([
  [-3.0, -8.6, 2.55], [-2.2, -6.0, 2.42], [-0.4, -3.4, 2.25], [1.2, -1.2, 2.05], [0.6, 1.4, 1.9],
  [2.2, 3.6, 1.72], [5.0, 4.8, 1.55], [8.0, 7.4, 1.4], [9.4, 10.6, 1.28],
]));
// the lake's outflow: out of its south shore, meandering to the front edge
export const OUTFLOW = smoothLine([
  [19.0, 0.6, 1.25], [18.4, 6.0, 1.18], [21.2, 12.5, 1.1], [25.0, 19.0, 1.02], [23.4, 26.0, 0.94],
  [20.0, 32.0, 0.86], [21.6, 38.5, 0.78], [23.0, 45.0, 0.7],
]);
// the stream on the plateau, spring to the lip of the falls
export const STREAM = smoothLine(shiftZ([[-5.4, -19.5, 11.0], [-4.6, -17.2, 10.85], [-3.6, -15.2, 10.7], [-3.2, -13.6, 10.6]]));
export const BRIDGE = { x: 0.9, z: -21.6, rot: -0.15 };
// the footpath: cabin door → bridge → lake shore; the trail on round the lake to
// the bears' cave; a track south from the cabin past the marsh to the front
export const PATH = smoothLine(shiftZ([[-15.1, 9.3], [-14.2, 11.0], [-11.2, 9.0], [-6.8, 4.2], [-3.4, 2.0], [-0.6, 0.6], [2.6, -0.2], [6.0, 0.6], [9.0, 2.2]]));
export const TRAIL = smoothLine([[9.0, -19.8], [14.0, -19.2], [20.0, -17.6], [27.0, -16.6], [33.0, -14.8], [38.0, -13.0], [41.6, -11.0]]);
export const TRACK = smoothLine([[-11.2, -13.0], [-8.8, -5.0], [-4.6, 4.5], [-1.4, 13.0], [0.6, 21.0], [-0.8, 30.0], [-6.0, 37.0], [-9.0, 42.0]]);
export const PATHS = [PATH, TRAIL, TRACK];

function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz)));
  const qx = ax + dx * t, qz = az + dz * t;
  return { d: Math.hypot(px - qx, pz - qz), t };
}

const FAR = Object.freeze({ d: 1e9, y: 0, along: 0, total: 0 });
/** Distance to a polyline and the interpolated third value (the water height).
 * With `maxD`, a point further than that from the line's box gets d = 1e9 at once. */
export function polyDist(line, x, z, maxD = Infinity) {
  const b = line.box;
  if (b && (x < b[0] - maxD || x > b[2] + maxD || z < b[1] - maxD || z > b[3] + maxD)) return FAR;
  let best = 1e9, val = line[0][2] ?? 0, total = 0, bestAlong = 0;
  for (let i = 0; i < line.length - 1; i++) {
    const [ax, az, ay = 0] = line[i], [bx, bz, by = 0] = line[i + 1];
    const seg = Math.hypot(bx - ax, bz - az);
    const r = segDist(x, z, ax, az, bx, bz);
    if (r.d < best) { best = r.d; val = ay + (by - ay) * r.t; bestAlong = total + seg * r.t; }
    total += seg;
  }
  return { d: best, y: val, along: bestAlong, total };
}

const lakeR = (x, z) => Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz)
  + (noise2(x * 0.35, (z - DZ) * 0.35) - 0.5) * 0.18;

/** Where a point is from the cave mouth: u into the mountain, v across it. */
export function caveLocal(x, z) {
  const fx = Math.sin(CAVE.dir), fz = Math.cos(CAVE.dir);
  const dx = x - CAVE.x, dz = z - CAVE.z;
  return { u: -(dx * fx + dz * fz), v: dx * fz - dz * fx };
}

/** The mountains alone (before water is carved): 0 on the meadow. */
function mountains(x, z) {
  const zo = z - DZ;   // where the old valley sampled its noise
  const jag = ridged2(x * 0.22 + 7, zo * 0.22 - 3, 4);
  const peak = (px, pz, ph, pr) => {
    const d = Math.hypot(x - px, (z - pz) * 1.1) / pr;
    if (d >= 1) return 0;
    const c = (1 - d) ** 1.15;
    return ph * c * (0.72 + jag * 0.5) + c * c * jag * 2.2;
  };
  let h = 0;
  // the range rises behind z ≈ -28, with peaks along the back wall, all the way across
  const back = smoothstep(-27.5, -35.5, z + (noise2(x * 0.18, 3.1) - 0.5) * 3.2);
  if (back > 0) {
    const r = ridged2(x * 0.075 + 4.1, zo * 0.075 - 2.3, 5);
    // saddles and shoulders along the range, so it is peaks, not a wall
    const along = 0.45 + 0.85 * fbm2(x * 0.07 + 3.3, 7.7, 3);
    h = back * (1.4 + r * 5.5) * along;
  }
  // the old valley's peaks, and new ones out along both wings
  h += peak(-17, -39.5, 15.5, 9.5) + peak(-8.5, -41.5, 9.5, 6.5) + peak(2.5, -41.8, 11, 7) + peak(12, -39.5, 16.5, 9.5) + peak(24.5, -37.5, 10.5, 8);
  h += peak(-31, -41, 12.5, 8) + peak(-43, -39, 18, 10.5) + peak(-55.5, -40.5, 13.5, 9) + peak(-50, -29, 8.5, 7.5) + peak(35.5, -41, 12, 8);
  // the eastern massif: a ridge down the right side that comes forward to the
  // middle of the map, highest at the back
  const east = smoothstep(32, 47, x + (noise2(zo * 0.09, 5.5) - 0.5) * 7) * smoothstep(10, -6, z + (noise2(x * 0.1, 9.1) - 0.5) * 6);
  if (east > 0) {
    const r = ridged2(x * 0.07 + 1.3, zo * 0.07 + 8.2, 5);
    h += east * (2.2 + r * 6.5) * (0.6 + 0.6 * fbm2(zo * 0.06 + 2.2, 4.4, 3));
  }
  h += peak(52, -31, 19, 12) + peak(56, -15, 13, 9.5) + peak(47.5, -22.5, 10, 7) + peak(58, 0, 8, 7.5);
  // the cave's bluff: a cliff stands up behind the mouth, so the cave goes into rock
  const c = caveLocal(x, z);
  if (c.u > -3 && c.u < 18 && Math.abs(c.v) < 12) {
    const across = 1 - smoothstep(4.0, 10.5, Math.abs(c.v) + (noise2(c.u * 0.4, 7.7) - 0.5) * 3);
    h += 7.2 * smoothstep(-1.9, 0.5, c.u) * smoothstep(18, 9, c.u) * across * (0.85 + jag * 0.3);
  }
  // the left foothills: rolling, wooded, climbing into the range
  const west = smoothstep(-34, -52, x + (noise2(zo * 0.08, 1.7) - 0.5) * 8) * smoothstep(12, -18, z + (noise2(x * 0.09, 4.2) - 0.5) * 8);
  if (west > 0) h += west * (1.0 + fbm2(x * 0.09 + 6.1, zo * 0.09 - 1.4, 4) * 3.4);
  // the waterfall plateau: a flat shelf behind the cliff, the cliff itself
  const shelfX = smoothstep(7.5, 4.5, Math.abs(x - FALLS.x));
  if (shelfX > 0) {
    const shelfZ = smoothstep(-43.0, -41.6, z) * smoothstep(-33.6, -35.2, z);
    const shelf = shelfX * shelfZ;
    h = h * (1 - shelf) + FALLS.yTop * shelf;
    // a rock headwall behind the spring, so the plateau is a hanging valley, not a cut through the ridge
    h += shelfX * smoothstep(-41.4, -43.4, z) * (6.5 + jag * 3.0);
  }
  return h;
}

/** The meadow before anything is carved into it. */
function meadow(x, z) {
  const zo = z - DZ;
  // gentle swells, a rise toward the cabin knoll
  let h = 2.0 + (fbm2(x * 0.06 + 10, zo * 0.06 - 4, 4) - 0.5) * 1.6;
  h += Math.max(0, 1 - Math.hypot(x + 19, z + 20) / 9) * 0.6;
  // a wooded hill on the right of the old meadow
  h += Math.max(0, 1 - Math.hypot(x - 25, z + 25) / 7) ** 1.5 * 2.8;
  // the open country at the front: a wooded hill on the left, a rocky tor
  h += Math.max(0, 1 - Math.hypot(x + 38, z - 22) / 11) ** 1.6 * 3.2;
  const tor = Math.hypot(x - 7, z - 30);
  if (tor < 5.5) h += smoothstep(5.5, 1.5, tor) * (1.6 + ridged2(x * 0.5, z * 0.5, 3) * 1.8);
  return h;
}

// terraces: rock steps once the ground climbs, the stepped strata look
function terrace(m) {
  if (m <= 0.4) return m;
  const step = 1.1;
  const t = m / step, f = t - Math.floor(t);
  const stepped = (Math.floor(t) + smoothstep(0.15, 0.85, f)) * step;
  return m * 0.85 + stepped * 0.15;
}

/** The ground before the cave is cut: what the cave's rock arch fills back to. */
export function heightUncut(x, z) { return carveWater(x, z, meadow(x, z) + terrace(mountains(x, z))); }

/** Ground height at x, z (world units; the meadow sits at about 2). */
export function heightAt(x, z) {
  let h = heightUncut(x, z);
  // the cave: an apron of trodden ground before the mouth, and the mouth cut
  // back into the cliff (its roof is the rock arch in cave.js)
  const c = caveLocal(x, z);
  if (c.u > -6 && c.u < CAVE.L + 1 && Math.abs(c.v) < 7) {
    const floor = caveFloor() - Math.max(0, c.u) * 0.04;
    const apron = smoothstep(6, 2.8, Math.hypot(Math.min(c.u, 0), c.v * 0.8)) * (c.u < 0.4 ? 1 : 0);
    h = h + (floor + (noise2(x * 1.3, z * 1.3) - 0.5) * 0.12 - h) * apron * 0.9;
    const half = CAVE.W - Math.max(0, c.u) * 0.12;
    const cut = smoothstep(half + 0.45, half, Math.abs(c.v)) * smoothstep(CAVE.L + 0.6, CAVE.L, c.u) * smoothstep(-1.4, -0.6, c.u);
    h = h + (Math.min(h, floor + (Math.abs(c.v) / half) ** 4 * 0.3) - h) * cut;
  }
  return h;
}

let caveY = null;
/** The cave floor: the ground a few steps out from the mouth. */
export function caveFloor() {
  if (caveY === null) {
    const fx = Math.sin(CAVE.dir), fz = Math.cos(CAVE.dir);
    caveY = heightUncut(CAVE.x + fx * 3.2, CAVE.z + fz * 3.2) + 0.1;
    CAVE.y = caveY;
  }
  return caveY;
}

let marshY = null;
function marshLevel() {
  if (marshY === null) {
    // the water stands a little below the lowest ground round its rim
    let lo = 1e9;
    for (let a = 0; a < 6.28; a += 0.4) lo = Math.min(lo, meadow(MARSH.x + Math.cos(a) * MARSH.r * 1.2, MARSH.z + Math.sin(a) * MARSH.r * 1.2));
    marshY = lo - 0.22;
    MARSH.y = marshY;
  }
  return marshY;
}
marshLevel();

// rivers, pools, lakes and ponds cut into the land
function carveWater(x, z, h) {
  // the falls' slot: the water has worn a hollow behind the sheet, so it falls
  // clear of the rock all the way down (the hollow widens with the sheet)
  const fx = Math.abs(x - FALL.x);
  if (fx < 2.6 && z > FALL.z0 - 0.35 && z < FALL.z1) {
    const wy = fallWaterY(z);
    const floor = wy !== null ? wy - 0.9 : FALLS.yTop - 0.15;
    const w = z > FALL.z0 ? (z - FALL.z0) / (FALL.z1 - FALL.z0) : 0;
    const half = (FALL.w0 + (FALL.w1 - FALL.w0) * w) * 0.5;
    h = h + (Math.min(h, floor) - h) * smoothstep(half + 1.0, half + 0.25, fx);
  }
  // the plateau stream: a shallow channel to the falls' lip
  const st = polyDist(STREAM, x, z, 1.6);
  if (st.d < 1.6) h = h + (Math.min(h, st.y - 0.3) - h) * smoothstep(1.6, 0.6, st.d);
  // the plunge pool and the rivers: water height minus a bed, with banks
  const pool = Math.hypot(x - POOL.x, z - POOL.z);
  if (pool < POOL.r + 1.6) h = h + (Math.min(h, POOL.y - 0.7) - h) * smoothstep(POOL.r + 1.6, POOL.r - 0.4, pool);
  for (const line of [RIVER, OUTFLOW]) {
    const rv = polyDist(line, x, z, 3.4);
    if (rv.d < 3.4) {
      const bed = rv.y - 0.55 + smoothstep(0.2, 1.35, rv.d) * 0.4;
      const bank = Math.min(h, rv.y + 0.18 + rv.d * 0.4);
      h = h + (bank - h) * smoothstep(3.4, 1.6, rv.d);
      h = h + (Math.min(h, bed) - h) * smoothstep(1.6, 0.9, rv.d);
    }
  }
  // the lake bowl, the island in it, the cabin pond, the marsh
  const lr = lakeR(x, z);
  if (lr < 1.35) {
    const depth = smoothstep(1.12, 0.25, lr) * 3.4 + 0.25;
    h = h + (Math.min(h, LAKE.y - depth) - h) * smoothstep(1.35, 0.95, lr);
  }
  const ir = Math.hypot(x - ISLE.x, z - ISLE.z) / ISLE.r;
  if (ir < 1.4) h = Math.max(h, LAKE.y + 0.55 - ir * ir * 0.9 + (noise2(x, z - DZ) - 0.5) * 0.2);
  const pr = Math.hypot(x - POND.x, z - POND.z) / POND.r;
  if (pr < 1.5) h = h + (Math.min(h, POND.y - 0.55 * smoothstep(1.0, 0.2, pr) - 0.05) - h) * smoothstep(1.5, 0.95, pr);
  const mr = marshR(x, z);
  if (mr < 1.6) h = h + (Math.min(h, MARSH.y - 0.45 * smoothstep(1.0, 0.2, mr) - 0.05) - h) * smoothstep(1.6, 0.95, mr);
  // the cabin's yard: flattened
  const cy = Math.hypot(x - CABIN.x, z - CABIN.z);
  if (cy < 5) h = h + (heightAtYard() - h) * smoothstep(5, 3.2, cy);
  return h;
}
function marshR(x, z) {
  return Math.hypot((x - MARSH.x) / MARSH.r, (z - MARSH.z) / (MARSH.r * 0.8)) + (noise2(x * 0.5, z * 0.5) - 0.5) * 0.25;
}

let yardH = null;
function heightAtYard() {
  if (yardH === null) yardH = 2.0 + (fbm2(CABIN.x * 0.06 + 10, (CABIN.z - DZ) * 0.06 - 4, 4) - 0.5) * 1.6 + 0.45;
  return yardH;
}

/** Water surface at x, z or null if dry (rivers, pool, lake, ponds, stream). */
export function waterAt(x, z) {
  const ground = heightAt(x, z);
  const lr = lakeR(x, z);
  if (lr < 1.2 && ground < LAKE.y) return LAKE.y;
  const pr = Math.hypot(x - POND.x, z - POND.z) / POND.r;
  if (pr < 1.1 && ground < POND.y) return POND.y;
  if (marshR(x, z) < 1.3 && ground < MARSH.y) return MARSH.y;
  const pool = Math.hypot(x - POOL.x, z - POOL.z);
  if (pool < POOL.r + 0.6 && ground < POOL.y) return POOL.y;
  for (const line of [RIVER, OUTFLOW]) {
    const rv = polyDist(line, x, z, 1.5);
    if (rv.d < 1.5 && ground < rv.y) return rv.y;
  }
  const st = polyDist(STREAM, x, z, 0.8);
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

/** Distance to the nearest path or trail. */
export function pathDist(x, z) {
  let d = 1e9;
  for (const p of PATHS) d = Math.min(d, polyDist(p, x, z, Math.min(d, 6)).d);
  return d;
}
