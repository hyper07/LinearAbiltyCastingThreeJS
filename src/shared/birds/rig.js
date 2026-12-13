// The generic avian rig: one skeleton for every species, sized by its numbers.
//
// Root-local space (the bird's own): metres, +Z forward (the bill), +Y up,
// +X the bird's left. Origin = centre of mass. Bind pose = level flight with
// the wings spread flat along ±X, the tail closed behind, the legs hanging.
//
// Bones:
//   hips ─ chest ─ neck1 ─ neck2 ─ head ─ jaw, lidL, lidR, crest
//   hips ─ tail ─ rect0…rectN (one per rectrix, both sides)
//   hips ─ legL ─ ankleL ─ footL ─ toeL0…3   (and R)
//   chest ─ humerusL ─ ulnaL ─ manusL ─ primaryL0…9 (+ alula)
//                       └ secondaryL0…n, tertialL0…k ; humerusL ─ humeralL0…2   (and R)
// Each flight feather and rectrix has its own bone, so folding the wing can
// turn each feather about its root (as the follicle ligaments do in a real
// wing) and the tail can fan. Coverts ride on their flight feather's bone.
import * as THREE from 'three';
import { clamp, lerp, smoothstep, catmull, pchip } from './math.js';
import { primaryLengths, rectrixLengths } from './species.js';

const D = Math.PI / 180;
/** the eyelid shell is built rolled this far up and back (radians); a blink rolls it down */
export const LID_OPEN = 1.75;
/** how deep the eyeball's centre lies under the skin, in eye radii */
export const EYE_DEPTH = 0.6;
/** how far below the neck's axis the head's pivot (the atlas) sits, in throat radii */
export const HEAD_PIVOT_LOW = 0.35;
/** the closed tail seen from the side (round 4): each rectrix's root a step higher toward the centre
 * (× tail length) and each outer one rolled down under its neighbour (degrees at the outermost) —
 * a stack with depth, as a real closed tail and its coverts read, not a stick */
export const TAIL_STACK = 0.009;
export const TAIL_ROOF = 24;

// ------------------------------------------------------------------ body profile

/**
 * The body loft's keys from the species numbers (all metres). s ∈ [0, 1] runs
 * vent → bill base along +Z. Returns { L, keys: { s, z, y, w, rd, rv }[], bodyEnd,
 * headStart, zOf(s), frame(s) } — frame(s) interpolates the keys (Catmull-Rom).
 */
export function bodyProfile(species) {
  const b = species.body;
  if (b.outline) return keyedProfile(species);
  const L = b.length;
  const W = b.width * L; // max half width
  const dep = b.depth * L; // dorsal + ventral
  const head = b.head; // head diameter / L
  const H = (head * L) / 2; // head radius
  // (a long-headed bird — a raptor — has a head longer than it is tall: headLength / L, default = head)
  const HL = b.headLength ?? head;
  const crownK = b.crown ?? 1; // < 1 flattens the crown
  const neck = b.neck;
  const bodyEnd = clamp(1 - HL * 0.85 - neck, 0.45, 0.85);
  const headStart = 1 - HL * 0.95;
  const rd0 = dep * 0.42, rv0 = dep * 0.58 * (b.belly ?? 1);
  // feathered birds hide the neck: it tapers smoothly from the chest to the head; only long necks narrow
  // (`neckFill` 0…1: a thick-necked bird — a raptor — carries the body's girth up to the head)
  const neckW = lerp(lerp(lerp(W * 0.8, H, 0.55), H * 0.82, smoothstep(0.06, 0.18, neck)), lerp(W * 0.8, H * 1.05, 0.5), b.neckFill ?? 0);
  const neckS = (bodyEnd + headStart) / 2;
  const headRise = H * 0.35;
  const k = (s, w, rd, rv, y = 0) => ({ s, w, rd, rv, y });
  const keys = [
    k(0, W * 0.14, rd0 * 0.2, rv0 * 0.16, rd0 * 0.15),
    k(bodyEnd * 0.12, W * 0.5, rd0 * 0.48, rv0 * 0.5, rd0 * 0.08),
    k(bodyEnd * 0.32, W * 0.86, rd0 * 0.85, rv0 * 0.9),
    k(bodyEnd * 0.55, W, rd0, rv0),
    k(bodyEnd * 0.8, W * 0.96, rd0 * 0.95, rv0 * 0.92),
    k(bodyEnd, W * 0.8, rd0 * 0.82, rv0 * 0.72, headRise * 0.1),
    k(neckS, neckW, Math.max(neckW * 0.95, H * 0.7), Math.max(neckW * 1.05, H * 0.75), headRise * 0.55),
    k(headStart, H * 0.86, H * 0.86, H * 0.86, headRise * 0.9),
    k(1 - HL * 0.68, H * 0.98, H * 1.0 * crownK, H * 0.95, headRise),
    k(1 - HL * 0.42, H * 0.97, H * 0.98 * crownK, H * 0.9, headRise),
    k(1 - HL * 0.18, H * 0.78, H * 0.78 * crownK, H * 0.7, headRise * 0.95),
    k(1, Math.max(species.beak.width * 0.62, H * 0.32), Math.max(species.beak.depth * 0.6, H * 0.34), Math.max(species.beak.depth * 0.5, H * 0.28), headRise * 0.85),
  ];
  // the centre of mass sits about 45 % along the torso
  const zCm = bodyEnd * 0.47 * L;
  for (const key of keys) key.z = key.s * L - zCm;
  // resample the keys at even s so Catmull-Rom works on a uniform parameter
  const N = 48;
  const even = [];
  for (let i = 0; i <= N; i++) {
    const s = i / N;
    let j = 0;
    while (j < keys.length - 2 && keys[j + 1].s < s) j++;
    const a = keys[j], c = keys[j + 1];
    const t = clamp((s - a.s) / Math.max(1e-6, c.s - a.s), 0, 1);
    const u = t * t * (3 - 2 * t);
    even.push({ s, z: s * L - zCm, y: lerp(a.y, c.y, u), w: lerp(a.w, c.w, u), rd: lerp(a.rd, c.rd, u), rv: lerp(a.rv, c.rv, u) });
  }
  const arr = (f) => even.map(f);
  const ys = arr((e) => e.y), ws = arr((e) => e.w), rds = arr((e) => e.rd), rvs = arr((e) => e.rv);
  const frame = (s, out = {}) => {
    const t = clamp(s, 0, 1) * N;
    out.s = s;
    out.z = s * L - zCm;
    out.y = catmull(ys, t);
    out.w = Math.max(1e-5, catmull(ws, t));
    out.rd = Math.max(1e-5, catmull(rds, t));
    out.rv = Math.max(1e-5, catmull(rvs, t));
    out.n = 2.3;
    return out;
  };
  return { L, W, H, dep, rd0, rv0, keys, bodyEnd, headStart, neckS, zCm, frame, zOf: (s) => s * L - zCm };
}

