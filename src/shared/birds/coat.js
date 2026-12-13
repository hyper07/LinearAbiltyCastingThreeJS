// The hero plumage: Feather Lab's feather layout, ported from its bird/plumageGeometry.ts
// (ttillberg's codevember-2026/12 "Feather", MIT — src/shared/feather/LICENSE) and
// generalised from its one hummingbird to every kit species.
//
// All feathers are real geometry: small cupped cards for the contour feathers and scales,
// blades for remiges and rectrices, merged into skinned buffers; every vertex knows its
// feather's root and hinge so the vertex shader (plumageMaterial.js) can lift the feather
// off the skin (ruffle) before skinning. The parts, as in the lab:
//   addContour   odometer rows of equal "feathers from the bill", a brick walk from the
//                belly line, widths graded across tract borders, each feather aimed at the
//                surface under its tip plus a tilt (it rides over bulges), tousle, clumps,
//                strays, a haircut where a species has one; every vertex skinned where it lies
//   addGorget    scales in concentric arcs about the chin (the hummingbird's gorget and any
//                look flagged `arcs: true`)
//   addRestWing  the folded wing you see at rest: tracts planted on a strip of the body loft
//                and skinned to the spine (it cannot come away from the body from any angle);
//                the real wing (addWing, on the kit's wing bones) is folded away inside the
//                body until it spreads (aData.y wing ids 2/3 rest, 4/5 real)
//   addTail      the rectrices on their bones
//   buildFuzz    shells of hair between and over the contour feathers
// What the kit adds: species looks (featherShape.js specs) turned into lab looks
// (`coatLooks`), sizes from the body's girth, the kit's atlas tiles for patterned feathers
// (streaks, spots, bars, edging: aTuv), the owl's facial disc as radiating feathers, the
// bare face of a parrot, crests, the alula and the arm's leading edge.
//
// Units: the builder works in lab units (Loft.unit per metre, the torso normalised to the
// lab's) and build() returns metres.
import * as THREE from 'three';
import { Loft, restWingDef } from './loft.js';
import { discPoint, discPolar, discHeart } from './rig.js';
import { lookAt as kitLookAt } from './species.js';
import { isBare, bareDist, lookColours } from './body.js';
import { featherSurface } from './feather.js';
import { plumageTiles } from './plumage.js';
import { clamp, DEG, lerp, mulberry32, noise1, smoothstep } from './math.js';

export const CH_NONE = 0;
export const CH_GORGET = 1;
export const CH_CROWN = 2;
export const CH_FLIGHT = 3;
export const CH_FUZZ = 4;
// wing ids, stored in the body-coordinate slot (anything above 1 samples the lift profile at its end)
export const WING_REST_L = 2;
export const WING_REST_R = 3;
export const WING_REAL_L = 4;
export const WING_REAL_R = 5;

const SIDES = ['L', 'R'];
const sideSign = (s) => (s === 'L' ? 1 : -1);
const col = (hex) => new THREE.Color(hex);
const NO_TILE = { rect: null };

// ------------------------------------------------------------------ builder

class Builder {
  constructor() {
    this.pos = [];
    this.nor = [];
    this.uv = [];
    this.root = [];
    this.hinge = [];
    this.data = [];
    this.iriN = [];
    this.cBase = [];
    this.cTip = [];
    this.cIri = [];
    this.cIri2 = [];
    this.tuv = [];
    this.si = [];
    this.sw = [];
    this.idx = [];
    this.S = new THREE.Vector3();
    this.H = new THREE.Vector3();
    this.P = new THREE.Vector3();
    this.Nv = new THREE.Vector3();
    this.In = new THREE.Vector3();
  }

  get count() {
    return this.pos.length / 3;
  }

  /** the per-vertex attributes every feather shares (colours, data, skin) */
  push(f, P, Nv, In, H, uvx, uvy, tu, tv) {
    this.pos.push(P.x, P.y, P.z);
    this.nor.push(Nv.x, Nv.y, Nv.z);
    this.uv.push(uvx, uvy);
    this.root.push(f.root.x, f.root.y, f.root.z);
    this.hinge.push(H.x, H.y, H.z);
    this.data.push(f.rand, f.coord, f.gain, f.channel);
    this.iriN.push(In.x, In.y, In.z);
    this.cBase.push(f.base.r, f.base.g, f.base.b, f.iriStrength / 4);
    this.cTip.push(f.tip.r, f.tip.g, f.tip.b, f.loose);
    this.cIri.push(f.iri.r, f.iri.g, f.iri.b, f.iriPower / 32);
    this.cIri2.push(f.iri2.r, f.iri2.g, f.iri2.b, f.cover);
    // the atlas: tile uv and the feather's tint; a negative tint = the tile's alpha cuts it too
    if (f.tile?.rect) {
      const [u0, v0, u1, v1] = f.tile.rect;
      this.tuv.push(lerp(u0, u1, clamp(tu, 0, 1)), lerp(v0, v1, clamp(tv, 0, 1)), (f.tint ?? 1) * (f.tile.alpha ? -1 : 1));
    } else this.tuv.push(-1, -1, 1);
    const sk = f.skinAt ? f.skinAt(P) : f;
    this.si.push(...sk.bones);
    this.sw.push(...sk.weights);
  }

  /** A feather card (the lab's Builder.add, verbatim in shape). */
  add(f) {
    const { cols, rows } = f;
    const S = this.S.crossVectors(f.normal, f.dir).normalize(); // across the vane
    const H = this.H.crossVectors(f.dir, f.normal).normalize(); // +angle lifts the tip
    const start = this.count;
    const hw = f.width / 2;
    const tk = f.tile?.k ?? 0.5;
    for (let r = 0; r < rows; r++) {
      const last = r === rows - 1;
      // short cards: quill, widest point, shoulder of the tip, tip. Blades: evenly spaced.
      const v = f.scallop ? r / (rows - 1) : rows === 4 ? [0, 0.5, 0.82, 0.965][r] : Math.pow(r / (rows - 1), 0.9);
      // outline: narrow quill, widest at the middle, then a superellipse closes the tip
      const pw = lerp(1.25, 2.1, f.round);
      const tipT = clamp((v - 0.5) / 0.5, 0, 1);
      const close = Math.pow(Math.max(1 - Math.pow(tipT, pw), 0), 1 / pw);
      let prof = f.scallop ? 1 : rows === 4 ? lerp(0.5, 1, smoothstep(0, 0.5, v)) * close : lerp(0.4, 1, smoothstep(0, f.widen ?? 0.12, v)) * (last ? 0.42 : Math.pow(Math.max(1 - Math.pow(clamp((v - 0.8) / 0.2, 0, 1), 2.2), 0), 0.45));
      // (kit) lanceolate feathers (an eagle's hood, hackles): the vane narrows steadily to a point
      if (f.point > 0 && !f.scallop) prof *= lerp(1, Math.pow(1 - smoothstep(0.28, 1, v), 0.85), f.point);
      for (let c = 0; c < cols; c++) {
        const u = cols === 1 ? 0 : (c / (cols - 1)) * 2 - 1;
        const side = u < 0 ? 1 - f.asym : 1 + f.asym;
        let x = u * hw * prof * side;
        // the tip row bows forward so the outline reads round
        const vv = last && !f.scallop ? v + (1 - v) * (1 - u * u) : v;
        let along = vv * f.length;
        if (f.scallop) {
          // lower half a slightly waisted rectangle, upper half swept into a semicircle whose
          // rim is the last row: the rows above the middle slide from one to the other
          const k = clamp((v - 0.5) / 0.5, 0, 1);
          const al = (u * Math.PI) / 2;
          x = lerp(u * hw * lerp(0.72, 1, Math.min(v / 0.5, 1)), Math.sin(al) * hw, k);
          along = lerp(Math.min(v, 0.5) * f.length, 0.5 * f.length + Math.cos(al) * 0.5 * f.length, k);
        }
        const drop = f.cup * hw * (u * prof) * (u * prof) + f.curl * f.length * vv * vv;
        this.P.copy(f.root).addScaledVector(S, x).addScaledVector(f.dir, along).addScaledVector(f.normal, -drop);
        this.Nv.copy(f.normal).addScaledVector(S, 2 * f.cup * u * prof).addScaledVector(f.dir, 2 * f.curl * vv);
        // the platelet normal follows the curl of the vane, so a scale shades as a little dome
        this.In.copy(f.iriNormal).addScaledVector(S, 0.3 * f.cup * u * prof).addScaledVector(f.dir, 0.1 * (vv - 0.6)).normalize();
        // soft feathers shade as one coat, not as separate plates
        if (f.skinNormal) this.Nv.normalize().lerp(f.skinNormal, lerp(0.45, 0.8, Math.min(f.loose * 2, 1)));
        this.Nv.normalize();
        // scallops carry their true shape in uv (the shader draws the ridges and the rim from it)
        const ux = f.scallop ? x / hw : u, uy = f.scallop ? along / f.length : vv;
        this.push(f, this.P, this.Nv, this.In, H, ux, uy, 0.5 + 0.5 * (x / hw) * tk, along / f.length);
      }
    }
    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < cols - 1; c++) {
        const a = start + r * cols + c;
        const b = a + cols;
        this.idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  }

  /**
   * A feather from the kit's atlas: its tile's own surface (featherSurface: the outline,
   * cup and rachis bow its painting was made for) in a frame o + C·x + A·y + N·z (lab
   * units), with the lab's attributes. uv = (−1 inner … +1 outer vane edge, 0 root … 1 tip).
   */
  addSurface(f, S, o, A, C, N, kL, ws) {
    const start = this.count;
    const row = S.across + 1;
    const pts = S.positions.map(([x, y, z]) => o.clone().addScaledVector(C, x * kL * ws).addScaledVector(A, y * kL).addScaledVector(N, z * kL));
    const H = this.H.crossVectors(A, N).normalize();
    const flip = new THREE.Vector3().crossVectors(C, A).dot(N) < 0;
    const ta = new THREE.Vector3(), tc = new THREE.Vector3();
    for (let i = 0; i <= S.along; i++) {
      for (let j = 0; j <= S.across; j++) {
        const k = i * row + j;
        ta.subVectors(pts[Math.min(i + 1, S.along) * row + j], pts[Math.max(i - 1, 0) * row + j]);
        tc.subVectors(pts[i * row + Math.min(j + 1, S.across)], pts[i * row + Math.max(j - 1, 0)]);
        this.Nv.crossVectors(tc, ta);
        if (this.Nv.lengthSq() < 1e-14) this.Nv.copy(N);
        this.Nv.normalize();
        if (this.Nv.dot(N) < 0) this.Nv.negate();
        if (f.skinNormal) this.Nv.lerp(f.skinNormal, lerp(0.3, 0.7, Math.min(f.loose * 2, 1))).normalize();
        this.In.copy(f.iriNormal ?? this.Nv).addScaledVector(C, 0.15 * ((j / S.across) * 2 - 1)).normalize();
        const [tu, tv] = S.uvs[k];
        this.push(f, pts[k], this.Nv, this.In, H, (j / S.across) * 2 - 1, tv, tu, tv);
      }
    }
    for (let i = 0; i < S.along; i++) {
      for (let j = 0; j < S.across; j++) {
        const a = start + i * row + j, b = a + 1, c = a + row, d = c + 1;
        if (flip) this.idx.push(a, c, b, b, c, d);
        else this.idx.push(a, b, c, b, d, c);
      }
    }
  }

  /** a tube (the arm's leading edge), every ring collapsing to its own bone's root */
  addTube(f, path, radii, rootsOf, skinOf, sides = 6) {
    const start = this.count;
    const up = new THREE.Vector3(0, 1, 0);
    const a = new THREE.Vector3(), b = new THREE.Vector3(), t = new THREE.Vector3();
    for (let i = 0; i < path.length; i++) {
      t.copy(path[Math.min(path.length - 1, i + 1)]).sub(path[Math.max(0, i - 1)]).normalize();
      a.crossVectors(t, up);
      if (a.lengthSq() < 1e-6) a.set(1, 0, 0);
      a.normalize();
      b.crossVectors(a, t).normalize();
      const g = { ...f, root: rootsOf(i), ...skinOf(i) };
      for (let j = 0; j <= sides; j++) {
        const ang = (j / sides) * Math.PI * 2;
        this.Nv.copy(a).multiplyScalar(Math.cos(ang)).addScaledVector(b, Math.sin(ang));
        this.P.copy(path[i]).addScaledVector(this.Nv, radii[i]);
        this.push(g, this.P, this.Nv, this.Nv, t, (j / sides) * 2 - 1, i / (path.length - 1), 0, 0);
      }
    }
    for (let i = 0; i < path.length - 1; i++) {
      for (let j = 0; j < sides; j++) {
        const p = start + i * (sides + 1) + j;
        this.idx.push(p, p + 1, p + sides + 1, p + 1, p + sides + 2, p + sides + 1);
      }
    }
  }

