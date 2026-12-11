// Gothic architecture as geometry: Pendulum Lab's procedural Amiens
// (src/shared/pendulum/cathedral.js, mrdoob's codevember-2026/18, MIT) taken
// apart into pieces, and put back together as other buildings. Every
// function returns plain BufferGeometry (position, normal, uv, `paint`,
// `tag`; userData.exterior) in metres, y up, the floor at y = 0, built by the
// lab's MeshBuilder — no materials, no renderer, safe in node.
//
//   paint   0 bare stone · 1 gilding · 2 ultramarine with gilt stars ·
//           3 carved foliage · 4 sculpture (the lab's stone material reads it)
//   uv      metres on walls and sweeps (along, across), 0–1 on vault webs
//   tag     a glass pane's window shape [half, spring, rise, sill]; its uv is
//           metres across the window's axis and up from the floor
import { Matrix4, Vector3, Box3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MeshBuilder, profile, archPath, linePath, circlePath } from '../pendulum/geometry.js';
import { arch, lancet, circle } from '../pendulum/arch.js';
import {
  M, NAVE, derived, PORTAL, buildCathedral, pendulumAnchor, crossingAnchor, LABYRINTH,
  shaft, pierCantonne, crossingPier, respond, vault, surfaceRib, elevation, outerWall, facade, rose, stalls, frame,
  glazing, glazeRose, glassGeometry, mould, ringBar, archBar, lineBar, trefoilBar, opening, rollProfile, hoodProfile, ribProfile, stringCourse, barProfile
} from '../pendulum/cathedral.js';

export { MeshBuilder, profile, archPath, linePath, circlePath, arch, lancet, circle };
export { M, NAVE, derived, PORTAL, LABYRINTH, pendulumAnchor, crossingAnchor, buildCathedral };

/** Amiens's proportions (metres), as Pendulum Lab builds it. */
export const AMIENS = Object.freeze({
  module: M, vesselWidth: 2 * M, aisleWidth: M, bays: NAVE.bays, crown: derived.crown, aisleCrown: derived.aisleCrown,
  arcadeSpring: NAVE.arcadeSpring, frieze: NAVE.frieze, triforiumSill: NAVE.triforiumSill, clerestorySill: NAVE.clerestorySill,
  vaultSpring: NAVE.vaultSpring, vaultRise: NAVE.vaultRise, wall: NAVE.wall, outerWall: NAVE.outerWall, pier: NAVE.pier, colonnette: NAVE.colonnette,
  length: derived.length + 2 * M + 4 * M + M * 2, naveLength: derived.length
});

const unit2 = v => { const l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; };
const lerp2 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

// ------------------------------------------------------------ small pieces

/**
 * A pointed arch as geometry. kind:
 *   'moulding'  the lab's roll (and hood) swept round the arch, on a wall face;
 *   'rib'       a pear-shaped vault rib along the arch;
 *   'archway'   a wall `thickness` thick and `wallWidth` wide with the opening cut,
 *               jambs up to `spring`, rolls and a hood on both faces.
 * The arch stands in the x–y plane, centred on x = 0, facing +z.
 */
export function createArch({ span = 4, rise = span * .7, spring = 3, kind = 'archway', thickness = .8, wallWidth = span + 2, wallHeight = spring + rise + 1.2 } = {}) {
  const b = new MeshBuilder(), a = arch(span / 2, rise), F = frame([0, 0], [1, 0], [0, 1]);
  if (kind === 'rib') b.sweep(archPath(a, [0, spring, 0], [1, 0, 0], 24), ribProfile(spring));
  else if (kind === 'moulding') { mould(b, a, F, 0, spring, 0, [0, 0, 1], rollProfile, .02); mould(b, a, F, 0, spring, 0, [0, 0, 1], hoodProfile, .42); }
  else {
    const hw = wallWidth / 2, outline = [[-hw, 0], [-a.a, 0]];
    a.points(20).forEach((p, k) => { if (k !== 20) outline.push([p.x, spring + p.y]); });
    outline.push([a.a, 0], [hw, 0], [hw, wallHeight], [-hw, wallHeight]);
    b.slab(outline, [], F.at(0, 0), F.U3, [0, 1, 0], F.W3, thickness);
    for (const [w, view] of [[-thickness / 2, [0, 0, -1]], [thickness / 2, [0, 0, 1]]]) {
      mould(b, a, F, 0, spring, w, view, rollProfile, .02);
      mould(b, a, F, 0, spring, w, view, hoodProfile, .42);
    }
  }
  return named(b.geometry(), `arch-${kind}`);
}

