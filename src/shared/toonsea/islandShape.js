/**
 * Toon sea islands — the pure shape (no three.js): a seeded chalk-cliff island
 * as a real heightfield. heightAt(shape, x, z) is the one source of truth: the
 * mesh samples it, the sea's shore foam bakes its distance field, the game
 * places lighthouses, palms and piers on it.
 *
 * Seen from the sea, going inland at any compass angle a:
 *   shelf   — the sea floor rising to the waterline radius rW(a) (lobed outline);
 *   beach   — a shingle strand up to ~1 m where the beach arcs are, a thin rock
 *             platform elsewhere;
 *   cliff   — a steep chalk face with a slumped bench part-way up, gullies cut
 *             back into it at a few angles;
 *   cap     — a domed grass crown with a rolled lip at the cliff edge.
 */

import { TAU } from './math.js';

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

const wrap = (a) => ((((a + Math.PI) % TAU) + TAU) % TAU) - Math.PI;
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * @param {object} o
 * @param {number} o.x  centre
 * @param {number} o.z
 * @param {number} o.r  mean waterline radius (m)
 * @param {number} o.h  mean cliff height (m)
 * @param {number} [o.seed]
 * @param {number} [o.beach=0.35]  share of the coast with a shingle beach
 * @param {number} [o.beachAt]     compass angle that must have a beach (e.g. for a pier)
 */
export function makeIslandShape({ x, z, r, h, seed = 1, beach = 0.35, beachAt = null }) {
  const rnd = mulberry32(seed * 7919 + 11);
  const lobes = Array.from({ length: 4 }, (_, i) => ({ amp: (0.05 + rnd() * 0.08) / (1 + i * 0.5), freq: [2, 3, 5, 7][i], phase: rnd() * TAU }));
  const gullies = Array.from({ length: 2 + Math.floor(rnd() * 4) }, () => ({ a: rnd() * TAU, w: 0.04 + rnd() * 0.05, d: 0.25 + rnd() * 0.4 }));
  const beaches = [];
  if (beachAt != null) beaches.push({ a: beachAt, w: 0.32 + rnd() * 0.15 });
  for (let i = 0; i < 4 && beaches.reduce((s, b) => s + b.w, 0) / Math.PI < beach; i++) beaches.push({ a: rnd() * TAU, w: 0.15 + rnd() * 0.3 });
  const heights = [rnd() * TAU, rnd() * TAU, rnd() * TAU];
  return { x, z, r, h, seed, lobes, gullies, beaches, heights };
}

/** Waterline radius at a compass angle. */
export function radiusAt(s, a) {
  let k = 1;
  for (const l of s.lobes) k += l.amp * Math.sin(l.freq * a + l.phase);
  return s.r * k;
}

function gullyAt(s, a) {
  let g = 0;
  for (const q of s.gullies) {
    const d = Math.abs(wrap(a - q.a)) / q.w;
    if (d < 1) g = Math.max(g, (1 - d) * (1 - d) * q.d);
  }
  return g;
}

/** 0..1: how much beach there is at an angle. */
export function beachAt(s, a) {
  let b = 0;
  for (const q of s.beaches) b = Math.max(b, smooth(q.w, q.w * 0.55, Math.abs(wrap(a - q.a))));
  return b;
}

/** The section at an angle: waterline, cliff foot and cliff top radii, beach top and cliff top heights. */
export function profileAt(s, a) {
  const rW = radiusAt(s, a);
  const g = gullyAt(s, a);
  const b = beachAt(s, a);
  const beachW = 0.8 + b * 9;
  const rBase = rW - beachW - g * 3;
  const cliffW = 2.6 + 1.6 * Math.abs(Math.sin(a * 5 + s.heights[2])) + g * 5;
  const rTop = rBase - cliffW;
  const hTop = s.h * (1 + 0.12 * Math.sin(3 * a + s.heights[0]) + 0.06 * Math.sin(7 * a + s.heights[1])) * (1 - g * 0.45) * (1 - b * 0.25);
  const hBeach = 0.35 + b * 0.75;
  return { rW, rBase, rTop, hTop, hBeach, beach: b, gully: g };
}

/** Cliff face shape 0..1 across its width (a steep face with a slumped bench). */
export function cliffCurve(t) {
  return smooth(0, 0.42, t) * 0.52 + smooth(0.58, 1, t) * 0.48;
}

/** Ground height of the island at (x, z) — negative offshore (the sea floor). */
export function islandHeight(s, x, z) {
  const dx = x - s.x;
  const dz = z - s.z;
  const d = Math.hypot(dx, dz);
  const a = Math.atan2(dx, -dz);
  const p = profileAt(s, a);
  if (d >= p.rW) return -9 * smooth(p.rW, p.rW * 1.32, d) - 0.25 * smooth(p.rW, p.rW + 1.2, d);
  if (d >= p.rBase) return p.hBeach * smooth(p.rW, p.rBase, d) - 0.1 * (1 - smooth(p.rW, p.rW - 0.8, d));
  if (d >= p.rTop) return p.hBeach + (p.hTop - p.hBeach) * cliffCurve((p.rBase - d) / (p.rBase - p.rTop));
  const k = d / Math.max(p.rTop, 1e-3);
  const dome = 2.6 * (1 - k * k);
  const roll = 0.5 * smooth(0.86, 1, k);
  const bumps = 0.45 * Math.sin(dx * 0.21 + s.heights[0]) * Math.sin(dz * 0.17 + s.heights[1]) + 0.25 * Math.sin(dx * 0.53 - dz * 0.41);
  return p.hTop + dome - roll + bumps * (1 - k);
}

/** Approximate signed distance to the waterline (>0 at sea). */
export function islandDistance(s, x, z) {
  const dx = x - s.x;
  const dz = z - s.z;
  return (Math.hypot(dx, dz) - radiusAt(s, Math.atan2(dx, -dz))) * 0.92;
}

/**
 * Radii (as fractions along each section) the mesh samples: dense across the
 * cliff, sparse on the shelf and the crown. Returns [{ part, t }] from sea to centre.
 */
export function sectionSamples(cliffSteps = 12) {
  const out = [];
  for (const t of [1.32, 1.16, 1.05]) out.push({ part: 'shelf', t });
  for (const t of [0, 0.34, 0.67, 1]) out.push({ part: 'beach', t });
  for (let i = 1; i <= cliffSteps; i++) out.push({ part: 'cliff', t: i / cliffSteps });
  for (const t of [0.985, 0.95, 0.88, 0.76, 0.6, 0.42, 0.24, 0.08]) out.push({ part: 'cap', t });
  return out;
}

/** Distance from the centre for a section sample at an angle. */
export function sampleRadius(p, smp) {
  if (smp.part === 'shelf') return p.rW * smp.t;
  if (smp.part === 'beach') return p.rW + (p.rBase - p.rW) * smp.t;
  if (smp.part === 'cliff') return p.rBase + (p.rTop - p.rBase) * smp.t;
  return p.rTop * smp.t;
}
