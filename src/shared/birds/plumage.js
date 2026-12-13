// createPlumage(rig, options): every feather of a bird as one skinned geometry
// sharing one feather atlas — contour feathers planted in rows over the body
// loft (tracts from the species regions), the wing's flight feathers and covert
// rows on their own bones, the rectrices, a crest.
//
// LOD: 'hero' every contour feather (≈ 700–1500, lofted cards) and curved
//      blades; 'mid' a quarter as many, bigger contour cards and coarser blades;
//      'far' no contour feathers (the body loft's painted colours stand in),
//      flight feathers and rectrices as flat cards.
import * as THREE from 'three';
import { SkinGeo, lin } from './geo.js';
import { loftPoint, loftNormal, thetaToPhi } from './rig.js';
import { lookAt } from './species.js';
import { featherSpec } from './featherShape.js';
import { createFeatherAtlas, featherSurface, gridIndices } from './feather.js';
import { spineSkin, lookColours, isBare } from './body.js';
import { mulberry32, clamp, lerp, smoothstep } from './math.js';

const D = Math.PI / 180;

/** The atlas tiles a species needs: its body looks, wing groups and rectrices. */
export function plumageTiles(species, rig) {
  const L = species.body.length;
  const tiles = {};
  for (const [name, look] of Object.entries(species.plumage.looks)) {
    tiles[`look.${name}`] = { type: 'contour', length: L * 0.16, ...look };
  }
  const pf = species.planform;
  const pLen = rig ? rig.wings.L.primaries.map((b) => b.userData.feather.length) : [L];
  const pMean = pLen.reduce((a, b) => a + b, 0) / pLen.length;
  const sec = rig ? rig.wings.L.lengths.secondary : L * 0.4;
  const wing = species.plumage.wing;
  const flightW = pf.aspect === 'high' ? 0.17 : pf.aspect === 'broad' ? 0.25 : 0.21;
  tiles['wing.primary'] = { type: 'flight', length: pMean, width: pMean * flightW, asymmetry: 0.38, tip: pf.tip === 'pointed' ? 'pointed' : 'round', ...wing.primary };
  tiles['wing.primaryOuter'] = { type: 'flight', length: pMean * 1.1, width: pMean * flightW * 0.92, asymmetry: 0.68, emargination: pf.emargination, tip: pf.tip === 'pointed' ? 'pointed' : 'round', curvature: 0.08, ...wing.primary, ...(wing.primaryOuter ?? {}) };
  tiles['wing.secondary'] = { type: 'flight', length: sec, width: sec * 0.32, asymmetry: 0.22, tip: pf.aspect === 'high' ? 'notched' : 'square', curvature: 0.03, ...wing.secondary };
  tiles['wing.tertial'] = { type: 'flight', length: sec * 0.9, width: sec * 0.36, asymmetry: 0.06, tip: 'round', curvature: 0.04, ...wing.tertial };
  tiles['wing.greaterCovert'] = { type: 'covert', length: sec * 0.42, width: sec * 0.42 * 0.48, ...wing.greaterCovert };
  tiles['wing.covert'] = { type: 'covert', length: sec * 0.3, width: sec * 0.3 * 0.6, tip: 'round', loose: 0.2, ...wing.covert };
  if (wing.lesser) tiles['wing.lesser'] = { type: 'covert', length: sec * 0.2, width: sec * 0.2 * 0.7, loose: 0.25, ...wing.lesser };
  tiles['wing.alula'] = { type: 'covert', length: pMean * 0.22, width: pMean * 0.22 * 0.3, asymmetry: 0.4, ...wing.alula };
  const tl = species.tail;
  const tw = tl.width ?? 0.2;
  const tailTip = tl.shape === 'graduated' || tl.shape === 'wedge' ? 'pointed' : tl.shape === 'forked' ? 'pointed' : 'round';
  tiles['tail.central'] = { type: 'tail', length: tl.length, width: tl.length * tw, asymmetry: 0.05, tip: tailTip, ...species.plumage.tail.central };
  if (species.plumage.tail.outer) tiles['tail.outer'] = { type: 'tail', length: tl.length, width: tl.length * tw * (tl.shape === 'forked' ? 0.8 : 1), asymmetry: 0.3, tip: tailTip, ...species.plumage.tail.outer };
  return tiles;
}

const GRID = {
  hero: { contour: [3, 2], flight: [10, 4], covert: [4, 2], tail: [9, 4] },
  mid: { contour: [2, 1], flight: [4, 2], covert: [2, 1], tail: [4, 2] },
  far: { contour: [1, 1], flight: [1, 1], covert: [1, 1], tail: [1, 1] },
};