/**
 * A rib vault over a rectangle `width` (x) by `length` (z), springing at
 * `spring`, crown `rise` above it: webs, diagonal ribs, wall/transverse
 * ribs and a gilt boss. kind 'quadripartite' (default) or 'star' (tiercerons
 * and liernes, as the Amiens crossing). Centred on x = z = 0.
 */
export function createVault({ width = 2 * M, length = M, spring = NAVE.vaultSpring, rise = NAVE.vaultRise, kind = 'quadripartite', wallRise = rise * .86 } = {}) {
  const b = new MeshBuilder(), x0 = -width / 2, x1 = width / 2, z0 = -length / 2, z1 = length / 2;
  const across = { rise: rise - .3, rib: 'transverse' }, along = { rise: Math.min(wallRise, rise - .3), rib: 'wall' };
  const sides = [across, along, { ...across }, { ...along }];
  const S = vault(b, { corners: [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], boss: [0, 0], ys: spring, crown: spring + rise, sides, fine: kind === 'star' });
  if (kind === 'star') for (const web of S) {
    surfaceRib(b, web, t => [t * .5, t * .62]); surfaceRib(b, web, t => [1 - t * .5, t * .62]);
    surfaceRib(b, web, t => [.5 - t * .5, .62 + t * .2]); surfaceRib(b, web, t => [.5 + t * .5, .62 + t * .2]);
    const p = web(.5, .62);
    b.painted(1, () => b.lathe([[0, p[1] - .3], [.16, p[1] - .26], [.22, p[1] - .14], [.24, p[1] + .05]], p[0], p[2], 16));
  }
  return named(b.geometry(), `vault-${kind}`);
}

/**
 * A support. kind: 'cantonne' (Amiens's nave pier: a drum and four
 * colonnettes, the one towards the vessel (−x) rising to the vault),
 * 'aisle' (the lighter pier between aisles), 'crossing' (eight shafts round a
 * drum), 'respond' (a half pier against a wall at z = 0, facing +z),
 * 'colonnette' (one shaft with an attic base and a crocket capital).
 */
export function createPier({ kind = 'cantonne', height, vault: vaultSpring = NAVE.vaultSpring, radius = .3 } = {}) {
  const b = new MeshBuilder();
  if (kind === 'cantonne') pierCantonne(b, 0, 0, [-1, 0], [0, 1], { top: height ?? NAVE.arcadeSpring, vault: vaultSpring });
  else if (kind === 'aisle') pierCantonne(b, 0, 0, null, [1, 0], { core: .55, small: .19, top: height ?? NAVE.aisleSpring });
  else if (kind === 'crossing') crossingPier(b, 0, 0);
  else if (kind === 'respond') respond(b, 0, 0, [0, 1], height ?? NAVE.aisleSpring);
  else if (kind === 'colonnette') shaft(b, 0, 0, radius, 0, height ?? 6, { seg: 20 });
  else throw new Error(`createPier: unknown kind ${kind}`);
  return named(b.geometry(), `pier-${kind}`);
}

/**
 * Window tracery in a wall plane (x across, y up, z = 0 the glass), with
 * its glass: { stone, glass } geometries. kind:
 *   'two-light'   a mullion, two sub-arches and an oculus (aisle windows);
 *   'four-light'  Amiens's clerestory: two pairs under oculi, a big oculus;
 *   'lancet'      a plain pointed light;
 *   'rose'        rings, sixteen spokes and rosettes (`radius`, centre at `centre`).
 * The window: `half` width, `sill`, `spring`, `rise` (metres).
 */