  /** the finished geometry, scaled from lab units to metres */
  build(scale = 1) {
    const g = new THREE.BufferGeometry();
    const f32 = (a, n, k = 1) => {
      const arr = new Float32Array(a.length);
      for (let i = 0; i < a.length; i++) arr[i] = a[i] * k;
      return new THREE.BufferAttribute(arr, n);
    };
    const u16n = (a, n) => {
      const arr = new Uint16Array(a.length);
      for (let i = 0; i < a.length; i++) arr[i] = Math.round(clamp(a[i], 0, 1) * 65535);
      return new THREE.BufferAttribute(arr, n, true);
    };
    const i16n = (a, n) => {
      const arr = new Int16Array(a.length);
      for (let i = 0; i < a.length; i++) arr[i] = Math.round(clamp(a[i], -1, 1) * 32767);
      return new THREE.BufferAttribute(arr, n, true);
    };
    g.setAttribute('position', f32(this.pos, 3, scale));
    g.setAttribute('normal', i16n(this.nor, 3));
    g.setAttribute('uv', f32(this.uv, 2));
    g.setAttribute('aRoot', f32(this.root, 3, scale));
    g.setAttribute('aHinge', i16n(this.hinge, 3));
    g.setAttribute('aData', f32(this.data, 4));
    g.setAttribute('aIriN', i16n(this.iriN, 3));
    g.setAttribute('aBase', u16n(this.cBase, 4));
    g.setAttribute('aTip', u16n(this.cTip, 4));
    g.setAttribute('aIri', u16n(this.cIri, 4));
    g.setAttribute('aIri2', u16n(this.cIri2, 4));
    g.setAttribute('aTuv', f32(this.tuv, 3));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(this.si), 4));
    g.setAttribute('skinWeight', u16n(this.sw, 4));
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(this.idx), 1));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}

// ------------------------------------------------------------------ species looks → lab looks

/** the lab's look of a contour feather is this many mean section radii wide (its body: 0.03 at 0.239) */
const WIDTH_K = 0.1255;

/**
 * Feather Lab looks for a kit species: each body look of `species.plumage.looks` (a
 * featherShape.js spec: base, tipColour, loose, tip, iridescence, pattern) turned into the
 * lab's FeatherLook fields (aspect, rowStep, tilt, lift, cup, round, structural colour,
 * jitter, sparkle, fuzz, fine, channel), plus `size` (width in units of WIDTH_K × the local
 * radius) and `tile` (the atlas tile when the look carries a pattern). A look may override
 * any of them in `look.lab`; `arcs: true` lays it out in arcs about the chin (addGorget).
 */
export function coatLooks(species, atlas) {
  const out = {};
  const pitch = (species.body.perchPitch ?? 40) * DEG;
  // the lab's aims are given for its upright perched bird: turn them into the kit's level bind pose
  const aimBind = (a) => {
    const c = Math.cos(pitch), s = Math.sin(pitch);
    return [a[0], a[1] * c - a[2] * s, a[1] * s + a[2] * c];
  };
  for (const [name, L] of Object.entries(species.plumage.looks)) {
    const loose = L.loose ?? 0.35;
    const scale = L.tip === 'scale';
    const arcs = !!L.arcs;
    const ir = L.iridescence;
    const tile = L.pattern?.length && atlas?.tiles[`look.${name}`] ? atlas.tiles[`look.${name}`] : null;
    // Feather Lab's soft feathers are dark at the root (grey down) and take their colour toward
    // the tip; the part that shows is the tip, so where the rows part the coat reads deep
    const tipHex = L.tipColour ?? L.base;
    const rootHex = scale ? L.base : col(L.base).lerp(col(tipHex), 0.3).multiplyScalar(0.36).getHex();
    const look = {
      name,
      base: rootHex,
      tip: tipHex,
      iri: ir ? ir.colour : 0xffffff,
      iriGraze: ir ? ir.graze ?? ir.colour : 0xffffff,
      iriStrength: ir ? ir.strength * (scale ? 0.95 : 0.28) : 0,
      iriPower: scale ? (arcs ? 4.2 : 5) : 6.5,
      iriAlign: scale ? (arcs ? 0.74 : 0.8) : 0,
      iriAim: scale ? aimBind(arcs ? [0, -0.5, 0.87] : [0, -0.24, 1]) : null,
      jitter: scale ? (arcs ? 0.34 : 0.55) : 0.5,
      sparkle: scale && arcs ? 0 : 0.5,
      loose: scale ? Math.min(loose, 0.12) : loose,
      size: arcs ? 2.05 : scale ? 1.1 : lerp(1, 1.2, loose),
      aspect: arcs ? 1.0 : scale ? 1.3 : lerp(1.9, 2.7, loose),
      rowStep: scale ? (arcs ? 0.3 : 0.34) : lerp(0.33, 0.24, loose),
      tilt: scale ? (arcs ? 8 : 10) : lerp(10, 12, loose),
      lift: scale ? (arcs ? 0.5 : 0.4) : lerp(0.8, 1.3, loose),
      cup: scale ? 0.5 : lerp(0.35, 0.18, loose),
      round: scale ? 1 : lerp(0.8, 0.55, loose),
      spacing: scale ? (arcs ? 0.6 : 0.8) : 0.6,
      fuzz: scale ? (arcs ? 0 : 0.45) : smoothstep(0.15, 0.75, loose) * 0.85 + 0.12,
      fine: scale,
      crisp: L.crisp ?? false,
      arcs,
      arcHue: L.arcHue ?? null,
      channel: arcs ? 'gorget' : scale ? 'crown' : null,
      tile,
      ...(L.lab ?? {}),
    };
    // (an aim given in look.lab is in the lab's frame too)
    if (L.lab?.iriAim) look.iriAim = aimBind(L.lab.iriAim);
    out[name] = look;
  }
  return out;
}

// ------------------------------------------------------------------ helpers (as in the lab)

const aimV = new THREE.Vector3();
/** Platelet normal: n pulled toward the look's aim, plus per-feather noise when rng is given. */
function iriNormal(out, n, look, rng) {
  out.copy(n);
  if (look.iriAim) out.lerp(aimV.set(look.iriAim[0], look.iriAim[1], look.iriAim[2]).normalize(), look.iriAlign).normalize();
  if (!rng) return out;
  out.x += (rng() - 0.5) * look.jitter;
  out.y += (rng() - 0.5) * look.jitter;
  out.z += (rng() - 0.5) * look.jitter;
  return out.normalize();
}

/** The folded wing stands a little off the body: the coat just under its leading edge (and a touch behind it) sits in its shadow. */
function wingShadow(loft, s, a) {
  const { u, v } = loft.wingUV(s, a);
  if (u < 0.08 || u > 1.05) return 1;
  const along = smoothstep(0.08, 0.3, u) * (1 - smoothstep(0.9, 1.05, u));
  const under = smoothstep(-2.0, -1.05, v) * (1 - smoothstep(-0.75, -0.55, v));
  const behind = smoothstep(1.6, 1.0, v) * (1 - smoothstep(0.7, 0.9, -v + 1.6));
  return 1 - along * Math.max(0.62 * under, v > 0.8 ? 0.25 * behind : 0);
}

/** Pigment value, gold wash and glitter strength at a point of the coat. */
function toneAt(sh, look, sj, phi) {
  // value: darker down the flanks and under the body, with slow mottling over it all
  let shade = 1 + sh.patch * (0.6 * noise1(sj * 2.7, 5) + 0.6 * noise1(phi * 8 + sj * 1.3, 6));
  let gold = 0;
  // glitter comes in patches: whole clumps of feathers catch the light, their neighbours stay dark
  const glit = look.fine ? 1 : lerp(0.12, 1.7, smoothstep(-0.25, 0.45, 0.7 * noise1(sj * 6.1 + phi * 9, 41) + 0.6 * noise1(phi * 21 - sj * 3.3, 42)));
  if (!look.fine) {
    gold = look.iriStrength > 0 && sj < 6 ? smoothstep(0.05, 0.6, 0.7 * noise1(sj * 3.4 + phi * 5, 31) + 0.5 * noise1(phi * 13 - sj * 2, 32)) * sh.goldAmount : 0;
    const body = 1 - smoothstep(4.6, 5.6, sj);
    shade *= lerp(1, sh.flank, body * smoothstep(0.2, 0.55, phi) * (1 - smoothstep(0.72, 0.95, phi)));
    shade *= lerp(1, sh.under, smoothstep(2.6, 0.5, sj) * (1 - smoothstep(0.4, 0.7, phi)));
  }
  return { shade, gold, glit };
}

function specFromLook(look, rng, shade = 1, gold = 0, goldHex = 0x6a6420, glit = 1) {
  const j = (0.8 + rng() * 0.4) * shade;
  const iri = col(look.iri).lerp(col(look.iriGraze), rng() * rng() * 0.45);
  return {
    base: col(look.base).multiplyScalar(j),
    tip: col(look.tip).lerp(col(goldHex), gold * rng()).multiplyScalar(j),
    iri,
    iri2: col(look.iriGraze),
    iriStrength: look.iriStrength * lerp(0.75 + rng() * 0.5, 2.6 * Math.pow(rng(), 2.5), look.sparkle ?? 0) * (1 + gold * 1.5) * glit,
    iriPower: look.iriPower * (0.8 + rng() * 0.5),
    loose: look.loose ?? 0,
    round: look.round,
    point: look.point ?? 0,
    cup: look.cup,
    channel: look.channel === 'gorget' ? CH_GORGET : look.channel === 'crown' ? CH_CROWN : CH_NONE,
    tint: j,
    tile: look.tile ? { rect: look.tile.rect, k: (look.tile.spec.width * 0.5) / look.tile.xMax } : NO_TILE,
  };
}

const DEFAULT_SHADING = { flank: 0.85, under: 0.88, patch: 0.14, gold: 0x6a6420, goldAmount: 0 };

/**
 * How unruly the coat is. Feather Lab's numbers were tuned for a hummingbird, whose crown
 * stands up in a ragged haircut; most birds lie sleek. Every species starts sleek
 * (TOUSLE_SLEEK) and names where it is ruffled in `plumage.tousle`:
 *   crown     the lab's haircut on the hind crown (0 … 1), crownMix the look mixed into it
 *   head      rows broken by gaps and clumps on the crown and nape (lab: 1)
 *   stray     how many strays stand off the coat (× the lab's 3.5 % × looseness)
 *   jitter    how far each soft feather is off in tilt, yaw, roll and size (lab: 1)
 *   clump     how much whole patches lean together (lab: 1)
 *   scapular  the long scapulars' extra lift over the shoulder (lab: 1)
 *   regions   [{ band | blob (as markings), …any of the above }], later entries win
 */
export const TOUSLE_SLEEK = { crown: 0, crownMix: null, head: 0, stray: 0.15, jitter: 0.45, clump: 0.35, scapular: 0.35 };
const TOUSLE_KEYS = ['crown', 'head', 'stray', 'jitter', 'clump', 'scapular'];

/** The tousle numbers at a point of the body (kit s 0 vent … 1 bill base, phi 0 belly … 1 back). */
export function tousleAt(species, s01, phi, out = {}) {
  const T = species.plumage.tousle ?? {};
  for (const k of TOUSLE_KEYS) out[k] = T[k] ?? TOUSLE_SLEEK[k];
  out.crownMix = T.crownMix ?? null;
  for (const r of T.regions ?? []) {
    let inside = false;
    if (r.band) {
      const [s0, s1, p0, p1] = r.band;
      inside = s01 >= s0 && s01 <= s1 && phi >= p0 && phi <= p1;
    } else if (r.blob) {
      const [cs, cp, rs, rp] = r.blob;
      inside = ((s01 - cs) / rs) ** 2 + ((phi - cp) / rp) ** 2 <= 1;
    }
    if (inside) for (const k of TOUSLE_KEYS) if (r[k] != null) out[k] = r[k];
  }
  return out;
}

/**
 * Where a straight feather of `len` from `root` along `dir` first comes within `clear` of a
 * point (an eye): the length to stop it at, or `len` when it passes clear (all lab units).
 */
export function clipShaft(root, dir, len, centre, clear) {
  const ox = centre.x - root.x, oy = centre.y - root.y, oz = centre.z - root.z;
  const b = ox * dir.x + oy * dir.y + oz * dir.z;
  const c = ox * ox + oy * oy + oz * oz - clear * clear;
  if (c <= 0) return 0; // the root itself is inside
  const disc = b * b - c;
  if (disc <= 0 || b <= 0) return len;
  const t0 = b - Math.sqrt(disc);
  return t0 < len ? t0 : len;
}

// ------------------------------------------------------------------ the coat

/**
 * Contour feathers and scales over the whole loft.
 *
 * Rows are not loft rings. Walking from the bill to the tail in fine steps, every
 * direction around the body keeps its own odometer and starts a new row each time
 * it has travelled one row pitch of whatever tract it is in. Row r is then the
 * closed curve through every direction's r-th mark: a line of equal "feathers
 * from the bill". Rows stay evenly spaced on both the inside and the outside of
 * the neck's bend, and big body feathers come round less often than small face
 * feathers. Each row is then walked sideways from the belly line, both ways,
 * dropping a feather every feather-pitch, odd rows half a pitch off: bricks,
 * exact on the throat and breast where it shows, drifting gently toward the back.
 */
