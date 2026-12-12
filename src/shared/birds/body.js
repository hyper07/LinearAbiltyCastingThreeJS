// The bird's skin and bare parts, skinned to the generic rig: the body loft
// (painted with the plumage's mean colours, so it reads with or without
// feathers — the far LOD is this alone), the bill, eyelids, legs and toes,
// the wing's leading edge, an owl's facial disc, eye rings and the eyes.
import * as THREE from 'three';
import { SkinGeo, lin, srgbToLin } from './geo.js';
import { loftPoint, thetaToPhi, LID_OPEN, EYE_DEPTH, discPoint, discPolar, discDepthAt } from './rig.js';
import { lookAt } from './species.js';
import { featherSpec, meanColour } from './featherShape.js';
import { clamp, lerp, smoothstep } from './math.js';

const D = Math.PI / 180;

/** Skin weights along the body for a station s (spine bones by station). */
export function spineSkin(rig, s) {
  const st = rig.stations;
  const I = rig.index;
  const stations = [['hips', st.hips], ['chest', st.chest], ['neck1', st.neck1], ['neck2', st.neck2], ['head', st.head]];
  let skin;
  if (s <= stations[0][1]) skin = [[I.hips, 1]];
  else if (s >= stations[4][1]) skin = [[I.head, 1]];
  else {
    for (let i = 0; i < 4; i++) {
      const [a, sa] = stations[i], [b, sb] = stations[i + 1];
      if (s >= sa && s <= sb) {
        const t = smoothstep(0, 1, (s - sa) / (sb - sa));
        skin = [[I[a], 1 - t], [I[b], t]];
        break;
      }
    }
  }
  // the vent and the tail coverts follow the tail a little
  const tw = (1 - smoothstep(0.0, 0.07, s)) * 0.6;
  if (tw > 0.001) skin = [...skin.map(([b, w]) => [b, w * (1 - tw)]), [I.tail, tw]];
  return skin;
}

/** Mean linear colour and iridescence of every look (cached on the species object). */
export function lookColours(species) {
  if (species._lookColours) return species._lookColours;
  const out = {};
  const all = { ...species.plumage.looks };
  for (const [k, v] of Object.entries(species.plumage.wing ?? {})) all[`wing.${k}`] = v;
  for (const [k, v] of Object.entries(species.plumage.tail ?? {})) all[`tail.${k}`] = v;
  for (const [name, spec] of Object.entries(all)) {
    const s = featherSpec({ length: 0.02, ...spec });
    const c = srgbToLin(meanColour(s));
    const ir = spec.iridescence;
    out[name] = { colour: c, iri: ir ? [...lin(ir.colour), ir.strength] : null, graze: ir ? lin(ir.graze ?? ir.colour) : null };
  }
  Object.defineProperty(species, '_lookColours', { value: out, enumerable: false });
  return out;
}

function bodyColourAt(species, cols, s, phi) {
  if (species.face) {
    const [cs, cp] = species.face.at, [rs, rp] = species.face.r;
    if (((s - cs) / rs) ** 2 + ((phi - cp) / rp) ** 2 < 1) return { colour: lin(species.face.colour), iri: null, graze: null, bare: true };
  }
  return cols[lookAt(species, s, phi)] ?? { colour: [0.2, 0.2, 0.2] };
}

/** True where the skin is bare (no contour feathers): the macaw's face. */
export function isBare(species, s, phi) {
  if (!species.face) return false;
  const [cs, cp] = species.face.at, [rs, rp] = species.face.r;
  return ((s - cs) / rs) ** 2 + ((phi - cp) / rp) ** 2 < 1;
}

function tube(geo, path, radii, colourAt, skinAt, sides = 8, tagAt = null) {
  // path: Vector3[], radii: number[]; colourAt(i, j) → linear rgb; skinAt(i) → skin;
  // tagAt(i, radial) → the vertex's aBare tag (bare-part shading), radial its outward unit vector
  const n = path.length;
  const base = geo.count;
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < n; i++) {
    const t = path[Math.min(n - 1, i + 1)].clone().sub(path[Math.max(0, i - 1)]).normalize();
    let a = new THREE.Vector3().crossVectors(t, up);
    if (a.lengthSq() < 1e-6) a.set(1, 0, 0);
    a.normalize();
    const b = new THREE.Vector3().crossVectors(a, t).normalize();
    for (let j = 0; j <= sides; j++) {
      const ang = (j / sides) * Math.PI * 2;
      const rad = a.clone().multiplyScalar(Math.cos(ang)).addScaledVector(b, Math.sin(ang));
      const p = path[i].clone().addScaledVector(rad, radii[i]);
      geo.vert(p, colourAt(i, j), [0.5, 0.5], skinAt(i), null, null, null, tagAt ? tagAt(i, rad) : null);
    }
  }
  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < sides; j++) {
      const a = base + i * (sides + 1) + j;
      geo.quad(a, a + 1, a + sides + 1, a + sides + 2);
    }
  }
  // cap the end
  const c = geo.vert(path[n - 1], colourAt(n - 1, 0), [0.5, 0.5], skinAt(n - 1), null, null, null, tagAt ? tagAt(n - 1, path[n - 1].clone().sub(path[n - 2]).normalize()) : null);
  for (let j = 0; j < sides; j++) geo.tri(base + (n - 1) * (sides + 1) + j, base + (n - 1) * (sides + 1) + j + 1, c);
}