export function createTracery({ kind = 'two-light', half = 2.1, sill = 6.8, spring = 13.6, rise = 3.6, radius = 5.4, centre = 31.5, glass: withGlass = true } = {}) {
  const b = new MeshBuilder(), g = new MeshBuilder(), F = frame([0, 0], [1, 0], [0, 1]);
  if (kind === 'rose') {
    rose(b, F, centre, 0, radius);
    ringBar(b, F, 0, centre, 0, radius + .1, .14, 96);
    if (withGlass) glazeRose(g, F, .02, radius, centre);
  } else {
    if (kind === 'two-light') {
      lineBar(b, F, 0, sill, spring, 0, .07);
      for (const s of [-1, 1]) archBar(b, F, arch(half / 2 - .03, rise * .5), s * half / 2, spring, 0, .06, 10);
      ringBar(b, F, 0, spring + rise * .62, 0, Math.min(.55, half * .3), .06, 24);
    } else if (kind === 'four-light') {
      const k = half / 2.75;
      lineBar(b, F, 0, sill, spring + 1.2 * k, 0, .1);
      for (const s of [-1, 1]) {
        const c = s * 1.375 * k;
        archBar(b, F, arch(1.3 * k, 2.6 * k), c, spring, 0, .075);
        lineBar(b, F, c, sill, spring, 0, .06);
        for (const l of [-.66, .66]) archBar(b, F, arch(.6 * k, 1.4 * k), c + l * k, spring, 0, .05, 10);
        ringBar(b, F, c, spring + 1.75 * k, 0, .42 * k, .05, 24);
      }
      ringBar(b, F, 0, spring + 3.65 * k, 0, 1.15 * k, .07, 40);
      for (let j = 0; j < 6; j++) { const t = j / 6 * Math.PI * 2; ringBar(b, F, Math.cos(t) * .62 * k, spring + 3.65 * k + Math.sin(t) * .62 * k, 0, .36 * k, .04, 20); }
    }
    mould(b, arch(half, rise), F, 0, spring, -.15, [0, 0, -1], rollProfile, .02);
    if (withGlass) glazing(g, F, 0, .02, half, sill, spring, rise);
  }
  return { stone: named(b.geometry(), `tracery-${kind}`), glass: withGlass ? named(glassGeometry(g), `glass-${kind}`) : null };
}

// ------------------------------------------------------------ modules

/**
 * One bay of an Amiens main-vessel wall, the three storeys (arcade, foliage
 * frieze, triforium, clerestory with four-light tracery) between two pier
 * axes `length` apart, in the wall's own frame: along x, the vessel at −z,
 * the aisle at +z. { stone, glass }.
 */
export function createElevation({ length = M, glazedTriforium = false } = {}) {
  const b = new MeshBuilder(), g = new MeshBuilder();
  elevation(b, g, frame([0, 0], [1, 0], [0, 1]), length, { glazedTriforium });
  return { stone: named(b.geometry(), 'elevation'), glass: named(glassGeometry(g), 'elevation-glass') };
}

/**
 * An outer wall (aisle or chapel) `length` long along x, outside at +z: a
 * window over a string course, the blind trefoiled dado arcade and a stone
 * bench (`dado`), tracery by `lights` (2: two-light, 1: plain lancet).
 */
export function createWindowWall({ length = M, height = derived.aisleCrown + 1.5, sill = 6.8, spring = 13.6, rise = 3.6, half = 2.1, dado = true, lights = 2 } = {}) {
  const b = new MeshBuilder(), g = new MeshBuilder();
  outerWall(b, g, frame([0, 0], [1, 0], [0, 1]), length, { height, sill, spring, rise, half, dado, lights });
  return { stone: named(b.geometry(), 'window-wall'), glass: named(glassGeometry(g), 'window-wall-glass') };
}

/** Amiens's west front from the inside: the rose over five lancets, the portal (outside at +z). */
export function createRoseFront({ width = 2 * M, roseY = 31.5, roseR = 5.4 } = {}) {
  const b = new MeshBuilder(), g = new MeshBuilder();
  facade(b, g, frame([0, 0], [1, 0], [0, 1]), width, { roseY, roseR, lancets: { xs: [-4.4, -2.2, 0, 2.2, 4.4], half: .7, sill: 21.6, spring: 24.4, rise: 1.3 } });
  return { stone: named(b.geometry(), 'rose-front'), glass: named(glassGeometry(g), 'rose-front-glass') };
}

