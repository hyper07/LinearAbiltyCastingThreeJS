// Feather shape and colour pattern maths: pure, node-importable. createFeather
// (feather.js) lofts these into geometry and paints them into textures.
//
// A feather in its own frame: v runs along the rachis from the root (0) to the
// tip (1); u runs across the vane, -1 at the inner vane's edge … +1 at the
// outer vane's edge (0 = the rachis). Lengths are metres.
//
// Spec fields (all optional except type):
//   type        'flight' | 'contour' | 'down' | 'tail' | 'covert'
//   length      m                width      m, both vanes at the widest point
//   curvature   rachis bend out of the vane plane, as a fraction of length (+ = bows down)
//   sweep       rachis bend in the vane plane toward the inner vane (fraction of length)
//   asymmetry   0 symmetric … 1 outer vane a narrow strip (outer primaries ≈ .6)
//   barbDensity barbs per centimetre of rachis, per side (flight ≈ 8–12, contour ≈ 5)
//   barbAngle   degrees between barb and rachis (flight ≈ 25–35, contour ≈ 45–60)
//   tip         'round' | 'pointed' | 'square' | 'notched' | 'scale'
//   emargination 0 … 1: the outer vane narrows sharply past ~60 % (slotted eagle primaries)
//   calamus     bare quill fraction at the root (flight ≈ .1, contour ≈ .04)
//   loose       0 crisp closed vane … 1 downy (barbs stand apart, ragged outline)
//   cup         transverse curl of the vane (fraction of width)
//   base, tip colours (hex), pattern: [layer, …], iridescence { colour, graze, strength }
//
// Pattern layers (applied in order):
//   { kind: 'gradient', from, to, start = 0, end = 1 }      base → tip blend of two colours
//   { kind: 'bars', colour, count, width = .5, phase = 0, start = 0, end = 1, slant = 0 }
//   { kind: 'spots', colour, count, size, start, end, ring }  paired spots either side of the shaft
//   { kind: 'edging', colour, width = .15, tipOnly = false } pale (or coloured) margin
//   { kind: 'tipBand', colour, width = .15 }                  terminal band
//   { kind: 'eyespot', colour, ring, centre = .8, size = .18 } ocellus near the tip
//   { kind: 'streak', colour, width = .25 }                   dark shaft streak (sparrow back)
//   { kind: 'outerVane', colour }                              colour of the outer vane only
//   { kind: 'patch', colour, from, to, side = 0 }              a band along v on one side (-1 inner, 1 outer, 0 both)

import { clamp, saturate, smoothstep, lerp } from './math.js';

export const FEATHER_TYPES = ['flight', 'contour', 'down', 'tail', 'covert'];

const DEFAULTS = {
  flight: { width: 0.22, curvature: 0.06, sweep: 0.04, asymmetry: 0.45, barbDensity: 10, barbAngle: 28, tip: 'round', calamus: 0.1, loose: 0, cup: 0.06 },
  tail: { width: 0.24, curvature: 0.02, sweep: 0, asymmetry: 0.15, barbDensity: 9, barbAngle: 30, tip: 'round', calamus: 0.08, loose: 0, cup: 0.04 },
  covert: { width: 0.38, curvature: 0.04, sweep: 0.02, asymmetry: 0.15, barbDensity: 8, barbAngle: 38, tip: 'round', calamus: 0.06, loose: 0.1, cup: 0.08 },
  contour: { width: 0.62, curvature: 0.08, sweep: 0, asymmetry: 0, barbDensity: 5, barbAngle: 50, tip: 'round', calamus: 0.04, loose: 0.35, cup: 0.15 },
  down: { width: 0.9, curvature: 0.05, sweep: 0, asymmetry: 0, barbDensity: 3, barbAngle: 60, tip: 'round', calamus: 0.02, loose: 1, cup: 0.1 },
};

/** Fill a spec's defaults (width is a fraction of length unless widthM is given). */
export function featherSpec(spec = {}) {
  const type = FEATHER_TYPES.includes(spec.type) ? spec.type : 'contour';
  const d = DEFAULTS[type];
  const length = spec.length ?? 0.05;
  return {
    ...d,
    base: 0x6b5a4a,
    tipColour: null,
    pattern: [],
    iridescence: null,
    emargination: 0,
    ...spec,
    type,
    length,
    width: spec.width ?? d.width * length,
  };
}

/**
 * Vane outline at v: half-widths of the inner and outer vane as fractions of
 * the full width (inner + outer ≤ 1). Zero on the calamus, zero at the tip.
 */