/** The bill: upper and lower mandibles lofted along a drooping centreline. */
function buildBeak(geo, rig, lod) {
  const sp = rig.species;
  const bk = sp.beak;
  const I = rig.index;
  const base = rig.billBase;
  const nA = lod === 'far' ? 5 : 12, nR = lod === 'far' ? 4 : 8;
  const len = bk.length, bw = bk.width / 2, bd = bk.depth;
  const shape = bk.shape;
  const upperC = lin(bk.colour), lowerC = lin(bk.lower ?? bk.colour), cereC = bk.cere ? lin(bk.cere) : null, edgeC = bk.edge ? lin(bk.edge) : null;
  const hook = bk.hook ?? 0;
  const lowerLen = shape === 'hook' || shape === 'owl' ? 0.74 : shape === 'parrot' ? 0.62 : 0.97;
  const prof = (t) => {
    // half width, upper height, lower height (m) at t
    switch (shape) {
      case 'needle': return [bw * (1 - 0.82 * t), bd * 0.55 * (1 - 0.8 * t), bd * 0.45 * (1 - 0.8 * t)];
      case 'cone': return [bw * Math.pow(1 - t, 0.75), bd * 0.55 * Math.pow(1 - t, 0.8), bd * 0.45 * Math.pow(1 - t, 0.85)];
      case 'dagger': return [bw * Math.pow(1 - t, 0.95), bd * 0.52 * Math.pow(1 - t, 0.9), bd * 0.48 * Math.pow(1 - t, 0.9)];
      case 'gape': return [bw * Math.pow(1 - t, 1.4), bd * 0.55 * Math.pow(1 - t, 1.1), bd * 0.45 * Math.pow(1 - t, 1.1)];
      // (a raptor's bill stays deep and wide most of its length, then curls into the hook)
      case 'hook': return [bw * (1 - 0.62 * Math.pow(t, 1.8)), bd * 0.64 * (1 - 0.5 * Math.pow(t, 2.2)), bd * 0.36 * (1 - Math.pow(t, 1.4))];
      // (a parrot's upper mandible is a deep, broad-based hook: it narrows late)
      case 'parrot': return [bw * (1 - 0.6 * Math.pow(t, 1.8)), bd * 0.66 * (1 - 0.55 * Math.pow(t, 1.6)), bd * 0.5 * (1 - 0.6 * t)];
      case 'owl': return [bw * (1 - 0.7 * t), bd * 0.6 * (1 - 0.6 * t), bd * 0.4 * (1 - t)];
      default: return [bw * Math.pow(1 - t, 0.9), bd * 0.55 * Math.pow(1 - t, 0.95), bd * 0.45 * Math.pow(1 - t, 0.95)];
    }
  };
  // centreline: droop with the curve; hooks bend the upper tip down past the lower
  const centre = (t, upper) => {
    const curve = bk.curve ?? 0;
    let y = -curve * len * 0.35 * t * t;
    let z = len * t;
    if (upper && hook > 0) {
      const k = smoothstep(0.45, 1, t);
      y -= hook * bd * 0.75 * k * k;
      z -= hook * len * 0.18 * k * k * k;
    }
    return new THREE.Vector3(base.x, base.y + y, base.z + z);
  };
  for (const upper of [true, false]) {
    const start = geo.count;
    const tMax = upper ? 1 : lowerLen;
    const skin = upper ? [[I.head, 1]] : [[I.jaw, 1]];
    for (let i = 0; i <= nA; i++) {
      const t = (i / nA) * tMax;
      const [w, hu, hl] = prof(t / (upper ? 1 : lowerLen) * (upper ? 1 : 0.85));
      const c = centre(t, upper);
      for (let j = 0; j <= nR; j++) {
        const a = (j / nR) * Math.PI;
        // upper: the top half-ellipse (tomium at y = 0); lower: the bottom half
        const x = Math.cos(a) * w;
        const y = upper ? Math.sin(a) * Math.max(hu, 1e-5) : -Math.sin(a) * Math.max(hl, 1e-5);
        const tipT = t / tMax;
        let col = upper ? upperC : lowerC;
        if (cereC && upper && tipT < 0.22) col = cereC;
        if (edgeC && tipT < 0.25 && Math.abs(Math.cos(a)) > 0.75) col = edgeC;
        // bills are horn: the tip is a touch paler, the base a touch darker
        col = col.map((v) => v * lerp(0.85, 1.12, tipT));
        // (tag: along 0 base … 1 tip, 1 on the cutting edge — the shader draws the gape line and the gloss)
        geo.vert(new THREE.Vector3(c.x + x, c.y + y, c.z), col, [0.5, 0.5], skin, null, null, null, [upper ? 1 : 2, tipT, Math.abs(Math.cos(a)), 0]);
      }
    }
    for (let i = 0; i < nA; i++) {
      for (let j = 0; j < nR; j++) {
        const a = start + i * (nR + 1) + j;
        if (upper) geo.quad(a, a + nR + 1, a + 1, a + nR + 2);
        else geo.quad(a, a + 1, a + nR + 1, a + nR + 2);
      }
    }
    // the tomium: close each mandible with a flat strip so it reads solid when the bill opens
    const fl = geo.count;
    for (let i = 0; i <= nA; i++) {
      const t = (i / nA) * tMax;
      const [w] = prof(t / (upper ? 1 : lowerLen) * (upper ? 1 : 0.85));
      const c = centre(t, upper);
      const col = (upper ? upperC : lowerC).map((v) => v * 0.55);
      geo.vert(new THREE.Vector3(c.x + w, c.y, c.z), col, [0.5, 0.5], skin, null, null, null, [upper ? 1 : 2, t / tMax, 1, 0]);
      geo.vert(new THREE.Vector3(c.x - w, c.y, c.z), col, [0.5, 0.5], skin, null, null, null, [upper ? 1 : 2, t / tMax, 1, 0]);
    }
    for (let i = 0; i < nA; i++) {
      const a = fl + i * 2;
      if (upper) geo.quad(a, a + 1, a + 2, a + 3);
      else geo.quad(a, a + 2, a + 1, a + 3);
    }
  }
}