/** the outline channels a keyed profile carries (fractions of body.length; n: section squareness) */
export const OUTLINE_CHANNELS = ['y', 'w', 'rd', 'rv', 'n'];

/**
 * A keyed outline (species.body.outline), the lab's way: the bird's own sagittal outline as
 * keys along s (0 vent … 1 bill base), drawn with the bird stretched straight (bind = level
 * flight, the neck in line; the perched pose raises the neck, rig `neck.carriage`):
 *   s   stations (rising), y centre-line height, rd back (dorsal) radius, rv belly (ventral)
 *       radius, w half width — all fractions of body.length; n the section's superellipse
 *       exponent (2 an ellipse, 2.3 the default, higher squarer: a raptor's flat crown);
 *   bodyEnd, neck, headStart: the landmarks the spine stations hang on; cm: the centre of
 *   mass along s (default 47 % of the torso); eye: [s, phi] where the eye sits.
 * Channels are joined by a monotone cubic (`pchip`: through every key, no overshoot), then
 * resampled evenly as the generic profile is.
 */
export function outlineCurves(outline) {
  const xs = outline.s;
  const out = {};
  for (const c of OUTLINE_CHANNELS) {
    const v = outline[c] ?? xs.map(() => (c === 'n' ? 2.3 : 0));
    if (v.length !== xs.length) throw new Error(`outline.${c}: ${v.length} keys for ${xs.length} stations`);
    out[c] = pchip(xs, v);
  }
  return out;
}

function keyedProfile(species) {
  const b = species.body;
  const O = b.outline;
  const L = b.length;
  const cv = outlineCurves(O);
  const bodyEnd = O.bodyEnd;
  const headStart = O.headStart;
  const neckS = O.neck ?? (bodyEnd + headStart) / 2;
  const N = 64;
  const even = [];
  let W = 0, rd0 = 0, rv0 = 0, H = 0;
  for (let i = 0; i <= N; i++) {
    const s = i / N;
    const e = { s, y: cv.y(s) * L, w: cv.w(s) * L, rd: cv.rd(s) * L, rv: cv.rv(s) * L, n: cv.n(s) };
    if (s === 1) {
      // the bill base: never narrower than the bill that grows from it
      // (a raptor's bill sits in its cere and bare lores: the face may end a touch inside the bill's
      // base, so no ring of skin stands out round it)
      const k = species.beak.shape === 'hook' ? 0.8 : 1;
      e.w = Math.max(e.w, species.beak.width * 0.62 * k);
      e.rd = Math.max(e.rd, species.beak.depth * 0.6 * k);
      // (a raptor's lower mandible is shallow under its deep upper one: the gape sits high)
      e.rv = Math.max(e.rv, species.beak.depth * (species.beak.shape === 'hook' ? 0.3 : 0.5) * k);
    }
    if (s <= bodyEnd) { W = Math.max(W, e.w); rd0 = Math.max(rd0, e.rd); rv0 = Math.max(rv0, e.rv); }
    if (s >= headStart) H = Math.max(H, (e.rd + e.rv) / 2, e.w);
    even.push(e);
  }
  const zCm = (O.cm ?? bodyEnd * 0.47) * L;
  for (const e of even) e.z = e.s * L - zCm;
  const arr = (f) => even.map(f);
  const ys = arr((e) => e.y), ws = arr((e) => e.w), rds = arr((e) => e.rd), rvs = arr((e) => e.rv), ns = arr((e) => e.n);
  const frame = (s, out = {}) => {
    const t = clamp(s, 0, 1) * N;
    out.s = s;
    out.z = s * L - zCm;
    out.y = catmull(ys, t);
    out.w = Math.max(1e-5, catmull(ws, t));
    out.rd = Math.max(1e-5, catmull(rds, t));
    out.rv = Math.max(1e-5, catmull(rvs, t));
    out.n = Math.max(1.5, catmull(ns, t));
    return out;
  };
  const keys = O.s.map((s) => frame(s, {}));
  return { L, W, H, dep: rd0 + rv0, rd0, rv0, keys, bodyEnd, headStart, neckS, zCm, frame, zOf: (s) => s * L - zCm, keyed: true };
}

/**
 * A point on the body surface: s along, theta round (0 = belly line, π/2 the left
 * side, π the back line, 3π/2 the right side). Superellipse sections (n = 2.3:
 * fuller than an ellipse, as feathered bodies are).
 */
export function loftPoint(profile, s, theta, out = new THREE.Vector3()) {
  const f = profile.frame(s, _fr);
  const c = Math.cos(theta), sn = Math.sin(theta);
  const e = 2 / (f.n ?? 2.3);
  const sx = Math.sign(sn) * Math.pow(Math.abs(sn), e);
  const sy = Math.sign(c) * Math.pow(Math.abs(c), e);
  const r = c > 0 ? f.rv : f.rd;
  return out.set(f.w * sx, f.y - r * sy, f.z);
}
const _fr = {};
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3();
/** Surface normal (numerical). */
export function loftNormal(profile, s, theta, out = new THREE.Vector3()) {
  const ds = 0.004, dt = 0.01;
  loftPoint(profile, Math.min(1, s + ds), theta, _a);
  loftPoint(profile, Math.max(0, s - ds), theta, _b);
  loftPoint(profile, s, theta + dt, _c);
  loftPoint(profile, s, theta - dt, _d);
  _a.sub(_b);
  _c.sub(_d);
  out.crossVectors(_c, _a).normalize();
  // the parameterisation is outward for theta increasing toward +X at the belly
  loftPoint(profile, s, theta, _b);
  const f = profile.frame(s, _fr);
  _d.set(_b.x, _b.y - f.y, 0);
  if (out.dot(_d) < 0 && _d.lengthSq() > 1e-12) out.negate();
  return out;
}