export function vaneHalfWidths(spec, v) {
  const s = spec;
  if (v <= s.calamus || v >= 1) return { inner: 0, outer: 0 };
  const t = (v - s.calamus) / (1 - s.calamus);
  // rises from the root, holds, then the tip shape
  const rise = s.type === 'contour' || s.type === 'down' ? smoothstep(0, 0.35, t) * 0.85 + 0.15 * t : smoothstep(0, 0.18, t);
  let tip;
  switch (s.tip) {
    case 'pointed': tip = Math.pow(saturate((1 - t) / 0.55), 0.9); break;
    case 'square': tip = Math.pow(saturate((1 - t) / 0.06), 0.5); break;
    case 'notched': tip = Math.pow(saturate((1 - t) / 0.12), 0.5); break;
    case 'scale': tip = Math.sqrt(Math.max(0, 1 - Math.pow(saturate((t - 0.45) / 0.55), 2))); break;
    default: tip = Math.sqrt(Math.max(0, 1 - Math.pow(saturate((t - 0.62) / 0.38), 2)));
  }
  // contour feathers are widest at ~60 %, flight blades run nearly parallel
  const body = s.type === 'contour' || s.type === 'down' ? 0.7 + 0.3 * Math.sin(Math.PI * clamp(t * 0.85 + 0.1, 0, 1)) : 1 - 0.12 * t;
  const w = rise * tip * body;
  const outerFrac = 0.5 * (1 - 0.72 * s.asymmetry);
  let outer = w * outerFrac;
  const inner = w * (1 - outerFrac);
  // emargination: the outer vane steps in past ~55 % — the slot between eagle fingers
  if (s.emargination > 0) outer *= 1 - s.emargination * smoothstep(0.5, 0.62, t) * 0.75;
  return { inner, outer };
}

/** The rachis at v, in the feather frame: [x across (+ toward outer vane), y along, z out of the vane plane]. */
export function rachisPoint(spec, v, out = [0, 0, 0]) {
  out[0] = -spec.sweep * spec.length * v * v;
  out[1] = spec.length * v;
  out[2] = -spec.curvature * spec.length * v * v;
  return out;
}

/** Barbs per side along the vane. */
export function barbCount(spec) {
  return Math.max(4, Math.round(spec.length * 100 * spec.barbDensity));
}

/**
 * Barb phase at (u, v): a barb leaves the rachis at an angle and runs toward
 * the edge and the tip, so its v grows with |u|. Integer crossings are barbs.
 */
export function barbPhase(spec, u, v) {
  const across = Math.abs(u) * spec.width * 0.5;
  const along = v * spec.length - across / Math.tan(Math.max(5, spec.barbAngle) * Math.PI / 180);
  return along * 100 * spec.barbDensity;
}

/**
 * Coverage 0…1 at (u, v), u relative to this v's vane edge (|u| = 1 on the edge).
 * Loose feathers: each barb (rnd, per barb) ends at its own length, so the edge frays.
 */
export function vaneCoverage(spec, u, v, rnd = 0.5) {
  if (v <= 0 || v >= 1) return 0;
  const { inner, outer } = vaneHalfWidths(spec, v);
  if ((u < 0 ? inner : outer) <= 0) return 0;
  const cut = 1 - spec.loose * 0.35 * rnd;
  return 1 - smoothstep(cut - 0.06, cut, Math.abs(u));
}

const hexToRgb = (h) => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];
export const rgbToHex = ([r, g, b]) => ((Math.round(clamp(r, 0, 1) * 255) << 16) | (Math.round(clamp(g, 0, 1) * 255) << 8) | Math.round(clamp(b, 0, 1) * 255));
const mixRgb = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export { hexToRgb };

/**
 * The pigment colour at (u, v), sRGB 0…1 (before barb shading).
 * u: -1 inner edge … 1 outer edge (relative to the vane at this v), v: 0 root … 1 tip.
 */
