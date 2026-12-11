// Nature assets as code: Pocket Weather's 3D objects, one call each, at full
// quality — live wind sway, seasons, snow, autumn colours, fur — for any
// three.js (WebGL2) scene in this repo. No map, no island: each object stands
// at the origin on ground y = 0; place it like any Object3D.
//
//   const nature = createNatureShared();          // the uniforms they share
//   scene.add(createTree('maple', { size: 3, shared: nature }));
//   scene.add(createRock('block', { size: 1.2, shared: nature }));
//   const cabin = createCabinAsset({ shared: nature }); scene.add(cabin.group);
//   const bear = await createAnimal('bear'); scene.add(bear.object); bear.play('walk');
//   nature.setSeason(2.0);                         // 0 spring · 1 summer · 2 autumn · 3 winter
//   nature.tick(dt);  cabin.update(dt, camera);  bear.update(dt);   // each frame
//
// The same objects as baked GLB files (no live effects) are in
// public/assets/nature/ (catalog.json). Guide: knowledge/nature-kit.md.

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { buildConifers, buildCrowns, rockKit, WIND_GLSL, AUTUMN_GLSL } from '../weatherglass/vegetation.js';
import { paintSeason } from '../weatherglass/climate.js';
import { createCabin } from '../weatherglass/cabin.js';
import { createSmoke } from '../weatherglass/smoke.js';
import { createLightning } from '../weatherglass/lightning.js';
import { createCloudVolumes } from '../weatherglass/cloudvol.js';
import { furnish } from '../weatherglass/life.js';
import { rng, noise2, fbm2, ridged2, NOISE_GLSL } from '../weatherglass/noise.js';
import { ROCK_GLSL, BUMP_GLSL, VORONOI_GLSL, STRATA_GLSL } from '../weatherglass/terrain.js';
import { AIR_GLSL } from '../weatherglass/air.js';

export { createSmoke, createLightning, createCloudVolumes, furnish, paintSeason };
export { rng, noise2, fbm2, ridged2 };
export { NOISE_GLSL, ROCK_GLSL, BUMP_GLSL, VORONOI_GLSL, STRATA_GLSL, WIND_GLSL, AUTUMN_GLSL, AIR_GLSL };

/** Every kind of tree createTree makes. */
export const TREE_KINDS = ['pine', 'spruce', 'oak', 'maple', 'birch', 'willow', 'cherry', 'shrub', 'snag'];
export const ROCK_SHAPES = ['round', 'block', 'slab'];
export const ANIMAL_KINDS = ['deer', 'bear', 'wolf', 'goat', 'fox', 'hare', 'rabbit', 'frog', 'duck', 'owl'];
// the tree kinds as the island's builders name them
const CROWN = { oak: 'broad', maple: 'maple', birch: 'birch', willow: 'willow', cherry: 'blossom', shrub: 'shrub', snag: 'snag' };

/**
 * The uniforms the nature objects read, with helpers to drive them.
 * setSeason(s): 0 spring → 1 summer → 2 autumn → 3 winter (fractions blend).
 * setSun(dir, color, intensity): the key light the clouds, smoke and water read.
 * setWind(x, z, strength); setSnow(v); tick(dt) advances time for the sway.
 */
export function createNatureShared({ season = 1.0 } = {}) {
  const U = {
    time: { value: 0 }, snow: { value: 0 }, wet: { value: 0 }, dry: { value: 0.15 }, frost: { value: 0 },
    grassA: { value: new THREE.Color(0.085, 0.19, 0.04) }, grassB: { value: new THREE.Color(0.2, 0.32, 0.07) }, grassDry: { value: new THREE.Color(0.55, 0.5, 0.25) },
    lakeY: { value: 0 }, autumn: { value: 0 }, peakSnow: { value: 0 },
    sunAmount: { value: 1 }, wind: { value: new THREE.Vector2(0.8, 0.3) }, windStr: { value: 0.3 },
    humidity: { value: 0.45 }, cloudCover: { value: 0.1 }, windowGlow: { value: 0 }, smoke: { value: 0.6 },
    field: { value: null }, fieldBox: { value: new THREE.Vector4(-1e4, -1e4, 2e4, 2e4) }, flash: { value: 0 }, gold: { value: 0 }, keyI: { value: 1 },
    air: { value: null }, airBox: { value: new THREE.Vector4(-1e4, -1e4, 2e4, 2e4) }, rainLocal: { value: 0 }, ice: { value: 0 }, night: { value: 0 },
    pineCol: { value: new THREE.Color(0.11, 0.2, 0.1) }, flowers: { value: 1 }, leafCol: { value: new THREE.Color(0.17, 0.3, 0.08) }, leafAmount: { value: 1 }, blossom: { value: 0 },
    sunDir: { value: new THREE.Vector3(0.4, 0.8, 0.3).normalize() }, sunCol: { value: new THREE.Color(1, 0.95, 0.85) },
    skyTop: { value: new THREE.Color(0.38, 0.55, 0.75) }, skyHorizon: { value: new THREE.Color(0.75, 0.8, 0.82) },
  };
  const shared = {
    uniforms: U,
    state: { flash: 0 },
    season,
    setSeason(s) { shared.season = s; paintSeason(U, s); return shared; },
    setSun(dir, color, intensity = 1) { U.sunDir.value.copy(dir).normalize(); if (color) U.sunCol.value.set(color); U.keyI.value = intensity; return shared; },
    setWind(x, z, strength = 0.3) { U.wind.value.set(x, z).normalize(); U.windStr.value = strength; return shared; },
    setSnow(v) { U.snow.value = v; return shared; },
    tick(dt) { U.time.value += dt; },
  };
  shared.setSeason(season);
  return shared;
}