function addContour(b, ctx, rng) {
  const { loft, species, looks, sizeAt, lookOf, eyes, eyeR, shading: sh } = ctx;
  const sfc = { p: new THREE.Vector3(), n: new THREE.Vector3(), t: new THREE.Vector3() };
  const sfc2 = { p: new THREE.Vector3(), n: new THREE.Vector3(), t: new THREE.Vector3() };
  const skinN = new THREE.Vector3();
  const tmpA = new THREE.Vector3();
  const tmpB = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const nrm = new THREE.Vector3();
  const iriN = new THREE.Vector3();
  const root = new THREE.Vector3();
  const TAU = Math.PI * 2;
  const tz = {};
  const arcsLook = Object.values(looks).find((l) => l.arcs) ?? null;
  const prof = loft.profile;
  const disc = species.facialDisc;
  const phiOf = (ang) => {
    const a = ((ang % TAU) + TAU) % TAU;
    return a <= Math.PI ? a / Math.PI : (TAU - a) / Math.PI;
  };
  const skinAt = (p) => loft.skinAt(p);
  /** the lab s reached walking `dist` (lab units) from sj back toward the tail over the surface */
  const backAlong = (sj, a, dist) => {
    let s = sj, left = dist;
    loft.point(s, a, tmpA);
    for (let i = 0; i < 96 && left > 0 && s > 0; i++) {
      const ds = Math.min(0.06, s);
      const d = tmpA.distanceTo(loft.point(s - ds, a, tmpB));
      if (d >= left) return Math.max(s - (ds * left) / Math.max(d, 1e-9), 0);
      left -= d;
      s -= ds;
      tmpA.copy(tmpB);
    }
    return Math.max(s, 0);
  };

  // --- pass 1: odometers. rowS[r][bin] = the s at which direction `bin` starts its r-th row
  const BINS = 240;
  const COARSE = 40;
  const acc = new Float32Array(BINS).fill(1e9); // everything is due a first row at the bill
  const count = new Uint16Array(BINS);
  const rowS = [];
  const cS = new Float32Array(COARSE + 1);
  // the pitch per direction changes slowly: looked up again every 0.01 of s
  const pitchS = new Float32Array(BINS).fill(-1);
  const pitchV = new Float32Array(BINS);
  const FINE = 0.001; // travel per step on the fastest side
  let s = loft.sMax - 0.015;
  while (s > 0.03) {
    let maxS = 0;
    for (let k = 0; k <= COARSE; k++) {
      const a = (k / COARSE) * TAU;
      cS[k] = loft.point(Math.min(s + 0.01, loft.sMax), a, tmpA).distanceTo(loft.point(s - 0.01, a, tmpB)) / 0.02;
      maxS = Math.max(maxS, cS[k]);
    }
    const ds = FINE / maxS;
    for (let i = 0; i < BINS; i++) {
      const f = (i / BINS) * COARSE;
      const k = Math.min(Math.floor(f), COARSE - 1);
      if (pitchS[i] < 0 || Math.abs(pitchS[i] - s) > 0.01) {
        const z = sizeAt(s, phiOf((i / BINS) * TAU));
        pitchV[i] = z.width * z.aspect * z.look.rowStep;
        pitchS[i] = s;
      }
      const pitch = pitchV[i];
      acc[i] += lerp(cS[k], cS[k + 1], f - k) * ds;
      if (acc[i] >= pitch) {
        acc[i] = Math.min(acc[i] - pitch, pitch * 0.5);
        const r = count[i]++;
        (rowS[r] ??= new Float32Array(BINS).fill(NaN))[i] = s;
      }
    }
    s -= ds;
  }

  // --- pass 2: walk each row sideways from the belly line and plant feathers
  const P0 = new THREE.Vector3();
  const P1 = new THREE.Vector3();
  const plant = (sj, a) => {
    const phi = phiOf(a);
    const s01 = loft.toKit(sj);
    // a bare face (macaw) and an owl's facial disc (addFacialDisc) carry no coat
    // (round 5: `face.soft` — an eagle's lores — fades the coat out over the patch's edge instead:
    // the feathers shorten and thin toward it, a few bristles stand on the skin inside)
    const fs = species.face?.soft ?? 0;
    let bareK = 1;
    if (fs > 0) {
      const d = bareDist(species, s01, phi);
      if (d < 1) {
        const e = smoothstep(0.3, 1, d);
        if (rng() > (species.face.bristles ?? 0) * e) return;
        bareK = lerp(0.24, 0.45, e);
      } else if (d < 1 + fs) {
        const f = smoothstep(1, 1 + fs, d);
        if (rng() > lerp(0.55, 1, f)) return;
        bareK = lerp(0.45, 1, f);
      }
    } else if (isBare(species, s01, phi)) return;
    loft.surface(sj, a, sfc);
    if (disc && ctx.inDisc(sfc.p)) return;
    // (the eye sits EYE_DEPTH radii under the skin: roots come right up to its rim)
    for (const e of eyes) if (sfc.p.distanceTo(e) < eyeR * 0.92) return;
    // the folded wings are feathered separately (addRestWing); the coat stops at their edge
    const wuv = loft.wingUV(sj, a);
    // (but flank fluff drapes over its bend: soft feathers spill onto the leading edge near the wrist)
    const inWing = wuv.u > 0.04 && wuv.u < 0.97 && Math.abs(wuv.v) < 0.9;
    const drape = inWing && wuv.v < -0.3 && wuv.u < 0.5 && 0.5 + 0.5 * noise1(sj * 53 + a * 91, 77) < 0.75 * smoothstep(-0.3, -0.75, wuv.v) * (1 - smoothstep(0.32, 0.5, wuv.u));
    if (inWing && !drape) return;
    // ragged tract borders: look the feather itself up with a little jitter
    // (kit: its look is the one under its TIP, the part of it that shows, so a marking's edge lies
    // where the species draws it; its size is the root's)
    const sjit = (rng() - 0.5) * 0.06, pjit = clamp(phi + (rng() - 0.5) * 0.012, 0, 1), rnd = rng();
    const atRoot = sizeAt(sj + sjit, pjit, rnd);
    // (round 5: walked along the surface — lab s is not even along a kit body (an eagle's head
    // packs the lab's neck-to-eye landmarks into a few cm), so a step from the root's local speed
    // overshot down the neck: hood feathers behind the eye took the brown under the hood's edge
    // and were aimed at the wrong place)
    // (looked up where the tip really lies — at 0.6 of the length, a hood's feathers carried
    // their white out over the brown below in a spiky fringe)
    let sized = { ...sizeAt(backAlong(sj, a, atRoot.width * atRoot.aspect * 0.92) + sjit, pjit, rnd), width: atRoot.width };
    // (round 5) a look with `overhang` (an eagle's hood) keeps its own colour where its tips reach
    // over the next tract: the edge is its own pointed hackles lying out over the other colour,
    // `overhang` × longer, not the other tract's feathers rooted under it
    let over = 1;
    if (atRoot.look.overhang && sized.look !== atRoot.look) {
      sized = { ...atRoot };
      over = atRoot.look.overhang * (0.85 + 0.3 * rng());
    }
    const width = sized.width;
    const tousle = tousleAt(species, s01, phi, tz);
    // the haircut (species with `tousle.crown`, the hummingbird): on the top and back of the head the
    // dark feathers do not lie on the skull, they stand up and back, uneven, with the crown scales
    // glinting underneath. Strongest on the hind crown, fading toward the forehead, the nape and
    // down over the eye; flat and sleek on the forehead.
    const rise = Math.pow(1 - smoothstep(7.1, 9.0, sj), 1.4);
    const hair = smoothstep(0.56, 0.86, phi) * rise * smoothstep(6.25, 7.0, sj) * tousle.crown;
    const sleek = smoothstep(0.5, 0.8, phi) * smoothstep(8.5, 9.2, sj);
    // so half of what would be crown scales up there are dark standing feathers instead
    let look = sized.look;
    if (tousle.crown > 0 && tousle.crownMix && looks[tousle.crownMix] && look.channel === 'crown' && sj < 8.5 && rng() < 0.5 * smoothstep(0.7, 0.9, phi)) look = looks[tousle.crownMix];
    const standing = look.fine ? 0 : hair;
    // and nothing up there is regular: rows broken by gaps, clumps that lean together
    const unruly = look.fine || look.crisp ? 0 : smoothstep(6.0, 6.7, sj) * smoothstep(0.35, 0.6, phi) * (0.35 + 0.65 * rise) * tousle.head;
    const clump = noise1(sj * 11 + phi * 37, 51) * tousle.clump;
    if (unruly > 0 && clump > 0.45 && rng() < 0.4 * unruly) return;
    // the gorget is laid out on its own, in arcs around the chin (addGorget)
    if (look.arcs) return;
    // and nothing beside it leans in over its edge: the feathers right along its sides are left
    // out, the next ones lie flat, so no other colour shows inside it
    const G = arcsLook;
    const beside = G && sj > 4.6 && sj < 8.2 && phi < 0.5 ? (lookOf(sj, Math.max(phi - 0.035, 0)) === G ? 2 : lookOf(sj, Math.max(phi - 0.08, 0)) === G ? 1 : 0) : 0;
    if (beside === 2) return;
    // nor does anything under its lower rim stand up through it: the collar feathers the last
    // rows of scales lie on are pressed flat
    const under = G && beside === 0 && sj > 4.2 && sj < 5.6 && phi < 0.4 && lookOf(sj + 0.5, phi) === G;
    const tone = toneAt(sh, look, sj, phi);
    const { gold, glit } = tone;
    const shade = tone.shade * wingShadow(loft, sj, a);
    // (kit) a feather on a colour border lies flat and straight, so the two tracts overlap in a
    // clean edge instead of one colour's feathers flaring out over the other's
    const across = width / Math.max(loft.radius(sj) * Math.PI, 1e-3);
    const border = atRoot.look !== sized.look || lookOf(sj, phi + across) !== look || lookOf(sj, Math.max(phi - across, 0)) !== look ? 1 : 0;
    const J = tousle.jitter * (1 - 0.65 * border);
    // tousle: every soft feather is a little off in length, lie and twist, and whole
    // patches lean together (slow noise), so there are clumps and partings
    const loose = look.loose ?? 0;
    const nA = noise1(sj * 4.3 + phi * 17, 21);
    const nB = noise1(sj * 3.1 - phi * 23, 22);
    const size = 1 + (rng() - 0.5) * lerp(0.26, 0.65, loose) * lerp(0.55, 1, J);
    let len = width * sized.aspect * size * (1 + standing * (0.3 + 1.3 * rng() * rng()) + unruly * (rng() - 0.5) * 0.5) * bareK * over;
    // a few strays per hundred stand off the coat at an odd angle (never on a border)
    const stray = rng() < (0.035 * loose * tousle.stray + 0.14 * standing) * (1 - border) ? 1 : 0;
    let tilt = (look.tilt + sized.tiltAdd * tousle.scapular + ((rng() - 0.5) * lerp(6, 17, loose) + nB * 7 * loose) * J + stray * (8 + rng() * 10)) * DEG;
    const yaw = ((rng() - 0.5) * lerp(0.17, 0.72, loose) + nA * 0.4 * loose) * J + stray * (rng() - 0.5) * 0.9 + ((rng() - 0.5) * 0.9 + clump * 0.45) * unruly;
    const roll = ((rng() - 0.5) * 0.7 + nB * 0.3) * loose * J + ((rng() - 0.5) * 1.1 + clump * 0.5) * unruly;
    // right beside the folded wing the coat lies closer, so the wing is not sunk in a trench
    if (beside || under) tilt *= 0.35;
    if (border) tilt = Math.min(tilt, (look.tilt + 2) * DEG);
    if (drape) tilt += 9 * DEG;
    else if (wuv.u > 0 && wuv.u < 1 && Math.abs(wuv.v) < 1.7 && !stray) {
      const near = 1 - smoothstep(0.9, 1.7, Math.abs(wuv.v));
      tilt *= 1 - 0.6 * near;
    }
    const gain = look.lift + standing * 0.9;
    // (kit) a raptor's brow: the feathers over the eye jut out as a ridge that shades it
    if (ctx.brow > 0) {
      for (const B of ctx.brows) {
        const w = ctx.brow * (1 - smoothstep(eyeR * 0.5, eyeR * 1.7, sfc.p.distanceTo(B)));
        if (w > 0) {
          sfc.p.addScaledVector(sfc.n, w * eyeR * 0.55);
          tilt += w * 10 * DEG;
        }
      }
    }
    tilt = tilt * (1 - 0.55 * sleek) + standing * (14 + 30 * rng() * rng() + 9 * clump) * DEG;
    // lay the feather along the skin: aim it at the surface point under its tip, raised by the
    // tilt, so it rides over bulges and bridges hollows instead of cutting through them
    root.copy(sfc.p);
    skinN.copy(sfc.n);
    const sTip = backAlong(sj, a, len * 0.85);
    loft.surface(sTip, a, sfc2);
    // (kit) where the body widens under the tip (a neck running into the breast) the row's
    // feathers spread apart over it and left dark gaps between their tips (a toothed edge to a
    // hood): they widen with the girth they lie on
    const spreadK = clamp(loft.radius(sTip) / Math.max(loft.radius(sj), 1e-4), 1, 1.7);
    dir.copy(sfc2.p).addScaledVector(sfc2.n, len * Math.sin(tilt)).sub(root);
    if (dir.lengthSq() < 1e-8) dir.copy(sfc.t);
    dir.normalize();
    // (kit) where the body swells under the tip (the neck running into the breast and the
    // shoulders) the aim stood feathers up off the coat in a ruff; never more than its tilt and a
    // little over the skin at the root — it lies over the bulge, under the next rows' feathers
    if (!standing) {
      const maxUp = Math.sin(Math.max(tilt, 4 * DEG) + 9 * DEG);
      const up = dir.dot(skinN);
      if (up > maxUp) {
        tmpA.copy(dir).addScaledVector(skinN, -up).normalize();
        dir.copy(tmpA).multiplyScalar(Math.sqrt(1 - maxUp * maxUp)).addScaledVector(skinN, maxUp);
      }
    }
    nrm.copy(skinN).add(sfc2.n).addScaledVector(dir, -skinN.dot(dir) - sfc2.n.dot(dir)).normalize();
    dir.applyAxisAngle(nrm, yaw);
    nrm.applyAxisAngle(dir, roll);
    // (kit) the eye stays clear: a feather whose shaft would run over it stops at its rim
    // (the bare surround, body.js), and one that would be only a stub there is left out
    let clipped = false;
    for (const e of eyes) {
      const l2 = clipShaft(root, dir, len, e, eyeR * 0.98 + width * size * 0.12);
      if (l2 < len) {
        clipped = true;
        len = l2;
      }
    }
    if (clipped) ctx.counts.clipped = (ctx.counts.clipped ?? 0) + 1;
    if (clipped && len < width * sized.aspect * 0.2) return;

    // platelet normal: skin-following, pulled toward the tract's aim, plus per-feather noise
    iriNormal(iriN, nrm, look, rng);

    // (kit) the vent: soft, downy feathers whatever the tract, so the underside reads plush
    const vent = (1 - smoothstep(0.6, 1.3, sj)) * (1 - smoothstep(0.3, 0.5, phi));
    const spec = specFromLook(look, rng, shade, gold, sh.gold, glit);
    if (vent > 0 && !look.fine) spec.loose = lerp(spec.loose, Math.max(spec.loose, 0.9), vent);
    // and the belly and the lower flanks are softer than the tract's own feathers: frayed tips,
    // a furry outline (Feather Lab's underparts), whatever their colour
    const belly = (1 - smoothstep(0.3, 0.5, phi)) * (1 - smoothstep(4.4, 5.4, sj));
    if (belly > 0 && !look.fine && !border) spec.loose = lerp(spec.loose, Math.max(spec.loose, 0.82), belly * 0.6);
    // on a border the roots that show between the other colour's tips are the feather's own
    // colour, not its dark down (dark roots between pale tips made a toothed edge)
    if (border && !look.fine) spec.base.lerp(spec.tip, 0.75);
    // (round 5) bristles on bare skin and the thinned coat round it: hair-fine, barbs apart
    if (bareK < 1) spec.loose = Math.max(spec.loose, lerp(0.92, 0.6, clamp((bareK - 0.3) / 0.7, 0, 1)));
    b.add({
      ...spec,
      root,
      dir,
      normal: nrm,
      skinNormal: skinN,
      iriNormal: iriN,
      width: width * size * (look.fine ? 1 : spreadK) * (bareK < 0.5 ? 0.5 : 1),
      length: len,
      cols: look.fine ? 5 : 3,
      rows: 4,
      curl: lerp(0.1, 0.02 + rng() * 0.22, loose),
      asym: 0,
      // every vertex bound where it lies on the body: the coat bends with the neck instead of
      // a feather riding its root bone stiffly through the bend
      skinAt,
      rand: rng(),
      coord: loft.bodyCoord(sj) * 0.8,
      gain,
      cover: clamp(1 - look.rowStep, 0.1, 0.9),
    });
    ctx.counts.contour++;
  };

  for (let r = 0; r < rowS.length; r++) {
    const row = rowS[r];
    for (const sign of [1, -1]) {
      // q counts feather pitches along the row; a feather drops at every whole number
      let q = r & 1 ? 0.5 : sign > 0 ? 1 : 0;
      let broken = false;
      for (let i = 0; i < BINS / 2; i++) {
        const b0 = (((sign * i) % BINS) + BINS) % BINS;
        const b1 = (((sign * (i + 1)) % BINS) + BINS) % BINS;
        const s0 = row[b0];
        const s1 = row[b1];
        if (Number.isNaN(s0) || Number.isNaN(s1)) {
          broken = true;
          continue;
        }
        if (broken) {
          q = rng(); // a row fragment starts on its own phase
          broken = false;
        }
        const a0 = (sign * i * TAU) / BINS;
        const a1 = (sign * (i + 1) * TAU) / BINS;
        loft.point(s0, a0, P0);
        loft.point(s1, a1, P1);
        const { look, width, aspect } = sizeAt((s0 + s1) / 2, phiOf((a0 + a1) / 2));
        const span = P0.distanceTo(P1) / (width * (look.spacing ?? 0.6));
        // feathers falling inside this span
        while (q + span >= 1) {
          const f = (1 - q) / span;
          const jitterS = ((rng() - 0.5) * 0.25 * width * aspect * look.rowStep) / 0.11;
          const lj = lerp(0.12, 0.5, look.loose ?? 0) * (look.fine ? 1 : 1 + 1.8 * smoothstep(6.0, 6.7, (s0 + s1) / 2));
          plant(clamp(lerp(s0, s1, f) + jitterS * (1 + 2 * (look.loose ?? 0)), 0.02, loft.sMax), lerp(a0, a1, f) + ((rng() - 0.5) * lj * width) / 0.15);
          q -= 1;
        }
        q += span;
      }
    }
  }
}