/**
 * A repeatable bay of a basilica nave with aisles, `module` (7.3 m) long
 * along z, centred on x = 0, from z = 0 to z = module: both elevations, the
 * high vault, both aisle vaults, both outer walls with windows, the piers at
 * z = 0 (the next bay brings the ones at z = module; close the row with
 * createPier) and the floor. Repeat it every `module` metres along z.
 */
export function createNaveBay({ windowStyle = 'tracery', glazedTriforium = false, floor = true, aisles = true } = {}) {
  const plan = basilicaPlan({ bays: 1, aisles, apse: false, front: false, east: false, windowStyle, glazedTriforium, closeEnds: false, floor });
  return plan;
}

// ------------------------------------------------------------ plans

/**
 * A whole building, as geometry (createCathedral() in index.js adds the
 * materials). plan:
 *   'amiens'    Pendulum Lab's Notre-Dame d'Amiens as it is (bays etc. ignored);
 *   'basilica'  a nave of `bays` with aisles (or not: `aisles: false`), the
 *               Amiens three-storey elevation, a rose front at the west, a
 *               polygonal apse (`apse`) or a flat east wall;
 *   'chapel'    one vessel `bays` long, tall windows between responds, a
 *               rose front, an apse — Sainte-Chapelle's scheme, lower.
 * height (vault crown, m) and width (between the vessel's pier axes or
 * walls, m) scale the building from its native size (Amiens 42.3 × 14.6;
 * the chapel 19.3 × 14.6): plan in proportion, height on its own — keep
 * them within about ±30 % of the native ratio or the mouldings stretch.
 */
export function buildPlan({ plan = 'basilica', bays = 4, aisles = plan !== 'chapel', apse = true, windowStyle = 'tracery', height, width, glazedTriforium = false, front = true } = {}) {
  let parts;
  if (plan === 'amiens') {
    const p = buildCathedral();
    const stone = mergeAll(p.stone);
    parts = { stone, floor: p.floor, glass: p.glass, oak: mergeAll([p.planks, p.panels]), piers: p.piers, walkable: p.walkable, anchors: [pendulumAnchor(), crossingAnchor()], native: { crown: derived.crown, width: 2 * M, spring: NAVE.vaultSpring } };
  } else if (plan === 'chapel') parts = chapelPlan({ bays, apse, windowStyle, front });
  else parts = basilicaPlan({ bays, aisles, apse, windowStyle, glazedTriforium, front });
  // Scale: plan by width, height by height.
  const sxz = width ? width / parts.native.width : 1, sy = height ? height / parts.native.crown : 1;
  if (sxz !== 1 || sy !== 1) {
    const m = new Matrix4().makeScale(sxz, sy, sxz);
    for (const key of ['stone', 'floor', 'glass', 'oak']) if (parts[key]) scaleGeometry(parts[key], m);
    parts.piers = parts.piers.map(([x, z, r]) => [x * sxz, z * sxz, r * sxz]);
    parts.walkable = parts.walkable.map(w => w.rect ? { rect: w.rect.map(v => v * sxz) } : w.circle ? { circle: [w.circle[0] * sxz, w.circle[1] * sxz, w.circle[2] * sxz] } : { ring: [w.ring[0] * sxz, w.ring[1] * sxz, w.ring[2] * sxz] });
    parts.anchors = parts.anchors.map(([x, y, z]) => [x * sxz, y * sy, z * sxz]);
  }
  parts.scale = [sxz, sy, sxz];
  parts.crown = parts.native.crown * sy;
  parts.bounds = new Box3();
  for (const key of ['stone', 'floor']) if (parts[key]) { parts[key].computeBoundingBox(); parts.bounds.union(parts[key].boundingBox); }
  parts.plan = plan;
  return parts;
}

// Ribs as Amiens draws them: transverse (drawn by one bay of two), against
// a wall, against an outer wall.
const ribT = draw => ({ inset: 0, rise: NAVE.vaultRise - .3, rib: draw ? 'transverse' : null });
const ribW = { inset: NAVE.wall / 2, rise: 10.6, rib: 'wall' }, ribF = { inset: NAVE.outerWall / 2, rise: 10.6, rib: 'wall' };