export function patternAt(spec, u, v) {
  let c = hexToRgb(spec.base);
  if (spec.tipColour != null) c = mixRgb(c, hexToRgb(spec.tipColour), smoothstep(0.25, 1, v));
  const au = Math.abs(u);
  for (const L of spec.pattern) {
    const col = L.colour != null ? hexToRgb(L.colour) : c;
    switch (L.kind) {
      case 'gradient': {
        const t = smoothstep(L.start ?? 0, L.end ?? 1, v);
        c = mixRgb(hexToRgb(L.from ?? spec.base), hexToRgb(L.to), t);
        break;
      }
      case 'bars': {
        const s = L.start ?? 0, e = L.end ?? 1;
        if (v < s || v > e) break;
        const ph = ((v - s) / (e - s)) * (L.count ?? 5) + (L.phase ?? 0) + (L.slant ?? 0) * u;
        const f = ph - Math.floor(ph);
        const w = L.width ?? 0.5;
        const m = 1 - smoothstep(w - 0.08, w + 0.08, Math.abs(f - 0.5) * 2) ;
        c = mixRgb(c, col, m * (L.amount ?? 1));
        break;
      }
      case 'spots': {
        const s = L.start ?? 0.3, e = L.end ?? 0.9, n = L.count ?? 3, size = L.size ?? 0.09;
        for (let i = 0; i < n; i++) {
          const sv = n === 1 ? (s + e) / 2 : s + ((e - s) * i) / (n - 1);
          const su = L.centre ? 0 : 0.5;
          const d = Math.hypot((au - su) * 0.5, v - sv);
          if (L.ring != null && d < size * 1.45) c = mixRgb(c, hexToRgb(L.ring), 1 - smoothstep(size * 1.2, size * 1.45, d));
          c = mixRgb(c, col, 1 - smoothstep(size * 0.75, size, d));
        }
        break;
      }
      case 'edging': {
        const w = L.width ?? 0.15;
        const m = smoothstep(1 - w - 0.05, 1 - w + 0.05, au) * (L.tipOnly ? smoothstep(0.6, 0.8, v) : 1);
        const tipM = smoothstep(1 - w * 0.7, 1, v);
        c = mixRgb(c, col, Math.max(m, tipM) * (L.amount ?? 1));
        break;
      }
      case 'tipBand': {
        const w = L.width ?? 0.15;
        c = mixRgb(c, col, smoothstep(1 - w - 0.03, 1 - w + 0.03, v) * (L.amount ?? 1));
        break;
      }
      case 'eyespot': {
        const cv = L.centre ?? 0.8, r = L.size ?? 0.18;
        const d = Math.hypot(u * 0.5, v - cv);
        if (L.ring != null) c = mixRgb(c, hexToRgb(L.ring), 1 - smoothstep(r * 1.25, r * 1.4, d));
        c = mixRgb(c, col, 1 - smoothstep(r * 0.7, r * 0.85, d));
        if (L.pupil != null) c = mixRgb(c, hexToRgb(L.pupil), 1 - smoothstep(r * 0.3, r * 0.4, d));
        break;
      }
      case 'streak': {
        const w = L.width ?? 0.25;
        c = mixRgb(c, col, (1 - smoothstep(w * 0.7, w, au)) * smoothstep(0.1, 0.3, v) * (L.amount ?? 1));
        break;
      }
      case 'outerVane':
        if (u > 0.03) c = mixRgb(c, col, L.amount ?? 1);
        break;
      case 'patch': {
        const side = L.side ?? 0;
        if (side !== 0 && Math.sign(u) !== side) break;
        const m = smoothstep((L.from ?? 0) - 0.04, (L.from ?? 0) + 0.04, v) * (1 - smoothstep((L.to ?? 1) - 0.04, (L.to ?? 1) + 0.04, v));
        c = mixRgb(c, col, m * (L.amount ?? 1));
        break;
      }
    }
  }
  return c;
}

/** The mean colour of a feather's exposed tip half (for far LOD and body vertex colours). */
export function meanColour(spec, samples = 9) {
  const acc = [0, 0, 0];
  let n = 0;
  for (let i = 0; i < samples; i++) {
    for (let j = 0; j < samples; j++) {
      const u = (i / (samples - 1)) * 1.6 - 0.8;
      const v = 0.45 + (j / (samples - 1)) * 0.5;
      const c = patternAt(spec, u, v);
      acc[0] += c[0]; acc[1] += c[1]; acc[2] += c[2];
      n++;
    }
  }
  return [acc[0] / n, acc[1] / n, acc[2] / n];
}

/** The outline as a closed polygon in the feather frame (metres): inner edge root→tip, outer edge tip→root. */
export function featherOutline(spec, segments = 24) {
  const pts = [];
  const p = [0, 0, 0];
  for (let i = 0; i <= segments; i++) {
    const v = i / segments;
    const { inner } = vaneHalfWidths(spec, v);
    rachisPoint(spec, v, p);
    pts.push([p[0] - inner * spec.width, p[1]]);
  }
  for (let i = segments; i >= 0; i--) {
    const v = i / segments;
    const { outer } = vaneHalfWidths(spec, v);
    rachisPoint(spec, v, p);
    pts.push([p[0] + outer * spec.width, p[1]]);
  }
  return pts;
}

/** Signed polygon area (shoelace), m². */
export function polygonArea(pts) {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % pts.length];
    a += x1 * y2 - x2 * y1;
  }
  return a / 2;
}