/** phi (0 belly … 1 back) and side (+1 left, -1 right) of a theta. */
export function thetaToPhi(theta) {
  const t = ((theta % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  return t <= Math.PI ? { phi: t / Math.PI, side: 1 } : { phi: (2 * Math.PI - t) / Math.PI, side: -1 };
}

// ------------------------------------------------------------------ skeleton

/** Spine bone stations along s, from the profile. */
export function spineStations(profile, eyeS = null) {
  const p = profile;
  const st = {
    tail: 0.03,
    hips: p.bodyEnd * 0.3,
    chest: p.bodyEnd * 0.78,
    neck1: p.bodyEnd * 0.98,
    neck2: (p.neckS + p.headStart) / 2,
    head: 1 - (1 - p.headStart) * 0.62,
  };
  // where the bones pivot (round 4). The stations above stay the coat's landmarks (loft.js maps the
  // lab's s onto them); the joints sit where a bird bends: the neck's base low in the shoulders,
  // the head on the atlas at the back of the skull (it pivoted mid-skull, so a head held level on
  // an upright body bent the skull itself and creased the throat), the neck evenly between
  const eye = eyeS ?? 1 - (1 - p.headStart) * 0.36;
  const head = p.headStart + (eye - p.headStart) * 0.3;
  const neck1 = p.bodyEnd * 0.93;
  st.pivot = { hips: st.hips, chest: st.chest, neck1, neck2: (neck1 + head) / 2, head };
  return st;
}

/**
 * How a species stands on a perch (pure, from its numbers): the body pitched `perchPitch`
 * nose-up about the centre of mass; the feet `legs.footZ` (× body length, default 0) ahead of
 * it, under the centre of mass; the lowest belly feathers `legs.show` tarsi above the grip
 * (0 the belly sits on the perch — kingfisher, swallow — … 1 the whole tarsus shows — a
 * robin, an owl); the heel (intertarsal joint) just under them, the tarsus leaning down and
 * forward to the toes. Returns { pitch (rad), rootY, rootZ (the root above / ahead of the
 * grip, heading frame), hip (bind, left side), heel (root-local, posed), tibio, tarsus }.
 */
export function perchStance(species, profile) {
  const L = profile.L;
  const pitch = (species.body.perchPitch ?? 40) * D;
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -pitch);
  const p = new THREE.Vector3();
  // the lowest point of the belly once pitched
  let low = 0;
  for (let s = 0.08; s <= 0.8; s += 0.02) {
    for (let th = -0.9; th <= 0.9; th += 0.15) {
      loftPoint(profile, s, th, p).applyQuaternion(q);
      low = Math.min(low, p.y);
    }
  }
  const b = species.legs.length;
  const show = species.legs.show ?? 0.6;
  const rootY = -low + show * b;
  const rootZ = -(species.legs.footZ ?? 0) * L;
  // the hip socket: mid-body, a little above the axis
  const sHip = species.legs.hipS ?? profile.bodyEnd * 0.42;
  const fh = profile.frame(sHip, {});
  const hip = new THREE.Vector3(fh.w * 0.4, fh.y + fh.rd * 0.1, fh.z);
  // grip (root-local, posed frame = heading frame here) and the heel above and behind it
  const grip = new THREE.Vector3(0, -rootY, -rootZ);
  // (the heel tucked just inside the belly feathers: only the tarsus shows)
  const hh = clamp(show * 1.04, 0.22, 0.98) * b;
  const heel = grip.clone().add(new THREE.Vector3(0, hh, -Math.sqrt(Math.max(0, b * b - hh * hh))));
  const hipPosed = hip.clone().applyQuaternion(q);
  heel.x = hip.x;
  const tibio = Math.max(hipPosed.distanceTo(heel), b * 0.5);
  return { pitch, q, rootY, rootZ, hip, heel, tibio, tarsus: b, low, show };
}

/** the phalanges' share of a toe's length (three bones; the claw grows past the last) */
export const TOE_SEGMENTS = [0.42, 0.33, 0.25];
/** tarsus radius (m) from the mass: robin 0.8 mm, eagle 8.5 mm */
export const tarsusRadius = (species) => 0.0045 * Math.pow(species.size.mass, 0.42);
/** a toe's radius (m): raptors' are thick and padded */
export const toeRadius = (species) => tarsusRadius(species) * (species.legs.feet === 'raptor' ? 0.85 : species.legs.feet === 'zygodactyl' ? 0.8 : 0.7);

/**
 * How a species' toes are laid out (yaw in degrees from forward for the left foot, + out to its
 * side; lengths × legs.toe; claw lengths × the toe). Anisodactyl (most birds): inner, middle,
 * outer forward, the hallux behind; zygodactyl (parrots): the 2nd and 3rd forward, the outer
 * (4th) and the hallux behind; owls hold the reversible outer toe back and out; kingfishers'
 * (syndactyl) middle and outer toes are joined most of their length and lie together.
 */
export function toeLayout(species) {
  const feet = species.legs.feet;
  const owl = feet === 'raptor' && (species.eye.forward ?? 0) > 0.8;
  if (feet === 'zygodactyl') return { yaw: [-14, 12, 158, -162], length: [0.9, 1, 0.92, 0.66], claw: [0.24, 0.24, 0.24, 0.26], hallux: 3 };
  if (owl) return { yaw: [-22, 0, 118, 180], length: [0.86, 1, 0.82, 0.62], claw: [0.36, 0.38, 0.34, 0.4], hallux: 3 };
  if (feet === 'raptor') return { yaw: [-26, 0, 26, 180], length: [0.8, 1, 0.78, 0.72], claw: [0.42, 0.36, 0.3, 0.5], hallux: 3 };
  if (species.id === 'kingfisher' || species.legs.syndactyl) return { yaw: [-30, 4, 14, 180], length: [0.6, 1, 0.9, 0.5], claw: [0.22, 0.22, 0.22, 0.24], hallux: 3 };
  return { yaw: [-24, 0, 24, 180], length: [0.82, 1, 0.82, 0.66], claw: [0.24, 0.22, 0.22, 0.36], hallux: 3 };
}

/**
 * Build the skeleton (bones in bind pose, positions root-local) and the
 * measurements the geometry builders need.
 */
export function createRig(species) {
  const profile = bodyProfile(species);
  const st = spineStations(profile, species.body.outline?.eye?.[0]);
  const pv = st.pivot;
  const bones = {};
  const list = [];
  const make = (name, parent, pos) => {
    const b = new THREE.Bone();
    b.name = name;
    b.userData.bind = pos.clone(); // root-local bind position
    if (parent) {
      b.position.copy(pos).sub(parent.userData.bind);
      parent.add(b);
    } else b.position.copy(pos);
    bones[name] = b;
    list.push(b);
    return b;
  };
  const fr = (s) => profile.frame(s, {});
  const at = (s, dy = 0) => {
    const f = fr(s);
    return new THREE.Vector3(0, f.y + dy, f.z);
  };
  const root = make('root', null, new THREE.Vector3());
  const hips = make('hips', root, at(pv.hips));
  const chest = make('chest', hips, at(pv.chest));
  const neck1 = make('neck1', chest, at(pv.neck1));
  const neck2 = make('neck2', neck1, at(pv.neck2));
  // (the head turns on the atlas: low and at the back of the skull, so a head bent down on an
  // upright body swings its chin in without crushing the throat)
  const fh = fr(pv.head);
  const head = make('head', neck2, new THREE.Vector3(0, fh.y - fh.rv * HEAD_PIVOT_LOW, fh.z));
  const fBill = fr(1);
  // (the gape line: a raptor's deep upper mandible takes most of the face's front, round 5)
  const billBase = new THREE.Vector3(0, fBill.y - fBill.rv * (species.beak.shape === 'hook' ? 0.05 : 0.15), fBill.z);
  make('jaw', head, billBase.clone().add(new THREE.Vector3(0, -species.beak.depth * 0.08, -species.beak.depth * 0.1)));
  make('crest', head, at(1 - (1 - profile.headStart) * 0.45, profile.H * 0.75));
  // eyes: on the side of the head, or turned to the front (owls)
  const eyes = {};
  const fwd = species.eye.forward ?? 0.15;
  // (a keyed outline says where the eye is: [s, phi])
  const eyeAt = species.body.outline?.eye;
  const sEye = eyeAt ? eyeAt[0] : lerp(1 - (1 - profile.headStart) * 0.36, 1 - (1 - profile.headStart) * 0.13, smoothstep(0.3, 1, fwd));
  const thEye = (eyeAt ? eyeAt[1] : lerp(0.6, 0.66, fwd)) * Math.PI;
  for (const side of [1, -1]) {
    const S = side > 0 ? 'L' : 'R';
    const th = side > 0 ? thEye : 2 * Math.PI - thEye;
    const surf = loftPoint(profile, sEye, th, new THREE.Vector3());
    const n = loftNormal(profile, sEye, th, new THREE.Vector3());
    const r = species.eye.radius;
    const gaze = n.clone().lerp(new THREE.Vector3(side * 0.18, 0.05, 1), clamp(fwd, 0, 1) * 0.85).normalize();
    // the eyeball sits deep, only its front cap (~0.4 of its radius) out of the skin, so it is
    // flush with the face feathers (the bare surround meets the skin there, body.js); owls'
    // look straight ahead from the hollow of the facial disc
    const centre = surf.clone().addScaledVector(n, -r * EYE_DEPTH);
    // (owls: the eyes face forward from the front of the face, a set distance apart)
    if (fwd > 0.8) { centre.x = side * (species.eye.apart != null ? species.eye.apart / 2 : Math.max(Math.abs(centre.x), profile.H * 0.32)); centre.z = surf.z; }
    const axis = new THREE.Vector3().crossVectors(gaze, new THREE.Vector3(0, 1, 0)).normalize();
    eyes[S] = { centre, gaze, radius: r, axis, s: sEye, theta: th, surfaceZ: surf.z };
  }
  // an owl's facial disc: the dish is anchored to the face, the eyes set into its hollows so
  // only their front shows (an eye in front of the dish bulged out of the side of the face)
  let disc = null;
  if (species.facialDisc) {
    disc = discFrame(species, eyes);
    for (const S of ['L', 'R']) {
      const E = eyes[S];
      E.centre.z = discDepthAt(disc, E.centre.x, E.centre.y) - E.radius * EYE_DEPTH;
    }
  }
  for (const S of ['L', 'R']) {
    const E = eyes[S];
    const lid = make(`lid${S}`, head, E.centre);
    // (body.js sets the lid's axis and angles when it builds the shell)
    lid.userData.axis = E.axis;
    lid.userData.open = 0;
    lid.userData.closed = -LID_OPEN;
  }
  // tail: the pygostyle at the top of the vent
  const f0 = fr(0.02);
  const tail = make('tail', hips, new THREE.Vector3(0, f0.y + f0.rd * (species.body.outline ? 0.8 : 0.35), f0.z));

  // rectrices: one bone each, roots fanned across the pygostyle
  const rl = rectrixLengths(species);
  const nSide = rl.length;
  const rect = [];
  const tailW = f0.w * 1.6 + species.tail.length * 0.06;
  for (let side = -1; side <= 1; side += 2) {
    for (let i = 0; i < nSide; i++) {
      const x = side * ((i + 0.5) / nSide) * tailW * 0.5;
      const b = make(`rect${side > 0 ? 'L' : 'R'}${i}`, tail, tail.userData.bind.clone().add(new THREE.Vector3(x, (nSide - i) * species.tail.length * (species.tail.stack ?? TAIL_STACK), -species.tail.length * 0.02)));
      b.userData.rectrix = { side, index: i, length: rl[i], x };
      rect.push(b);
    }
  }

  // legs: the hip socket mid-body, high in the pelvis; the "drumstick" (tibiotarsus) is sized
  // so the perched stance (perchStance) puts the heel just under the belly feathers and the
  // feet under the centre of mass — only the tarsus shows, as much as the species shows
  const legs = {};
  const legLen = species.legs.length;
  const stance = perchStance(species, profile);
  for (const side of [1, -1]) {
    const S = side > 0 ? 'L' : 'R';
    const hip = stance.hip.clone().setX(side * stance.hip.x);
    const tibio = stance.tibio;
    const leg = make(`leg${S}`, hips, hip);
    const ankle = make(`ankle${S}`, leg, hip.clone().add(new THREE.Vector3(0, -tibio, 0)));
    const foot = make(`foot${S}`, ankle, ankle.userData.bind.clone().add(new THREE.Vector3(0, -legLen, 0)));
    const toes = [];
    const lay = toeLayout(species);
    for (let i = 0; i < 4; i++) {
      const t = make(`toe${S}${i}`, foot, foot.userData.bind.clone());
      const yaw = side * lay.yaw[i] * D;
      const dir = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
      const length = species.legs.toe * lay.length[i];
      // the phalanges: three bones along the toe (so it can wrap a perch), the claw on the last
      const seg = TOE_SEGMENTS.map((f) => f * length);
      const bones = [t];
      let at0 = foot.userData.bind.clone();
      for (let k = 1; k < 3; k++) {
        at0 = at0.clone().addScaledVector(dir, seg[k - 1]);
        bones.push(make(`toe${S}${i}_${k}`, bones[k - 1], at0));
      }
      t.userData.toe = { yaw, dir, axis: new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), dir).normalize(), length, seg, bones, hallux: lay.hallux === i, claw: lay.claw[i] };
      toes.push(t);
    }
    legs[S] = { leg, ankle, foot, toes, hip, tibio, tarsus: legLen, toeRadius: toeRadius(species) };
  }

  // wings
  const pf = species.planform;
  const fS = fr(st.chest * 1.06);
  const wings = {};
  const shoulderX = fS.w * 0.78;
  const halfSpan = species.size.span / 2 - shoulderX;
  const [ah, au, am] = pf.arm.map((f) => f * halfSpan);
  const pLen = primaryLengths(species, halfSpan);
  const nP = pLen.length;
  const nS = species.wing.secondaries ?? 9;
  const nT = species.wing.tertials ?? 3;
  const secLen = pf.secondary * halfSpan;
  for (const side of [1, -1]) {
    const S = side > 0 ? 'L' : 'R';
    const sh = new THREE.Vector3(side * shoulderX, fS.y + fS.rd * 0.5, fS.z);
    const humerus = make(`humerus${S}`, chest, sh);
    const ulna = make(`ulna${S}`, humerus, sh.clone().add(new THREE.Vector3(side * ah, 0, 0)));
    const manus = make(`manus${S}`, ulna, ulna.userData.bind.clone().add(new THREE.Vector3(side * au, 0, 0)));
    const tip = manus.userData.bind.clone().add(new THREE.Vector3(side * am, 0, 0));
    const primaries = [], secondaries = [], tertials = [], humerals = [];
    // primaries along the hand, P1 at the wrist … Pn at the tip
    for (let i = 0; i < nP; i++) {
      const t = 0.04 + 0.96 * (i / Math.max(1, nP - 1));
      const pos = manus.userData.bind.clone().lerp(tip, t).add(new THREE.Vector3(0, 0, -am * 0.02));
      const b = make(`primary${S}${i}`, manus, pos);
      const x = i / Math.max(1, nP - 1);
      // spread angle (from the span toward the trailing edge), degrees
      const open = lerp(pf.fan[0], pf.fan[1], Math.pow(x, 0.85));
      b.userData.feather = { group: 'primary', index: i, length: pLen[i], open, fold: 3 + (nP - 1 - i) * 0.9, rank: i };
      primaries.push(b);
    }
    // secondaries along the forearm, S1 at the wrist … Sn at the elbow
    for (let i = 0; i < nS; i++) {
      const t = 0.97 - 0.92 * (i / Math.max(1, nS - 1));
      const pos = ulna.userData.bind.clone().lerp(manus.userData.bind, t).add(new THREE.Vector3(0, 0, -au * 0.03));
      const b = make(`secondary${S}${i}`, ulna, pos);
      const x = i / Math.max(1, nS - 1);
      b.userData.feather = { group: 'secondary', index: i, length: secLen * (1 - 0.06 * x), open: lerp(pf.fan[0] - 8, pf.fan[0] - 2, x) - 4, fold: lerp(160, 168, x), rank: nP + i };
      secondaries.push(b);
    }
    for (let i = 0; i < nT; i++) {
      const t = 0.12 - 0.1 * (i / Math.max(1, nT - 1));
      const pos = ulna.userData.bind.clone().lerp(manus.userData.bind, t).add(new THREE.Vector3(0, 0, -au * 0.02));
      const b = make(`tertial${S}${i}`, ulna, pos);
      b.userData.feather = { group: 'tertial', index: i, length: secLen * (0.92 - 0.12 * i), open: pf.fan[0] + 4 + i * 4, fold: 170 + i * 2, rank: nP + nS + i };
      tertials.push(b);
    }
    for (let i = 0; i < 3; i++) {
      const t = 0.85 - 0.35 * i;
      const pos = sh.clone().lerp(ulna.userData.bind, t).add(new THREE.Vector3(0, 0, -ah * 0.05));
      const b = make(`humeral${S}${i}`, humerus, pos);
      b.userData.feather = { group: 'humeral', index: i, length: secLen * (0.78 - 0.12 * i), open: pf.fan[0] + 10 + i * 6, fold: 8 + i * 5, rank: nP + nS + nT + i };
      humerals.push(b);
    }
    const alula = make(`alula${S}`, manus, manus.userData.bind.clone().add(new THREE.Vector3(side * am * 0.05, 0, am * 0.05)));
    alula.userData.feather = { group: 'alula', index: 0, length: pLen[nP - 1] * 0.22, open: -18, fold: -2, rank: nP + nS + nT + 4 };
    wings[S] = { humerus, ulna, manus, alula, primaries, secondaries, tertials, humerals, shoulder: sh, tip, lengths: { humerus: ah, ulna: au, manus: am, secondary: secLen } };
  }

  // the folded wing leans out with the flank: from the shoulder down to where the body is widest
  // (and 30° further out than that: lying flat on the widest flank, the wing stood edge-on
  // from behind, a plank beside the body; leaning out it shows as a wing from every side)
  // (the lean is capped so the folded wing's trailing edge stands at most half a body width off
  // the flank: an eagle's long arm leaned 30° out hung beside it like a cape)
  const lean = Math.min(30, Math.atan2(profile.W * 0.5, secLen) / D);
  const foldRoll = 90 - Math.atan2(Math.max(0, profile.W - shoulderX), secLen * 0.8) / D - 2 - lean;
  root.updateMatrixWorld(true);
  // the middle of the head (the old head station), for cameras and attention: bind, root-local
  const headCentre = at(st.head);
  const skeleton = new THREE.Skeleton(list);
  const index = Object.fromEntries(list.map((b, i) => [b.name, i]));
  return { species, profile, stations: st, bones, list, index, skeleton, root, wings, legs, eyes, disc, rectrices: rect, tail, halfSpan, billBase, nP, nS, nT, foldRoll, stance, headCentre };
}