function basilicaPlan({ bays = 4, aisles = true, apse = true, front = true, east = true, windowStyle = 'tracery', glazedTriforium = false, closeEnds = true, floor: withFloor = true }) {
  const n = NAVE, d = derived, z0 = 0, z1 = bays * M, lights = windowStyle === 'lancet' ? 1 : 2;
  const b = new MeshBuilder(), g = new MeshBuilder(), floor = new MeshBuilder();
  const piers = [], walkable = [], anchors = [];
  const outer = aisles ? 2 * M : M;
  const pave = pts => floor.polygon(pts, [], [0, 0, 0], [1, 0, 0], [0, 0, 1], [0, 1, 0]);
  if (withFloor) pave([[-outer, z0], [outer, z0], [outer, z1], [-outer, z1]]);
  // Piers between the vessel and the aisles; responds on the outer walls.
  for (let k = closeEnds ? 1 : 0; k <= (closeEnds ? bays - 1 : 0); k++) {
    const z = z0 + k * M;
    for (const s of [-1, 1]) {
      if (aisles) {
        pierCantonne(b, s * M, z, [-s, 0], [0, 1]); piers.push([s * M, z, 1.3]);
        respond(b, s * 2 * M, z, [-s, 0], n.aisleSpring, { face: n.outerWall / 2, arc: Math.PI / 2 + .1 }); piers.push([s * 2 * M, z, .9]);
      } else { respond(b, s * M, z, [-s, 0], n.vaultSpring, { face: n.outerWall / 2, arc: Math.PI / 2 + .1 }); piers.push([s * M, z, .9]); }
    }
  }
  if (closeEnds) {
    // The corners at the ends: responds where the arcade meets the end walls.
    // (At the east end an apse brings its own at the vessel's corners.)
    for (const [z, dz] of [[z0, 1], [z1, -1]]) for (const s of [-1, 1]) {
      const apseEnd = apse && z === z1;
      if (aisles) {
        if (!apseEnd) { respond(b, s * M, z, [0, dz], n.vaultSpring, { face: n.outerWall / 2, arc: Math.PI / 2 + .1 }); piers.push([s * M, z, .9]); }
        respond(b, s * 2 * M, z, unit2([-s, dz]), n.aisleSpring, { face: n.outerWall / 2 * Math.SQRT2, arc: Math.PI / 4 + .1 }); piers.push([s * 2 * M, z, .9]);
      } else if (!apseEnd) { respond(b, s * M, z, unit2([-s, dz]), n.vaultSpring, { face: n.outerWall / 2 * Math.SQRT2, arc: Math.PI / 4 + .1 }); piers.push([s * M, z, .9]); }
    }
  }
  for (let k = 0; k < bays; k++) {
    const zc = z0 + (k + .5) * M;
    for (const s of [-1, 1]) {
      if (aisles) {
        elevation(b, g, frame([s * M, zc], [0, 1], [s, 0]), M, { glazedTriforium });
        outerWall(b, g, frame([s * 2 * M, zc], [0, 1], [s, 0]), M, { height: d.aisleCrown + 1.5, sill: 6.8, spring: 13.6, rise: 3.6, half: 2.1, lights });
      } else outerWall(b, g, frame([s * M, zc], [0, 1], [s, 0]), M, { height: d.crown + 1.5, sill: 9, spring: 30.5, rise: 5.6, half: 2.6, lights, dado: true });
    }
    // The high vault: the first bay's west side against the front, the last
    // bay's east side against the east wall (or open to the apse).
    const S = k === 0 && closeEnds ? ribF : ribT(true), N = k === bays - 1 ? (closeEnds && !apse ? ribF : ribT(true)) : ribT(false);
    const side = aisles ? ribW : ribF;
    vault(b, { corners: [[-M + side.inset, k * M + S.inset], [M - side.inset, k * M + S.inset], [M - side.inset, (k + 1) * M - N.inset], [-M + side.inset, (k + 1) * M - N.inset]], boss: [0, zc], ys: n.vaultSpring, crown: d.crown, sides: [S, side, N, side] });
    anchors.push([0, d.crown - .55, zc]);
    if (aisles) for (const s of [-1, 1]) {
      const xi = s * M, xo = s * 2 * M, x0 = Math.min(xi, xo), x1 = Math.max(xi, xo);
      const wIn = n.wall / 2, wOut = n.outerWall / 2, left = s < 0 ? wOut : wIn, right = s < 0 ? wIn : wOut;
      const sEnd = k === 0 && closeEnds, nEnd = k === bays - 1 && closeEnds;
      const zs = k * M + (sEnd ? wOut : 0), zn = (k + 1) * M - (nEnd ? wOut : 0);
      // Each bay draws its west transverse rib; the next bay the east one.
      const end = { rise: n.aisleRise - .9, rib: 'wall' };
      const sides = [sEnd ? end : { rise: n.aisleRise - .3, rib: 'transverse' }, end, nEnd ? end : { rise: n.aisleRise - .3, rib: null }, end];
      vault(b, { corners: [[x0 + left, zs], [x1 - right, zs], [x1 - right, zn], [x0 + left, zn]], sides, boss: [(x0 + x1) / 2, zc], ys: n.aisleSpring, crown: d.aisleCrown });
    }
  }
  if (closeEnds && front) {
    facade(b, g, frame([0, z0], [1, 0], [0, -1]), 2 * M, { roseY: 31.5, roseR: 5.4, lancets: { xs: [-4.4, -2.2, 0, 2.2, 4.4], half: .7, sill: 21.6, spring: 24.4, rise: 1.3 } });
    if (aisles) for (const s of [-1, 1]) outerWall(b, g, frame([s * 1.5 * M, z0], [1, 0], [0, -1]), M, { height: d.aisleCrown + 1.5, sill: 6.8, spring: 13.6, rise: 3.6, half: 2.1, lights });
  } else if (closeEnds) outerWall(b, g, frame([0, z0], [1, 0], [0, -1]), 2 * M, { height: d.crown + 1.5, sill: 14, spring: 30, rise: 7, half: 4.4, lights, dado: true });
  if (closeEnds && east) {
    if (aisles) for (const s of [-1, 1]) outerWall(b, g, frame([s * 1.5 * M, z1], [1, 0], [0, 1]), M, { height: d.aisleCrown + 1.5, sill: 6.8, spring: 13.6, rise: 3.6, half: 2.1, lights });
    if (apse) polygonApse(b, g, floor, piers, walkable, { centre: [0, z1], radius: M, sides: 5, spring: n.vaultSpring, crown: d.crown - .3, wallHeight: d.crown + 1.5, sill: 14, windowSpring: 30.5, windowRise: 5, lights, withFloor });
    else outerWall(b, g, frame([0, z1], [1, 0], [0, 1]), 2 * M, { height: d.crown + 1.5, sill: 14, spring: 30, rise: 7, half: 4.4, lights, dado: true });
  }
  walkable.push({ rect: [-outer + 1.2, z0 + 1.2, outer - 1.2, z1 - (apse ? 0 : 1.2)] });
  return { stone: b.geometry(), floor: withFloor ? floor.geometry() : null, glass: glassGeometry(g), oak: null, piers, walkable, anchors, native: { crown: d.crown, width: 2 * M, spring: n.vaultSpring } };
}