function buildLegs(geo, rig, lod) {
  const sp = rig.species;
  const I = rig.index;
  const legC = lin(sp.legs.colour);
  const featherC = sp.legs.feathered ? lin(sp.legs.feathered) : null;
  const clawC = lin(sp.legs.feet === 'raptor' ? 0x141210 : 0x2a2420).map((v, i) => (sp.legs.feet === 'raptor' ? v : lerp(v, legC[i], 0.4)));
  const r = 0.0045 * Math.pow(sp.size.mass, 0.42);
  const sides = lod === 'far' ? 5 : 8;
  const bellyC = lookColours(sp)[lookAt(sp, rig.stations.hips, 0.35)]?.colour ?? legC;
  for (const S of ['L', 'R']) {
    const L = rig.legs[S];
    const hip = L.leg.userData.bind, ank = L.ankle.userData.bind, foot = L.foot.userData.bind;
    // tibiotarsus: the feathered "drumstick", mostly inside the body
    const tib = [hip, hip.clone().lerp(ank, 0.5), ank];
    // (bare-legged birds: the drumstick's feathers end above the heel, which shows leg-coloured)
    tube(geo, tib, [r * 3.2, r * 2.6, (featherC ? 2.4 : 1.15) * r], (i) => featherC ?? (i < 2 ? bellyC : legC), (i) => (i < 2 ? [[I[`leg${S}`], 1]] : [[I[`leg${S}`], 0.5], [I[`ankle${S}`], 0.5]]), sides);
    // tarsometatarsus: scaly; feathered owls and eagles wear "trousers" or stockings
    const tar = [];
    const n = 5;
    for (let i = 0; i <= n; i++) tar.push(ank.clone().lerp(foot, i / n));
    const feathTo = sp.legs.feathered ? (sp.legs.feet === 'raptor' && sp.eye.forward > 0.8 ? 1 : 0.45) : 0;
    // (tag: scutes — transverse plates down the front of the tarsus, small round scales behind)
    const rowsT = ank.distanceTo(foot) / (r * 1.15);
    tube(geo, tar, tar.map((_, i) => r * (featherC && i / n < feathTo ? 2.2 : 1) * (1 - 0.1 * (i / n))), (i) => (featherC && i / n < feathTo ? featherC : legC), (i) => (i === 0 ? [[I[`ankle${S}`], 1]] : i === n ? [[I[`ankle${S}`], 0.5], [I[`foot${S}`], 0.5]] : [[I[`ankle${S}`], 1]]), lod === 'far' ? sides : 12, (i, rad) => (featherC && i / n < feathTo ? null : [3, (i / n) * rowsT, rad.z, Math.atan2(rad.x, rad.z)]));
    // toes, each on its own bone, ending in a claw (raptors: long hooked talons)
    for (let k = 0; k < 4; k++) {
      const toe = L.toes[k];
      const T = toe.userData.toe;
      const dir = new THREE.Vector3(Math.sin(T.yaw), 0, Math.cos(T.yaw));
      T.dir = dir;
      T.axis = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), dir).normalize();
      const pts = [];
      const m = lod === 'far' ? 3 : 6;
      const talon = sp.legs.feet === 'raptor' ? 0.42 : 0.25;
      for (let i = 0; i <= m; i++) {
        const t = i / m;
        const p = foot.clone().addScaledVector(dir, T.length * t);
        // the claw curves down
        p.y -= T.length * talon * smoothstep(0.7, 1, t) * smoothstep(0.7, 1, t) * 0.9;
        pts.push(p);
      }
      const rad = pts.map((_, i) => {
        const t = i / m;
        return r * 0.75 * (t < 0.72 ? 1 - 0.2 * t : lerp(0.8, 0.12, (t - 0.72) / 0.28));
      });
      // (tag: scutes across the top of each toe, a glossy claw)
      const rowsToe = T.length / (r * 0.9);
      tube(geo, pts, rad, (i) => (i / m > 0.72 ? clawC : legC), () => [[I[`toe${S}${k}`], 1]], lod === 'far' ? 4 : 8, (i, rd) => (i / m > 0.72 ? [5, i / m, 0, 0] : [4, (i / m) * rowsToe, rd.y, Math.atan2(rd.x, rd.y)]));
    }
  }
}