// ------------------------------------------------------------------ an owl's facial disc

/**
 * The facial disc's frame: centre (between and a little below the eyes, a touch in front of
 * the face), half width W and half height H (m). Shared by body.js (the dish), coat.js (its
 * feathers) and the coat's "inside the disc" test.
 */
export function discFrame(species, eyes) {
  const fd = species.facialDisc;
  const L = eyes.L, R = eyes.R;
  const c = new THREE.Vector3((L.centre.x + R.centre.x) / 2, (L.centre.y + R.centre.y) / 2 - fd.height * 0.08, (L.surfaceZ + R.surfaceZ) / 2 + L.radius * 0.25);
  return { c, W: fd.width / 2, H: fd.height / 2, height: fd.height, tilt: fd.tilt ?? 0 };
}

/** The heart outline's radius factor at angle a (notch over the bill, point at the chin). */
export function discHeart(a) {
  const sa = Math.sin(a), ca = Math.cos(a);
  return 1 - 0.22 * Math.pow(Math.max(0, sa), 10) - 0.18 * Math.pow(Math.max(0, -sa), 2) * (1 - Math.abs(ca));
}

/**
 * A point of the dish at (r 0 centre … 1 rim, a angle round the face): a hollow round each
 * eye, a ridge down the middle to the bill, the ruff raised at the rim, wrapping round the
 * head's sides.
 */
