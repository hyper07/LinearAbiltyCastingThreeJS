/**
 * Lantern Tide — the pure rules: the seeded archipelago, island shapes and
 * their distance field (the same one the sea's shore foam is baked from), the
 * day clock and the squall, and the goal bookkeeping. No three.js, no DOM.
 */
import { clamp, smoothstep, angleDiff, vectorHeading } from '../toonsea/math.js';

export const LIGHTHOUSES = 6;
export const DAY_SECONDS = 480; // dawn → full night
export const WORLD_RADIUS = 980;
export const RING_RADIUS = 11;
export const BOB_RADIUS = 4.5;
export const BOOST_SECONDS = 4.5;
export const BOAT_RADIUS = 2.6;

import { makeIslandShape, radiusAt, islandHeight, islandDistance as shapeDistance, mulberry32 } from '../toonsea/islandShape.js';

export { mulberry32 };

/** Radius of an island's waterline at a compass angle. */
export const islandRadiusAt = (isl, a) => radiusAt(isl.shape, a);

/** Approximate signed distance to one island's waterline (>0 at sea). */
export const islandDistance = (isl, x, z) => shapeDistance(isl.shape, x, z);

/** Ground height of an island at (x, z) (the heightfield; negative offshore). */
export const islandHeightAt = (isl, x, z) => islandHeight(isl.shape, x, z);

function segDist(px, pz, ax, az, bx, bz) {
  const vx = bx - ax;
  const vz = bz - az;
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / (vx * vx + vz * vz || 1)));
  return Math.hypot(px - ax - vx * t, pz - az - vz * t);
}

/** Signed distance to the nearest island or pier (>0 at sea). */
export function seaDistance(islands, x, z, piers = null) {
  let m = Infinity;
  for (const isl of islands) {
    if (m < Infinity && Math.hypot(x - isl.x, z - isl.z) - isl.r * 1.4 > m) continue;
    const d = islandDistance(isl, x, z);
    if (d < m) m = d;
  }
  for (const p of piers ?? islands.piers ?? []) m = Math.min(m, segDist(x, z, p.ax, p.az, p.bx, p.bz) - p.w);
  return m;
}

/**
 * The seeded archipelago: six lighthouse islands on a loose loop, scenery
 * islets between, a pier and a goal ring off each lighthouse, glow-bobs, the start.
 */
export function makeArchipelago(seed = 20261211) {
  const rnd = mulberry32(seed);
  const islands = [];
  const add = (o) => {
    o.shape = makeIslandShape({ x: o.x, z: o.z, r: o.r, h: o.h, seed: seed + o.id * 31, beach: o.beach, beachAt: o.beachAt });
    islands.push(o);
    return o;
  };
  const LH_MODELS = ['striped', 'old', 'mole', 'striped', 'mole', 'old'];
  for (let i = 0; i < LIGHTHOUSES; i++) {
    const a = (i / LIGHTHOUSES) * Math.PI * 2 + (rnd() - 0.5) * 0.35 + 0.3;
    const d = 360 + rnd() * 230;
    const x = Math.sin(a) * d;
    const z = -Math.cos(a) * d;
    const toC = Math.atan2(-x, z); // bearing from the island to the centre
    const ringA = toC + (rnd() - 0.5) * 0.6;
    add({ id: i, x, z, r: 34 + rnd() * 22, h: 11 + rnd() * 7, beach: 0.3, beachAt: ringA + 0.55, lighthouse: true, model: LH_MODELS[i], ringA, toC });
  }
  let tries = 0;
  while (islands.length < LIGHTHOUSES + 7 && tries++ < 400) {
    const a = rnd() * Math.PI * 2;
    const d = 150 + rnd() * 720;
    const c = { id: islands.length, x: Math.sin(a) * d, z: -Math.cos(a) * d, r: 12 + rnd() * 18, h: 6 + rnd() * 7, beach: 0.25, lighthouse: false };
    if (Math.hypot(c.x, c.z - 40) < 120) continue;
    if (islands.every((o) => Math.hypot(o.x - c.x, o.z - c.z) > (o.r + c.r) * 1.6 + 70)) add(c);
  }
  const piers = [];
  islands.piers = piers;
  for (const isl of islands) {
    if (!isl.lighthouse) continue;
    // lamp on the crown toward the open water
    const lhA = isl.toC + (rnd() - 0.5) * 0.8;
    const lr = islandRadiusAt(isl, lhA) * 0.4;
    isl.lamp = { x: isl.x + Math.sin(lhA) * lr, z: isl.z - Math.cos(lhA) * lr };
    isl.lamp.y = islandHeightAt(isl, isl.lamp.x, isl.lamp.z);
    // a pier from the beach, beside the ring
    const pa = isl.beachAt;
    const pr0 = islandRadiusAt(isl, pa) - 4.5;
    const len = 15;
    const pier = { island: isl.id, angle: pa, ax: isl.x + Math.sin(pa) * pr0, az: isl.z - Math.cos(pa) * pr0, bx: isl.x + Math.sin(pa) * (pr0 + len), bz: isl.z - Math.cos(pa) * (pr0 + len), w: 2.2, len };
    piers.push(pier);
    isl.pier = pier;
    let ring = null;
    for (let k = 0; k < 24 && !ring; k++) {
      const a = isl.ringA + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.2;
      const rr = islandRadiusAt(isl, a) * 1.1 + 27;
      const p = { x: isl.x + Math.sin(a) * rr, z: isl.z - Math.cos(a) * rr };
      if (seaDistance(islands, p.x, p.z) > RING_RADIUS + 10) ring = p;
    }
    isl.ring = ring ?? { x: isl.x + Math.sin(isl.ringA) * (isl.r * 1.6 + 30), z: isl.z - Math.cos(isl.ringA) * (isl.r * 1.6 + 30) };
  }
  const bobs = [];
  tries = 0;
  while (bobs.length < 28 && tries++ < 2000) {
    const a = rnd() * Math.PI * 2;
    const d = 60 + Math.sqrt(rnd()) * 720;
    const p = { x: Math.sin(a) * d, z: -Math.cos(a) * d };
    if (seaDistance(islands, p.x, p.z) < 16) continue;
    if (bobs.some((b) => Math.hypot(b.x - p.x, b.z - p.z) < 45)) continue;
    bobs.push(p);
  }
  const lit = islands.filter((i) => i.lighthouse);
  const start = { x: 0, z: 40, heading: vectorHeading(lit[0].ring.x, lit[0].ring.z - 40) };
  return { seed, islands, piers, lighthouses: lit, bobs, start, windFrom: Math.atan2(1, -0.35) + (rnd() - 0.5) * 0.4, bounds: [-1150, -1150, 1150, 1150] };
}

