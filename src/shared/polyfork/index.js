/**
 * polyfork models in our games: load, place, knob, animate, light at night, scatter, credit.
 *
 *   import * as polyfork from '../shared/polyfork/index.js';
 *
 *   const cat = await polyfork.catalog();                    // search, kits, characters, credits
 *   const barrel = await polyfork.loadModel('barrel-aadc94', { height: 1 });
 *   const van = await polyfork.createAsset('pop-top-camper-van-62a322', { colorway: 'tomato', season: 'winter' });
 *   const farmer = await polyfork.loadModel('…', {});        // a character: farmer.mixer + farmer.play('Walk')
 *   polyfork.applyNight(lamp.object, await polyfork.params('lamp-post-c9e409'), 1);
 *   scene.add(await polyfork.scatter('grass-tuft-5ccff0', points));
 *
 * Where files come from:
 *  - GLBs (CC BY 4.0): `./library/polyfork/<id>.glb` (fetched by `npm run library:polyfork`, served by the
 *    dev server and the platform beside each page), falling back to polyfork's CDN when a file is missing.
 *  - .mjs modules (createAsset knobs, rigs, night maps) and the clips/walk helpers: LINKED from
 *    polyfork.dev/cdn at runtime, never copied into the repo or served by us — their licence lets anyone
 *    link the free modules but keeps hosting copies for a paid plan. Their bare `three` imports are
 *    pointed at our own three.js here, so the model's objects are ours.
 * Conventions (polyfork's): metres, Y up, the model rests on y = 0 centred on x/z, the front faces +Z.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import * as BufferGeometryUtils from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { catalogFrom } from './catalog.js';

export { catalogFrom, rowToModel, FLAG_NAMES } from './catalog.js';

export const CDN = 'https://polyfork.dev/cdn/';
let libraryBase = './library/polyfork/';
/** Where the fetched GLBs are served, relative to the page (default './library/polyfork/'). */
export function setLibraryBase(base) { libraryBase = base.endsWith('/') ? base : base + '/'; }

// ------------------------------------------------------------------ catalogue
let catalogPromise = null;
/** The whole index (about 4,000 rows, loaded on first use as its own chunk). */
export function catalog() {
  catalogPromise ??= import('../../../knowledge/polyfork.json').then((m) => catalogFrom(m.default ?? m));
  return catalogPromise;
}

// ------------------------------------------------------------------ GLB models
const loader = new GLTFLoader();
const gltfCache = new Map();
async function loadGltf(id, source) {
  const key = `${source}:${id}`;
  if (!gltfCache.has(key)) {
    const urls = source === 'cdn' ? [`${CDN}${id}.glb`] : source === 'library' ? [`${libraryBase}${id}.glb`] : [`${libraryBase}${id}.glb`, `${CDN}${id}.glb`];
    gltfCache.set(key, (async () => {
      let err;
      for (const url of urls) {
        try { return await loader.loadAsync(url); } catch (e) { err = e; }
      }
      gltfCache.delete(key);
      throw new Error(`polyfork: could not load ${id} (${err?.message ?? err}). Fetch it with: npm run library:polyfork -- ${id}`);
    })());
  }
  return gltfCache.get(key);
}

/**
 * Load one model as a fresh copy (skinned models are cloned with their skeleton).
 * opt: height (scale to this height in metres) | fit (scale so the largest side is this) | scale,
 *      shadows (default true), source ('auto' | 'library' | 'cdn').
 * Returns { object, animations, mixer, actions, play(name, fade), update(dt), id }.
 * Characters carry Idle, Walk and Run (CC0) in the GLB.
 */
export async function loadModel(id, opt = {}) {
  const gltf = await loadGltf(id, opt.source ?? 'auto');
  const object = SkeletonUtils.clone(gltf.scene);
  object.name = id;
  object.userData.polyfork = id;
  fitTo(object, opt);
  if (opt.shadows !== false) object.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return withClips(object, gltf.animations, id);
}