/**
 * (round 5) The feathers at the base of a raptor's bill (`beak.rim`): the face's coat ends on
 * the cere, so its last feathers — short, soft, bristly — are rooted just behind the bill and
 * lie FORWARD over the cere's edge (forehead, upper cheek and chin; not the bare lores, not the
 * gape), and the bill grows out from under them instead of starting at a cut.
 * rim: { rows, length (× bill depth), reach (forward lean, 0…1) }.
 */
function addBillRim(b, ctx, rng) {
  const { species, loft, rig, k, lookOf } = ctx;
  const rim = species.beak.rim;
  if (!rim) return;
  const bk = species.beak;
  const sfc = { p: new THREE.Vector3(), n: new THREE.Vector3(), t: new THREE.Vector3() };
  const fwd = new THREE.Vector3(), dir = new THREE.Vector3(), nrm = new THREE.Vector3();
  const skin = { bones: [rig.index.head, 0, 0, 0], weights: [1, 0, 0, 0] };
  const rows = rim.rows ?? 3;
  const L0 = bk.depth * (rim.length ?? 0.28) * k;
  // the gape line's phi on the face's front ring (where upper and lower mandibles meet)
  const fr = rig.profile.frame(1, {});
  const gapePhi = Math.acos(clamp(Math.pow(clamp((fr.y - rig.billBase.y) / fr.rv, 0, 1), (fr.n ?? 2.3) / 2), -1, 1)) / Math.PI;
  for (let r = 0; r < rows; r++) {
    // lab s per metre near the bill: rows a little apart, back from the bill base
    const sj = loft.sMax - 0.02 - r * 0.14;
    const s01 = loft.toKit(sj);
    const circ = Math.PI * 2 * loft.radius(sj);
    const len0 = L0 * lerp(1, 1.5, r / Math.max(1, rows - 1));
    const wid0 = len0 * 0.3;
    const n = Math.max(16, Math.round(circ / (wid0 * 0.55)));
    for (let j = 0; j < n; j++) {
      const a = ((j + (r % 2) * 0.5 + (rng() - 0.5) * 0.4) / n) * Math.PI * 2;
      const phi = a <= Math.PI ? a / Math.PI : (Math.PI * 2 - a) / Math.PI;
      // not over the bare lores nor across the gape
      if (bareDist(species, s01, phi) < 1.05) continue;
      if (Math.abs(phi - gapePhi) < 0.07) continue;
      loft.surface(sj, a, sfc);
      fwd.set(0, 0, 1);
      // forward along the bill's axis, lifted off the skin so it rides over the cere's edge
      dir.copy(fwd).addScaledVector(sfc.n, -fwd.dot(sfc.n)).normalize();
      const lift = ((rim.lift ?? 14) + (rng() - 0.5) * 8) * DEG;
      dir.multiplyScalar(Math.cos(lift)).addScaledVector(sfc.n, Math.sin(lift)).normalize();
      dir.applyAxisAngle(sfc.n, (rng() - 0.5) * 0.35);
      nrm.copy(sfc.n).addScaledVector(dir, -sfc.n.dot(dir)).normalize();
      const look = lookOf(sj, phi);
      const spec = specFromLook(look, rng, 0.95 + 0.1 * rng());
      // short and soft: their barbs stand apart, the bristly edge of the face
      b.add({
        ...spec,
        loose: Math.max(spec.loose, rim.loose ?? 0.8),
        point: Math.max(spec.point, 0.5),
        root: sfc.p.clone().addScaledVector(sfc.n, len0 * 0.04),
        dir: dir.clone(),
        normal: nrm.clone(),
        skinNormal: sfc.n.clone(),
        iriNormal: nrm.clone(),
        width: wid0 * (0.8 + 0.4 * rng()),
        length: len0 * (0.8 + 0.4 * rng()) * (1 - 0.35 * smoothstep(0.45, 0.62, phi) * (1 - smoothstep(0.62, 0.8, phi))),
        cols: 3,
        rows: 4,
        curl: 0.08 + 0.06 * rng(),
        asym: 0,
        ...skin,
        rand: rng(),
        coord: loft.bodyCoord(sj) * 0.8,
        gain: 0.2,
        cover: 0.5,
      });
      ctx.counts.contour++;
    }
  }
}

/**
 * The gorget. Its scales are not on the body's rows: they lie in concentric arcs around
 * the chin, like fish scales radiating from the base of the bill, each pointing straight
 * away from that centre, small at the chin and growing toward the rim, where the last arc
 * makes the gorget's scalloped lower edge. Hue may run with the same distance (the
 * hummingbird: indigo at the chin, the look's own violet through the middle, magenta at the
 * rim; `arcHue: [inner, outer]`).
 */