export function discPoint(disc, r, a, out = new THREE.Vector3()) {
  const { c, W, H, height } = disc;
  const sa = Math.sin(a), ca = Math.cos(a);
  const R = discHeart(a);
  const x = ca * W * R * r;
  const y = sa * H * R * r * (sa < 0 ? 1.12 : 1);
  const dish = -height * 0.13 * (1 - r * r);
  const ridge = height * 0.11 * Math.exp(-Math.pow(x / (W * 0.16), 2)) * (1 - r * 0.6) * (sa < 0.3 ? 1 : 0.4);
  const ruff = height * 0.08 * smoothstep(0.82, 1, r);
  // the dish bends back round the head's sides, and (less) over the forehead and under the chin,
  // so in profile its rim runs into the crown and the throat instead of standing off as a plate
  const wrap = -height * 0.32 * Math.pow(Math.abs(ca) * r, 2.4) - height * (sa < 0 ? 0.26 : 0.18) * Math.pow(Math.abs(sa) * r, 2.2);
  // (round 5, facialDisc.tilt: the face held upright — the chin's deeper wrap leaned the whole dish
  // back at the bottom, so the owl seemed to look down its bill)
  const tilt = -(disc.tilt ?? 0) * y;
  return out.set(c.x + x, c.y + y, c.z + dish + ridge + ruff + wrap + tilt);
}