// The chapel's vessel: lower than Amiens's, the windows rising into the
// lunettes of the vault.
export const CHAPEL = Object.freeze({ spring: 12, rise: 7.3, wallRise: 5.5, sill: 3.8, windowSpring: 13, windowRise: 3.8, windowHalf: 2.6, roseY: 14.6, roseR: 3.4 });

function chapelPlan({ bays = 3, apse = true, windowStyle = 'tracery', front = true }) {
  const C = CHAPEL, crown = C.spring + C.rise, z0 = 0, z1 = bays * M, lights = windowStyle === 'lancet' ? 1 : 2, wall = NAVE.outerWall;
  const b = new MeshBuilder(), g = new MeshBuilder(), floor = new MeshBuilder(), oak = new MeshBuilder();
  const piers = [], walkable = [], anchors = [];
  floor.polygon([[-M, z0], [M, z0], [M, z1], [-M, z1]], [], [0, 0, 0], [1, 0, 0], [0, 0, 1], [0, 1, 0]);
  for (let k = 0; k <= bays; k++) {
    const z = z0 + k * M, end = k === 0 || (k === bays && !apse);
    if (k === bays && apse) continue;
    for (const s of [-1, 1]) {
      const dir = end ? unit2([-s, k === 0 ? 1 : -1]) : [-s, 0];
      respond(b, s * M, z, dir, C.spring, end ? { face: wall / 2 * Math.SQRT2, arc: Math.PI / 4 + .1 } : { face: wall / 2, arc: Math.PI / 2 + .1 });
      piers.push([s * M, z, .9]);
    }
  }
  const wallRib = { inset: wall / 2, rise: C.wallRise, rib: 'wall' }, cross = draw => ({ inset: 0, rise: C.rise - .3, rib: draw ? 'transverse' : null });
  for (let k = 0; k < bays; k++) {
    const zc = z0 + (k + .5) * M;
    for (const s of [-1, 1]) outerWall(b, g, frame([s * M, zc], [0, 1], [s, 0]), M, { height: crown + 1.5, sill: C.sill, spring: C.windowSpring, rise: C.windowRise, half: C.windowHalf, lights, dado: true });
    const S = k === 0 ? { ...wallRib, rise: C.rise - .6 } : cross(true), N = k === bays - 1 ? (apse ? cross(true) : { ...wallRib, rise: C.rise - .6 }) : cross(false);
    vault(b, { corners: [[-M + wall / 2, k * M + S.inset], [M - wall / 2, k * M + S.inset], [M - wall / 2, (k + 1) * M - N.inset], [-M + wall / 2, (k + 1) * M - N.inset]], boss: [0, zc], ys: C.spring, crown, sides: [S, wallRib, N, wallRib] });
    anchors.push([0, crown - .55, zc]);
  }
  if (front) chapelFront(b, g, oak, frame([0, z0], [1, 0], [0, -1]), 2 * M, { height: crown + 1.5 });
  else outerWall(b, g, frame([0, z0], [1, 0], [0, -1]), 2 * M, { height: crown + 1.5, sill: 4, spring: 12.4, rise: 4.6, half: 3.6, lights, dado: true });
  if (apse) polygonApse(b, g, floor, piers, walkable, { centre: [0, z1], radius: M, sides: 5, spring: C.spring, crown: crown - .2, wallHeight: crown + 1.5, sill: C.sill, windowSpring: C.windowSpring, windowRise: C.windowRise, lights, withFloor: true });
  else outerWall(b, g, frame([0, z1], [1, 0], [0, 1]), 2 * M, { height: crown + 1.5, sill: 4, spring: 12.4, rise: 4.6, half: 3.6, lights, dado: true });
  walkable.push({ rect: [-M + 1.2, z0 + 1.2, M - 1.2, z1 - (apse ? 0 : 1.2)] });
  return { stone: b.geometry(), floor: floor.geometry(), glass: glassGeometry(g), oak: oak.count ? oak.geometry() : null, piers, walkable, anchors, native: { crown, width: 2 * M, spring: C.spring } };
}

