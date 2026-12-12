// The bird's skin and bare parts, skinned to the generic rig: the body loft
// (painted with the plumage's mean colours, so it reads with or without
// feathers — the far LOD is this alone), the bill, eyelids, legs and toes,
// the wing's leading edge, an owl's facial disc, eye rings and the eyes.
import * as THREE from 'three';
import { SkinGeo, lin, srgbToLin } from './geo.js';
import { loftPoint, thetaToPhi, LID_OPEN } from './rig.js';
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

function tube(geo, path, radii, colourAt, skinAt, sides = 8) {
  // path: Vector3[], radii: number[]; colourAt(i, j) → linear rgb; skinAt(i) → skin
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
      const p = path[i].clone().addScaledVector(a, Math.cos(ang) * radii[i]).addScaledVector(b, Math.sin(ang) * radii[i]);
      geo.vert(p, colourAt(i, j), [0.5, 0.5], skinAt(i));
    }
  }
  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < sides; j++) {
      const a = base + i * (sides + 1) + j;
      geo.quad(a, a + 1, a + sides + 1, a + sides + 2);
    }
  }
  // cap the end
  const c = geo.vert(path[n - 1], colourAt(n - 1, 0), [0.5, 0.5], skinAt(n - 1));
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
      case 'hook': return [bw * (1 - 0.75 * Math.pow(t, 1.2)), bd * 0.62 * (1 - 0.6 * Math.pow(t, 1.5)), bd * 0.38 * (1 - t)];
      case 'parrot': return [bw * (1 - 0.7 * Math.pow(t, 1.3)), bd * 0.62 * (1 - 0.55 * Math.pow(t, 1.4)), bd * 0.5 * (1 - 0.6 * t)];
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
        geo.vert(new THREE.Vector3(c.x + x, c.y + y, c.z), col, [0.5, 0.5], skin);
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
      geo.vert(new THREE.Vector3(c.x + w, c.y, c.z), col, [0.5, 0.5], skin);
      geo.vert(new THREE.Vector3(c.x - w, c.y, c.z), col, [0.5, 0.5], skin);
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
    tube(geo, tib, [r * 3.2, r * 2.6, (featherC ? 2.4 : 1.4) * r], () => featherC ?? bellyC, (i) => (i < 2 ? [[I[`leg${S}`], 1]] : [[I[`leg${S}`], 0.5], [I[`ankle${S}`], 0.5]]), sides);
    // tarsometatarsus: scaly; feathered owls and eagles wear "trousers" or stockings
    const tar = [];
    const n = 5;
    for (let i = 0; i <= n; i++) tar.push(ank.clone().lerp(foot, i / n));
    const feathTo = sp.legs.feathered ? (sp.legs.feet === 'raptor' && sp.eye.forward > 0.8 ? 1 : 0.45) : 0;
    tube(geo, tar, tar.map((_, i) => r * (featherC && i / n < feathTo ? 2.2 : 1) * (1 - 0.1 * (i / n))), (i) => (featherC && i / n < feathTo ? featherC : legC.map((v) => v * (0.9 + 0.2 * ((i * 7) % 3) / 2))), (i) => (i === 0 ? [[I[`ankle${S}`], 1]] : i === n ? [[I[`ankle${S}`], 0.5], [I[`foot${S}`], 0.5]] : [[I[`ankle${S}`], 1]]), sides);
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
      tube(geo, pts, rad, (i) => (i / m > 0.72 ? clawC : legC), () => [[I[`toe${S}${k}`], 1]], lod === 'far' ? 4 : 6);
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