function withClips(object, animations, id) {
  const mixer = animations.length ? new THREE.AnimationMixer(object) : null;
  const actions = Object.fromEntries(animations.map((c) => [c.name, mixer.clipAction(c)]));
  let current = null;
  return {
    id, object, animations, mixer, actions,
    /** Cross-fade to a clip by name ('Idle', 'Walk', 'Run', or the model's own). */
    play(name, fade = 0.25) {
      const next = actions[name] ?? Object.entries(actions).find(([n]) => n.toLowerCase().includes(String(name).toLowerCase()))?.[1];
      if (!next || next === current) return next ?? null;
      next.reset().play();
      if (current) current.crossFadeTo(next, fade, false);
      current = next;
      return next;
    },
    update(dt) { mixer?.update(dt); },
  };
}

/** Scale an object to opt.height / opt.fit / opt.scale, keeping it standing on y = 0. */
export function fitTo(object, opt = {}) {
  if (opt.scale) object.scale.setScalar(opt.scale);
  if (opt.height || opt.fit) {
    const size = new THREE.Box3().setFromObject(object).getSize(new THREE.Vector3());
    const s = opt.height ? opt.height / Math.max(size.y, 1e-6) : opt.fit / Math.max(size.x, size.y, size.z, 1e-6);
    object.scale.multiplyScalar(s);
  }
  return object;
}

/**
 * Many copies of one static model as InstancedMeshes (one per mesh in the model): for grass,
 * rocks, trees, fences. points: [{ x, y, z, ry?, s? }] or Matrix4s. Returns a Group.
 */
export async function scatter(id, points, opt = {}) {
  const { object } = await loadModel(id, { ...opt, shadows: false });
  object.updateMatrixWorld(true);
  const group = new THREE.Group();
  group.name = `${id} ×${points.length}`;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), sc = new THREE.Vector3();
  object.traverse((o) => {
    if (!o.isMesh || o.isSkinnedMesh) return;
    const inst = new THREE.InstancedMesh(o.geometry, o.material, points.length);
    points.forEach((p, i) => {
      if (p.isMatrix4) m.copy(p);
      else m.compose(v.set(p.x, p.y ?? 0, p.z), q.setFromAxisAngle(up, p.ry ?? 0), sc.setScalar(p.s ?? 1));
      inst.setMatrixAt(i, m.multiply(o.matrixWorld));
    });
    inst.castShadow = opt.shadows !== false; inst.receiveShadow = true;
    inst.computeBoundingSphere();
    group.add(inst);
  });
  return group;
}

