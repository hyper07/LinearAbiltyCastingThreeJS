// The body loft in Feather Lab's terms, over any kit species: a port of the lab's
// bird/loft.ts (ttillberg's codevember-2026/12 "Feather", MIT — src/shared/feather/LICENSE)
// that feeds the lab's feather layout (coat.js) with the kit's own body profile.
//
// Loft space as in the lab: (s, ang). s runs 0 at the tail root to sMax = 10 at the bill
// base; ang 0 is the belly line, PI the back line, PI/2 the bird's left flank (+X). The lab
// numbers its eleven sections by body landmark, so its s is NOT even along the body: a
// whole section fits under the chin. Kit s (0 vent … 1 bill base, rig.js bodyProfile) is
// mapped onto lab s through the same landmarks (spine stations and the eye), so every
// range the lab's layout names in s (the crown, the nape, the throat, the flanks) lands on
// the same part of any bird.
//
// Space is "lab units": the kit's metres times `unit` (k), chosen so the mid torso has the
// lab hummingbird's girth (mean radius 0.239). The lab's distances (feather widths, the
// odometer step, fuzz heights, clearances) then mean the same thing on every species, and
// coat.js scales the finished geometry back to metres (× 1/k).
//
// Additions over the lab: `toKit(s)` / `toLab(s01)`, `radius(s)` (mean section radius, the
// kit's feather size follows it), `skinOf(s01)` (the kit's spine binding).
import * as THREE from 'three';
import { loftPoint } from './rig.js';
import { spineSkin } from './body.js';
import { clamp, lerp, smoothstep, DEG } from './math.js';

/** the lab hummingbird's mid-torso mean section radius, in its units */
export const LAB_TORSO_RADIUS = 0.239;
/** lab s of the landmarks the kit's stations map onto: tail, hips, chest, neck1, neck2, head, eye */
const LAB_KNOTS = [0, 0.3, 1.9, 4.1, 5.3, 5.95, 6.55, 7.8, 10];

const torsoRadius = (profile) => {
  const f = profile.frame(profile.bodyEnd * 0.55, {});
  return (f.w + (f.rd + f.rv) / 2) / 2;
};

/**
 * The folded wing's strip on the body, in lab loft terms (see Loft.wingUV): from/to =
 * [lab s, degrees round from the belly line] of its shoulder and rump ends, width =
 * half-widths at the shoulder / widest / rump (lab units), height = bulge, cross = where
 * the free primary tips meet over the tail ([z behind the tail root, x], lab units).
 * The lab's own hummingbird numbers, stretched by how broad this species' wing is.
 */
export function restWingDef(rig, loft) {
  const sp = rig.species;
  const st = rig.stations;
  const W = rig.wings.L;
  const k = loft.unit;
  // how wide the folded wing lies on the flank: the secondaries' length against the body's girth
  const chord = (W.lengths.secondary * k) / LAB_TORSO_RADIUS;
  const wide = clamp(chord / 1.13, 0.85, 1.45);
  const R = sp.plumage.restWing ?? {};
  const from = R.from ?? [loft.toLab(lerp(st.chest, st.neck1, 0.83)), 93];
  const to = R.to ?? [0.6, 147];
  const width = (R.width ?? [0.05, 0.105, 0.04]).map((w) => w * wide);
  return { from, to, width, height: (R.height ?? 0.034) * wide, wide };
}

export class Loft {
  /**
   * rig: the kit rig (createRig). options.unit: lab units per metre (default: the torso
   * normalised to the lab's).
   */
  constructor(rig, { unit } = {}) {
    this.rig = rig;
    this.species = rig.species;
    this.profile = rig.profile;
    this.unit = unit ?? LAB_TORSO_RADIUS / torsoRadius(rig.profile);
    this.sMax = 10;
    const st = rig.stations;
    const kit = [0, st.tail, st.hips, st.chest, st.neck1, st.neck2, st.head, rig.eyes.L.s, 1];
    for (let i = 1; i < kit.length; i++) kit[i] = Math.max(kit[i], kit[i - 1] + 1e-3);
    kit[kit.length - 1] = Math.max(1, kit[kit.length - 2] + 1e-3);
    this.kitKnots = kit;
    this.labKnots = LAB_KNOTS;
    this._a = new THREE.Vector3();
    this._b = new THREE.Vector3();
    this._c = new THREE.Vector3();
    this._f = {};
    this.front = null;
    this.rest = null; // set by setRest (coat.js) before the wing strip is used
  }