const flat = () => 0;

/**
 * One tree at the origin. kind: pine, spruce, oak, maple, birch, willow, cherry,
 * shrub, snag. size ≈ crown height in metres / 1.1 (2–4.5 looks natural).
 * The leaves follow shared's season (autumn colours, bare in winter, blossom).
 */
export function createTree(kind, { size = 3, seed = 7, shared = createNatureShared() } = {}) {
  const U = shared.uniforms, R = rng(seed);
  const root = new THREE.Group();
  root.name = `tree-${kind}`;
  if (kind === 'pine' || kind === 'spruce') {
    const c = buildConifers({ pine: [[0, 0, size, kind === 'spruce' ? 0.7 : 1]] }, U, R, flat);
    root.add(c.group);
  } else {
    const k = CROWN[kind];
    if (!k) throw new Error(`createTree: unknown kind ${kind} (${TREE_KINDS.join(', ')})`);
    const trees = { broad: [], blossom: [], birch: [], maple: [], willow: [], shrub: [], snag: [] };
    trees[k].push([0, 0, size]);
    root.add(buildCrowns(trees, U, R, flat).group);
  }
  root.userData = { kind, size, seed };
  return root;
}

const kits = new WeakMap();
/** One stone at the origin. shape: round, block, slab. */
export function createRock(shape = 'round', { size = 1, seed = 3, shared = createNatureShared() } = {}) {
  if (!kits.has(shared)) kits.set(shared, rockKit(shared.uniforms));
  const kit = kits.get(shared), i = ROCK_SHAPES.indexOf(shape);
  if (i < 0) throw new Error(`createRock: unknown shape ${shape} (${ROCK_SHAPES.join(', ')})`);
  // the rock shader reads the instance matrix, so a single stone is a one-instance mesh
  const mesh = new THREE.InstancedMesh(kit.shapes[i], kit.material, 1);
  const R = rng(seed);
  mesh.setMatrixAt(0, new THREE.Matrix4().compose(new THREE.Vector3(0, size * 0.08, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler((R() - 0.5) * 0.4, R() * 6.28, (R() - 0.5) * 0.4)), new THREE.Vector3(size, size, size)));
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.name = `rock-${shape}`;
  return mesh;
}

/**
 * The log cabin (with its yard, woodpile, fence, lamp and hearth light and chimney
 * smoke), and optionally the jetty with its rowboat. dock: { x, z, waterY, rot } or false.
 * update(dt, camera, { time, dusk, storm, ice, temp }) runs the lights, smoke and boat.
 */
export function createCabinAsset({ shared = createNatureShared(), dock = false, at = { x: 0, z: 0, rot: 0, y: 0 } } = {}) {
  const group = new THREE.Group();
  group.name = 'cabin';
  const c = createCabin(group, shared, { at, dock });
  return {
    group, cabin: c.cabin, jetty: c.jetty, boat: c.boat, dock: c.dock, smoke: c.smoke, chimneyTop: c.chimneyTop,
    update(dt, camera, { time = 0.5, dusk = 0, storm = 0, ice = 0, temp = 10 } = {}) {
      c.update(dt, { time, dusk, storm, ice, flash: shared.state.flash }, camera, null, temp);
    },
  };
}

const loader = new GLTFLoader();
const animalCache = new Map();
/**
 * A rigged animal (polyfork, CC BY 4.0 — credit it), smoothed and given the fur
 * shader. height in metres. play('idle' | 'walk' | 'run'); update(dt) each frame.
 */
export async function createAnimal(kind, { height, base = '/models/animals/' } = {}) {
  if (!animalCache.has(kind)) {
    animalCache.set(kind, loader.loadAsync(`${base}${kind}.glb`).then((gl) => {
      gl.scene.traverse((m) => { if (m.isMesh) furnish(m, kind); });
      return gl;
    }));
  }
  const gl = await animalCache.get(kind);
  const H = { deer: 1.45, bear: 1.25, wolf: 0.82, goat: 0.95, fox: 0.6, hare: 0.4, rabbit: 0.36, frog: 0.22, duck: 0.42, owl: 0.42 };
  const object = SkeletonUtils.clone(gl.scene);
  const sz = new THREE.Box3().setFromObject(gl.scene).getSize(new THREE.Vector3());
  object.scale.setScalar((height ?? H[kind] ?? 1) / sz.y);
  object.traverse((m) => { if (m.isMesh) { m.castShadow = m.receiveShadow = true; } });
  const mixer = new THREE.AnimationMixer(object);
  const actions = {};
  for (const clip of gl.animations) actions[clip.name.toLowerCase()] = mixer.clipAction(clip);
  let current = null;
  const play = (name, fade = 0.3) => {
    const a = actions[name]; if (!a || a === current) return;
    a.reset().play(); if (current) current.crossFadeTo(a, fade, false); current = a;
  };
  play('idle');
  return { object, mixer, actions, animations: gl.animations, clips: Object.keys(actions), play, update: (dt) => mixer.update(dt) };
}