// A polygonal apse of `sides` on a half circle of `radius` round `centre`
// (opening towards −z): tall windows between responds, a fan vault to a boss.
function polygonApse(b, g, floor, piers, walkable, { centre, radius, sides, spring, crown, wallHeight, sill, windowSpring, windowRise, lights, withFloor }) {
  const [ax, az] = centre, wall = NAVE.outerWall;
  const ring = (r, k) => { const t = Math.PI * k / sides; return [ax + Math.cos(t) * r, az + Math.sin(t) * r]; };
  for (let k = 0; k < sides; k++) {
    const P = ring(radius, k), Q = ring(radius, k + 1), mid = lerp2(P, Q, .5), L = Math.hypot(Q[0] - P[0], Q[1] - P[1]);
    const half = Math.max(.6, Math.min(2.2, L / 2 - .55));
    outerWall(b, g, frame(mid, [(Q[0] - P[0]) / L, (Q[1] - P[1]) / L], unit2([mid[0] - ax, mid[1] - az])), L, { height: wallHeight, sill, spring: windowSpring, rise: windowRise, half, lights: L > 3.2 ? lights : 1, dado: false });
  }
  for (let k = 0; k <= sides; k++) {
    const [x, z] = ring(radius, k), v = unit2([ax - x, az - z]);
    const corner = k === 0 || k === sides;
    respond(b, x, z, corner ? unit2([v[0], -.7]) : v, spring, { face: wall / 2, arc: corner ? Math.PI / 2 : Math.PI / 2 + .1 });
    piers.push([x, z, .9]);
  }
  vault(b, {
    corners: Array.from({ length: sides + 1 }, (_, k) => ring(radius - wall / 2, k)), boss: [ax, az], ys: spring, crown,
    sides: [...Array.from({ length: sides }, () => ({ rise: Math.min(7.6, (crown - spring) * .62), rib: 'wall' })), { open: true }], noRib: [0, sides]
  });
  if (withFloor) floor.polygon(Array.from({ length: sides + 1 }, (_, k) => ring(radius, k)), [], [0, 0, 0], [1, 0, 0], [0, 0, 1], [0, 1, 0]);
  walkable.push({ ring: [ax, az, radius - 1.2] });
}