  /** lab s → kit s (0 vent … 1 bill base) */
  toKit(s) {
    const L = this.labKnots, K = this.kitKnots;
    const x = clamp(s, 0, this.sMax);
    let i = 0;
    while (i < L.length - 2 && x > L[i + 1]) i++;
    return lerp(K[i], K[i + 1], (x - L[i]) / (L[i + 1] - L[i]));
  }

  /** kit s → lab s */
  toLab(s01) {
    const L = this.labKnots, K = this.kitKnots;
    const x = clamp(s01, 0, 1);
    let i = 0;
    while (i < K.length - 2 && x > K[i + 1]) i++;
    return lerp(L[i], L[i + 1], (x - K[i]) / (K[i + 1] - K[i]));
  }

  /** mean section radius at s, lab units */
  radius(s) {
    const f = this.profile.frame(this.toKit(s), this._f);
    return ((f.w + (f.rd + f.rv) / 2) / 2) * this.unit;
  }

  center(s, out) {
    const f = this.profile.frame(this.toKit(s), this._f);
    return out.set(0, f.y * this.unit, f.z * this.unit);
  }

  /** axis direction (toward the head) at s */
  axis(s, out) {
    this.center(Math.min(s + 0.02, this.sMax), out);
    this.center(Math.max(s - 0.02, 0), this._c);
    return out.sub(this._c).normalize();
  }

  point(s, ang, out) {
    const s01 = this.toKit(s);
    loftPoint(this.profile, s01, ang, out).multiplyScalar(this.unit);
    // the folded wings: pushed straight out from the axis
    if (this.rest) {
      const h = this.wingBulge(s, ang);
      if (h > 0) {
        const f = this.profile.frame(s01, this._f);
        const cy = f.y * this.unit;
        const l = Math.hypot(out.x, out.y - cy) || 1;
        const k = 1 + h / l;
        out.set(out.x * k, cy + (out.y - cy) * k, out.z);
      }
    }
    return out;
  }

  surface(s, ang, out) {
    const e = 0.01;
    const s0 = clamp(s, 0, this.sMax);
    this.point(s0, ang, out.p);
    const sa = Math.max(s0 - e, 0);
    const sb = Math.min(s0 + e, this.sMax);
    this.point(sb, ang, this._a).sub(this.point(sa, ang, this._b)); // d/ds, toward the head
    this.point(s0, ang + e, this._b).sub(this.point(s0, ang - e, this._c)); // d/dang
    out.n.crossVectors(this._b, this._a).normalize();
    // tangent toward the tail, orthogonal to the normal
    out.t.copy(this._a).multiplyScalar(-1);
    out.t.addScaledVector(out.n, -out.t.dot(out.n)).normalize();
    return out;
  }

  // --- the folded wing, as a strip of the body ------------------------------------------
  // Wing space: u runs 0 at the shoulder to 1 at the rump end of the strip, v runs -1 at
  // its leading (belly-side) edge to +1 at its trailing (back-side) edge.

  setRest(rest) {
    this.rest = rest;
    this.front = null;
  }

  wingHalfWidth(u) {
    const [w0, w1, w2] = this.rest.width;
    return u < 0.35 ? lerp(w0, w1, smoothstep(0, 0.35, u)) : lerp(w1, w2, smoothstep(0.35, 1, u));
  }

  /** Half-width of the strip as an angle round the body at s. */
  wingHalfAngle(s, u) {
    const f = this.profile.frame(this.toKit(s), this._f);
    const r = ((f.w + (f.rd + f.rv) / 2) / 2) * this.unit;
    return this.wingHalfWidth(u) / Math.max(r, 0.03);
  }