// ---------------------------------------------------------------- the clock

/** Day frac (0..1) → palette phase: dawn 0 → day 1 → sunset 2 → night 3. */
export function phaseAt(frac) {
  const keys = [
    [0, 0],
    [0.14, 1],
    [0.48, 1.25],
    [0.8, 2],
    [0.93, 2.45],
    [1, 3]
  ];
  const f = clamp(frac, 0, 1);
  for (let i = 1; i < keys.length; i++) {
    if (f <= keys[i][0]) {
      const [f0, p0] = keys[i - 1];
      const [f1, p1] = keys[i];
      return p0 + (p1 - p0) * ((f - f0) / (f1 - f0));
    }
  }
  return 3;
}

/** The squall: 0..1 strength at a day frac (rolls in ~40 %, gone by ~62 %). */
export function squallAt(frac) {
  return smoothstep(0.38, 0.45, frac) * (1 - smoothstep(0.55, 0.62, frac));
}

/** Wind for a day frac: a base direction that backs 50° across the squall, and its strength. */
export function windAt(frac, baseFrom) {
  const s = squallAt(frac);
  const shift = smoothstep(0.4, 0.6, frac) * 0.85;
  return { from: baseFrom + shift + Math.sin(frac * 23) * 0.06, strength: 0.7 + 0.12 * Math.sin(frac * 9) + s * 0.55 };
}

/** Name the point of sail for a true wind angle (rad). */
export function pointOfSail(twa) {
  const d = (twa * 180) / Math.PI;
  if (d < 40) return 'In irons';
  if (d < 60) return 'Close-hauled';
  if (d < 80) return 'Close reach';
  if (d < 110) return 'Beam reach';
  if (d < 155) return 'Broad reach';
  return 'Running';
}

/** The unlit lighthouse whose ring is nearest (x, z), or null. */
export function nextTarget(lighthouses, litSet, x, z) {
  let best = null;
  let bd = Infinity;
  for (const l of lighthouses) {
    if (litSet.has(l.id)) continue;
    const d = Math.hypot(l.ring.x - x, l.ring.z - z);
    if (d < bd) {
      bd = d;
      best = l;
    }
  }
  return best;
}

/** Push a point out of the islands. Returns { x, z, hit, nx, nz } (normal points to sea). */
export function resolveShore(islands, x, z, radius = BOAT_RADIUS) {
  const d = seaDistance(islands, x, z);
  if (d >= radius) return { x, z, hit: false, nx: 0, nz: 0 };
  const e = 0.5;
  let nx = seaDistance(islands, x + e, z) - seaDistance(islands, x - e, z);
  let nz = seaDistance(islands, x, z + e) - seaDistance(islands, x, z - e);
  const l = Math.hypot(nx, nz) || 1;
  nx /= l;
  nz /= l;
  const push = radius - d;
  return { x: x + nx * push, z: z + nz * push, hit: true, nx, nz };
}

/** Bearing from (x, z) to (tx, tz), relative to a heading (rad, + = to starboard). */
export function relativeBearing(x, z, heading, tx, tz) {
  return angleDiff(heading, vectorHeading(tx - x, tz - z));
}

/** Fresh game state. */
export function newState(arch) {
  return { mode: 'title', time: 0, frac: 0, lit: new Set(), bobs: new Set(), boost: 0, x: arch.start.x, z: arch.start.z, heading: arch.start.heading, speed: 0, trim: false, sail: 1, bumps: 0, wins: 0, litTimes: [] };
}