function addGorget(b, ctx, rng) {
  const { loft, lookOf, looks } = ctx;
  const look = Object.values(looks).find((l) => l.arcs);
  if (!look) return;
  const sfc = { p: new THREE.Vector3(), n: new THREE.Vector3(), t: new THREE.Vector3() };
  // the centre: under the base of the bill. Sample the tract and give every sample polar
  // coordinates about the chin, measured on the throat unrolled flat: distance down the
  // midline from the chin, and distance round the neck from the midline.
  const samples = [];
  const d = new THREE.Vector3();
  const e = new THREE.Vector3();
  // the arcs' centre sits a little above the top of the tract, on the midline, so the arcs
  // cross the throat as shallow bows instead of closing into rings round the chin
  let sTop = loft.sMax;
  while (sTop > 4.3 && lookOf(sTop, 0) !== look) sTop -= 0.02;
  const sC = Math.min(sTop + 0.5, loft.sMax - 0.3);
  let rhoMax = 0;
  let rhoMin = Infinity;
  const DS = 0.02;
  const DA = 0.02;
  const downAt = new Map();
  {
    let acc = 0;
    for (let i = 0; ; i++) {
      const s = sC - i * DS;
      if (s < 4.3) break;
      if (i > 0) acc += loft.point(s, 0, d).distanceTo(loft.point(s + DS, 0, e));
      downAt.set(i, acc);
    }
    acc = 0;
    for (let i = -1; ; i--) {
      const s = sC - i * DS;
      if (s > loft.sMax - 0.05) break;
      acc -= loft.point(s, 0, d).distanceTo(loft.point(s - DS, 0, e));
      downAt.set(i, acc);
    }
  }
  let rSum = 0;
  for (const [i, y] of downAt) {
    const s = sC - i * DS;
    let lat = 0;
    for (let j = 0; j * DA <= 1.3; j++) {
      const a = j * DA;
      if (j > 0) lat += loft.point(s, a, d).distanceTo(loft.point(s, a - DA, e));
      if (lookOf(s, a / Math.PI) !== look) continue;
      for (const sg of j === 0 ? [1] : [1, -1]) samples.push({ s, a: a * sg, x: lat * sg, y });
      rhoMax = Math.max(rhoMax, Math.hypot(lat, y));
      rhoMin = Math.min(rhoMin, Math.hypot(lat, y));
      rSum += loft.radius(s) * (j === 0 ? 1 : 2);
    }
  }
  if (!samples.length) return;
  // the scales' size: the look's, on the throat's girth
  const width = look.size * WIDTH_K * (rSum / samples.length) * ctx.sizeK;
  const nearest = (x, y) => {
    let best = samples[0];
    let bd = Infinity;
    for (const q of samples) {
      const dd = (q.x - x) * (q.x - x) + (q.y - y) * (q.y - y);
      if (dd < bd) {
        bd = dd;
        best = q;
      }
    }
    return { q: best, miss: Math.sqrt(bd) };
  };
  const lat = new THREE.Vector3();
  const root = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const nrm = new THREE.Vector3();
  const iriN = new THREE.Vector3();
  const skinAt = (p) => loft.skinAt(p);

  const inner = look.arcHue ? col(look.arcHue[0]) : null;
  const outer = look.arcHue ? col(look.arcHue[1]) : null;
  const spacing = look.spacing ?? 0.8;
  const MISS = 0.03 * Math.max(1, width / 0.052);
  let rho = Math.max(rhoMin, width * 0.3);
  let row = 0;
  while (rho <= rhoMax + width * 0.3) {
    const t = clamp((rho - rhoMin) / (rhoMax - rhoMin), 0, 1);
    const w = width * lerp(0.6, 1.3, t);
    const len = w * look.aspect;
    const n = Math.max(1, Math.round((Math.PI * 2 * rho) / (w * spacing)));
    for (let j = 0; j < n; j++) {
      const th = ((j + (row % 2 ? 0.5 : 0)) / n) * Math.PI * 2 - Math.PI + (rng() - 0.5) * 0.12 * (w / Math.max(rho, w));
      const { q, miss } = nearest(rho * Math.sin(th), rho * Math.cos(th));
      if (miss > MISS) continue; // outside the tract
      // the top of the gorget has no scale lying over it: those show their whole disc
      const exposed = nearest(rho * Math.sin(th), rho * Math.cos(th) - len * 0.7).miss > MISS * 0.67;
      loft.surface(q.s, q.a, sfc);
      // down the throat: straight down on the midline, leaning outward toward the sides of
      // the gorget but never more than ~35 degrees off the fall line
      const thd = Math.sign(th) * Math.min(Math.abs(th) * 0.5, 0.6) + (rng() - 0.5) * 0.14;
      const tilt = (look.tilt + (rng() - 0.5) * 3) * DEG;
      root.copy(sfc.p);
      lat.crossVectors(sfc.n, sfc.t);
      if (lat.x < 0) lat.multiplyScalar(-1);
      dir.copy(sfc.t).multiplyScalar(Math.cos(thd)).addScaledVector(lat, Math.sin(thd)).normalize();
      nrm.copy(sfc.n).multiplyScalar(Math.cos(tilt)).addScaledVector(dir, -Math.sin(tilt));
      dir.multiplyScalar(Math.cos(tilt)).addScaledVector(sfc.n, Math.sin(tilt));
      iriNormal(iriN, nrm, look, rng);
      const sp = specFromLook(look, rng);
      // hue by distance from the chin, with a little scatter from scale to scale
      if (inner) {
        const h = clamp(t + (rng() - 0.5) * 0.16, 0, 1);
        if (h < 0.45) sp.iri.lerp(inner, (1 - h / 0.45) * 0.85);
        else sp.iri.lerp(outer, ((h - 0.45) / 0.55) * 0.8);
      }
      const size = 0.94 + rng() * 0.12;
      b.add({
        ...sp,
        root,
        dir,
        normal: nrm,
        skinNormal: sfc.n,
        iriNormal: iriN,
        width: w * size,
        length: len * size,
        cols: 9,
        rows: 6,
        scallop: true,
        cup: 0.16,
        curl: 0.05,
        asym: 0,
        skinAt,
        rand: rng(),
        coord: loft.bodyCoord(q.s) * 0.8,
        gain: look.lift,
        cover: exposed ? 0.25 : clamp(1 - look.rowStep, 0.1, 0.9),
      });
      ctx.counts.gorget++;
    }
    rho += w * look.aspect * look.rowStep;
    row++;
  }
}

/**
 * A kit atlas tile as a lab look (the rest wing's coverts and filler). `plain`: its ground
 * colour only, no tile (a species with no lesser coverts of its own shows its median
 * coverts' colour there without their pattern: one wing bar, not three).
 */
function tileLook(ctx, name, extra = {}, plain = false) {
  const t = ctx.atlas.tiles[name];
  const c = ctx.colours[name.replace(/^look\./, '')] ?? ctx.colours[name];
  const spec = t?.spec ?? {};
  const ir = spec.iridescence;
  const mean = c?.colour ?? [0.3, 0.3, 0.3];
  const base = plain && spec.base != null ? spec.base : new THREE.Color(mean[0], mean[1], mean[2]).getHex();
  return {
    name,
    base,
    tip: base,
    iri: ir ? ir.colour : 0xffffff,
    iriGraze: ir ? ir.graze ?? ir.colour : 0xffffff,
    iriStrength: ir ? ir.strength * 0.28 : 0,
    iriPower: 6,
    iriAlign: 0,
    jitter: 0.4,
    sparkle: 0.5,
    loose: spec.loose ?? 0.22,
    rowStep: 0.4,
    tilt: 7,
    lift: 0,
    cup: 0.3,
    round: 0.8,
    tile: plain ? null : t ?? null,
    ...extra,
  };
}

/** specFromLook for a tile look (its base is the tile's mean colour, as sRGB hex) */
function specFromTile(look, rng, shade = 1) {
  const sp = specFromLook(look, rng, shade);
  sp.tile = look.tile ? { rect: look.tile.rect, k: (look.tile.spec.width * 0.5) / look.tile.xMax } : NO_TILE;
  return sp;
}

/**
 * The wing you see at rest. It is not on the wing bones at all: it is a set of tracts
 * planted on the wing strip of the body and skinned to the spine like every contour
 * feather, so it cannot come away from the body from any angle. From the shoulder down:
 * rows of coverts (lesser, median, greater), then the remiges as long blades lying flat,
 * inner over outer, the two wingtips crossing over the tail. The shader lifts these
 * feathers a little for a wing flick and folds them away as the real wing spreads.
 */
function addRestWing(b, ctx, side, rng) {
  const { loft, species, rig, atlas, rest, k } = ctx;
  const sg = sideSign(side);
  const id = sg > 0 ? WING_REST_L : WING_REST_R;
  const sfc = { p: new THREE.Vector3(), n: new THREE.Vector3(), t: new THREE.Vector3() };
  const sfc2 = { p: new THREE.Vector3(), n: new THREE.Vector3(), t: new THREE.Vector3() };
  const at = (u, v, out) => {
    const q = loft.wingAt(u, v, sg);
    loft.surface(clamp(q.s, 0.02, loft.sMax), q.ang, out);
    return q;
  };
  // length of the strip, to turn feather lengths into steps of u
  at(0, 0, sfc);
  at(1, 0, sfc2);
  const span = sfc.p.distanceTo(sfc2.p);
  const root = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const nrm = new THREE.Vector3();
  const wide = rest.wide;
  const lesser = atlas.tiles['wing.lesser'] ? tileLook(ctx, 'wing.lesser') : tileLook(ctx, 'wing.covert', {}, true);
  const median = tileLook(ctx, 'wing.covert');
  const greater = tileLook(ctx, 'wing.greaterCovert');

  /** Plant one feather at (u, v) lying along the strip; v drifts by dv over its length. */
  const lay = (u, v, len, dv, lift, tiltDeg) => {
    const q = at(u, v, sfc);
    at(u + len / span, v + dv, sfc2);
    root.copy(sfc.p).addScaledVector(sfc.n, lift);
    dir.copy(sfc2.p).addScaledVector(sfc2.n, lift + len * Math.sin(tiltDeg * DEG)).sub(root).normalize();
    nrm.copy(sfc.n).add(sfc2.n).addScaledVector(dir, -sfc.n.dot(dir) - sfc2.n.dot(dir)).normalize();
    return loft.skin(clamp(q.s, 0.02, loft.sMax));
  };

  // --- coverts: lesser at the shoulder, growing toward the greater coverts
  const rows = 7;
  for (let r = 0; r < rows; r++) {
    const f = r / (rows - 1);
    const u = lerp(0.03, 0.3, f * f * 0.4 + f * 0.6);
    const w = lerp(0.024, 0.05, f) * wide;
    const len = w * lerp(2.2, 3.4, f);
    const half = lerp(rest.width[0], rest.width[1], smoothstep(0, 0.35, u));
    const n = Math.max(3, Math.round((2 * half) / (w * 0.62)));
    // lesser coverts at the shoulder, one or two rows of median coverts (a sparrow's white bar), the greater
    const look = r < 3 ? lesser : r < 5 ? median : greater;
    for (let kk = 0; kk < n; kk++) {
      // (a little past the strip's leading edge: the coverts overlap the coat there, no gap)
      const v = clamp(-1.12 + (2.14 * (kk + (r % 2 ? 0.5 : 0) + (rng() - 0.5) * 0.3)) / n, -1.14, 1.02);
      const size = 0.85 + rng() * 0.3;
      const skin = lay(u + (rng() - 0.5) * 0.012, v, len * size, -v * 0.12 + (rng() - 0.5) * 0.1, (0.004 + f * 0.004) * wide, 7 + rng() * 5);
      b.add({
        ...specFromTile(look, rng, 0.8 + 0.4 * rng()),
        root,
        dir,
        normal: nrm,
        skinNormal: sfc.n,
        iriNormal: nrm,
        width: w * size,
        length: len * size,
        cols: 3,
        rows: 4,
        curl: 0.05 + rng() * 0.08,
        asym: 0,
        ...skin,
        rand: rng(),
        coord: id,
        gain: 0,
        cover: clamp(1 - look.rowStep, 0.1, 0.9),
      });
      ctx.counts.restWing++;
    }
  }

  // --- a few plain dark feathers along the lower strip, under the blades, so no skin shows
  // beside them near the rump
  for (let u = 0.42; u < 0.98; u += 0.04) {
    for (const v0 of [-0.82, -0.3, 0.3, 0.82]) {
      const size = 0.85 + rng() * 0.3;
      const skin = lay(u + (rng() - 0.5) * 0.02, v0 + (rng() - 0.5) * 0.2, 0.085 * size * wide, -v0 * 0.1, 0.002 * wide, 4);
      b.add({
        ...specFromTile({ ...greater, tile: null }, rng, 0.7 + 0.3 * rng()),
        root,
        dir,
        normal: nrm,
        skinNormal: sfc.n,
        iriNormal: nrm,
        width: 0.05 * size * wide,
        length: 0.085 * size * wide,
        cols: 3,
        rows: 4,
        curl: 0.04,
        asym: 0,
        ...skin,
        rand: rng(),
        coord: id,
        gain: 0,
        cover: 0.5,
      });
    }
  }

  // --- remiges: real full-length blades, the kit's own feathers (outline, pattern) from the
  // atlas. Each is rooted on the strip under the coverts and runs straight (a feather does not
  // bend round the body) down and back: the secondaries a short fan on the back side (the
  // tertials over them), the primaries long, the outer ones longest, all converging on the
  // point over the tail where the two wingtips cross. A straight blade over a rounded body
  // would cut through it, so each is swung out until it clears the surface: the wingtip ends
  // up standing off the rump, with a shadowed gap under the wing.
  const grid = [];
  for (let i = 0; i <= 26; i++) {
    for (let j = 0; j <= 14; j++) {
      at(i / 20, lerp(-2.2, 2.2, j / 14), sfc);
      grid.push({ p: sfc.p.clone(), n: sfc.n.clone() });
    }
  }
  const P = new THREE.Vector3();
  const clearance = (pt) => {
    let best = grid[0];
    let bd = Infinity;
    for (const g of grid) {
      const dd = g.p.distanceToSquared(pt);
      if (dd < bd) {
        bd = dd;
        best = g;
      }
    }
    return P.copy(pt).sub(best.p).dot(best.n);
  };
  // where the folded wingtips lie: the kit's folded wing (rig.js) puts the outer primary's tip
  // here; the rest wing's primaries converge just above the tail at that reach
  const tailUp = new THREE.Vector3(0, 1, 0);
  const tailDir = new THREE.Vector3(0, 0, -1);
  const meet = ctx.foldTip.clone().addScaledVector(tailUp, 0.02 * wide);
  meet.x = -0.02 * wide * sg;
  if (sg > 0) meet.addScaledVector(tailUp, 0.014 * wide);
  const tip = new THREE.Vector3();
  const out = new THREE.Vector3();
  const W = rig.wings[side];
  const nS = W.secondaries.length, nT = W.tertials.length, nP = W.primaries.length;
  const blades = [];
  const secLen = W.lengths.secondary * k;
  for (let j = 0; j < nS; j++) {
    const f = j / Math.max(1, nS - 1);
    blades.push({ u: lerp(0.2, 0.3, f), v: lerp(0.82, 0.3, f), reach: 1, to: null, len: secLen * lerp(0.75, 1.0, f), dv: -0.3, tile: 'wing.secondary' });
  }
  for (let i = 0; i < nP; i++) {
    const f = i / Math.max(1, nP - 1);
    // the outer primaries are the long ones; they also sit a little further down the strip
    const outerTile = i >= nP - 4 && atlas.tiles['wing.primaryOuter'] ? 'wing.primaryOuter' : 'wing.primary';
    blades.push({ u: lerp(0.3, 0.42, f), v: lerp(0.25, -0.8, f), reach: lerp(0.52, 1, Math.pow(f, 0.8)), to: meet.clone().addScaledVector(tailUp, (1 - f) * 0.05 * wide).addScaledVector(tailDir, -(1 - f) * 0.02 * wide), len: 0, dv: 0, tile: outerTile });
  }
  // the tertials lie over the secondaries at the back of the folded wing (passerines show them)
  for (let j = 0; j < nT; j++) {
    const f = j / Math.max(1, nT - 1);
    blades.push({ u: lerp(0.14, 0.2, f), v: lerp(1.0, 0.75, f), reach: 1, to: null, len: secLen * lerp(0.9, 0.78, f), dv: -0.18, tile: 'wing.tertial', top: true });
  }
  blades.forEach((bl, kk) => {
    const t = atlas.tiles[bl.tile];
    if (!t) return;
    const q = at(bl.u, bl.v, sfc);
    const lift = (bl.top ? 0.02 : 0.016 - kk * 0.0007) * wide;
    root.copy(sfc.p).addScaledVector(sfc.n, lift);
    // a blade that would cut the body is swung away from it: mostly up over the rump (the
    // wingtips stay together over the tail, flush in the coat), a little out
    // (kit: mostly up, hardly out — swung out, the folded primaries splayed off the flanks
    // and showed from below as blades beside the body)
    out.copy(sfc.n).multiplyScalar(0.18).addScaledVector(tailUp, 1).normalize();
    let len = bl.len;
    if (bl.to) {
      tip.copy(bl.to);
      len = tip.distanceTo(root) * bl.reach;
    } else {
      at(bl.u + len / span, bl.v + bl.dv, sfc2);
      tip.copy(sfc2.p).addScaledVector(sfc2.n, lift);
      out.copy(sfc.n).add(sfc2.n).normalize();
    }
    const curl = Math.max(0.02, t.spec.curvature ?? 0.035);
    for (let it = 0; it < 60; it++) {
      dir.copy(tip).sub(root).normalize();
      nrm.copy(out).addScaledVector(dir, -out.dot(dir)).normalize();
      let fail = 0;
      for (const tt of [0.25, 0.45, 0.65, 0.85, 1]) {
        P.copy(root).addScaledVector(dir, tt * len).addScaledVector(nrm, -curl * len * tt * tt);
        if (clearance(P.clone()) < (0.004 + 0.008 * tt - kk * 0.0002) * wide) {
          fail = tt;
          break;
        }
      }
      if (!fail) break;
      // cutting the flank near its root: the blade lies along the side (the tip moves out, the
      // wingtips lie beside each other over the tail instead of crossing inside the body);
      // cutting the rump further back: it swings up over it
      if (fail < 0.5 && bl.to) tip.x += sg * 0.003 * wide;
      else tip.addScaledVector(out, 0.003 * wide);
    }
    const sk = loft.skin(clamp(q.s, 0.02, loft.sMax));
    // across: the outer (leading) vane toward the belly-side edge of the strip
    const C = new THREE.Vector3().crossVectors(nrm, dir).multiplyScalar(-sg);
    const S = ctx.surface(bl.tile, 'flight');
    const kL = len / t.spec.length;
    const flightLook = ctx.flightLook(bl.tile);
    b.addSurface({
      ...specFromTile(flightLook, rng),
      tile: { rect: t.rect, alpha: true },
      root: root.clone(),
      skinNormal: null,
      iriNormal: nrm.clone(),
      ...sk,
      rand: rng(),
      coord: id,
      gain: 0,
      cover: 0.8,
      channel: CH_FLIGHT,
      loose: 0,
    }, S, root, dir, C, nrm, kL, ctx.bladeWidth(bl.tile, t));
    ctx.counts.restWing++;
  });
}