function buildArmTubes(geo, rig, lod) {
  const sp = rig.species;
  const I = rig.index;
  const cols = lookColours(sp);
  const c = (cols['wing.lesser'] ?? cols['wing.covert'])?.colour ?? [0.3, 0.3, 0.3];
  for (const S of ['L', 'R']) {
    const W = rig.wings[S];
    const pts = [W.humerus.userData.bind, W.ulna.userData.bind, W.manus.userData.bind, W.tip];
    const path = [], rad = [], skin = [];
    const chord = W.lengths.secondary;
    const bones = [I[`humerus${S}`], I[`ulna${S}`], I[`manus${S}`]];
    for (let seg = 0; seg < 3; seg++) {
      const n = lod === 'far' ? 2 : 4;
      for (let i = 0; i < n; i++) {
        const t = i / n;
        path.push(pts[seg].clone().lerp(pts[seg + 1], t).add(new THREE.Vector3(0, chord * 0.012, chord * 0.04 * (1 - seg * 0.3))));
        rad.push(chord * (0.085 - seg * 0.022) * (seg === 2 ? 1 - t * 0.6 : 1));
        const blend = t < 0.2 && seg > 0 ? 0.5 * (1 - t / 0.2) : 0;
        skin.push(blend > 0 ? [[bones[seg], 1 - blend], [bones[seg - 1], blend]] : [[bones[seg], 1]]);
      }
    }
    path.push(W.tip.clone().add(new THREE.Vector3(0, 0, chord * 0.01)));
    rad.push(chord * 0.012);
    skin.push([[bones[2], 1]]);
    // flatten the tube into the wing plane: wider (chord) than thick
    tube(geo, path, rad, () => c, (i) => skin[i], lod === 'far' ? 4 : 6);
  }
}

/** Add a quad (a b / c d, as SkinGeo.quad) facing away from `centre`. */
function quadOut(geo, a, b, c, d, centre) {
  const P = (i) => new THREE.Vector3(geo.pos[i * 3], geo.pos[i * 3 + 1], geo.pos[i * 3 + 2]);
  const pa = P(a), pb = P(b), pc = P(c), pd = P(d);
  // SkinGeo.quad's triangles (a, b, c) and (b, d, c) face along (b − a) × (c − a), (d − b) × (c − b)
  const t = new THREE.Vector3().crossVectors(pb.clone().sub(pa), pc.clone().sub(pa));
  t.add(new THREE.Vector3().crossVectors(pd.clone().sub(pb), pc.clone().sub(pb)));
  const facing = t.dot(pa.add(pd).multiplyScalar(0.5).sub(centre));
  if (facing < 0) geo.quad(b, a, d, c);
  else geo.quad(a, b, c, d);
}

/** Eye defaults: the opening (lemon half-angles, degrees front-back × up-down), pupil and iris angles (rad). */
export function eyeSpec(sp) {
  const e = sp.eye;
  const owl = (e.forward ?? 0) > 0.8;
  return {
    opening: e.opening ?? (owl ? [40, 36] : [43, 29]),
    pupil: e.pupil ?? (owl ? 0.5 : 0.36),
    iris: e.iris ?? 0.8,
    ring: e.ring ?? null,
    ringWidth: e.ringWidth ?? 0.3,
    lid: e.lid ?? 0x2a2a2e,
  };
}

/**
 * Round each eye, as in Feather Lab: the eye looks out of a lemon-shaped opening (long front
 * to back, the corner toward the bill sharper) in a low shell of bare skin whose thin lip is
 * the only part that shows — the species' eye ring if it has one (a robin's faint buff), else
 * dark slate. Outside the lip the shell darkens to the shadowed bases of the face feathers and
 * sinks to the skin, so the face feathers lie over it: the eye sits in the feathers, with no
 * flat ring round it. The upper lid is a shell under the lip; a blink rolls it down.
 */