// ------------------------------------------------------------------ live modules (knobs)
// The modules import three with bare specifiers. We hand them our own three.js through small
// shim modules, so what createAsset() returns is made of the same classes as the rest of the scene.
const DEPS = {
  three: THREE,
  'three/addons/utils/BufferGeometryUtils.js': BufferGeometryUtils,
  'three/addons/utils/SkeletonUtils.js': SkeletonUtils,
  'three/addons/loaders/GLTFLoader.js': { GLTFLoader },
};
const shimUrls = new Map();
function shimFor(spec) {
  if (!shimUrls.has(spec)) {
    const dep = DEPS[spec];
    if (!dep) throw new Error(`polyfork: a module imports ${spec}, which polyfork/index.js does not provide yet — add it to DEPS`);
    globalThis.__polyforkDeps ??= {};
    globalThis.__polyforkDeps[spec] = dep;
    const names = Object.keys(dep).filter((k) => /^[A-Za-z_$][\w$]*$/.test(k) && k !== 'default');
    const src = `const M = globalThis.__polyforkDeps[${JSON.stringify(spec)}];\nexport default (M.default ?? M);\nexport const { ${names.join(', ')} } = M;\n`;
    shimUrls.set(spec, URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
  }
  return shimUrls.get(spec);
}

const moduleUrls = new Map();
/** Fetch a module from polyfork's CDN, point its imports at our deps (and its CDN imports at rewritten copies), import it. */
async function remoteModuleUrl(url) {
  if (!moduleUrls.has(url)) {
    moduleUrls.set(url, (async () => {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`polyfork: ${url} answered ${res.status}`);
      let src = await res.text();
      const specs = new Set();
      // static imports/exports that start a line (comment lines start with '*' or '//' and are left alone)
      const STATIC = /^(\s*(?:import|export)\b[^;'"]*?from\s*)(['"])([^'"]+)\2/gm;
      for (const [, , , s] of src.matchAll(STATIC)) specs.add(s);
      for (const [, , s] of src.matchAll(/\bimport\(\s*(['"])([^'"]+)\1\s*\)/g)) specs.add(s);
      const map = {};
      for (const s of specs) {
        if (DEPS[s] || s === 'three' || s.startsWith('three/')) map[s] = shimFor(s);
        else map[s] = await remoteModuleUrl(new URL(s, url).href);   // './x.mjs' or https://polyfork.dev/cdn/clips.mjs
      }
      src = src.replace(STATIC, (all, head, q, s) => `${head}${q}${map[s]}${q}`)
        .replace(/\bimport\(\s*(['"])([^'"]+)\1\s*\)/g, (all, q, s) => `import(${q}${map[s]}${q})`)
        // a module that finds its files next to itself must still see its real address, not the blob's
        .replace(/\bimport\.meta\.url\b/g, JSON.stringify(url));
      return URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
    })());
  }
  return moduleUrls.get(url);
}

/** Import any module from polyfork's CDN by file name ('clips.mjs', 'walk.mjs', '<id>.mjs'). */
export async function importCdn(file) {
  return import(/* @vite-ignore */ await remoteModuleUrl(new URL(file, CDN).href));
}

/** The model's live module: { createAsset, params, presets, rig, detach, night, decals } (some are missing on older models). */
export async function loadModule(id) {
  const mod = await importCdn(`${id}.mjs`);
  return { createAsset: mod.createAsset ?? mod.default, params: mod.params ?? {}, presets: mod.presets ?? {},
    rig: mod.rig ?? {}, detach: mod.detach ?? [], night: mod.night ?? {}, decals: mod.decals ?? [] };
}

/**
 * Build a model from its knobs: createAsset(id, { colorway: 'tomato', season: 'winter', … }).
 * Read the knobs with params(id) or (await loadModule(id)).params. No knobs = the published model.
 * opt as loadModel (height, fit, scale, shadows). Returns a THREE.Group; if the model animates
 * itself, call group.userData.tick?.(seconds) each frame.
 */
export async function createAsset(id, knobs = {}, opt = {}) {
  const { createAsset: make } = await loadModule(id);
  const object = make(knobs);
  object.userData.polyfork = id;
  fitTo(object, opt);
  if (opt.shadows !== false) object.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return object;
}

const paramsCache = new Map();
/** The knob schema, presets and night map: { params, presets, night } from <id>-params.json. */
export async function params(id) {
  if (!paramsCache.has(id)) paramsCache.set(id, fetch(`${CDN}${id}-params.json`).then((r) => (r.ok ? r.json() : { params: {}, presets: {}, night: {} })));
  return paramsCache.get(id);
}

// ------------------------------------------------------------------ characters and walkers
/**
 * polyfork's clip player on any of its humanoids (createAsset output or a loaded GLB's object):
 * const anim = await animateCharacter(obj, { clips: ['Idle', 'Walk', 'Run', 'Agree'] });
 * anim.locomotion(metresPerSecond) or anim.play('Walk'); anim.update(dt) each frame.
 * The GLBs already carry Idle/Walk/Run (loadModel(...).play) — use this for the 14 extra clips.
 */
export async function animateCharacter(object, opt) {
  const { animate } = await importCdn('clips.mjs');
  return animate(object, opt);
}

/** polyfork's walk solver for models flagged `legs` (feet that plant on your ground): returns the module. */
export async function walkModule() {
  return importCdn('walk.mjs');
}

// ------------------------------------------------------------------ night lights
/**
 * Make a model's night zones glow. polyfork keys its night map by colour zone (a colour knob such as
 * 'lens' or 'glass'): the zone is every vertex whose COLOR_0 is the zone's albedo (night.albedo, else the
 * knob's default colour). Parts built as their own mesh with a plain material colour (no vertex colours)
 * match by that material colour or by the mesh being named after the zone. paramsJson: from params(id),
 * or pass knobs you recoloured with as opt.knobs. amount 0..1 can be animated (dusk).
 * Returns { zones, setAmount(v) }.
 */
export function applyNight(object, paramsJson, amount = 1, opt = {}) {
  const zones = Object.entries(paramsJson?.night ?? {}).map(([zone, n]) => {
    const hex = opt.knobs?.[zone] ?? n.albedo ?? paramsJson.params?.[zone]?.default;
    return { zone, albedo: hex != null ? new THREE.Color(hex) : null, glow: new THREE.Color(n.color ?? '#ffffff').multiplyScalar(n.intensity ?? 1), findable: n.findable !== false };
  });
  const uAmount = { value: amount };
  const colourZones = zones.filter((z) => z.albedo && z.findable).slice(0, 8);
  const uAlbedo = { value: colourZones.map((z) => z.albedo).concat(Array(8 - colourZones.length).fill(new THREE.Color(-1, -1, -1))) };
  const uGlow = { value: colourZones.map((z) => z.glow).concat(Array(8 - colourZones.length).fill(new THREE.Color(0, 0, 0))) };
  const plain = [];   // [material, glow] for whole-mesh zones
  const near = (a, b) => Math.abs(a.r - b.r) + Math.abs(a.g - b.g) + Math.abs(a.b - b.b) < 0.03;
  object.traverse((o) => {
    if (!o.isMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    if (!o.geometry.attributes.color || !mats[0].vertexColors) {
      // a part on its own: the whole mesh is the zone if its colour or its name says so
      const name = `${o.name} ${mats[0].name}`.toLowerCase();
      const z = zones.find((q) => (q.albedo && mats[0].color && near(mats[0].color, q.albedo)) || (name.includes(q.zone.toLowerCase().replace(/s$/, ''))));
      if (!z) return;
      const m = mats[0].clone();
      m.emissive = z.glow.clone().multiplyScalar(uAmount.value);
      m.userData.dayOpacity = m.opacity;
      if (m.transparent) m.opacity = m.userData.dayOpacity + (1 - m.userData.dayOpacity) * 0.75 * uAmount.value;   // lit glass reads solid
      plain.push([m, z.glow]);
      o.material = m;
      return;
    }
    if (!colourZones.length) return;
    const patched = mats.map((m) => {
      const c = m.clone();
      c.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, { uPfAlbedo: uAlbedo, uPfGlow: uGlow, uPfNight: uAmount });
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform vec3 uPfAlbedo[8]; uniform vec3 uPfGlow[8]; uniform float uPfNight;')
          .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          #ifdef USE_COLOR
          for (int i = 0; i < 8; i++) {
            float d = distance(vColor.rgb, uPfAlbedo[i]);
            totalEmissiveRadiance += uPfGlow[i] * (1.0 - smoothstep(0.02, 0.06, d)) * uPfNight;
          }
          #endif`);
      };
      c.customProgramCacheKey = () => 'polyfork-night';
      return c;
    });
    o.material = Array.isArray(o.material) ? patched : patched[0];
  });
  return {
    zones: zones.filter((z) => z.findable || plain.length).length,
    setAmount(v) {
      uAmount.value = v;
      for (const [m, g] of plain) {
        m.emissive.copy(g).multiplyScalar(v);
        if (m.transparent) m.opacity = m.userData.dayOpacity + (1 - m.userData.dayOpacity) * 0.75 * v;
      }
    },
  };
}

// ------------------------------------------------------------------ credits
/** Credit lines for the models a page uses (CC BY 4.0: title + link). */
export async function credits(ids) {
  return (await catalog()).credits(ids);
}
