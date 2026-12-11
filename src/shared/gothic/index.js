// Gothic kit: Pendulum Lab's cathedral, light, pendulum, camera and sound as
// callable functions for any three.js scene in this repo. Portable — plain
// three.js objects and materials, so a WebGL2 page (the repo's usual) or a
// WebGPU one can use it. Pendulum Lab's own WebGPU/TSL chain (procedural
// materials, ray-traced radiosity bake, probe, mirror, GTAO, filmic grade)
// is in ./tsl.js; ready GLB files are in public/assets/gothic/ (catalog.json).
// Guide: knowledge/gothic-kit.md. After mrdoob's codevember-2026/18
// "Pendulum" (MIT, src/shared/pendulum/LICENSE).
//
//   import { createCathedral, applyCathedralLook, createFoucaultPendulum } from '../shared/gothic/index.js';
//   const church = createCathedral({ plan: 'chapel', bays: 3, seed: 2 });
//   scene.add(church.group);
//   const look = applyCathedralLook(renderer, scene, { preset: 'daylight', bounds: church.bounds });
//   const pendulum = createFoucaultPendulum({ anchor: church.anchors[1], amplitude: 2.5, radius: .4 });
//   scene.add(pendulum.group);  …  pendulum.update(clock.elapsedTime);
import { Box3, Group, Mesh } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { buildPlan } from './kit.js';
import { bakeVertexAO, splitByPaint, splitGlassByShape } from './bake.js';
import { createPaintMaterials, createMarbleMaterial, createOakMaterial, createGlassMaterial } from './materials.js';
import { createStainedGlass } from './glass.js';

export * from './kit.js';
export * from './physics.js';
export * from './daylight.js';
export * from './settings.js';
export * from './glass.js';
export * from './materials.js';
export { bakeVertexAO, splitByPaint, splitGlassByShape, subdivideLongEdges } from './bake.js';
export { createFoucaultPendulum } from './foucault.js';
export { createLightShafts } from './shafts.js';
export { applyCathedralLook, skyEnvironment } from './look.js';
export { createCameraTour, createWalkViewer, cathedralWaypoints, AMIENS_TOUR_PERIOD, amiensTourPose } from './tour.js';
export { createOrganSoundscape, midiToHz, AMIENS_CHORDS, AMIENS_ORGAN, AMIENS_REVERB } from './sound.js';
export { createMirrorFloor } from './mirror.js';

/**
 * A Gothic building, ready to add to a scene. Options (kit.js buildPlan):
 *   plan        'chapel' (default) | 'basilica' | 'amiens'
 *   bays        nave bays (7.3 m each)            aisles   basilica aisles (true)
 *   apse        polygonal east end (true)         windowStyle 'tracery' | 'lancet'
 *   height      vault crown (m)                   width    vessel width (m)
 *   seed        stained-glass layout seed         palette  'medieval' | 'royal' | 'amber' | 'emerald'
 *   grisaille   0 full colour … 1 pale            glow     glass brightness (1.6)
 *   bake        'ao' (CPU vertex AO, default under 400k triangles) | false
 *   aoRays, aoRadius                              weathering 0 restored … 1 as it is
 *   glassPixels pixels per metre of glass (64)
 * Returns { group, meshes { stone, floor, oak, glass[] }, geometries,
 * anchors (vault bosses, [x, y, z] — hang pendulums there), windows (for
 * createLightShafts), walkable, piers (for createWalkViewer), bounds (Box3),
 * crown, scale, plan, dispose() }.
 */
export function createCathedral({ plan = 'chapel', bays, aisles, apse, height, width, windowStyle, seed = 0, palette = 'medieval', grisaille = 0, glow = 1.6, bake, aoRays = 20, aoRadius, weathering = 1, glassPixels = 64 } = {}) {
  const parts = buildPlan({ plan, bays, aisles, apse, height, width, windowStyle });
  const group = new Group();
  group.name = `Gothic ${plan}`;
  const paintMaterials = createPaintMaterials({ weathering, vertexColors: true });
  const stone = new Mesh(splitByPaint(parts.stone), paintMaterials);
  stone.name = 'Stone';
  const floor = parts.floor ? new Mesh(parts.floor, createMarbleMaterial({ weathering, vertexColors: true })) : null;
  if (floor) floor.name = 'Floor';
  const oak = parts.oak ? new Mesh(parts.oak, createOakMaterial({ vertexColors: true })) : null;
  if (oak) oak.name = 'Oak';
  for (const m of [stone, floor, oak]) if (m) { m.castShadow = m.receiveShadow = true; group.add(m); }
  // Light in the vertices (bake.js): on by default for the smaller plans.
  const triangles = parts.stone.index.count / 3;
  const doBake = bake === undefined ? triangles < 400000 : bake === 'ao' || bake === true;
  const baked = [stone, floor, oak].filter(Boolean);
  if (doBake) {
    bakeVertexAO(baked, { rays: aoRays, radius: aoRadius ?? 3 * parts.scale[0] });
    // the paint groups survive subdivision only if re-sorted
    splitByPaint(stone.geometry);
  } else for (const m of baked) m.material = Array.isArray(m.material) ? m.material.map(x => (x.vertexColors = false, x)) : (m.material.vertexColors = false, m.material);
  // Glass: one mesh per window shape, each with its own canvas window.
  const glass = [];
  const textures = new Map();
  for (const { key, tag, geometry } of splitGlassByShape(parts.glass)) {
    if (!textures.has(key)) textures.set(key, createStainedGlass(palette, seed, { shape: tag, grisaille, pxPerMetre: glassPixels }));
    const mesh = new Mesh(geometry, createGlassMaterial(textures.get(key), { glow }));
    mesh.name = `Glass ${key}`;
    glass.push(mesh); group.add(mesh);
  }
  const windows = (parts.glass.userData.windows ?? []).map(w => ({ ...w, scale: [parts.scale[0], parts.scale[1]] }));
  const bounds = new Box3().copy(parts.bounds);
  return {
    group, meshes: { stone, floor, oak, glass }, geometries: parts, anchors: parts.anchors, windows,
    walkable: parts.walkable, piers: parts.piers, bounds, crown: parts.crown, scale: parts.scale, plan,
    dispose() {
      group.traverse(o => { if (o.isMesh) { o.geometry.dispose(); for (const m of [o.material].flat()) { m.map?.dispose(); m.emissiveMap?.dispose(); m.dispose(); } } });
    }
  };
}

/** The ready GLB files (public/assets/gothic/catalog.json). */
export async function loadGothicCatalog(base = '/assets/gothic/') {
  return (await fetch(`${base}catalog.json`)).json();
}

const loader = new GLTFLoader();
/**
 * One ready asset by id (catalog.json): a stock GLTFLoader scene with the
 * baked light in its vertex colours — light it with an ambient or
 * hemisphere light (catalog.json `look`), or keep your own lights.
 */
export async function loadGothicAsset(id, { base = '/assets/gothic/', shadows = true } = {}) {
  const gltf = await loader.loadAsync(`${base}${id}.glb`);
  if (shadows) gltf.scene.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
  return gltf.scene;
}
