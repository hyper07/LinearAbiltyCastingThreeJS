// The bird's skin and bare parts, skinned to the generic rig: the body loft
// (painted with the plumage's mean colours, so it reads with or without
// feathers — the far LOD is this alone), the bill, eyelids, legs and toes,
// the wing's leading edge, an owl's facial disc, eye rings and the eyes.
import * as THREE from 'three';
import { SkinGeo, lin, srgbToLin } from './geo.js';
import { loftPoint, thetaToPhi, LID_OPEN, EYE_DEPTH, discPoint, discPolar, discDepthAt, tarsusRadius, toeRadius } from './rig.js';
import { lookAt } from './species.js';
import { featherSpec, meanColour } from './featherShape.js';
import { clamp, lerp, smoothstep } from './math.js';

const D = Math.PI / 180;
/** how far (in joints) the throat's skin binding lags toward the neck (spineSkin) */
export const THROAT_SKEW = 0.9;

/**
 * Skin weights along the body for a station s: a quadratic B-spline over the spine's joints
 * (hips, chest, neck1, neck2, head — rig.stations.pivot), so each ring of the skin follows two
 * or three bones and a bend is spread over the neck instead of creasing at one joint (round 4).
 * v (−1 the belly line … 1 the back line): the throat follows the neck more than the head, so a
 * head bent down on an upright body tucks its chin over full throat feathers instead of
 * folding the throat in (the crease and the ruff of round 3).
 */