function buildEyeSurround(geo, rig, lod) {
  const sp = rig.species;
  const I = rig.index;
  const cols = lookColours(sp);
  const es = eyeSpec(sp);
  const [oh, ov] = es.opening.map((d) => d * D);
  for (const S of ['L', 'R']) {
    const E = rig.eyes[S];
    const side = S === 'L' ? 1 : -1;
    const R = E.radius;
    const g = E.gaze;
    const F = E.axis.clone().multiplyScalar(side); // toward the bill
    const U = new THREE.Vector3().crossVectors(E.axis, g).normalize();
    const { phi } = thetaToPhi(E.theta);
    const face = bodyColourAt(sp, cols, E.s, phi).colour;
    const lip = lin(es.ring ?? es.lid);
    const lipW = es.ring != null ? es.ringWidth : 0.42;
    // the shell reaches the skin where a sphere of 1.05 R meets it (the eye sits EYE_DEPTH R in)
    const outer = Math.acos(EYE_DEPTH / 1.05);
    const SEG = lod === 'far' ? 16 : lod === 'mid' ? 32 : 64;
    const RINGS = lod === 'far' ? 2 : 6;
    const base = geo.count;
    const skin = [[I.head, 1]];
    for (let i = 0; i <= SEG; i++) {
      const a = (i / SEG) * Math.PI * 2;
      const cx = Math.cos(a), sy = Math.sin(a);
      const pw = cx > 0 ? 1.3 : 1.6;
      const inner = 1 / Math.pow(Math.pow(Math.abs(cx) / oh, pw) + Math.pow(Math.abs(sy) / ov, pw), 1 / pw);
      for (let j = 0; j <= RINGS; j++) {
        const t = j / RINGS;
        const th = lerp(Math.min(inner, outer - 0.05), outer, t);
        const lipK = Math.pow(Math.sin(Math.PI * Math.min(t / lipW, 1)), 0.6) * (t < lipW ? 1 : 0);
        const r = R * (1.05 + 0.02 * lipK - 0.04 * smoothstep(0.5, 1, t));
        const dir = g.clone().multiplyScalar(Math.cos(th)).addScaledVector(F, Math.sin(th) * cx).addScaledVector(U, Math.sin(th) * sy);
        const k = smoothstep(lipW * 0.6, lipW * 1.3, t);
        // (outside the lip: the dark, shadowed bases of the face feathers, not a ring of colour)
        const c = lip.map((v, q) => lerp(v * (0.6 + 0.45 * lipK), face[q] * 0.08 + 0.006, k));
        geo.vert(E.centre.clone().addScaledVector(dir, r), c, [0.5, 0.5], skin, null, null, null, [6, t, 0, 0]);
      }
    }
    for (let i = 0; i < SEG; i++) for (let j = 0; j < RINGS; j++) {
      const v = base + i * (RINGS + 1) + j;
      quadOut(geo, v, v + 1, v + RINGS + 1, v + RINGS + 2, E.centre);
    }
    // the upper lid: a cap rolled up and back under the lip, its edge a hair inside the
    // opening's upper rim (a thin lid line); a blink rolls it down over the eye
    const lid = rig.bones[`lid${S}`];
    const dOpen = g.clone().applyAxisAngle(E.axis, LID_OPEN);
    lid.userData.axis = E.axis.clone();
    lid.userData.open = 0;
    lid.userData.closed = -LID_OPEN;
    const capHalf = LID_OPEN - ov + 2 * D;
    const lidC = lip.map((v, q) => lerp(v, face[q] * 0.5, 0.5) * 0.85);
    const n = lod === 'far' ? 4 : 10;
    const b2 = geo.count;
    const a2 = new THREE.Vector3().crossVectors(dOpen, E.axis).normalize();
    for (let i = 0; i <= n; i++) {
      const th = (i / n) * capHalf;
      for (let j = 0; j <= n * 2; j++) {
        const ph = (j / (n * 2)) * Math.PI * 2;
        const dir = dOpen.clone().multiplyScalar(Math.cos(th)).addScaledVector(E.axis, Math.sin(th) * Math.cos(ph)).addScaledVector(a2, Math.sin(th) * Math.sin(ph));
        geo.vert(E.centre.clone().addScaledVector(dir, R * 1.035), lidC, [0.5, 0.5], [[I[`lid${S}`], 1]], null, null, null, [6, 0, 0, 0]);
      }
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < n * 2; j++) {
      const v = b2 + i * (n * 2 + 1) + j;
      quadOut(geo, v, v + 1, v + n * 2 + 1, v + n * 2 + 2, E.centre);
    }
  }
}

/**
 * The barn owl's heart-shaped facial disc: the dish under its feathers (coat.js lays the
 * radiating disc feathers, the ridge and the ruff on it). Drawn a shadowed grey-white, so
 * wherever the feathers part it reads as depth between them, never as a smooth white mask.
 */
function buildFacialDisc(geo, rig, lod) {
  const sp = rig.species;
  const fd = sp.facialDisc;
  if (!fd || !rig.disc) return;
  const I = rig.index;
  const white = lin(fd.colour), rim = lin(fd.rim);
  const nr = lod === 'far' ? 5 : 10, na = lod === 'far' ? 16 : 40;
  const base = geo.count;
  const p = new THREE.Vector3();
  for (let i = 0; i <= nr; i++) {
    const r = i / nr;
    for (let j = 0; j <= na; j++) {
      const a = (j / na) * Math.PI * 2;
      discPoint(rig.disc, r, a, p);
      const col = r > 0.86 ? rim.map((v, k) => lerp(white[k], v, smoothstep(0.86, 0.95, r)) * 0.6) : white.map((v) => v * lerp(0.45, 0.62, r));
      geo.vert(p, col, [0.5, 0.5], [[I.head, 1]]);
    }
  }
  for (let i = 0; i < nr; i++) for (let j = 0; j < na; j++) {
    const v = base + i * (na + 1) + j;
    geo.quad(v, v + na + 1, v + 1, v + na + 2);
  }
  rig.facialDisc = { centre: rig.disc.c, width: fd.width, height: fd.height };
}