/** (r, a) of a face point (x, y) in the disc's frame. */
export function discPolar(disc, x, y) {
  const xx = (x - disc.c.x) / disc.W;
  const yy = (y - disc.c.y) / (disc.H * (y < disc.c.y ? 1.12 : 1));
  const a = Math.atan2(yy, xx);
  return { r: Math.hypot(xx, yy) / discHeart(a), a };
}

/** z of the dish's surface in front of (x, y). */
export function discDepthAt(disc, x, y) {
  const { r, a } = discPolar(disc, x, y);
  return discPoint(disc, Math.min(r, 1), a, _discP).z;
}
const _discP = new THREE.Vector3();

// ------------------------------------------------------------------ the pose

/** A pose: every number a controller may set. The rig reads it in applyPose. */
export function createPose() {
  const wing = () => ({ elev: 0, sweep: 0, twist: 0, fold: 1, fan: 0.5, lift: 0, strokeAxis: null });
  return {
    hips: { pitch: 0, roll: 0, crouch: 0 },
    chest: { pitch: 0, breath: 0 },
    head: { yaw: 0, pitch: 0, roll: 0 },
    neck: { pitch: 0, extend: 0, carriage: 0 },
    jaw: 0,
    // the throat feathers puffed out (0…1): a calling bird's swelling throat (hero coat)
    throat: 0,
    crest: 0,
    blink: 0,
    fluff: 0,
    tail: { pitch: 0, yaw: 0, fan: 0, lift: 0 },
    wingL: wing(),
    wingR: wing(),
    legs: { mode: 'hang', footL: new THREE.Vector3(), footR: new THREE.Vector3(), grip: 0, spread: 0, up: new THREE.Vector3(0, 1, 0), tuck: 0, radius: null },
    shake: 0,
  };
}

const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler();
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const qAxis = (axis, a, out = new THREE.Quaternion()) => out.setFromAxisAngle(axis, a);
/** mirror a left-side rotation for the right side (reflection across x = 0) */
const mirrorQ = (q) => q.set(q.x, -q.y, -q.z, q.w);

// fold targets for the arm (degrees, about the wing's normal; + toward the trailing edge)
const ARM_SPREAD = { h: 12, e: -26, w: 12 };
const ARM_FOLD = { h: 78, e: -156, w: 166 };
const FOLD_ROLL = 76; // the folded wing lies against the flank (leaning out with it)
/** how the neck's carriage is shared over neck1, neck2, head (sums to 0: the head's angle is kept) */
export const CARRIAGE = [0.6, 0.4, -1];
/** how a head turn (yaw, pitch, roll) and a neck pitch are shared over neck1, neck2, head (each sums to 1) */
export const NECK_SHARE = { yaw: [0.3, 0.38, 0.32], pitch: [0.3, 0.36, 0.34], roll: [0.25, 0.35, 0.4], neck: [0.3, 0.3, 0.4] };