/**
 * The real wing: the kit's flight feathers and coverts on their own bones (rig.js), built in
 * the bind pose (wings spread). Ids 4/5: folded away inside the body until the wing spreads.
 */
function addWing(b, ctx, side, rng) {
  const { rig, atlas, k } = ctx;
  const sg = sideSign(side);
  const id = sg > 0 ? WING_REAL_L : WING_REAL_R;
  const W = rig.wings[side];
  const I = rig.index;
  const sec = W.lengths.secondary;
  const thick = sec * 0.0011 * k;
  const dirOf = (deg) => new THREE.Vector3(sg * Math.cos(deg * DEG), 0, -Math.sin(deg * DEG));
  const leadOf = (deg) => new THREE.Vector3(sg * Math.sin(deg * DEG), 0, Math.cos(deg * DEG));
  const N = new THREE.Vector3(0, 1, 0);
  const nP = W.primaries.length;
  const place = (bone, tileName, kind, A, C, length, rankUp, { root = null, ws = null, channel = CH_FLIGHT } = {}) => {
    const t = atlas.tiles[tileName];
    if (!t) return;
    const o = bone.userData.bind.clone().multiplyScalar(k).addScaledVector(N, rankUp);
    if (root) o.add(root);
    const S = ctx.surface(tileName, kind);
    const look = ctx.flightLook(tileName);
    b.addSurface({
      ...specFromTile(look, rng, 0.94 + 0.12 * rng()),
      tile: { rect: t.rect, alpha: true },
      root: bone.userData.bind.clone().multiplyScalar(k),
      skinNormal: null,
      iriNormal: N,
      bones: [I[bone.name], 0, 0, 0],
      weights: [1, 0, 0, 0],
      rand: rng(),
      coord: id,
      gain: 0,
      cover: 0.8,
      channel,
      loose: channel === CH_FLIGHT ? 0 : look.loose,
    }, S, o, A, C, N, (length * k) / t.spec.length, ws ?? 1);
  };
  const pf = rig.species.planform;
  const pW = pf.aspect === 'high' ? 0.17 : pf.aspect === 'broad' ? 0.25 : 0.21;
  for (const bone of [...W.primaries, ...W.secondaries, ...W.tertials, ...W.humerals]) {
    const F = bone.userData.feather;
    const A = dirOf(F.open), C = leadOf(F.open);
    let rank, tile, ws = 1, covLen;
    if (F.group === 'primary') {
      rank = nP - 1 - F.index;
      tile = F.index >= nP - 4 && atlas.tiles['wing.primaryOuter'] ? 'wing.primaryOuter' : 'wing.primary';
      const t = atlas.tiles[tile];
      ws = (F.length * pW) / (t.spec.width * (F.length / t.spec.length));
      covLen = F.length * 0.28;
    } else if (F.group === 'secondary') {
      rank = nP + F.index;
      tile = 'wing.secondary';
      covLen = F.length * 0.42;
    } else {
      rank = nP + rig.nS + F.index + (F.group === 'humeral' ? 4 : 0);
      tile = 'wing.tertial';
      covLen = F.length * 0.4;
    }
    place(bone, tile, 'flight', A, C, F.length, rank * thick, { ws });
    ctx.counts.flight++;
    // coverts ride on the flight feather's bone: greater (or primary) coverts, then median, then lesser rows toward the leading edge
    const rowsDef = F.group === 'primary' ? [[covLen, 0.04, 'wing.greaterCovert'], [covLen * 0.55, 0.16, 'wing.covert']] : [[covLen, 0.06, 'wing.greaterCovert'], [covLen * 0.66, 0.2, 'wing.covert'], [covLen * 0.46, 0.31, atlas.tiles['wing.lesser'] ? 'wing.lesser' : 'wing.covert']];
    rowsDef.forEach(([len, off, ct], r) => {
      place(bone, ct, 'covert', A, C, len, (rig.nP + rig.nS + rig.nT + 6 + r * 3 + rank * 0.15) * thick, { root: A.clone().multiplyScalar(-off * F.length * k), channel: CH_NONE });
      ctx.counts.covert++;
    });
  }
  // alula: three small feathers at the thumb
  const Al = W.alula;
  for (let i = 0; i < 3; i++) {
    const F = Al.userData.feather;
    const a = F.open - i * 6;
    place(Al, 'wing.alula', 'covert', dirOf(a), leadOf(a), F.length * (1 - i * 0.2), (rig.nP + rig.nS + rig.nT + 14 + i) * thick);
  }
  // the arm's leading edge: a tapered tube on humerus, ulna and hand, folded away with the wing
  const c = ctx.colours['wing.lesser'] ?? ctx.colours['wing.covert'];
  const cc = c ? new THREE.Color(c.colour[0], c.colour[1], c.colour[2]) : new THREE.Color(0.3, 0.3, 0.3);
  const pts = [W.humerus.userData.bind, W.ulna.userData.bind, W.manus.userData.bind, W.tip];
  const bones = [W.humerus, W.ulna, W.manus];
  const path = [], rad = [], boneOf = [];
  for (let seg = 0; seg < 3; seg++) {
    for (let i = 0; i < 4; i++) {
      const t = i / 4;
      path.push(pts[seg].clone().lerp(pts[seg + 1], t).add(new THREE.Vector3(0, sec * 0.012, sec * 0.04 * (1 - seg * 0.3))).multiplyScalar(k));
      rad.push(sec * (0.085 - seg * 0.022) * (seg === 2 ? 1 - t * 0.6 : 1) * k);
      boneOf.push(bones[seg]);
    }
  }
  path.push(W.tip.clone().add(new THREE.Vector3(0, 0, sec * 0.01)).multiplyScalar(k));
  rad.push(sec * 0.012 * k);
  boneOf.push(W.manus);
  b.addTube({
    base: cc, tip: cc, iri: col(0xffffff), iri2: col(0xffffff), iriStrength: 0, iriPower: 2, loose: 0.3, cover: 0.5,
    rand: 0.5, coord: id, gain: 0, channel: CH_NONE, tile: NO_TILE,
  }, path, rad, (i) => boneOf[i].userData.bind.clone().multiplyScalar(k), (i) => ({ bones: [I[boneOf[i].name], 0, 0, 0], weights: [1, 0, 0, 0] }), 6);
}

/** The rectrices, one blade per bone, the central pair on top. */
function addTail(b, ctx, rng) {
  const { rig, atlas, k, species: sp } = ctx;
  const I = rig.index;
  const sec = rig.wings.L.lengths.secondary;
  const thick = sec * 0.0011 * k;
  const nSide = rig.rectrices.length / 2;
  const N = new THREE.Vector3(0, 1, 0);
  for (const bone of rig.rectrices) {
    const R = bone.userData.rectrix;
    const outer = R.index >= nSide - 2 && atlas.tiles['tail.outer'];
    const tile = outer ? 'tail.outer' : 'tail.central';
    const t = atlas.tiles[tile];
    const A = new THREE.Vector3(0, 0, -1);
    const C = new THREE.Vector3(R.side, 0, 0);
    const ws = (sp.tail.length * (sp.tail.width ?? 0.2) * (R.length / sp.tail.length > 0.8 ? 1 : 0.95)) / (t.spec.width * (R.length / t.spec.length));
    const o = bone.userData.bind.clone().multiplyScalar(k).addScaledVector(N, (nSide - R.index) * thick * 1.5);
    const look = ctx.flightLook(tile);
    b.addSurface({
      ...specFromTile(look, rng, 0.95 + 0.1 * rng()),
      tile: { rect: t.rect, alpha: true },
      root: bone.userData.bind.clone().multiplyScalar(k),
      skinNormal: null,
      iriNormal: N,
      bones: [I[bone.name], 0, 0, 0],
      weights: [1, 0, 0, 0],
      rand: rng(),
      coord: 1,
      gain: 0,
      cover: 0.8,
      channel: CH_FLIGHT,
      loose: 0,
    }, ctx.surface(tile, 'tail'), o, A, C, N, (R.length * k) / t.spec.length, ws);
    ctx.counts.tail++;
  }
}

/**
 * Tail coverts on the tail bone (they move with it): the undertail coverts, a layered fan of
 * soft feathers from the vent under the rectrices (a third to a half of the tail, the
 * species' `tail.under`), and the uppertail coverts over the tail's base (`tail.over`) — so
 * a closed tail is a stack of feathers bedded in the body, not a blade standing out of it.
 */