  /** Where a point of the loft sits in wing space (either side). v is unbounded. */
  wingUV(s, ang) {
    const R = this.rest;
    const TAU = Math.PI * 2;
    let a = ((ang % TAU) + TAU) % TAU;
    if (a > Math.PI) a = TAU - a;
    const u = (R.from[0] - s) / (R.from[0] - R.to[0]);
    const uc = clamp(u, 0, 1);
    const centre = lerp(R.from[1], R.to[1], uc) * DEG;
    return { u, v: (a - centre) / this.wingHalfAngle(s, uc) };
  }

  /** The loft coordinates of a wing-space point; sign +1 = left wing, -1 = right. */
  wingAt(u, v, sign) {
    const R = this.rest;
    const s = lerp(R.from[0], R.to[0], u);
    const a = lerp(R.from[1], R.to[1], clamp(u, 0, 1)) * DEG + v * this.wingHalfAngle(clamp(s, 0, this.sMax), clamp(u, 0, 1));
    return { s, ang: sign > 0 ? a : Math.PI * 2 - a };
  }

  wingBulge(s, ang) {
    const { u, v } = this.wingUV(s, ang);
    if (u <= 0 || u >= 1 || Math.abs(v) >= 1) return 0;
    const k = 1 - v * v;
    return this.rest.height * smoothstep(0, 0.1, u) * (1 - smoothstep(0.8, 1, u)) * k * k;
  }

  /** Distance along the belly line from the tail to s. */
  frontLength(s) {
    const N = 20;
    if (!this.front) {
      this.front = [0];
      for (let i = 1; i <= this.sMax * N; i++) this.front.push(this.front[i - 1] + this.point(i / N, 0, this._a).distanceTo(this.point((i - 1) / N, 0, this._b)));
    }
    const x = clamp(s, 0, this.sMax) * N;
    const i = Math.min(Math.floor(x), this.front.length - 2);
    return lerp(this.front[i], this.front[i + 1], x - i);
  }

  /** The s that lies `length` along the belly line: the inverse of frontLength. */
  frontAt(length) {
    this.frontLength(0);
    const f = this.front;
    let lo = 0;
    let hi = f.length - 1;
    if (length <= 0) return 0;
    if (length >= f[hi]) return this.sMax;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (f[m] <= length) lo = m;
      else hi = m;
    }
    return (lo + (length - f[lo]) / Math.max(f[hi] - f[lo], 1e-9)) / 20;
  }

  /** The kit's spine binding at a lab s: { bones: [i×4], weights: [w×4] }. */
  skin(s) {
    return this.skinOf(this.toKit(s));
  }

  /** The kit's spine binding at a kit s (0…1). */
  skinOf(s01, v = 0) {
    const sk = spineSkin(this.rig, clamp(s01, 0, 1), v);
    const bones = [0, 0, 0, 0], weights = [0, 0, 0, 0];
    let sum = 0;
    for (let i = 0; i < Math.min(4, sk.length); i++) {
      bones[i] = sk[i][0];
      weights[i] = sk[i][1];
      sum += sk[i][1];
    }
    for (let i = 0; i < 4; i++) weights[i] /= sum || 1;
    return { bones, weights };
  }

  /** −1 (belly line) … 1 (back line): how high a point (lab units) lies in its section */
  vOfPoint(p, s01 = this.sOfPoint(p)) {
    const f = this.profile.frame(s01, this._f);
    const dy = p.y / this.unit - f.y;
    return clamp(dy / (dy < 0 ? f.rv : f.rd), -1, 1);
  }

  /** the kit's spine binding of a point in lab units (where it lies along and up the body) */
  skinAt(p) {
    const s01 = this.sOfPoint(p);
    return this.skinOf(s01, this.vOfPoint(p, s01));
  }

  /** kit s of a point in lab units (the kit loft runs straight along z) */
  sOfPoint(p) {
    return clamp((p.z / this.unit + this.profile.zCm) / this.profile.L, 0, 1);
  }

  /** 0 at the bill, 1 at the tail root: the coordinate the ruffle wave travels along. */
  bodyCoord(s) {
    return 1 - clamp(s / this.sMax, 0, 1);
  }
}