/** The body loft (skin painted with the plumage) and every bare part, as one skinned geometry. */
const frameTmp = {};
export function buildBodyGeometry(rig, { lod = 'hero', armTubes = true, throatHole = null } = {}) {
  const sp = rig.species;
  const geo = new SkinGeo();
  const cols = lookColours(sp);
  const nS = lod === 'hero' ? 56 : lod === 'mid' ? 34 : 18;
  const nT = lod === 'hero' ? 40 : lod === 'mid' ? 24 : 12;
  const p = new THREE.Vector3();
  for (let i = 0; i <= nS; i++) {
    // more rings on the head
    const t = i / nS;
    const s = t < 0.5 ? t * 1.3 * 0.5 / 0.65 : 0.5 + (t - 0.5) * 0.7 / 0.5 * (0.5 / 0.7);
    const ss = Math.min(1, t < 0.62 ? t * (rig.profile.headStart / 0.62) : rig.profile.headStart + (t - 0.62) / 0.38 * (1 - rig.profile.headStart));
    void s;
    const skin = spineSkin(rig, ss);
    for (let j = 0; j <= nT; j++) {
      const th = (j / nT) * Math.PI * 2;
      loftPoint(rig.profile, ss, th, p);
      const { phi } = thetaToPhi(th);
      // (the skin shows where the feathers part, and what lies over it there are the tips of the
      // feathers rooted a little nearer the head: its colour is theirs, so a gap at a border
      // shows the colour above it, not a toothed edge)
      const fr0 = rig.profile.frame(ss, frameTmp);
      const reach = clamp(Math.PI * Math.sqrt((fr0.w * fr0.w + ((fr0.rv + fr0.rd) / 2) ** 2) * 2) * 0.035, rig.profile.L * 0.012, rig.profile.L * 0.15) / rig.profile.L;
      const c = bodyColourAt(sp, cols, isBare(sp, ss, phi) ? ss : Math.min(1, ss + reach), phi);
      // under the coat the skin sits a feather's thickness in, so the feathers always lie on
      // top of it (bends, the round breast); none on the face, where eyes, lids and bill meet it
      if (!c.bare) {
        const f = rig.profile.frame(ss, frameTmp);
        const P = Math.PI * Math.sqrt((f.w * f.w + ((f.rv + f.rd) / 2) ** 2) * 2);
        const feather = clamp(P * 0.07, rig.profile.L * 0.025, rig.profile.L * 0.3);
        const hs = rig.profile.headStart;
        const k = 1 - smoothstep(hs + (1 - hs) * 0.35, hs + (1 - hs) * 0.7, ss);
        const inset = feather * 0.14 * k;
        const dx = p.x, dy = p.y - f.y;
        const r = Math.hypot(dx, dy);
        if (r > inset * 2) {
          p.x -= (dx / r) * inset;
          p.y -= (dy / r) * inset;
        }
      }
      // an owl's face lies behind its facial disc: the loft's front, which would poke through the
      // dish, is pressed back under it
      if (rig.disc && p.z > rig.disc.c.z - rig.disc.H) {
        const dp = discPolar(rig.disc, p.x, p.y);
        if (dp.r < 1.05) {
          const zMax = discDepthAt(rig.disc, p.x, p.y) - rig.disc.height * 0.04 * smoothstep(1.05, 0.85, dp.r);
          if (p.z > zMax) p.z = zMax;
        }
      }
      // a touch darker under the feathers (the gaps between them read as depth)
      const k = c.bare ? 1 : 0.9;
      geo.vert(p, c.colour.map((v) => v * k), [0.5, 0.5], skin, c.iri ? [...c.iri.slice(0, 3), c.iri[3] * 0.6] : null, c.graze ? [...c.graze, ((i * 7 + j * 13) % 17) / 17] : null);
    }
  }
  const loftCount = geo.count;
  const sOfRing = (i) => {
    const t = i / nS;
    return Math.min(1, t < 0.62 ? t * (rig.profile.headStart / 0.62) : rig.profile.headStart + (t - 0.62) / 0.38 * (1 - rig.profile.headStart));
  };
  for (let i = 0; i < nS; i++) for (let j = 0; j < nT; j++) {
    const a = i * (nT + 1) + j;
    // (the hero coat, as Feather Lab's skin: no skin under the throat and the front of the neck
    // (the lab cuts to cos > −0.25; the kit keeps the sides, which show through the coat).
    // When the head comes down the feathers there slide over each other, but skin stretched
    // from chin to breast would stand out in front of them as a sheet)
    if (throatHole) {
      const sm = (sOfRing(i) + sOfRing(i + 1)) / 2;
      if (sm > throatHole[0] && sm < throatHole[1] && Math.cos(((j + 0.5) / nT) * Math.PI * 2) > 0.35) continue;
    }
    // wound so the faces point out of the body (the other way round, the inside of the
    // shell showed through every gap between the feathers)
    geo.quad(a, a + 1, a + nT + 1, a + nT + 2);
  }
  // close the bill base and the vent: an open loft end showed as a black hole in the face
  // round the bill (an eagle's, a macaw's) where the bill is narrower than the face
  for (const [i, sign] of rig.disc ? [[0, -1]] : [[nS, 1], [0, -1]]) {
    const ring = i * (nT + 1);
    const f = rig.profile.frame(i === nS ? 1 : 0, frameTmp);
    // (a shallow cone sunk into the face, in shadow: it reads as the recess round the bill)
    const c0 = geo.col.slice(ring * 3, ring * 3 + 3).map((v) => v * 0.2);
    const centre = geo.vert(new THREE.Vector3(0, f.y, f.z - sign * Math.min(f.w, f.rd) * 0.6), c0, [0.5, 0.5], spineSkin(rig, i === nS ? 1 : 0));
    const cv = new THREE.Vector3(0, f.y, f.z - sign * 10);
    for (let j = 0; j < nT; j++) {
      const a = ring + j;
      // facing out of the body (away from a point well inside it)
      const pa = new THREE.Vector3(geo.pos[a * 3], geo.pos[a * 3 + 1], geo.pos[a * 3 + 2]);
      const pb = new THREE.Vector3(geo.pos[(a + 1) * 3], geo.pos[(a + 1) * 3 + 1], geo.pos[(a + 1) * 3 + 2]);
      const pc = new THREE.Vector3(geo.pos[centre * 3], geo.pos[centre * 3 + 1], geo.pos[centre * 3 + 2]);
      const nrm = pb.clone().sub(pc).cross(pa.clone().sub(pc));
      if (nrm.dot(pc.clone().sub(cv)) > 0) geo.tri(centre, a + 1, a);
      else geo.tri(centre, a, a + 1);
    }
  }
  buildBeak(geo, rig, lod);
  buildLegs(geo, rig, lod);
  // (the hero coat carries the arm's leading edge itself, folded away with the real wing)
  if (armTubes) buildArmTubes(geo, rig, lod);
  buildEyeSurround(geo, rig, lod);
  const discFrom = geo.count;
  buildFacialDisc(geo, rig, lod);
  const discTo = geo.count;
  const g = geo.build();
  g.name = `${sp.id}-body-${lod}`;
  // aFeath: where each loft vertex is (s, around) and how feathered it is, plus the rows
  // the pattern draws per unit s — about as many as the contour feathers have
  const prof = rig.profile;
  const mid = prof.frame(prof.bodyEnd * 0.6, frameTmp);
  const girth = Math.PI * Math.sqrt((mid.w * mid.w + ((mid.rv + mid.rd) / 2) ** 2) * 2);
  const fLen = clamp(girth * 0.07, prof.L * 0.025, prof.L * 0.3);
  const rows = Math.round(prof.L / (fLen * 0.42));
  const fe = new Float32Array(g.attributes.position.count * 4);
  for (let i = 0; i <= nS; i++) for (let j = 0; j <= nT; j++) {
    const v = i * (nT + 1) + j;
    if (v >= loftCount) break;
    const t = i / nS;
    const ss = Math.min(1, t < 0.62 ? t * (prof.headStart / 0.62) : prof.headStart + (t - 0.62) / 0.38 * (1 - prof.headStart));
    const { phi } = thetaToPhi((j / nT) * Math.PI * 2);
    const bare = isBare(sp, ss, phi) || (sp.facialDisc && ss > 1 - (1 - prof.headStart) * 0.75 && phi < 0.6);
    // the pattern thins out over the bill end of the face (tiny feathers there)
    const w = bare ? 0 : 1 - smoothstep(0.93, 0.99, ss);
    fe.set([ss, j / nT, w, rows], v * 4);
  }
  // an owl's facial disc: fine feathers radiating from the middle out to the ruff
  if (discTo > discFrom) {
    const na = lod === 'far' ? 16 : 40, nr = lod === 'far' ? 5 : 10;
    for (let v = discFrom; v < discTo; v++) {
      const i = Math.floor((v - discFrom) / (na + 1)), j = (v - discFrom) % (na + 1);
      fe.set([1 - i / nr, j / na, smoothstep(0.05, 0.25, i / nr), 12], v * 4);
    }
  }
  g.setAttribute('aFeath', new THREE.BufferAttribute(fe, 4));
  return g;
}