function wingBones(rig, S, w) {
  const W = rig.wings[S];
  const side = S === 'L' ? 1 : -1;
  const f = clamp(w.fold, 0, 1);
  // the arm folds in its own plane; the hand lags the elbow a little (it folds last)
  const fh = smoothstep(0, 0.8, f), fe = smoothstep(0.05, 0.9, f), fw = smoothstep(0.15, 1, f);
  const ch = lerp(ARM_SPREAD.h, ARM_FOLD.h, fh) * D + w.sweep;
  const ce = lerp(ARM_SPREAD.e, ARM_FOLD.e, fe) * D;
  const cw = lerp(ARM_SPREAD.w, ARM_FOLD.w, fw) * D;
  const roll = (w.elev + w.lift) - (rig.foldRoll ?? FOLD_ROLL) * D * smoothstep(0.2, 0.95, f);
  // shoulder: roll about the body axis, then the in-plane angle, then the twist about the span
  const q = W.humerus.quaternion;
  qAxis(Z, roll, q);
  if (w.strokeAxis) {
    // hover: the stroke turns about a given axis (body space), the arm stays straight
    qAxis(w.strokeAxis, w.sweep, _q2);
    q.premultiply(_q2);
    q.multiply(qAxis(Y, ch - w.sweep, _q));
  } else q.multiply(qAxis(Y, ch, _q));
  q.multiply(qAxis(X, w.twist, _q));
  qAxis(Y, ce, W.ulna.quaternion);
  qAxis(Y, cw, W.manus.quaternion);
  if (side < 0) { mirrorQ(q); mirrorQ(W.ulna.quaternion); mirrorQ(W.manus.quaternion); }
  // feathers: each turns about its root from its bind angle to the posed one
  const fan = clamp(w.fan, 0, 1.2);
  const spreadMid = (rig.species.planform.fan[0] + rig.species.planform.fan[1]) / 2;
  const groups = [W.primaries, W.secondaries, W.tertials, W.humerals];
  for (const g of groups) {
    for (const b of g) {
      const F = b.userData.feather;
      // closed (one surface) ↔ open (fingers apart)
      const spreadAng = F.group === 'primary' ? lerp(spreadMid + (F.open - spreadMid) * 0.72, F.open, Math.min(1, fan)) + (fan > 1 ? (F.open - spreadMid) * (fan - 1) : 0) : F.open;
      const ang = lerp(spreadAng, F.fold, F.group === 'primary' ? fw : fe);
      qAxis(Y, (ang - F.bindAngle) * D, b.quaternion);
      if (side < 0) mirrorQ(b.quaternion);
    }
  }
  const A = W.alula.userData.feather;
  qAxis(Y, (lerp(A.open, A.fold, fw) - A.bindAngle) * D, W.alula.quaternion);
  if (side < 0) mirrorQ(W.alula.quaternion);
}

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _hip = new THREE.Vector3(), _ank = new THREE.Vector3(), _legD = new THREE.Vector3();
const _m = new THREE.Matrix4(), _mi = new THREE.Matrix4(), _pq = new THREE.Quaternion(), _down = new THREE.Vector3(0, -1, 0), _dp = new THREE.Vector3(), _ds = new THREE.Vector3(), _aim = new THREE.Vector3();

/** root-local position of a bone (needs fresh world matrices) */
function localPos(rig, bone, out) {
  _mi.copy(rig.root.matrixWorld).invert();
  return out.setFromMatrixPosition(_m.multiplyMatrices(_mi, bone.matrixWorld));
}
function localQuat(rig, bone, out) {
  _mi.copy(rig.root.matrixWorld).invert();
  _m.multiplyMatrices(_mi, bone.matrixWorld);
  _m.decompose(_dp, out, _ds);
  return out;
}

/** Aim a bone's bind direction (−Y, the leg hanging) at a root-local direction. */
function aimBone(rig, bone, dirLocal) {
  localQuat(rig, bone.parent, _pq);
  _aim.copy(dirLocal).normalize().applyQuaternion(_pq.invert());
  bone.quaternion.setFromUnitVectors(_down, _aim);
}

function legIK(rig, S, target, pose) {
  const L = rig.legs[S];
  rig.root.updateMatrixWorld(true);
  localPos(rig, L.leg, _hip);
  const a = L.tibio, b = L.tarsus;
  const d = _legD.copy(target).sub(_hip);
  let dist = d.length();
  const maxR = (a + b) * 0.999;
  if (dist > maxR) { d.multiplyScalar(maxR / dist); dist = maxR; }
  if (dist < Math.abs(a - b) + 1e-5) dist = Math.abs(a - b) + 1e-5;
  // the intertarsal joint ("ankle", seen as a backward knee) bends back
  const cosA = clamp((a * a + dist * dist - b * b) / (2 * a * dist), -1, 1);
  const ang = Math.acos(cosA);
  const dir = d.clone().normalize();
  // bend plane: contains the leg line and the bird's back direction (−Z)
  const back = new THREE.Vector3(0, 0, -1).applyQuaternion(_q.setFromAxisAngle(X, pose.hips.pitch));
  const n = new THREE.Vector3().crossVectors(dir, back);
  if (n.lengthSq() < 1e-8) n.set(1, 0, 0);
  n.normalize();
  const toKnee = dir.clone().applyAxisAngle(n, ang);
  _ank.copy(_hip).addScaledVector(toKnee, a);
  aimBone(rig, L.leg, toKnee);
  L.leg.updateMatrixWorld(true);
  aimBone(rig, L.ankle, _w.copy(_hip).add(d).sub(_ank));  // (d is its own vector: _w is free here)
  L.ankle.updateMatrixWorld(true);
  // the foot: toes level on the perch (pose.legs.up), facing the bird's heading
  localQuat(rig, L.ankle, _pq);
  const up = pose.legs.up;
  const fwd = new THREE.Vector3(0, 0, 1);
  fwd.sub(_v.copy(up).multiplyScalar(fwd.dot(up))).normalize();
  const m = new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(up, fwd), up, fwd);
  const qWorld = new THREE.Quaternion().setFromRotationMatrix(m);
  L.foot.quaternion.copy(_pq.invert().multiply(qWorld));
}

/**
 * Apply a pose to the rig's bones. Call once per frame after a controller has
 * written the pose. Legs: 'hang' (bind), 'tuck' (flight), 'ik' (feet at
 * pose.legs.footL/R, root-local).
 */