// A chapel's west wall: a rose over a portal with oak doors, mouldings, the
// glass. W points outside.
function chapelFront(b, g, oak, F, L, { height }) {
  const C = CHAPEL, hw = L / 2, inner = -NAVE.outerWall / 2, toRoom = [-F.W3[0], 0, -F.W3[2]];
  const portal = { half: 1.7, spring: 3.4, rise: 2.4 };
  const holes = [circle(0, C.roseY, C.roseR, 72), lancet(0, portal.half, 0, portal.spring, portal.rise, 18)];
  b.slab([[-hw, 0], [hw, 0], [hw, height], [-hw, height]], holes, F.at(0, 0), F.U3, [0, 1, 0], F.W3, NAVE.outerWall, ['front', 'outline'], { grid: 2 });
  rose(b, F, C.roseY, .1, C.roseR);
  glazeRose(g, F, .12, C.roseR, C.roseY);
  ringBar(b, F, 0, C.roseY, inner + .05, C.roseR + .1, .14, 72);
  const pa = arch(portal.half, portal.rise);
  for (const o of [0, .3]) mould(b, pa, F, 0, portal.spring, inner, toRoom, rollProfile, o);
  mould(b, pa, F, 0, portal.spring, inner, toRoom, hoodProfile, .65);
  b.sweep(linePath(F.at(-hw, C.roseY - C.roseR - .8, inner), F.at(hw, C.roseY - C.roseR - .8, inner), toRoom, [0, 1, 0]), stringCourse);
  // the doors, flush with the wall's outer face
  oak.slab(lancet(0, portal.half, 0, portal.spring, portal.rise, 18), [], F.at(0, 0, .35), F.U3, [0, 1, 0], F.W3, .12);
}

// ------------------------------------------------------------ helpers

function named(geometry, name) { geometry.name = name; return geometry; }

/** Merges geometries that share attributes (keeps userData.exterior). */
export function mergeAll(list) {
  const good = list.filter(Boolean);
  if (good.length === 1) return good[0];
  const merged = mergeGeometries(good, false);
  const ext = good.map(g => g.userData.exterior ?? new Uint8Array(g.attributes.position.count));
  const out = new Uint8Array(ext.reduce((s, e) => s + e.length, 0)); let o = 0;
  for (const e of ext) { out.set(e, o); o += e.length; }
  merged.userData.exterior = out;
  const windows = good.flatMap(g => g.userData.windows ?? []);
  if (windows.length) merged.userData.windows = windows;
  return merged;
}

const _v = new Vector3();
/** Applies a (possibly non-uniform) scale to a geometry and its glass window frames. */
export function scaleGeometry(geometry, matrix) {
  geometry.applyMatrix4(matrix);
  for (const w of geometry.userData.windows ?? []) {
    w.origin = _v.fromArray(w.origin).applyMatrix4(matrix).toArray();
  }
  return geometry;
}

/** Bounds of a geometry list as [min, max] arrays. */
export function boundsOf(...geometries) {
  const box = new Box3();
  for (const g of geometries.flat()) if (g) { g.computeBoundingBox(); box.union(g.boundingBox); }
  return { min: box.min.toArray(), max: box.max.toArray(), size: box.getSize(new Vector3()).toArray() };
}