function buildLidsAndRings(geo, rig, lod) {
  const sp = rig.species;
  const I = rig.index;
  const cols = lookColours(sp);
  for (const S of ['L', 'R']) {
    const E = rig.eyes[S];
    const lid = rig.bones[`lid${S}`];
    const { phi } = thetaToPhi(E.theta);
    const lidC = bodyColourAt(sp, cols, E.s, phi).colour.map((v) => v * 0.85);
    // the lid shell: a hemisphere facing "open" (rolled up and back into the head);
    // a blink rolls it down over the eye
    const OPEN = LID_OPEN;
    const dOpen = E.gaze.clone().applyAxisAngle(E.axis, OPEN);
    lid.userData.axis = E.axis.clone();
    lid.userData.open = 0;
    lid.userData.closed = -OPEN;
    const R = E.radius * 1.07;
    const n = lod === 'far' ? 4 : 8;
    const base = geo.count;
    const a = new THREE.Vector3().crossVectors(dOpen, E.axis).normalize();
    for (let i = 0; i <= n; i++) {
      const th = (i / n) * (Math.PI / 2) * 1.05;
      for (let j = 0; j <= n * 2; j++) {
        const ph = (j / (n * 2)) * Math.PI * 2;
        const dir = dOpen.clone().multiplyScalar(Math.cos(th)).addScaledVector(E.axis, Math.sin(th) * Math.cos(ph)).addScaledVector(a, Math.sin(th) * Math.sin(ph));
        geo.vert(E.centre.clone().addScaledVector(dir, R), lidC, [0.5, 0.5], [[I[`lid${S}`], 1]]);
      }
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < n * 2; j++) {
      const v = base + i * (n * 2 + 1) + j;
      geo.quad(v, v + 1, v + n * 2 + 1, v + n * 2 + 2);
    }
    // eye ring (robins: pale, thin)
    if (sp.eye.ring != null) {
      const rc = lin(sp.eye.ring);
      const m = 18;
      const b2 = geo.count;
      const u = new THREE.Vector3().crossVectors(E.gaze, E.axis).normalize();
      for (let i = 0; i <= m; i++) {
        const ang = (i / m) * Math.PI * 2;
        const dir = E.axis.clone().multiplyScalar(Math.cos(ang)).addScaledVector(u, Math.sin(ang));
        for (let k = 0; k <= 4; k++) {
          const t = (k / 4) * Math.PI * 2;
          const p = E.centre.clone().addScaledVector(E.gaze, E.radius * (0.55 + 0.14 * Math.cos(t))).addScaledVector(dir, E.radius * (0.92 + 0.16 * Math.sin(t)));
          geo.vert(p, rc, [0.5, 0.5], [[I.head, 1]]);
        }
      }
      for (let i = 0; i < m; i++) for (let k = 0; k < 4; k++) {
        const v = b2 + i * 5 + k;
        geo.quad(v, v + 1, v + 5, v + 6);
      }
    }
  }
}