export function applyPose(rig, pose) {
  const B = rig.bones;
  const P = pose;
  qAxis(X, -P.hips.pitch, B.hips.quaternion);
  B.hips.quaternion.multiply(qAxis(Z, P.hips.roll + P.shake * 0.25, _q));
  B.hips.position.copy(B.hips.userData.bind).y -= P.hips.crouch;
  qAxis(X, -P.chest.pitch, B.chest.quaternion);
  B.chest.scale.setScalar(1 + P.chest.breath * 0.025);
  // a head turn is spread over the whole neck (round 4: the head took half of it at one joint, so
  // the skin and the coat over it creased there); the shoulders and the body stay still
  const yaw = P.head.yaw, pitch = P.head.pitch, roll = P.head.roll;
  const neckShare = NECK_SHARE.neck;
  const neckBones = [B.neck1, B.neck2, B.head];
  // carriage: the perched neck's S — the base of the neck raised, the head turned back down by
  // as much (the shares sum to 0), so the head keeps its angle and only its place moves: up
  // over the breast and back toward the shoulders (`neck.carriage`, radians, + raises)
  const car = P.neck.carriage ?? 0;
  const neckP = [P.neck.pitch * neckShare[0] + car * CARRIAGE[0], P.neck.pitch * neckShare[1] + car * CARRIAGE[1], P.neck.pitch * neckShare[2] + car * CARRIAGE[2]];
  for (let i = 0; i < 3; i++) {
    _e.set(-(pitch * NECK_SHARE.pitch[i] + neckP[i]), yaw * NECK_SHARE.yaw[i], roll * NECK_SHARE.roll[i] + (i === 2 ? P.shake * 0.6 : 0), 'YXZ');
    neckBones[i].quaternion.setFromEuler(_e);
  }
  B.neck2.position.copy(B.neck2.userData.bind).sub(B.neck1.userData.bind).multiplyScalar(1 + P.neck.extend);
  qAxis(X, clamp(P.jaw, 0, 1) * 22 * D, B.jaw.quaternion);
  qAxis(X, -clamp(P.crest, -0.3, 1.2) * 55 * D, B.crest.quaternion);
  for (const S of ['L', 'R']) {
    const lid = B[`lid${S}`];
    if (lid) qAxis(lid.userData.axis, lid.userData.open + (lid.userData.closed - lid.userData.open) * clamp(P.blink, 0, 1), lid.quaternion);
  }
  // tail: cock up/down, swing, fan
  qAxis(X, P.tail.pitch, B.tail.quaternion); // + cocks the tail up
  B.tail.quaternion.multiply(qAxis(Y, P.tail.yaw, _q));
  const sp = rig.species.tail.shape;
  const maxFan = sp === 'graduated' || sp === 'streamers' ? 6 : sp === 'forked' ? 8 : 9;
  // closed, the rectrices still fan a little and lie like a shallow roof: each outer one a
  // touch further out and rolled down under its neighbour, so the stack reads as feathers
  // (stepped tips, overlapping edges) from above and below, not as one board
  const restFan = rig.species.tail.closedFan ?? 1.5;
  const fanK = clamp(P.tail.fan, 0, 1);
  for (const b of rig.rectrices) {
    const R = b.userData.rectrix;
    const n = rig.rectrices.length / 2;
    const ang = R.side * ((R.index + 0.5) / n) * n * lerp(restFan, maxFan, fanK) * D;
    qAxis(Y, -ang, b.quaternion);
    // (tail.roof, round 5: a species' own roof angle — a deep closed tail in profile)
    b.quaternion.multiply(qAxis(Z, -R.side * (R.index / n) * (rig.species.tail.roof ?? TAIL_ROOF) * D * (1 - 0.7 * fanK), _q));
    b.quaternion.multiply(qAxis(X, -P.tail.lift * (R.index / n) * 0.2, _q));
  }
  wingBones(rig, 'L', P.wingL);
  wingBones(rig, 'R', P.wingR);
  // legs
  const legs = P.legs;
  if (legs.mode === 'ik') {
    legIK(rig, 'L', legs.footL, P);
    legIK(rig, 'R', legs.footR, P);
  } else {
    for (const S of ['L', 'R']) {
      const L = rig.legs[S];
      // tucked: thigh swung forward/up, tarsus folded back under the belly feathers
      const t = legs.mode === 'tuck' ? 1 : legs.tuck;
      qAxis(X, -t * 70 * D, L.leg.quaternion);
      qAxis(X, t * 140 * D, L.ankle.quaternion);
      L.foot.quaternion.identity();
    }
  }
  // toes: each phalanx bends about the toe's own axis; gripping, they wrap the perch (its radius,
  // pose.legs.radius, else about half a toe): the bend at each joint is the arc its segments
  // make round a cylinder whose curvature along the toe is cos² of the toe's angle to the perch
  for (const S of ['L', 'R']) {
    const tr = rig.legs[S].toeRadius ?? 0;
    for (const toe of rig.legs[S].toes) {
      const T = toe.userData.toe;
      if (!T.axis) continue;
      const g = clamp(legs.grip, 0, 1);
      const R = Math.max(1e-4, (legs.radius ?? T.length * 0.55) + tr);
      const c2 = Math.max(0.25, Math.cos(T.yaw) ** 2);
      const seg = T.seg ?? [T.length];
      const tuck = legs.mode === 'tuck' ? 1 : 0;
      for (let k = 0; k < (T.bones?.length ?? 1); k++) {
        const b = T.bones ? T.bones[k] : toe;
        // the arc to this joint: half the segment before it and half the one after (the first
        // starts tangent on top of the perch), capped so a long toe on a thin twig still closes
        const arc = ((k > 0 ? seg[k - 1] : 0) + seg[k]) / 2;
        const wrap = Math.min(1.1, (arc * c2) / R);
        const open = k === 0 ? -0.18 : -0.06;
        const curl = lerp(open, wrap, g) + tuck * (k === 0 ? 0.5 : 0.45);
        b.quaternion.setFromAxisAngle(T.axis, curl);
        if (k === 0 && legs.spread) b.quaternion.premultiply(_q.setFromAxisAngle(Y, T.yaw * legs.spread * 0.35));
      }
    }
  }
}

/** Mark each feather bone's bind angle (degrees) once the geometry has been built in it. */
export function setBindAngles(rig, which = 'spread') {
  for (const S of ['L', 'R']) {
    const W = rig.wings[S];
    for (const g of [W.primaries, W.secondaries, W.tertials, W.humerals, [W.alula]]) for (const b of g) b.userData.feather.bindAngle = which === 'spread' ? b.userData.feather.open : b.userData.feather.fold;
  }
}

export { mirrorQ, ARM_SPREAD, ARM_FOLD, FOLD_ROLL };

const _hm = new THREE.Matrix4(), _hq = new THREE.Quaternion(), _he = new THREE.Euler(), _hx = new THREE.Vector3(), _hy = new THREE.Vector3(), _hz = new THREE.Vector3();
/**
 * Head angles (pose.head yaw / pitch / roll, before the neck's own pitch is taken
 * off) that point the bill along `dir` with the head's up as close to `up` as it
 * can be — both in root-local space. This is head stabilisation: give it the
 * world's forward and up seen from the body, and the eyes stay level whatever
 * the body does.
 */
export function headAngles(dir, up, out = { yaw: 0, pitch: 0, roll: 0 }) {
  _hz.copy(dir).normalize();
  _hx.crossVectors(up, _hz);
  if (_hx.lengthSq() < 1e-8) _hx.set(1, 0, 0);
  _hx.normalize();
  _hy.crossVectors(_hz, _hx);
  _hm.makeBasis(_hx, _hy, _hz);
  _he.setFromQuaternion(_hq.setFromRotationMatrix(_hm), 'YXZ');
  out.yaw = _he.y;
  out.pitch = -_he.x;
  out.roll = _he.z;
  return out;
}