export function spineSkin(rig, s, v = 0) {
  const st = rig.stations;
  const pv = st.pivot ?? st;
  const I = rig.index;
  const names = ['hips', 'chest', 'neck1', 'neck2', 'head'];
  const at = names.map((n) => pv[n]);
  // u: the joint coordinate (0 hips … 4 head), piecewise linear in s; ends held by the end bones
  let u;
  if (s <= at[0]) u = (s - at[0]) / (at[1] - at[0]);
  else if (s >= at[4]) u = 4 + (s - at[4]) / (at[4] - at[3]);
  else {
    let i = 0;
    while (i < 3 && s > at[i + 1]) i++;
    u = i + (s - at[i]) / (at[i + 1] - at[i]);
  }
  if (v < 0) u -= THROAT_SKEW * -v * smoothstep(1.6, 2.6, u) * (1 - smoothstep(4.2, 4.9, u));
  const w = [0, 0, 0, 0, 0];
  const c = Math.round(u);
  for (let k = c - 1; k <= c + 1; k++) {
    const x = Math.abs(u - k);
    const b = x < 0.5 ? 0.75 - x * x : x < 1.5 ? 0.5 * (1.5 - x) * (1.5 - x) : 0;
    w[clamp(k, 0, 4)] += b;
  }
  let skin = [];
  let tot = 0;
  for (let k = 0; k < 5; k++) if (w[k] > 1e-4) tot += w[k];
  for (let k = 0; k < 5; k++) if (w[k] > 1e-4) skin.push([I[names[k]], w[k] / tot]);
  // the vent and the tail coverts follow the tail a little
  const tw = (1 - smoothstep(0.0, 0.07, s)) * 0.6;
  if (tw > 0.001) skin = [...skin.map(([b, wt]) => [b, wt * (1 - tw)]), [I.tail, tw]];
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
    const d2 = ((s - cs) / rs) ** 2 + ((phi - cp) / rp) ** 2;
    if (d2 < 1) {
      // (a soft-edged patch — an eagle's lores — pales into the feathers round it)
      const fs = species.face.soft ?? 0;
      const c = lin(species.face.colour);
      if (fs > 0) {
        const f = cols[lookAt(species, s, phi)]?.colour ?? c;
        const k = smoothstep(0.7, 1, Math.sqrt(d2)) * 0.5;
        return { colour: c.map((v, i) => lerp(v, f[i], k)), iri: null, graze: null, bare: true };
      }
      return { colour: c, iri: null, graze: null, bare: true };
    }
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

const bez3 = (p, t) => {
  const u = 1 - t;
  return u * u * u * p[0] + 3 * u * u * t * p[1] + 3 * u * t * t * p[2] + t * t * t * p[3];
};

/**
 * Where a point of the loft lies in a species' bare face (`species.face`): its elliptical
 * distance from the patch's centre (< 1 inside). Infinity without a bare face.
 */
export function bareDist(species, s, phi) {
  if (!species.face) return Infinity;
  const [cs, cp] = species.face.at, [rs, rp] = species.face.r;
  return Math.sqrt(((s - cs) / rs) ** 2 + ((phi - cp) / rp) ** 2);
}

/**
 * A raptor's bill (shape 'hook', round 5), grown out of the face rather than pushed into it:
 * - the upper mandible is drawn from its side profile — the culmen (a cubic from the cere that
 *   arcs continuously down into the hook) and the tomium (the cutting edge, from the gape
 *   forward in a gentle S, then down the inside of the hook) — with an arched section between
 *   them, deep and laterally compressed (narrower than deep, narrowing toward the culmen);
 * - its first third is the cere: at the base the section IS the face loft's front ring (the
 *   upper half above the gape line), so the skin of the face runs on into the bill with no step
 *   or seam, and blends over the cere into the horn's own section — a smooth saddle round the
 *   base, waxy yellow, with a slit nostril; the horn is glossier toward the tip;
 * - the lower mandible likewise takes the ring's lower half at its base and runs inside the
 *   upper's tomium to a blunt tip under the hook;
 * - the gape (bk.gape): a fleshy yellow rictal flange from the bill's corner back along the
 *   lores to below the eye, nearly level in a gentle S, with only a thin darker crease under it.
 */
function buildHookBill(geo, rig, lod) {
  const sp = rig.species;
  const bk = sp.beak;
  const I = rig.index;
  const base = rig.billBase;
  const prof = rig.profile;
  const nA = lod === 'far' ? 8 : lod === 'mid' ? 14 : 28, nR = lod === 'far' ? 6 : lod === 'mid' ? 10 : 18;
  const len = bk.length, bd = bk.depth, bw = bk.width / 2;
  const hook = bk.hook ?? 0.5;
  const upperC = lin(bk.colour), lowerC = lin(bk.lower ?? bk.colour), cereC = lin(bk.cere ?? bk.colour);
  // the skin's own colour round the face's front ring: the cere takes it over within a few mm,
  // so no colour edge marks where face ends and bill begins
  const cols = lookColours(sp);
  const ringColour = (th) => {
    const { phi } = thetaToPhi(th);
    const c = bodyColourAt(sp, cols, 1, phi);
    return c.bare ? c.colour : c.colour.map((v) => v * 0.9);
  };
  // --- the face's front ring (s = 1), split at the gape line (base.y)
  const fr = prof.frame(1, {});
  const P = new THREE.Vector3();
  let th0 = Math.PI / 2;
  {
    // theta on the left side where the ring crosses the gape line
    let lo = 0.001, hi = Math.PI - 0.001;
    for (let k = 0; k < 40; k++) {
      const m = (lo + hi) / 2;
      loftPoint(prof, 1, m, P);
      if (P.y < base.y) lo = m; else hi = m;
    }
    th0 = (lo + hi) / 2;
  }
  // the face carried on past its front ring: it leaves the ring with the face's own slope (no
  // crease where skin meets bill) and levels out over the cere (dz: metres forward of the ring)
  const R0 = new THREE.Vector3(), R1 = new THREE.Vector3();
  const dsK = 0.012, dzK = dsK * prof.L, Zc = len * 0.16;
  const carried = (th, dz, out) => {
    loftPoint(prof, 1, th, out);
    loftPoint(prof, 1 - dsK, th, R1);
    R0.copy(out).sub(R1).divideScalar(dzK); // d(point)/dz
    const e = Math.min(dz, Zc);
    const k = e - (e * e) / (2 * Zc); // slope 1 at the ring, 0 from Zc on
    out.x += R0.x * k;
    out.y += R0.y * k;
    out.z += dz;
    return out;
  };
  const thUpper = (a) => (a <= Math.PI / 2 ? lerp(th0, Math.PI, a / (Math.PI / 2)) : 2 * Math.PI - lerp(th0, Math.PI, (Math.PI - a) / (Math.PI / 2)));
  const thLower = (a) => (a <= Math.PI / 2 ? lerp(th0, 0, a / (Math.PI / 2)) : 2 * Math.PI - lerp(th0, 0, (Math.PI - a) / (Math.PI / 2)));
  // a 0 the left gape corner … π/2 the top (chin) … π the right corner
  const ringUpper = (a, dz, out) => carried(thUpper(a), dz, out);
  const ringLower = (a, dz, out) => carried(thLower(a), dz, out);
  // --- the side profile (units of len: z forward of the base, y up from the gape line)
  const ringTop = (fr.y + fr.rd - base.y) / len;
  const ringBot = (base.y - (fr.y - fr.rv)) / len;
  const hc = Math.max(ringTop, (bd * 0.66) / len);
  const tipZ = 1 - 0.3 * hook, tipY = -1.12 * hook;
  const CZ = [0, 0.5, 1.12, tipZ], CY = [ringTop, hc * 1.04, hc * 0.7, tipY];
  const TZ = [0, 0.45, 0.8, tipZ], TY = [0, -0.075, -0.02, tipY];
  // the lower mandible: shorter, its top just inside the upper's tomium, its gonys rising to the tip
  const lz = 0.72 * tipZ;
  const hl = Math.max(ringBot, (bd * 0.34) / len);
  const GZ = [0, 0.3 * lz, 0.75 * lz, lz], GY = [-hl, -hl * 0.95, -hl * 0.5, -0.1];
  const halfW = (u) => bw * (0.92 - 0.3 * u) * (1 - 0.82 * smoothstep(0.7, 1, u));
  const cereEnd = 0.3;
  const EX = 2 / 2.7; // section squareness across (flat, near-vertical sides)
  const EY = 2 / 2.1; // and up (a rounded culmen)
  const upperPoint = (u, a, out) => {
    const ca = Math.cos(a), sa = Math.sin(a);
    const yf = Math.pow(Math.abs(sa), EY);
    const cz = bez3(CZ, u), cy = bez3(CY, u), tz = bez3(TZ, u), ty = bez3(TY, u);
    const x = Math.sign(ca) * Math.pow(Math.abs(ca), EX) * halfW(u) * (1 - 0.4 * yf);
    out.set(base.x + x, base.y + lerp(ty, cy, yf) * len, base.z + lerp(tz, cz, yf) * len);
    // the cere: the face's own ring, carried forward and blended into the horn's section
    const m = 1 - smoothstep(0, cereEnd, u);
    if (m > 0) {
      ringUpper(a, out.z - base.z, P);
      out.lerp(P, m * m * (3 - 2 * m));
    }
    return out;
  };
  const lowerPoint = (v, a, out) => {
    const ca = Math.cos(a), sa = Math.sin(a);
    const yf = Math.pow(Math.abs(sa), EY);
    const z = bez3(GZ, v) * len;
    const top = lerp(-0.012, -0.05, v) * len, bot = bez3(GY, v) * len;
    const x = Math.sign(ca) * Math.pow(Math.abs(ca), EX) * halfW(v * lz) * 0.9 * (1 - 0.3 * yf);
    out.set(base.x + x, base.y + lerp(top, bot, yf), base.z + z);
    const m = 1 - smoothstep(0, cereEnd * 0.8, v);
    if (m > 0) {
      ringLower(a, out.z - base.z, P);
      out.lerp(P, m * m * (3 - 2 * m));
    }
    return out;
  };
  const Q = new THREE.Vector3();
  for (const upper of [true, false]) {
    const start = geo.count;
    const skin = upper ? [[I.head, 1]] : [[I.jaw, 1]];
    const fn = upper ? upperPoint : lowerPoint;
    for (let i = 0; i <= nA; i++) {
      // rings closer at the tip, where the hook turns
      const u = 1 - Math.pow(1 - i / nA, 1.35);
      for (let j = 0; j <= nR; j++) {
        const a = (j / nR) * Math.PI;
        fn(u, a, Q);
        const yf = Math.pow(Math.abs(Math.sin(a)), EY);
        let col;
        if (upper) {
          // the cere waxy and a touch paler, its front edge a soft line; the horn deepening to the tip
          const horn = smoothstep(cereEnd - 0.04, cereEnd + 0.03, u);
          col = cereC.map((c, k) => lerp(c, upperC[k], horn) * lerp(1, 0.9, (1 - Math.abs(horn - 0.5) * 2) * 0.6) * lerp(0.98, 1.06, u));
        } else {
          const horn = smoothstep(0.12, 0.3, u);
          col = cereC.map((c, k) => lerp(c, lowerC[k], horn) * lerp(0.94, 1.04, u));
        }
        // the first few mm: the face's skin colour, taken over by the cere
        const sk = 1 - smoothstep(0, 0.07, u);
        if (sk > 0) {
          const rc = ringColour(upper ? thUpper(a) : thLower(a));
          col = col.map((c, k) => lerp(c, rc[k], sk));
        }
        // (tag: along 0 base … 1 tip; edge 1 on the cutting edge — the shader darkens it there,
        // from the cere's front on)
        const edge = (1 - yf) * lerp(0.86, 1, smoothstep(cereEnd * 0.6, cereEnd + 0.1, u));
        geo.vert(Q, col, [0.5, 0.5], skin, null, null, null, [upper ? 1 : 2, u, edge, 0]);
      }
    }
    for (let i = 0; i < nA; i++) {
      for (let j = 0; j < nR; j++) {
        const a = start + i * (nR + 1) + j;
        if (upper) geo.quad(a, a + nR + 1, a + 1, a + nR + 2);
        else geo.quad(a, a + 1, a + nR + 1, a + nR + 2);
      }
    }
    // close each mandible along its cutting edges (it shows when the bill opens)
    const fl = geo.count;
    for (let i = 0; i <= nA; i++) {
      const u = 1 - Math.pow(1 - i / nA, 1.35);
      const col = (upper ? upperC : lowerC).map((v) => v * 0.5);
      fn(u, 0, Q);
      geo.vert(Q, col, [0.5, 0.5], skin, null, null, null, [upper ? 1 : 2, u, 1, 0]);
      fn(u, Math.PI, Q);
      geo.vert(Q, col, [0.5, 0.5], skin, null, null, null, [upper ? 1 : 2, u, 1, 0]);
    }
    for (let i = 0; i < nA; i++) {
      const a = fl + i * 2;
      if (upper) geo.quad(a, a + 1, a + 2, a + 3);
      else geo.quad(a, a + 2, a + 1, a + 3);
    }
  }
  if (lod === 'far') return;
  // --- a slit nostril in the cere, near its front edge and high on the side
  if (bk.nostril) {
    const dark = lin(0x2e220c);
    const nu = cereEnd * 0.62, na = 0.95;
    for (const sd of [1, -1]) {
      const a = sd > 0 ? na : Math.PI - na;
      const p0 = upperPoint(nu, a, new THREE.Vector3());
      const pa = upperPoint(nu + 0.02, a, new THREE.Vector3()).sub(upperPoint(nu - 0.02, a, new THREE.Vector3())).normalize();
      const pb = upperPoint(nu, a + 0.05, new THREE.Vector3()).sub(upperPoint(nu, a - 0.05, new THREE.Vector3())).normalize();
      const nrm = new THREE.Vector3().crossVectors(pa, pb).normalize();
      if (nrm.x * sd < 0) nrm.negate();
      p0.addScaledVector(nrm, len * 0.003);
      const along = pa.clone().addScaledVector(nrm, -pa.dot(nrm)).normalize().applyAxisAngle(nrm, -sd * 0.25);
      const across = new THREE.Vector3().crossVectors(nrm, along).normalize();
      const ctr = geo.vert(p0, dark, [0.5, 0.5], [[I.head, 1]]);
      const N = 12, first = geo.count;
      for (let i = 0; i < N; i++) {
        const ang = (i / N) * Math.PI * 2;
        geo.vert(p0.clone().addScaledVector(along, Math.cos(ang) * len * 0.07).addScaledVector(across, Math.sin(ang) * len * 0.02), cereC.map((v, j) => lerp(v, dark[j], 0.35)), [0.5, 0.5], [[I.head, 1]]);
      }
      const tri = (x, y, z) => {
        const A = new THREE.Vector3(geo.pos[x * 3], geo.pos[x * 3 + 1], geo.pos[x * 3 + 2]);
        const B = new THREE.Vector3(geo.pos[y * 3], geo.pos[y * 3 + 1], geo.pos[y * 3 + 2]).sub(A);
        const C = new THREE.Vector3(geo.pos[z * 3], geo.pos[z * 3 + 1], geo.pos[z * 3 + 2]).sub(A);
        if (B.cross(C).dot(nrm) > 0) geo.tri(x, y, z); else geo.tri(x, z, y);
      };
      for (let i = 0; i < N; i++) tri(ctr, first + i, first + ((i + 1) % N));
    }
  }
  // --- the gape: a fleshy yellow flange from the bill's corner back along the lores to below the
  // eye, nearly level (a gentle S), a thin darker crease along its lower edge
  if (bk.gape) {
    const E = rig.eyes.L;
    const creaseC = lin(bk.gape);
    const n = 14;
    const z0 = base.z + len * 0.06, z1 = E.centre.z + E.radius * 0.1;
    const y0 = base.y, y1 = E.centre.y - E.radius * 2.05;
    for (const sd of [1, -1]) {
      const first = geo.count;
      for (let i = 0; i <= n; i++) {
        const u = i / n;
        const z = lerp(z0, z1, u);
        const yT = lerp(y0, y1, smoothstep(0, 1, u)) + bd * 0.025 * Math.sin(u * Math.PI * 2) * (1 - u);
        const sS = clamp((z + prof.zCm) / prof.L, 0, 1);
        // the loft point on this side at the gape's height
        let lo = 0.02, hi = Math.PI - 0.02;
        for (let k = 0; k < 30; k++) {
          const m = (lo + hi) / 2;
          loftPoint(prof, sS, m, P);
          if (P.y < yT) lo = m; else hi = m;
        }
        loftPoint(prof, sS, (lo + hi) / 2, P);
        const x = Math.abs(P.x) * lerp(1.012, 1.004, u);
        const hw = bd * lerp(0.06, 0.02, Math.pow(u, 0.8));
        const fade = 1 - smoothstep(0.75, 1, u);
        const flesh = cereC.map((v, k) => lerp(v * 0.92, creaseC[k] * 1.6, 1 - fade));
        const crease = creaseC.map((v, k) => lerp(v, flesh[k], 0.25));
        // top edge (the lores' own colour: it melts into them), the fleshy lip, the crease below
        geo.vert(new THREE.Vector3(sd * x * 0.996, yT + hw, z), lin(sp.face?.colour ?? bk.cere ?? bk.colour), [0.5, 0.5], [[I.head, 1]], null, null, null, [6, 0, 0, 0]);
        geo.vert(new THREE.Vector3(sd * x, yT, z), flesh, [0.5, 0.5], [[I.head, 1]], null, null, null, [6, 0, 0, 0]);
        geo.vert(new THREE.Vector3(sd * x * 0.998, yT - hw * 0.3, z), crease, [0.5, 0.5], [[I.head, 1]], null, null, null, [6, 0, 0, 0]);
      }
      for (let i = 0; i < n; i++) {
        const a = first + i * 3;
        for (let r = 0; r < 2; r++) {
          if (sd > 0) geo.quad(a + r + 1, a + r, a + r + 4, a + r + 3);
          else geo.quad(a + r, a + r + 1, a + r + 3, a + r + 4);
        }
      }
    }
  }
}

/** The bill: upper and lower mandibles lofted along a drooping centreline. */
function buildBeak(geo, rig, lod) {
  const sp = rig.species;
  const bk = sp.beak;
  if (bk.shape === 'hook') return buildHookBill(geo, rig, lod);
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
      case 'hook': return [bw * (1 - 0.55 * Math.pow(t, 1.6)), bd * 0.64 * (1 - 0.42 * Math.pow(t, 2.6)), bd * 0.36 * (1 - Math.pow(t, 1.4))];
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
  // (an eagle) a slit nostril in the cere, and the gape: a dark line from the corner of the mouth
  // back along the bare lores to below the eye
  if (bk.nostril && lod !== 'far') {
    for (const sd of [1, -1]) {
      const t = 0.14;
      const [w, hu] = prof(t);
      const c = centre(t, true);
      const a = 0.95;
      const nrm = new THREE.Vector3(sd * Math.cos(a) / w, Math.sin(a) / hu, 0).normalize();
      const p0 = new THREE.Vector3(c.x + sd * Math.cos(a) * w, c.y + Math.sin(a) * hu, c.z).addScaledVector(nrm, len * 0.004);
      const along = new THREE.Vector3(0, -0.18, 1).normalize();
      const across = new THREE.Vector3().crossVectors(nrm, along).normalize();
      const dark = lin(0x3a2c10);
      const ctr = geo.vert(p0, dark, [0.5, 0.5], [[I.head, 1]]);
      const N = 10, first = geo.count;
      for (let i = 0; i < N; i++) {
        const ang = (i / N) * Math.PI * 2;
        geo.vert(p0.clone().addScaledVector(along, Math.cos(ang) * len * 0.075).addScaledVector(across, Math.sin(ang) * len * 0.016), upperC.map((v, j) => lerp(v, dark[j], 0.5)), [0.5, 0.5], [[I.head, 1]]);
      }
      for (let i = 0; i < N; i++) { const a0 = first + i, a1 = first + ((i + 1) % N); if (sd > 0) geo.tri(ctr, a0, a1); else geo.tri(ctr, a1, a0); }
    }
  }
  if (bk.gape && lod !== 'far') {
    const E = rig.eyes.L;
    const prof0 = rig.profile;
    const gapeC = lin(bk.gape);
    const n = 10;
    for (const sd of [1, -1]) {
      const first = geo.count;
      const P = new THREE.Vector3();
      for (let i = 0; i <= n; i++) {
        const u = i / n;
        const z = lerp(base.z + len * 0.02, E.centre.z + E.radius * 1.7, u);
        const yT = lerp(base.y, E.centre.y - E.radius * 1.6, u * u);
        const sS = clamp((z + prof0.zCm) / prof0.L, 0, 1);
        // the loft point on this side whose height is the gape's
        let best = null, bd2 = 1e9;
        for (let th = 0.05; th < Math.PI - 0.05; th += 0.02) {
          loftPoint(prof0, sS, sd > 0 ? th : 2 * Math.PI - th, P);
          const d = Math.abs(P.y - yT);
          if (d < bd2) { bd2 = d; best = P.clone(); }
        }
        best.x *= 1.03;
        best.z = z;
        const hw = bd * lerp(0.022, 0.008, u);
        const col = gapeC.map((v) => v * lerp(0.8, 1.2, u));
        geo.vert(best.clone().setY(best.y + hw), col, [0.5, 0.5], [[I.head, 1]]);
        geo.vert(best.clone().setY(best.y - hw), col, [0.5, 0.5], [[I.head, 1]]);
      }
      for (let i = 0; i < n; i++) { const a = first + i * 2; if (sd > 0) geo.quad(a, a + 2, a + 1, a + 3); else geo.quad(a, a + 1, a + 2, a + 3); }
    }
  }
}

/**
 * A limb segment: rings along a path (in the bind pose, where every leg part is straight), each
 * ring an ellipse [half width along ex, half depth along ez] round the path; colourAt(i, j),
 * skinAt(i), tagAt(i, radial) as tube(). Returns the first vertex index.
 */
function limb(geo, path, radii, ex, ez, colourAt, skinAt, sides, tagAt = null, cap = true) {
  const n = path.length;
  const base = geo.count;
  for (let i = 0; i < n; i++) {
    const [rx, rz] = radii[i];
    const exi = Array.isArray(ex) ? ex[i] : ex, ezi = Array.isArray(ez) ? ez[i] : ez;
    for (let j = 0; j <= sides; j++) {
      const a = (j / sides) * Math.PI * 2;
      const rad = exi.clone().multiplyScalar(Math.cos(a)).addScaledVector(ezi, Math.sin(a));
      const p = path[i].clone().addScaledVector(exi, Math.cos(a) * rx).addScaledVector(ezi, Math.sin(a) * rz);
      geo.vert(p, colourAt(i, j), [0.5, 0.5], skinAt(i), null, null, null, tagAt ? tagAt(i, rad.normalize(), j) : null);
    }
  }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < sides; j++) {
    const a = base + i * (sides + 1) + j;
    geo.quad(a, a + sides + 1, a + 1, a + sides + 2);
  }
  if (cap) {
    const c = geo.vert(path[n - 1], colourAt(n - 1, 0), [0.5, 0.5], skinAt(n - 1), null, null, null, tagAt ? tagAt(n - 1, path[n - 1].clone().sub(path[n - 2]).normalize(), 0) : null);
    for (let j = 0; j < sides; j++) geo.tri(base + (n - 1) * (sides + 1) + j, c, base + (n - 1) * (sides + 1) + j + 1);
  }
  return base;
}