/** The barn owl's heart-shaped facial disc: a shallow white dish rimmed with a ruff. */
function buildFacialDisc(geo, rig, lod) {
  const sp = rig.species;
  const fd = sp.facialDisc;
  if (!fd) return;
  const I = rig.index;
  const EL = rig.eyes.L, ER = rig.eyes.R;
  const c = EL.centre.clone().add(ER.centre).multiplyScalar(0.5);
  c.y -= fd.height * 0.08;
  c.z += EL.radius * 0.25;
  const W = fd.width / 2, H = fd.height / 2;
  const white = lin(fd.colour), rim = lin(fd.rim);
  const nr = lod === 'far' ? 5 : 10, na = lod === 'far' ? 16 : 40;
  const base = geo.count;
  for (let i = 0; i <= nr; i++) {
    const r = i / nr;
    for (let j = 0; j <= na; j++) {
      const a = (j / na) * Math.PI * 2;
      const sa = Math.sin(a), ca = Math.cos(a);
      // heart: a notch at the top (between the eyes, over the bill), a point at the chin
      const R = 1 - 0.22 * Math.pow(Math.max(0, sa), 10) - 0.18 * Math.pow(Math.max(0, -sa), 2) * (1 - Math.abs(ca));
      const x = ca * W * R * r;
      const y = sa * H * R * r * (sa < 0 ? 1.12 : 1);
      // a dish round each eye, a ridge down the middle to the bill, a raised ruff at the rim
      const dish = -fd.height * 0.13 * (1 - r * r);
      const ridge = fd.height * 0.11 * Math.exp(-Math.pow(x / (W * 0.16), 2)) * (1 - r * 0.6) * (sa < 0.3 ? 1 : 0.4);
      const ruff = fd.height * 0.08 * smoothstep(0.82, 1, r);
      // the disc wraps round the head a little at its sides
      const wrap = -fd.height * 0.32 * Math.pow(Math.abs(ca) * r, 2.4);
      const p = new THREE.Vector3(c.x + x, c.y + y, c.z + dish + ridge + ruff + wrap);
      const col = r > 0.86 ? rim.map((v, k) => lerp(white[k], v, smoothstep(0.86, 0.95, r))) : white.map((v) => v * lerp(0.9, 1, r));
      geo.vert(p, col, [0.5, 0.5], [[I.head, 1]]);
    }
  }
  for (let i = 0; i < nr; i++) for (let j = 0; j < na; j++) {
    const v = base + i * (na + 1) + j;
    geo.quad(v, v + na + 1, v + 1, v + na + 2);
  }
  rig.facialDisc = { centre: c, width: fd.width, height: fd.height };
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
      const c = bodyColourAt(sp, cols, ss, phi);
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
  // close the vent and the bill base
  buildBeak(geo, rig, lod);
  buildLegs(geo, rig, lod);
  // (the hero coat carries the arm's leading edge itself, folded away with the real wing)
  if (armTubes) buildArmTubes(geo, rig, lod);
  buildLidsAndRings(geo, rig, lod);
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

/** An iris texture: iris colour with radial fibres, a pupil, a dark limbal ring. */
export function irisTexture(colour, { pupil = 0.42, size = 128 } = {}) {
  const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size });
  const ctx = canvas.getContext('2d');
  const c = new THREE.Color(colour);
  const css = (k) => `rgb(${Math.round(clamp(c.r * k, 0, 1) * 255)},${Math.round(clamp(c.g * k, 0, 1) * 255)},${Math.round(clamp(c.b * k, 0, 1) * 255)})`;
  ctx.fillStyle = '#050505';
  ctx.fillRect(0, 0, size, size);
  const cx = size / 2;
  // u,v map: centre = gaze; radius ∝ angle from it (π → the edge)
  const irisR = size * 0.5 * (0.62 / Math.PI) * 2;
  const g = ctx.createRadialGradient(cx, cx, irisR * pupil, cx, cx, irisR);
  g.addColorStop(0, css(1.15));
  g.addColorStop(0.75, css(1));
  g.addColorStop(1, css(0.45));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cx, irisR, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = css(0.7);
  ctx.globalAlpha = 0.35;
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * irisR * pupil, cx + Math.sin(a) * irisR * pupil);
    ctx.lineTo(cx + Math.cos(a + 0.05) * irisR * 0.95, cx + Math.sin(a + 0.05) * irisR * 0.95);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#020202';
  ctx.beginPath();
  ctx.arc(cx, cx, irisR * pupil, 0, Math.PI * 2);
  ctx.fill();
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Both eyeballs as one skinned geometry (head bone); uv = angle round the gaze. */
export function buildEyeGeometry(rig, { lod = 'hero' } = {}) {
  const geo = new SkinGeo();
  const I = rig.index;
  const n = lod === 'far' ? 8 : 16;
  for (const S of ['L', 'R']) {
    const E = rig.eyes[S];
    const a = E.axis, b = new THREE.Vector3().crossVectors(E.gaze, a).normalize();
    const base = geo.count;
    for (let i = 0; i <= n; i++) {
      const th = (i / n) * Math.PI;
      for (let j = 0; j <= n * 2; j++) {
        const ph = (j / (n * 2)) * Math.PI * 2;
        const dir = E.gaze.clone().multiplyScalar(Math.cos(th)).addScaledVector(a, Math.sin(th) * Math.cos(ph)).addScaledVector(b, Math.sin(th) * Math.sin(ph));
        const r = th / Math.PI;
        geo.vert(E.centre.clone().addScaledVector(dir, E.radius), [1, 1, 1], [0.5 + 0.5 * r * Math.cos(ph), 0.5 + 0.5 * r * Math.sin(ph)], [[I.head, 1]]);
      }
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < n * 2; j++) {
      const v = base + i * (n * 2 + 1) + j;
      geo.quad(v, v + 1, v + n * 2 + 1, v + n * 2 + 2);
    }
  }
  return geo.build();
}

export { bodyColourAt };
export const _D = D;