/**
 * An iris texture (the GLB's eye; the live eye draws its iris in the shader): uv is the polar
 * map of buildEyeGeometry (centre = gaze, radius ∝ angle from it, π at the edge). Angles in rad.
 */
export function irisTexture(colour, { pupil = 0.36, iris = 0.8, size = 128 } = {}) {
  const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size });
  const ctx = canvas.getContext('2d');
  const c = new THREE.Color(colour);
  const css = (k) => `rgb(${Math.round(clamp(c.r * k, 0, 1) * 255)},${Math.round(clamp(c.g * k, 0, 1) * 255)},${Math.round(clamp(c.b * k, 0, 1) * 255)})`;
  ctx.fillStyle = '#050505';
  ctx.fillRect(0, 0, size, size);
  const cx = size / 2;
  const px = (ang) => (ang / Math.PI) * size * 0.5;
  const irisR = px(iris), pupilR = px(pupil);
  const g = ctx.createRadialGradient(cx, cx, pupilR, cx, cx, irisR);
  g.addColorStop(0, css(1.2));
  g.addColorStop(0.7, css(0.95));
  g.addColorStop(1, css(0.3));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cx, irisR, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = css(0.7);
  ctx.globalAlpha = 0.35;
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * pupilR, cx + Math.sin(a) * pupilR);
    ctx.lineTo(cx + Math.cos(a + 0.05) * irisR * 0.95, cx + Math.sin(a + 0.05) * irisR * 0.95);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#020202';
  ctx.beginPath();
  ctx.arc(cx, cx, pupilR, 0, Math.PI * 2);
  ctx.fill();
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * The eye material, after Feather Lab's: a wet bead — a rough near-black base under a
 * mirror clearcoat, so what shows is the world reflected (the env map, kept dim) plus one
 * sharp catch-light: a small bright window of sky up and in front of the bird, mirrored by
 * the cornea (uCatchDir: view space, up and to the left of the camera by default). The iris and pupil
 * are drawn from the eye's uv (crisp at any size): a black pupil in a dark iris whose fibres
 * and paler collarette only show in light; pale-eyed species (eagle, macaw) a pale ring.
 * The canvas iris stays as the map for the GLB export.
 */