/**
 * Legs and feet (round 4), built straight down in the bind pose and bent by the rig:
 * - the drumstick (tibiotarsus) inside the belly feathers, feathered in the belly's colour; on
 *   bare-legged birds its last stretch is bare skin, so the bent heel (the intertarsal joint)
 *   reads where the leg leaves the feathers; raptors wear feathered trousers to below the heel
 *   (an eagle's half over the tarsus, with a hem of hanging feather tips), owls stockings to
 *   the toes;
 * - the tarsus (tarsometatarsus) a flattened oval, a knob at the heel, swelling into the foot,
 *   scutes down the front and little round scales behind;
 * - a padded sole and four toes of three phalanges each (rig.js toeLayout: anisodactyl,
 *   zygodactyl, an owl's reversible outer toe, a kingfisher's joined toes), padded underneath,
 *   scuted on top, each ending in a claw that curves and tapers to a point (raptors: long black
 *   talons). The rig wraps the toes round the perch.
 * Returns the feathered vertices' aFeath entries: [index, s, around, weight, rows].
 */
function buildLegs(geo, rig, lod) {
  const sp = rig.species;
  const I = rig.index;
  const far = lod === 'far';
  const legC = lin(sp.legs.colour);
  const featherC = sp.legs.feathered ? lin(sp.legs.feathered) : null;
  const raptor = sp.legs.feet === 'raptor';
  const owl = raptor && (sp.eye.forward ?? 0) > 0.8;
  const clawC = lin(raptor ? 0x141210 : 0x2a2420).map((v, i) => (raptor ? v : lerp(v, legC[i], 0.35)));
  const toeC = owl ? legC.map((v) => v * 0.8) : legC;
  const r = tarsusRadius(sp);
  const tr = toeRadius(sp);
  const sides = far ? 5 : 10;
  const bellyC = lookColours(sp)[lookAt(sp, rig.stations.hips, 0.35)]?.colour ?? legC;
  const EX = new THREE.Vector3(1, 0, 0), EZ = new THREE.Vector3(0, 0, 1), UP = new THREE.Vector3(0, 1, 0);
  const feath = [];
  const scaleTag = (rows, face = 1) => (i, rad) => [3, i * rows, rad.z * face, Math.atan2(rad.x, rad.z)];
  for (const S of ['L', 'R']) {
    const L = rig.legs[S];
    const side = S === 'L' ? 1 : -1;
    const hip = L.leg.userData.bind, ank = L.ankle.userData.bind, foot = L.foot.userData.bind;
    const tib = hip.distanceTo(ank), tar = ank.distanceTo(foot);
    const leg = I[`leg${S}`], ankle = I[`ankle${S}`], footB = I[`foot${S}`];
    const atTib = (t) => hip.clone().lerp(ank, t);
    const atTar = (t) => ank.clone().lerp(foot, t);
    // --- the drumstick
    if (featherC) {
      // trousers / stockings: a full feathered leg from the belly to below the heel, flared a
      // little at the hem; skinned to the drumstick, then the tarsus past the heel
      const down = owl ? 0.92 : sp.legs.trousersDown ?? 0.45; // how far down the tarsus the feathers reach
      // (legs.trousers: how full they are — an eagle's stand out from the belly as thick thighs)
      const R0 = r * (owl ? 2.2 : 3.4) * (sp.legs.trousers ?? 1);
      const ts = far ? [0, 0.5, 1, 1.15, 1.35] : [0, 0.25, 0.5, 0.72, 0.88, 1, 1.12, 1.25, 1.38];
      const path = [], radii = [], skins = [], sOf = [];
      const tarEnd = down * tar;
      for (const t of ts) {
        // t ≤ 1 along the drumstick, past 1 down the tarsus (1 + down × tar / tib at the hem)
        const u = t <= 1 ? t : (t - 1) / (ts[ts.length - 1] - 1);
        path.push(t <= 1 ? atTib(t) : atTar(u * down));
        const rr = t <= 1 ? lerp(R0, R0 * (owl ? 0.75 : 0.95), smoothstep(0, 1, t)) : lerp(R0 * (owl ? 0.75 : 0.95), owl ? r * 1.25 : R0 * 0.78, u) * (owl ? 1 : 1 + 0.08 * Math.sin(u * Math.PI));
        radii.push([rr * 0.92, rr * 1.06]);
        skins.push(t < 0.85 ? [[leg, 1]] : t <= 1.05 ? [[leg, 0.5], [ankle, 0.5]] : [[ankle, 1]]);
        sOf.push(1 - (t <= 1 ? t * tib : tib + u * tarEnd) / (tib + tarEnd));
      }
      const tone = (i, j) => featherC.map((v) => v * (0.92 + 0.08 * Math.sin(j * 2.3 + i)));
      const base = limb(geo, path, radii, EX, EZ, tone, (i) => skins[i], sides, null, false);
      const rows = Math.round((tib + tarEnd) / (r * (owl ? 1.6 : 2.6)));
      for (let i = 0; i < path.length; i++) for (let j = 0; j <= sides; j++) feath.push([base + i * (sides + 1) + j, sOf[i], j / sides, 1, rows]);
      // shingles: rows of feather tips lying down the leg over the visible stretch, the last row the
      // hem (an eagle's trousers end ragged over the tarsus; an owl's stockings are bristly)
      if (!far) {
        const pathAt = (x) => {
          // x 0…1 over the path's rings → point, radius, skin
          const f = x * (path.length - 1), i = Math.min(path.length - 2, Math.floor(f)), u = f - i;
          return { p: path[i].clone().lerp(path[i + 1], u), r: lerp(radii[i][0], radii[i + 1][0], u), sk: u < 0.5 ? skins[i] : skins[i + 1] };
        };
        const rowsN = owl ? 7 : sp.legs.trousers ? 7 : 5;
        const from = owl ? 0.45 : sp.legs.trousers ? 0.3 : 0.5;
        for (let q = 0; q < rowsN; q++) {
          const x = lerp(from, 1, q / (rowsN - 1));
          const { p: c0, r: rr, sk } = pathAt(x);
          const nT = owl ? 9 : 13;
          for (let k = 0; k < nT; k++) {
            const a = ((k + 0.5 * (q % 2)) / nT) * Math.PI * 2;
            const out = EX.clone().multiplyScalar(Math.cos(a)).addScaledVector(EZ, Math.sin(a));
            const last = q === rowsN - 1;
            const len = r * (owl ? 2.3 : last ? 2.6 + 1.2 * ((k * 7) % 5) / 4 : 2.2) * (owl ? 0.8 + 0.4 * (((k + q) * 5) % 3) / 2 : 1);
            const w = r * (owl ? 0.8 : 1.15);
            const root = c0.clone().addScaledVector(out, rr * 0.9).addScaledVector(UP, len * 0.45);
            const tang = new THREE.Vector3().crossVectors(UP, out).normalize();
            const tip = root.clone().addScaledVector(UP, -len).addScaledVector(out, r * (owl ? 0.25 : 0.4));
            const c = featherC.map((v) => v * (0.84 + 0.12 * (((k + q) * 3) % 4) / 3));
            const mid = tip.clone().addScaledVector(UP, len * 0.35).addScaledVector(out, r * 0.1);
            const a0 = geo.vert(root.clone().addScaledVector(tang, -w), c, [0.5, 0.5], sk);
            const a1 = geo.vert(root.clone().addScaledVector(tang, w), c, [0.5, 0.5], sk);
            const a2 = geo.vert(mid.clone().addScaledVector(tang, -w * 0.75), c, [0.5, 0.5], sk);
            const a3 = geo.vert(mid.clone().addScaledVector(tang, w * 0.75), c, [0.5, 0.5], sk);
            const a4 = geo.vert(tip, c.map((v) => v * 0.92), [0.5, 0.5], sk);
            geo.quad(a0, a1, a2, a3);
            geo.tri(a2, a3, a4);
          }
        }
      }
    } else {
      // feathered thigh in the belly's colour, then bare skin over the last stretch to the heel
      const ts = far ? [0, 0.6, 1] : [0, 0.3, 0.55, 0.74, 0.86, 0.95, 1];
      const rr = (t) => (t < 0.74 ? lerp(3.1, 2.0, t / 0.74) : t < 0.86 ? lerp(2.0, 1.05, (t - 0.74) / 0.12) : lerp(1.05, 1.32, (t - 0.86) / 0.14)) * r;
      const bareFrom = 0.8;
      const base = limb(geo, ts.map(atTib), ts.map((t) => [rr(t) * 0.92, rr(t) * 1.06]), EX, EZ, (i) => (ts[i] < bareFrom ? bellyC : legC), (i) => (ts[i] < 0.85 ? [[leg, 1]] : ts[i] < 0.99 ? [[leg, 0.7], [ankle, 0.3]] : [[leg, 0.5], [ankle, 0.5]]), sides, (i, rad) => (ts[i] < bareFrom ? null : [3, ts[i] * (tib / (r * 1.1)), rad.z, Math.atan2(rad.x, rad.z)]), false);
      const rows = Math.round(tib / (r * 2.2));
      ts.forEach((t, i) => { if (t < bareFrom) for (let j = 0; j <= sides; j++) feath.push([base + i * (sides + 1) + j, 1 - t, j / sides, 1, rows]); });
    }
    // --- the tarsus: a knob at the heel, a flattened oval shaft, swelling into the foot
    {
      const ts = far ? [0, 0.5, 1] : [0, 0.06, 0.16, 0.35, 0.6, 0.82, 0.94, 1];
      const prof = (t) => (t < 0.16 ? lerp(1.32, 1.0, smoothstep(0, 0.16, t)) : t < 0.82 ? lerp(1.0, 0.9, (t - 0.16) / 0.66) : lerp(0.9, 1.22, smoothstep(0.82, 1, t)));
      const feathTo = featherC ? (owl ? 1.01 : 0.45) : 0;
      const rowsT = tar / (r * 1.1);
      limb(geo, ts.map(atTar), ts.map((t) => [prof(t) * r * 0.86, prof(t) * r * 1.12]), EX, EZ,
        (i) => (ts[i] < feathTo ? featherC : legC),
        (i) => (ts[i] < 0.04 ? [[leg, 0.5], [ankle, 0.5]] : ts[i] > 0.96 ? [[ankle, 0.5], [footB, 0.5]] : [[ankle, 1]]),
        far ? sides : 12, (i, rad) => (ts[i] < feathTo ? null : [3, ts[i] * rowsT, rad.z, Math.atan2(rad.x, rad.z)]), false);
    }
    // --- the sole: a padded ball under the foot where the toes meet
    {
      const n = far ? 4 : 8;
      const pts = [], radii = [];
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * Math.PI;
        pts.push(foot.clone().add(new THREE.Vector3(0, Math.cos(a) * tr * 1.15, 0)));
        const k = Math.max(0.05, Math.sin(a));
        radii.push([k * tr * 1.55, k * tr * 1.7]);
      }
      limb(geo, pts, radii, EX, EZ, (i) => toeC.map((v) => v * (i > n / 2 ? 0.8 : 1)), () => [[footB, 1]], far ? 5 : 10, (i, rad) => [4, i * 0.5, -rad.y, Math.atan2(rad.x, rad.z)], false);
    }
    // --- toes: three phalanges each, padded, scuted, ending in a claw
    for (let k = 0; k < 4; k++) {
      const toe = L.toes[k];
      const T = toe.userData.toe;
      const dir = T.dir;
      const ax = new THREE.Vector3().crossVectors(UP, dir).normalize(); // the toe's side (its bend axis)
      const bones = T.bones.map((b) => I[b.name]);
      const joints = [0, T.seg[0], T.seg[0] + T.seg[1], T.length];
      const skinAtD = (d) => {
        // by phalanx, blended a toe-radius either side of each joint
        for (let j = 1; j < 3; j++) {
          const dj = joints[j];
          if (Math.abs(d - dj) < tr * 0.8) { const w = smoothstep(-tr * 0.8, tr * 0.8, d - dj); return [[bones[j - 1], 1 - w], [bones[j], w]]; }
        }
        const j = d < joints[1] ? 0 : d < joints[2] ? 1 : 2;
        return [[bones[j], 1]];
      };
      const m = far ? 3 : 12;
      const pts = [], radii = [], skins = [], tags = [];
      const rowsToe = T.length / (tr * 1.1);
      const pad = (d) => {
        // a pad under the middle of each phalanx
        let b = 0;
        for (let j = 0; j < 3; j++) { const mid = (joints[j] + joints[j + 1]) / 2, half = (joints[j + 1] - joints[j]) / 2; b = Math.max(b, 1 - Math.min(1, Math.abs(d - mid) / Math.max(half, 1e-6)) ** 2); }
        return b;
      };
      for (let i = 0; i <= m; i++) {
        const d = (i / m) * T.length;
        pts.push(foot.clone().addScaledVector(dir, d));
        const taper = lerp(1, 0.72, d / T.length);
        radii.push([tr * taper, tr * taper * (1 + 0.14 * pad(d))]);
        skins.push(skinAtD(d));
        tags.push(d / T.length);
      }
      // the ellipse's "depth" axis is up/down: scutes on top, the pad's bulge underneath
      const base = limb(geo, pts, radii, ax, UP, () => toeC, (i) => skins[i], far ? 4 : 8, (i, rad) => [4, tags[i] * rowsToe, rad.y, Math.atan2(rad.dot(ax), rad.y)], false);
      void base;
      // claw: from the toe tip, curving down round its own arc and tapering to a point, flattened
      // side to side (raptors' long and strongly curved, a hallux's the longest)
      const C = T.length * T.claw * (far ? 0.8 : 1);
      const bend = (raptor ? 105 : owl ? 100 : 70) * D;
      const n = far ? 3 : 8;
      const cpts = [], crad = [], cdirs = [];
      let p = pts[pts.length - 1].clone();
      const r0 = tr * 0.72 * 0.95;
      for (let i = 0; i <= n; i++) {
        const u = i / n;
        const ph = u * bend;
        const t = dir.clone().multiplyScalar(Math.cos(ph)).addScaledVector(UP, -Math.sin(ph));
        if (i > 0) p = p.clone().addScaledVector(t, C / n);
        cpts.push(p);
        cdirs.push(new THREE.Vector3().crossVectors(t, ax).normalize()); // the claw's "up" across it
        const w = r0 * Math.pow(1 - u, 0.9) + tr * 0.03;
        crad.push([w * 0.62, w]);
      }
      limb(geo, cpts, crad, ax, cdirs, () => clawC, () => [[bones[2], 1]], far ? 4 : 6, (i) => [5, i / n, 0, 0], true);
    }
  }
  return feath;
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
        // (eye.shadow, round 5: how dark that shadow is, × the face's colour — default .08; a white
        // face round a pale eye — the eagle's — is only a little shaded there, no dark goggles)
        const c = lip.map((v, q) => lerp(v * (0.6 + 0.45 * lipK), face[q] * (sp.eye.shadow ?? 0.08) + 0.006, k));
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
    for (let j = 0; j <= nT; j++) {
      const th = (j / nT) * Math.PI * 2;
      const skin = spineSkin(rig, ss, -Math.cos(th));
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
  const legFeath = buildLegs(geo, rig, lod);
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
  // the feathered legs (drumsticks, trousers, stockings): rows of tips pointing down the leg
  for (const [v, ss, around, w, rws] of legFeath) fe.set([ss, around, w, rws], v * 4);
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