/**
 * Build the plumage. options: lod ('hero' | 'mid' | 'far'), atlas (reuse one),
 * density (contour feather count scale, 1 default), tileW/tileH (atlas tile px), seed.
 * Returns { geometry, atlas, counts: { contour, flight, covert, tail } }.
 */
export function createPlumage(rig, { lod = 'hero', atlas = null, density = 1, tileW = 128, tileH = 512, seed } = {}) {
  const sp = rig.species;
  const rng = mulberry32(seed ?? sp.id.length * 977 + 13);
  atlas ??= createFeatherAtlas(plumageTiles(sp, rig), { tileW, tileH });
  const grid = GRID[lod] ?? GRID.mid;
  const geo = new SkinGeo();
  const cols = lookColours(sp);
  const surfCache = {};
  const counts = { contour: 0, flight: 0, covert: 0, tail: 0 };
  const surface = (tileName, kind) => {
    const key = `${tileName}|${kind}`;
    if (!surfCache[key]) {
      const t = atlas.tiles[tileName];
      const [along, across] = grid[kind];
      surfCache[key] = featherSurface(t.spec, { along, across, xMax: t.xMax });
    }
    return surfCache[key];
  };
  const irisOf = (lookName) => {
    const c = cols[lookName];
    return c?.iri ? { iri: c.iri, graze: c.graze } : null;
  };
  /**
   * Place one feather. o: origin, A along, C across (outer vane), N normal (unit),
   * length (m), widthScale (× the tile's own aspect), skin, tile, kind, tint, lift (normal for ruffles) or null.
   */
  const _p = new THREE.Vector3();
  function place(o, A, C, N, length, tileName, kind, skin, { widthScale = 1, tint = 1, lift = null, iri = null } = {}) {
    const t = atlas.tiles[tileName];
    if (!t) return;
    const S = surface(tileName, kind);
    const k = length / t.spec.length;
    const [u0, v0, u1, v1] = t.rect;
    const base = geo.count;
    const mirrored = new THREE.Vector3().crossVectors(C, A).dot(N) < 0;
    const rnd = rng();
    const tintC = [tint * (0.97 + 0.06 * rnd), tint, tint * (1.03 - 0.06 * rnd)];
    for (let i = 0; i < S.positions.length; i++) {
      const [x, y, z] = S.positions[i];
      _p.copy(o).addScaledVector(C, x * k * widthScale).addScaledVector(A, y * k).addScaledVector(N, z * k);
      const [uu, vv] = S.uvs[i];
      const along = clamp(y / t.spec.length, 0, 1);
      // skin may be a function of the way along the feather: a contour feather then bends
      // with the body under it instead of riding its root bone stiffly through a bend
      geo.vert(_p, tintC, [lerp(u0, u1, uu), lerp(v0, v1, vv)], typeof skin === 'function' ? skin(along) : skin, iri ? [...iri.iri.slice(0, 3), iri.iri[3]] : null, iri ? [...iri.graze, rnd] : null, lift ? [lift.x, lift.y, lift.z, length * 0.55 * along] : null);
    }
    const idx = gridIndices(S.along, S.across, base);
    for (let i = 0; i < idx.length; i += 3) {
      if (mirrored) geo.tri(idx[i], idx[i + 2], idx[i + 1]);
      else geo.tri(idx[i], idx[i + 1], idx[i + 2]);
    }
  }

  // ---------------------------------------------------------- contour feathers
  if (lod !== 'far') {
    const prof = rig.profile;
    const L = prof.L;
    const lenK = (lod === 'hero' ? 0.07 : 0.15) / Math.sqrt(density);
    const p0 = new THREE.Vector3(), p1 = new THREE.Vector3(), n = new THREE.Vector3(), tan = new THREE.Vector3(), pm = new THREE.Vector3(), nm = new THREE.Vector3();
    const perimeter = (s) => {
      let P = 0;
      loftPoint(prof, s, 0, p0);
      for (let i = 1; i <= 24; i++) {
        loftPoint(prof, s, (i / 24) * Math.PI * 2, p1);
        P += p1.distanceTo(p0);
        p0.copy(p1);
      }
      return P;
    };
    const eyes = [rig.eyes.L, rig.eyes.R];
    let s = 0.004;
    let row = 0;
    while (s < 0.985) {
      const P = perimeter(s);
      // feathers scale with the girth here: big on the body, tiny on the face
      const len = clamp(P * lenK, L * 0.025, L * 0.3) * (s < 0.12 ? 1.6 : 1);
      const w = len * 0.62;
      const nAround = Math.max(6, Math.ceil(P / (w * (lod === 'hero' ? 0.52 : 0.6))));
      for (let k = 0; k < nAround; k++) {
        const th = ((k + (row % 2) * 0.5 + (rng() - 0.5) * 0.45) / nAround) * Math.PI * 2;
        const skin = spineSkin(rig, s, -Math.cos(th));
        // rows are staggered and broken up, so their tips never line up into bands
        const sF = clamp(s + (rng() - 0.5) * (len * 0.3) / L, 0, 0.99);
        const { phi } = thetaToPhi(th);
        if (isBare(sp, sF, phi)) continue;
        // an owl's face is its disc (body.js builds it): no contour feathers over it
        if (sp.facialDisc && sF > 1 - (1 - prof.headStart) * 0.75 && phi < 0.6) continue;
        loftPoint(prof, sF, th, p0);
        // not over the eyes
        let skip = false;
        for (const e of eyes) if (p0.distanceTo(e.centre) < e.radius * 1.35) skip = true;
        if (skip) continue;
        loftNormal(prof, sF, th, n);
        // along the body toward the tail: aim at the surface where the tip will lie, so the
        // feather follows the body's curve (it never stands off a belly or a throat like a ruff)
        const sTip = Math.max(0, sF - (len * 0.85) / L);
        loftPoint(prof, sTip, th, p1);
        loftNormal(prof, sTip, th, tan);
        // the colour is the one under its tip: that is the part of a feather that shows
        const lookName = lookAt(sp, Math.max(0, sF - (len * 0.6) / L), phi, (rng() * 2 - 1) * 0.35);
        const loose = sp.plumage.looks[lookName]?.loose ?? 0.3;
        const fLen = len * (0.8 + 0.4 * rng());
        // a cupped card dips toward the skin at its edges: the whole feather rides that much
        // above the body loft, or the loft (painted, opaque) swallows its sides
        const ts = atlas.tiles[`look.${lookName}`]?.spec;
        const dip = ts ? (ts.cup ?? 0) * fLen * (ts.width / ts.length) + fLen * 0.015 : fLen * 0.04;
        p1.addScaledVector(tan, dip + len * (0.05 + 0.05 * loose + 0.04 * rng()));
        const o = p0.clone().addScaledVector(n, dip);
        // the body is round: a straight feather from root to tip is a chord that cuts into it.
        // Measure how deep the chord sinks below the skin halfway and raise the tip to clear it.
        loftPoint(prof, (sF + sTip) / 2, th, pm);
        loftNormal(prof, (sF + sTip) / 2, th, nm);
        const sink = pm.clone().addScaledVector(nm, dip).sub(o.clone().add(p1).multiplyScalar(0.5)).dot(nm);
        if (sink > 0) p1.addScaledVector(nm, sink * 2);
        tan.copy(p1).sub(o);
        if (!Number.isFinite(tan.x) || tan.lengthSq() < 1e-12) tan.set(0, 0, -1);
        tan.normalize();
        const yaw = (rng() - 0.5) * 16 * D;
        const A = tan.clone().applyAxisAngle(n, yaw);
        const C = new THREE.Vector3().crossVectors(n, A).normalize();
        const N = new THREE.Vector3().crossVectors(A, C).normalize();
        o.addScaledVector(A, -len * 0.08);
        const sEnd = Math.max(0, sF - (fLen * 0.9) / L);
        place(o, A, C, N, fLen, `look.${lookName}`, 'contour', (f) => spineSkin(rig, lerp(sF, sEnd, f), -Math.cos(th)), { lift: n, iri: irisOf(lookName), tint: 0.93 + 0.14 * rng() });
        counts.contour++;
      }
      s += (len * (lod === 'hero' ? 0.3 : 0.38)) / L;
      row++;
    }
  }

  // ---------------------------------------------------------- wings
  const I = rig.index;
  const flightKind = 'flight';
  const sec = rig.wings.L.lengths.secondary;
  const thick = sec * 0.0011;
  const pf = sp.planform;
  const pW = pf.aspect === 'high' ? 0.17 : pf.aspect === 'broad' ? 0.25 : 0.21;
  for (const S of ['L', 'R']) {
    const W = rig.wings[S];
    const side = S === 'L' ? 1 : -1;
    const dirOf = (deg) => new THREE.Vector3(side * Math.cos(deg * D), 0, -Math.sin(deg * D));
    const leadOf = (deg) => new THREE.Vector3(side * Math.sin(deg * D), 0, Math.cos(deg * D));
    const N = new THREE.Vector3(0, 1, 0);
    const nP = W.primaries.length;
    const feathers = [...W.primaries, ...W.secondaries, ...W.tertials, ...W.humerals];
    for (const b of feathers) {
      const F = b.userData.feather;
      const a = F.open;
      const A = dirOf(a), C = leadOf(a);
      let rank, tile, widthScale = 1, covLen;
      if (F.group === 'primary') {
        rank = nP - 1 - F.index;
        tile = F.index >= nP - 4 && atlas.tiles['wing.primaryOuter'] ? 'wing.primaryOuter' : 'wing.primary';
        widthScale = (F.length * pW) / (atlas.tiles[tile].spec.width * (F.length / atlas.tiles[tile].spec.length));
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
      const o = b.userData.bind.clone().addScaledVector(N, rank * thick);
      const skin = [[I[b.name], 1]];
      const look = tile.replace('wing.', '');
      place(o, A, C, N, F.length, tile, flightKind, skin, { widthScale, iri: irisOf(`wing.${look === 'primaryOuter' ? 'primary' : look}`), tint: 0.94 + 0.12 * rng() });
      counts.flight++;
      // coverts ride on the flight feather's bone: greater (or primary) coverts, then median, then lesser rows toward the leading edge
      const rows = lod === 'far' ? [[covLen, 0.04, 'wing.greaterCovert']] : F.group === 'primary' ? [[covLen, 0.04, 'wing.greaterCovert'], [covLen * 0.55, 0.16, 'wing.covert']] : [[covLen, 0.06, 'wing.greaterCovert'], [covLen * 0.66, 0.2, 'wing.covert'], [covLen * 0.46, 0.31, atlas.tiles['wing.lesser'] ? 'wing.lesser' : 'wing.covert']];
      rows.forEach(([len, off, ct], r) => {
        const oc = b.userData.bind.clone().addScaledVector(A, -off * F.length).addScaledVector(N, (rig.nP + rig.nS + rig.nT + 6 + r * 3 + rank * 0.15) * thick);
        place(oc, A, C, N, len, ct, 'covert', skin, { iri: irisOf(ct.replace('wing.', 'wing.')), tint: 0.94 + 0.12 * rng() });
        counts.covert++;
      });
    }
    // alula: three small feathers at the thumb
    const Al = W.alula;
    for (let i = 0; i < (lod === 'far' ? 1 : 3); i++) {
      const F = Al.userData.feather;
      const a = F.open - i * 6;
      place(Al.userData.bind.clone().addScaledVector(N, (rig.nP + rig.nS + rig.nT + 14 + i) * thick), dirOf(a), leadOf(a), N, F.length * (1 - i * 0.2), 'wing.alula', 'covert', [[I[Al.name], 1]]);
    }
  }

  // ---------------------------------------------------------- tail
  const nSide = rig.rectrices.length / 2;
  for (const b of rig.rectrices) {
    const R = b.userData.rectrix;
    const outer = R.index >= nSide - 2 && atlas.tiles['tail.outer'];
    const tile = outer ? 'tail.outer' : 'tail.central';
    const A = new THREE.Vector3(0, 0, -1);
    const C = new THREE.Vector3(R.side, 0, 0);
    const N = new THREE.Vector3(0, 1, 0);
    const t = atlas.tiles[tile];
    const ws = (sp.tail.length * (sp.tail.width ?? 0.2) * (R.length / sp.tail.length > 0.8 ? 1 : 0.95)) / (t.spec.width * (R.length / t.spec.length));
    place(b.userData.bind.clone().addScaledVector(N, (nSide - R.index) * thick * 1.5), A, C, N, R.length, tile, 'tail', [[I[b.name], 1]], { widthScale: ws, iri: irisOf(tile), tint: 0.95 + 0.1 * rng() });
    counts.tail++;
  }

  // ---------------------------------------------------------- crest
  if (sp.crest && lod !== 'far') {
    const c = rig.bones.crest.userData.bind;
    for (let i = 0; i < sp.crest.count; i++) {
      const yaw = ((i / Math.max(1, sp.crest.count - 1)) - 0.5) * 50 * D;
      const A = new THREE.Vector3(0, 0.5, -0.87).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw).normalize();
      const C = new THREE.Vector3(1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
      const N = new THREE.Vector3().crossVectors(A, C).normalize();
      const o = c.clone().add(new THREE.Vector3(Math.sin(yaw) * rig.profile.H * 0.3, -rig.profile.H * 0.12, rig.profile.H * (0.35 - 0.5 * Math.abs(yaw))));
      place(o, A, C, N, sp.crest.length * (0.75 + 0.35 * (1 - Math.abs(yaw) / (25 * D))), `look.${sp.crest.look}`, 'covert', [[I.crest, 1]], { widthScale: 0.8 });
    }
  }

  const geometry = geo.build();
  geometry.name = `${sp.id}-plumage-${lod}`;
  return { geometry, atlas, counts };
}

export { GRID, smoothstep };