function addTailCoverts(b, ctx, rng) {
  const { rig, species: sp, k, lookOf } = ctx;
  const I = rig.index;
  const T = rig.tail.userData.bind.clone().multiplyScalar(k);
  const tl = sp.tail.length * k;
  const rw = sp.tail.length * (sp.tail.width ?? 0.2) * k;
  const nSide = rig.rectrices.length / 2;
  const stackTop = nSide * sp.tail.length * 0.004 * k;
  const half = Math.max(rw * 0.9, Math.abs(rig.rectrices[nSide - 1].userData.rectrix.x) * k + rw * 0.4);
  const skin = { bones: [I.tail, 0, 0, 0], weights: [1, 0, 0, 0] };
  const layers = [
    // [y offset, z offset (forward), length, normal sign, look (lab s, phi), rows]
    { below: true, reach: sp.tail.under ?? 0.42, look: lookOf(0.15, 0.02), rows: 4 },
    { below: false, reach: sp.tail.over ?? 0.24, look: lookOf(0.35, 0.98), rows: 3 },
  ];
  const root = new THREE.Vector3(), dir = new THREE.Vector3(), nrm = new THREE.Vector3();
  for (const L of layers) {
    if (L.reach <= 0) continue;
    const sg = L.below ? -1 : 1;
    for (let r = 0; r < L.rows; r++) {
      const f = r / Math.max(1, L.rows - 1);
      // inner rows (next to the rectrices) longest; each row further out shorter and wider set
      const len = tl * L.reach * lerp(1, 0.55, f);
      const w = rw * lerp(0.75, 0.95, f);
      const hw = half * lerp(0.6, 0.95, f);
      const n = Math.max(2, Math.ceil((2 * hw) / (w * 0.55)));
      for (let j = 0; j < n; j++) {
        const x = lerp(-hw, hw, (j + 0.5 + (rng() - 0.5) * 0.3) / n);
        const edge = Math.abs(x) / Math.max(hw, 1e-6);
        const y = L.below ? -rw * (0.06 + 0.1 * f) - edge * edge * rw * 0.12 : stackTop + rw * (0.04 + 0.06 * f);
        root.set(T.x + x, T.y + y, T.z + tl * (0.03 + 0.1 * f));
        // lying back along the tail, a little out to the side and toward their own face
        dir.set(x * 0.15 / Math.max(tl, 1e-6), sg * (0.06 + 0.1 * f), -1).normalize();
        nrm.set(x * 0.3 / Math.max(hw, 1e-6), sg, 0).normalize();
        nrm.addScaledVector(dir, -nrm.dot(dir)).normalize();
        const sz = 0.88 + 0.24 * rng();
        b.add({
          ...specFromLook(L.look, rng, 0.85 + 0.25 * rng()),
          loose: Math.max(L.look.loose ?? 0, L.below ? 0.7 : 0.35),
          root,
          dir,
          normal: nrm,
          skinNormal: nrm,
          iriNormal: nrm,
          width: w * sz,
          length: len * sz,
          cols: 3,
          rows: 4,
          curl: 0.06 + rng() * 0.06,
          asym: 0,
          ...skin,
          rand: rng(),
          coord: 1,
          gain: 0,
          cover: 0.6,
        });
        ctx.counts.tail++;
      }
    }
  }
}

/** A crest (the jay's): cards from its look's tile on the crest bone, fanned. */
function addCrest(b, ctx, rng) {
  const { rig, species: sp, atlas, k } = ctx;
  if (!sp.crest) return;
  const tileName = `look.${sp.crest.look}`;
  const t = atlas.tiles[tileName];
  if (!t) return;
  const I = rig.index;
  const c = rig.bones.crest.userData.bind;
  const look = ctx.flightLook(tileName);
  for (let i = 0; i < sp.crest.count; i++) {
    const yaw = (i / Math.max(1, sp.crest.count - 1) - 0.5) * 50 * DEG;
    const A = new THREE.Vector3(0, 0.5, -0.87).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw).normalize();
    const C = new THREE.Vector3(1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    const N = new THREE.Vector3().crossVectors(A, C).normalize();
    const o = c.clone().add(new THREE.Vector3(Math.sin(yaw) * rig.profile.H * 0.3, -rig.profile.H * 0.12, rig.profile.H * (0.35 - 0.5 * Math.abs(yaw)))).multiplyScalar(k);
    const len = sp.crest.length * (0.75 + 0.35 * (1 - Math.abs(yaw) / (25 * DEG)));
    b.addSurface({
      ...specFromTile(look, rng),
      tile: { rect: t.rect, alpha: true },
      root: o.clone(),
      skinNormal: null,
      iriNormal: N,
      bones: [I.crest, 0, 0, 0],
      weights: [1, 0, 0, 0],
      rand: rng(),
      coord: 0.02,
      gain: 0,
      cover: 0.4,
      channel: CH_NONE,
      loose: 0.3,
    }, ctx.surface(tileName, 'covert'), o, A, C, N, (len * k) / t.spec.length, 0.8);
  }
}

/**
 * An owl's facial disc as feathers (the dish under them: rig.js discPoint, body.js).
 *   disc   fine, white, hair-like feathers (long, narrow, their barbs standing apart) radiating
 *          from each eye in rings, short by the eye and longer toward the rim, a rusty shadow
 *          in front of each eye;
 *   ridge  a feathered ridge down the middle between the eyes to the bill, the feathers lying
 *          down over the bill's base so only its pale hooked tip shows;
 *   ruff   a crisp rim of short, stiff, dense feathers, buff with dark tips, standing forward
 *          round the face and over the edge of the head's coat.
 * Every one is bound to the head; nothing of the dish shows between them.
 */
function addFacialDisc(b, ctx, rng) {
  const { rig, species: sp, k, loft } = ctx;
  const fd = sp.facialDisc;
  const D0 = rig.disc;
  if (!fd || !D0) return;
  const I = rig.index;
  const { c, W, H } = D0;
  const discLook = ctx.looks.disc ?? Object.values(ctx.looks)[0];
  const rimLook = ctx.looks.rim ?? discLook;
  const ridgeLook = ctx.looks.ridge ?? discLook;
  const skin = { bones: [I.head, 0, 0, 0], weights: [1, 0, 0, 0] };
  const size = Math.min(W, H);
  const eyeR = sp.eye.radius;
  const p = new THREE.Vector3(), q = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  const nrm = new THREE.Vector3(), dir = new THREE.Vector3();
  const normalAt = (r, a, out) => {
    discPoint(D0, Math.min(r + 0.02, 1.05), a, e1).sub(discPoint(D0, Math.max(r - 0.02, 0), a, q));
    discPoint(D0, r, a + 0.03, e2).sub(discPoint(D0, r, a - 0.03, q));
    out.crossVectors(e1, e2).normalize();
    if (out.z < 0) out.negate();
    return out;
  };
  const rust = col(0x8a5a3a);
  /** plant one feather at face point (x, y) running along xy direction (dx, dy) */
  const plant = (x, y, dx, dy, len, wid, look, opts = {}) => {
    const { r, a } = discPolar(D0, x, y);
    if (r > 1.04) return false;
    discPoint(D0, Math.min(r, 1.04), a, p);
    normalAt(Math.min(r, 1.0), a, nrm);
    // the direction on the dish: the face-plane direction lifted onto the surface
    const pr = discPolar(D0, x + dx * len * 0.5, y + dy * len * 0.5);
    discPoint(D0, Math.min(pr.r, 1.04), pr.a, q);
    dir.copy(q).sub(p);
    if (opts.forward) dir.addScaledVector(nrm, opts.forward * dir.length());
    dir.addScaledVector(nrm, -dir.dot(nrm) * (opts.forward ? 0 : 1));
    if (dir.lengthSq() < 1e-14) return false;
    dir.normalize();
    const tilt = ((opts.tilt ?? 5) + (rng() - 0.5) * 4) * DEG;
    const n2 = nrm.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(dir, -Math.sin(tilt)).normalize();
    const d2 = dir.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(nrm, Math.sin(tilt)).normalize();
    const root = p.clone().addScaledVector(nrm, size * 0.012).multiplyScalar(k);
    const sp2 = specFromLook(look, rng, (opts.shade ?? 1) * (0.92 + 0.12 * rng()));
    if (opts.tint) {
      sp2.tip.lerp(opts.tint.clone().multiplyScalar(sp2.tip.r + sp2.tip.g + sp2.tip.b > 1.5 ? 1 : 0.5), opts.tintK);
      sp2.base.lerp(opts.tint.clone().multiplyScalar(0.4), opts.tintK);
    }
    const lj = 0.85 + 0.3 * rng();
    b.add({
      ...sp2,
      loose: opts.loose ?? Math.max(sp2.loose, 0.9),
      root,
      dir: d2,
      normal: n2,
      skinNormal: nrm.clone(),
      iriNormal: n2,
      width: wid * k * (0.85 + 0.3 * rng()),
      length: len * k * lj,
      cols: 3,
      rows: 4,
      curl: opts.curl ?? 0.04 + rng() * 0.06,
      asym: 0,
      ...skin,
      rand: rng(),
      coord: loft.bodyCoord(loft.sMax) * 0.8,
      gain: 0.2,
      cover: opts.cover ?? 0.55,
    });
    ctx.counts.disc++;
    return true;
  };
  const midW = W * 0.1;
  // --- the disc: rings out from each eye; each half belongs to its own eye
  for (const S of ['L', 'R']) {
    const E = rig.eyes[S].centre;
    const side = S === 'L' ? 1 : -1;
    let rho = eyeR * 1.15;
    let ring = 0;
    while (rho < size * 2.2) {
      const f = clamp(rho / (size * 1.6), 0, 1);
      const len = size * lerp(0.1, 0.34, Math.pow(f, 0.8));
      const wid = len * lerp(0.32, 0.2, f);
      const n = Math.max(12, Math.round((2 * Math.PI * rho) / (wid * 0.42)));
      for (let j = 0; j < n; j++) {
        const th = ((j + (ring % 2) * 0.5 + (rng() - 0.5) * 0.5) / n) * Math.PI * 2;
        const x = E.x + Math.cos(th) * rho, y = E.y + Math.sin(th) * rho;
        if ((x - c.x) * side < midW * 0.6) continue; // the other eye's half, or the ridge
        // a rusty shadow in front of and under the inner corner of each eye
        const inner = clamp(1 - Math.hypot((x - (E.x - side * eyeR * 0.9)) / (eyeR * 1.8), (y - (E.y - eyeR * 0.3)) / (eyeR * 1.6)), 0, 1);
        const near = 1 - smoothstep(eyeR * 1.2, eyeR * 2.4, rho);
        plant(x, y, Math.cos(th), Math.sin(th), len, wid, discLook, { tint: rust, tintK: 0.7 * inner * inner, shade: lerp(1, 0.8, near), tilt: 4 + 6 * f });
      }
      rho += len * 0.3;
      ring++;
    }
  }
  // --- the ridge: down the middle from between the eyes over the base of the bill
  const eyeY = (rig.eyes.L.centre.y + rig.eyes.R.centre.y) / 2;
  const billY = rig.billBase.y;
  const yTop = eyeY + H * 0.35, yBot = Math.min(billY - sp.beak.depth * 0.15, eyeY - H * 0.25);
  for (let y = yTop; y > yBot; y -= size * 0.022) {
    const t = (yTop - y) / Math.max(yTop - yBot, 1e-6);
    for (let i = -2; i <= 2; i++) {
      const x = c.x + (i + (rng() - 0.5) * 0.6) * midW * 0.45;
      const len = size * lerp(0.12, 0.3, t);
      plant(x, y, -i * 0.12, -1, len, len * 0.3, ridgeLook, { tilt: lerp(6, 16, t), forward: 0.25 * t, loose: 0.8, shade: 0.95 });
    }
  }
  // --- the ruff: four rows of short stiff feathers round the rim, lying out over it and
  // curled forward, so from the front it is a crisp buff band with dark tips
  for (let row = 0; row < 4; row++) {
    const r = lerp(0.84, 1.02, row / 3);
    const len = size * lerp(0.2, 0.15, row / 3);
    const wid = len * 0.55;
    const n = Math.round((2 * Math.PI * size * r * 1.05) / (wid * 0.45));
    for (let j = 0; j < n; j++) {
      const a = ((j + (row % 2) * 0.5 + (rng() - 0.5) * 0.3) / n) * Math.PI * 2;
      const hr = discHeart(a);
      const rj = r + (rng() - 0.5) * 0.05;
      const x = c.x + Math.cos(a) * W * hr * rj, y = c.y + Math.sin(a) * H * hr * rj * (Math.sin(a) < 0 ? 1.12 : 1);
      // (round 5: lower and flatter over the crown, where it stood up in a tuft above the face)
      const top = smoothstep(0.2, 0.9, Math.sin(a));
      plant(x, y, Math.cos(a), Math.sin(a), len * (0.85 + 0.3 * rng()) * (1 - 0.45 * top), wid, rimLook, { tilt: (6 + row * 3) * (1 - 0.6 * top), forward: 0.06 * (1 - top), loose: 0.25, curl: 0.06, cover: 0.45 });
    }
  }
}

/**
 * Fuzz: a few shells of the loft, just above and between the contour feathers, that the
 * shader fills with fine hairs running the way the feathers lie. It is what makes the
 * coat read as fur instead of as leaves, and it frays the silhouette. Same vertex layout
 * as the feathers, so the same material draws it (channel CH_FUZZ):
 *   uv      = hair columns round the body, distance from the bill
 *   aTip.a  = how thickly this tract is fuzzed, aIri2.a = which shell (0 inner … 1 outer)
 */