export function createEyeMaterial(species) {
  const es = eyeSpec(species);
  const iris = new THREE.Color(species.eye.colour);
  const uniforms = {
    uIrisCol: { value: iris.clone() },
    uPupil: { value: es.pupil },
    uIrisA: { value: es.iris },
    uCatchDir: { value: new THREE.Vector3(-0.32, 0.42, 1).normalize() },
    uCatch: { value: 1.6 },
  };
  const m = new THREE.MeshPhysicalMaterial({
    map: irisTexture(species.eye.colour, { pupil: es.pupil, iris: es.iris }),
    roughness: 0.35,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.03,
    envMapIntensity: 0.45,
    specularIntensity: 0.12,
    ior: 1.4,
  });
  m.name = 'Eye';
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform vec3 uIrisCol;
uniform float uPupil;
uniform float uIrisA;
uniform vec3 uCatchDir;
uniform float uCatch;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
#ifdef USE_MAP
{
  vec2 eq = vMapUv - 0.5;
  float th = length(eq) * 2.0 * PI;
  float az = atan(eq.y, eq.x);
  float aa = max(fwidth(th), 1e-4) * 1.2;
  float pupil = 1.0 - smoothstep(uPupil - aa, uPupil + aa, th);
  float t = clamp((th - uPupil) / max(uIrisA - uPupil, 1e-3), 0.0, 1.0);
  float fib = 1.0 + (0.2 * sin(az * 61.0 + 3.0 * sin(az * 9.0)) + 0.1 * sin(az * 23.0 + 1.7)) * (1.0 - smoothstep(0.5, 2.0, aa * 40.0));
  vec3 ir = uIrisCol * fib * mix(0.95, 0.6, t) * mix(1.0, 0.2, smoothstep(0.7, 1.0, t));
  vec3 col = mix(ir, vec3(0.0006, 0.0007, 0.001), pupil);
  diffuseColor.rgb = mix(col, uIrisCol * 0.08, smoothstep(uIrisA, uIrisA + 0.12, th));
}
#endif`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
{
  // one sharp catch-light: a small window of bright sky above and behind the camera, mirrored
  // by the cornea (in view space, so every close-up has it, as every photograph does)
  vec3 Rv = reflect(-geometryViewDir, normal);
  float cw = dot(normalize(Rv), normalize(uCatchDir));
  float aw = max(fwidth(cw), 1e-4);
  float spot = smoothstep(0.9925 - aw, 0.9925 + aw, cw);
  totalEmissiveRadiance += vec3(1.0, 0.98, 0.94) * (spot * uCatch + smoothstep(0.96, 0.995, cw) * 0.04);
  // a mirror-sharp sun highlight is thousands of nits on one pixel: keep the glints finite
  reflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(1.6));
  #ifdef USE_CLEARCOAT
  clearcoatSpecularDirect = min(clearcoatSpecularDirect, vec3(2.2));
  clearcoatSpecularIndirect = min(clearcoatSpecularIndirect, vec3(2.2));
  #endif
}`);
  };
  m.customProgramCacheKey = () => 'bird-eye-v2';
  m.userData.eye = uniforms;
  return m;
}

/** Both eyes as one skinned geometry (head bone): spheres with a cornea bulge; uv = the polar map round the gaze. */
export function buildEyeGeometry(rig, { lod = 'hero' } = {}) {
  const geo = new SkinGeo();
  const I = rig.index;
  const n = lod === 'far' ? 8 : lod === 'mid' ? 14 : 24;
  for (const S of ['L', 'R']) {
    const E = rig.eyes[S];
    const a = E.axis, b = new THREE.Vector3().crossVectors(E.gaze, a).normalize();
    const base = geo.count;
    for (let i = 0; i <= n; i++) {
      const th = (i / n) * Math.PI;
      const bulge = 1 + 0.028 * smoothstep(0.55, 1, Math.cos(th));
      for (let j = 0; j <= n * 2; j++) {
        const ph = (j / (n * 2)) * Math.PI * 2;
        const dir = E.gaze.clone().multiplyScalar(Math.cos(th)).addScaledVector(a, Math.sin(th) * Math.cos(ph)).addScaledVector(b, Math.sin(th) * Math.sin(ph));
        const r = th / Math.PI;
        geo.vert(E.centre.clone().addScaledVector(dir, E.radius * bulge), [1, 1, 1], [0.5 + 0.5 * r * Math.cos(ph), 0.5 + 0.5 * r * Math.sin(ph)], [[I.head, 1]]);
      }
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < n * 2; j++) {
      const v = base + i * (n * 2 + 1) + j;
      quadOut(geo, v, v + 1, v + n * 2 + 1, v + n * 2 + 2, E.centre);
    }
  }
  return geo.build();
}

export { bodyColourAt };
export const _D = D;