function buildFuzz(ctx, layers = 3, rings = 120, segs = 80) {
  const { loft, species, eyes, eyeR, shading: sh, sizeAt } = ctx;
  const b = new Builder();
  const sfc = { p: new THREE.Vector3(), n: new THREE.Vector3(), t: new THREE.Vector3() };
  const P = new THREE.Vector3();
  const prev = new Float32Array(segs + 1);
  const pts = Array.from({ length: segs + 1 }, () => new THREE.Vector3());
  const iriN = new THREE.Vector3();
  const rng = mulberry32(ctx.seed + 99);
  const COLUMNS = 560;
  const sTop = loft.sMax - 0.12;
  const prof = loft.profile;
  const disc = species.facialDisc;
  const grid = [];
  for (let i = 0; i <= rings; i++) {
    const s = sTop - (i / rings) * (sTop - 0.05);
    for (let j = 0; j <= segs; j++) {
      const a = (j / segs) * Math.PI * 2;
      loft.surface(s, a, sfc);
      if (i > 0) prev[j] += pts[j].distanceTo(sfc.p);
      pts[j].copy(sfc.p);
      grid.push({ p: sfc.p.clone(), n: sfc.n.clone(), d: prev[j], s, a });
    }
  }
  for (let L = 0; L < layers; L++) {
    const lf = layers > 1 ? L / (layers - 1) : 0;
    const height = lerp(0.008, 0.03, lf);
    const start = b.count;
    for (let kk = 0; kk < grid.length; kk++) {
      const g = grid[kk];
      const j = kk % (segs + 1);
      const phi = g.a <= Math.PI ? g.a / Math.PI : (2 * Math.PI - g.a) / Math.PI;
      const { look, width } = sizeAt(g.s, phi);
      const tone = toneAt(sh, look, g.s, phi);
      const { gold, glit } = tone;
      const shade = tone.shade * wingShadow(loft, g.s, g.a);
      let fuzz = look.fuzz ?? Math.min(0.55 + (look.loose ?? 0) * 0.6, 1);
      // (kit) down at the vent
      fuzz = Math.max(fuzz, 0.9 * (1 - smoothstep(0.6, 1.3, g.s)) * (1 - smoothstep(0.3, 0.5, phi)));
      // keep the eyes and the root of the bill clear
      for (const e of eyes) fuzz *= smoothstep(eyeR * 1.0, eyeR * 1.6, g.p.distanceTo(e));
      fuzz *= 1 - smoothstep(loft.sMax - 0.7, loft.sMax - 0.2, g.s);
      // nor over a bare face or an owl's disc
      const s01 = loft.toKit(g.s);
      if (isBare(species, s01, phi) || (disc && ctx.inDisc(g.p, 1.04))) fuzz = 0;
      // no body fuzz on the folded wings
      {
        const wuv = loft.wingUV(g.s, g.a);
        if (wuv.u > 0.02 && wuv.u < 0.99) fuzz *= smoothstep(0.85, 1.15, Math.abs(wuv.v));
      }
      const sp = specFromLook(look, rng, shade, gold, sh.gold, glit);
      iriNormal(iriN, g.n, look);
      // small feathers, short fuzz: the head must not wear a halo
      P.copy(g.p).addScaledVector(g.n, height * (0.5 + 0.5 * Math.min(fuzz * 2, 1)) * clamp(width / 0.03, 0.4, 1));
      const sk = loft.skinOf(loft.toKit(g.s), -Math.cos(g.a));
      b.pos.push(P.x, P.y, P.z);
      b.nor.push(g.n.x, g.n.y, g.n.z);
      b.uv.push((j / segs) * COLUMNS, g.d);
      b.root.push(P.x, P.y, P.z);
      b.hinge.push(1, 0, 0);
      b.data.push(lf, loft.bodyCoord(g.s) * 0.8, look.lift, CH_FUZZ);
      b.iriN.push(iriN.x, iriN.y, iriN.z);
      // fuzz over the show scales stays dark: the scales do the shining
      b.cBase.push(sp.base.r, sp.base.g, sp.base.b, look.fine ? 0 : (look.iriStrength * glit * (1 + gold)) / 4);
      b.cTip.push(sp.tip.r, sp.tip.g, sp.tip.b, fuzz);
      b.cIri.push(sp.iri.r, sp.iri.g, sp.iri.b, look.iriPower / 32);
      b.cIri2.push(sp.iri2.r, sp.iri2.g, sp.iri2.b, lf);
      b.tuv.push(-1, -1, 1);
      b.si.push(...sk.bones);
      b.sw.push(...sk.weights);
    }
    for (let i = 0; i < rings; i++) {
      for (let j = 0; j < segs; j++) {
        const a = start + i * (segs + 1) + j;
        const c = a + segs + 1;
        // rings run bill → tail, so this winding faces out
        b.idx.push(a, c, a + 1, c, c + 1, a + 1);
      }
    }
  }
  return b;
}

// ------------------------------------------------------------------ entry

/**
 * Build the hero plumage of a kit bird. rig: createRig(species); options: atlas (the
 * species' feather atlas, plumage.js plumageTiles), density (contour feather count scale,
 * 1 = the lab's), fuzz ({ layers, rings, segs } or false), seed.
 * Returns { feathers, fuzz, unit, wing: { pivot, span, chord } (the resting wing's swing
 * frame, metres, left wing), counts }.
 */
export function buildCoat(rig, { atlas, density = 1, fuzz = {}, seed } = {}) {
  const species = rig.species;
  const loft = new Loft(rig);
  const k = loft.unit;
  const rest = restWingDef(rig, loft);
  loft.setRest(rest);
  const looks = coatLooks(species, atlas);
  const colours = lookColours(species);
  const lookOf = (s, phi, rnd = 0.5) => looks[kitLookAt(species, loft.toKit(s), clamp(phi, 0, 1), rnd * 2 - 1)];
  const sizeK = 1 / Math.sqrt(density);
  const posMul = (s, phi) => {
    // tail coverts: long, over the root of the tail; scapulars: long, over the shoulder
    const tc = 1 - smoothstep(0.9, 1.6, s);
    const sc = smoothstep(3.4, 3.9, s) * (1 - smoothstep(5.2, 5.7, s)) * smoothstep(0.52, 0.6, phi) * (1 - smoothstep(0.82, 0.9, phi));
    return { size: 1 + 0.45 * tc + 0.35 * sc, aspect: 1 + 0.25 * tc + 0.5 * sc, tilt: 8 * sc };
  };
  const widthOf = (look, s, phi) => Math.max(0.011, look.size * WIDTH_K * loft.radius(s) * posMul(s, phi).size * sizeK);
  /** look and graded width at a point of the loft */
  const sizeAt = (s, phi, rnd = 0.5) => {
    const look = lookOf(s, phi, rnd);
    let width = widthOf(look, s, phi);
    if (!look.fine) {
      // plain contour feathers grade in size across tract borders; show scales keep theirs
      const la = lookOf(s - 0.45, phi);
      const lb = lookOf(s + 0.45, phi);
      width = (width * 2 + (la.fine ? width : widthOf(la, Math.max(s - 0.45, 0), phi)) + (lb.fine ? width : widthOf(lb, Math.min(s + 0.45, loft.sMax), phi))) / 4;
    }
    const pm = posMul(s, phi);
    return { look, width, aspect: look.aspect * (look.fine ? 1 : pm.aspect), tiltAdd: look.fine ? 0 : pm.tilt };
  };
  const shading = { ...DEFAULT_SHADING, ...(species.plumage.shading ?? {}) };
  // where the folded wingtips lie: pose the rig's wings folded, read the outer primary's tip
  const foldTip = foldedWingTip(rig).multiplyScalar(k);
  const surfaces = {};
  const GRIDS = { flight: [10, 4], covert: [4, 2], tail: [9, 4] };
  const flightLooks = {};
  const ctx = {
    rig, species, loft, k, rest, looks, colours, atlas, sizeK, shading, lookOf, sizeAt, foldTip, seed: seed ?? species.id.length * 977 + 13,
    eyes: [rig.eyes.L.centre.clone().multiplyScalar(k), rig.eyes.R.centre.clone().multiplyScalar(k)],
    eyeR: species.eye.radius * k,
    brow: species.eye.brow ?? 0,
    // the brow ridge's line: over each eye, a little forward
    brows: ['L', 'R'].map((S) => {
      const E = rig.eyes[S];
      const up = new THREE.Vector3().crossVectors(E.axis, E.gaze).normalize();
      return E.centre.clone().addScaledVector(up, E.radius * 1.15).addScaledVector(E.gaze, E.radius * 0.5).multiplyScalar(k);
    }),
    counts: { contour: 0, gorget: 0, restWing: 0, flight: 0, covert: 0, tail: 0, disc: 0, fuzz: 0 },
    /** inside an owl's facial disc (lab units): the heart outline of body.js's dish, on the front of the face */
    inDisc: discTest(rig, k),
    surface(tileName, kind) {
      const key = `${tileName}|${kind}`;
      if (!surfaces[key]) {
        const t = atlas.tiles[tileName];
        const [along, across] = GRIDS[kind];
        surfaces[key] = featherSurface(t.spec, { along, across, xMax: t.xMax });
      }
      return surfaces[key];
    },
    flightLook(tileName) {
      return (flightLooks[tileName] ??= tileLook(ctx, tileName, { loose: atlas.tiles[tileName]?.spec.loose ?? 0 }));
    },
    bladeWidth(tileName, t) {
      if (!tileName.startsWith('wing.primary')) return 1;
      const pf = species.planform;
      const pW = pf.aspect === 'high' ? 0.17 : pf.aspect === 'broad' ? 0.25 : 0.21;
      return (t.spec.length * pW) / t.spec.width;
    },
  };
  const rng = mulberry32(ctx.seed);
  const coat = new Builder();
  addContour(coat, ctx, rng);
  addBillRim(coat, ctx, rng);
  addGorget(coat, ctx, rng);
  addFacialDisc(coat, ctx, rng);
  addCrest(coat, ctx, rng);
  for (const side of SIDES) {
    addWing(coat, ctx, side, rng);
    addRestWing(coat, ctx, side, rng);
  }
  addTail(coat, ctx, rng);
  addTailCoverts(coat, ctx, rng);
  const feathers = coat.build(1 / k);
  feathers.name = `${species.id}-coat`;
  let fuzzGeo = null;
  if (fuzz !== false) {
    const fb = buildFuzz(ctx, fuzz.layers ?? 3, fuzz.rings ?? 120, fuzz.segs ?? 80);
    ctx.counts.fuzz = fb.count;
    fuzzGeo = fb.build(1 / k);
    fuzzGeo.name = `${species.id}-fuzz`;
  }
  // the resting wing is feathers on the body: held off the flank, the shader turns them as one
  // piece about the shoulder end of the strip (left wing's frame; the right is its mirror)
  const sfc = { p: new THREE.Vector3(), n: new THREE.Vector3(), t: new THREE.Vector3() };
  const on = (u, vv) => {
    const q = loft.wingAt(u, vv, 1);
    return loft.surface(q.s, q.ang, sfc);
  };
  const pivot = on(0.03, 0.3).p.clone().multiplyScalar(1 / k);
  const span = on(0.95, 0).p.clone().multiplyScalar(1 / k).sub(pivot).normalize();
  const n = on(0.4, 0).n.clone();
  n.addScaledVector(span, -n.dot(span)).normalize();
  const chord = new THREE.Vector3().crossVectors(n, span);
  return { feathers, fuzz: fuzzGeo, unit: k, wing: { pivot, span, chord }, counts: ctx.counts, loft };
}

function discTest(rig, k) {
  const D0 = rig.disc;
  if (!D0) return () => false;
  return (pLab, edge = 0.97) => {
    const x = pLab.x / k, y = pLab.y / k, z = pLab.z / k;
    if (z < D0.c.z - D0.H * 0.45) return false;
    return discPolar(D0, x, y).r < edge;
  };
}

/**
 * Where the folded wing's tip lies, root-local metres (bind pose): the wrist rests by the
 * shoulder, the hand and the longest primary run back from it; never short of the tail root.
 * (The hummingbird's comes out at ~45 % of its tail, a robin's just past its uppertail
 * coverts, a swallow's at its fork, an eagle's well down its tail.)
 */
export function foldedWingTip(rig) {
  const W = rig.wings.L;
  const pMax = Math.max(...W.primaries.map((b) => b.userData.feather.length));
  const wristZ = W.shoulder.z + 0.15 * W.lengths.humerus;
  const tail = rig.tail.userData.bind;
  // a species may say where its folded wingtips reach, as a fraction of its tail (the primary
  // projection a field guide gives: a robin's a third of the way down, an eagle's near the tip,
  // a barn owl's just past it)
  const reach = rig.species.wing.foldTip;
  const z = reach != null ? tail.z - rig.species.tail.length * reach : Math.min(wristZ - (W.lengths.manus * 0.9 + pMax * 0.95), tail.z - rig.species.tail.length * 0.08);
  return new THREE.Vector3(0, tail.y, z);
}

export { Builder, plumageTiles };
