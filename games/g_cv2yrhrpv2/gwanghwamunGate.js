import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeStatic } from './drawcost.js';

/**
 * Gwanghwamun Gate (광화문): the user's own model (gwanghwamun_threejs_corrected.glb at the repo root, copied to
 * public/models/landmarks/gwanghwamun.glb) — the granite front with its three arched gateways and doors, the
 * two-tier pavilion, its roofs and painted beams, the forecourt in front. Its 438 parts in 14 plain colours,
 * no textures, 9,000 triangles.
 *
 * It was written Z-up (trimesh), its front toward −Y: stood up here (−90° about X), so its front faces +z —
 * south, down Gwanghwamun Square — its feet on y = 0. Its ground slab (material `ground`) is left out: the
 * city's own streets are there. Merged by material once it has come (drawcost.js): a dozen draws.
 */
const URL = './models/landmarks/gwanghwamun.glb';

let loading = null;
const model = () =>
  (loading ??= new GLTFLoader()
    .loadAsync(URL)
    .then((gltf) => gltf.scene)
    .catch(() => null));

/** The gate: a group at once (`scale` × the model's 27 m-wide front), the model in it as soon as it has come. */
export function gwanghwamunGate({ scale = 1 } = {}) {
  const g = new THREE.Group();
  g.name = 'Gwanghwamun';
  model().then((scene) => {
    if (!scene) return;
    const m = scene.clone(true);
    const drop = [];
    m.traverse((o) => {
      if (!o.isMesh) return;
      if (o.material?.name === 'ground') drop.push(o);
      o.castShadow = true;
      o.receiveShadow = true;
    });
    for (const o of drop) o.removeFromParent();
    // Z-up → Y-up, its front (−Y) to +z
    m.rotation.x = -Math.PI / 2;
    m.scale.setScalar(scale);
    g.add(m);
    mergeStatic(g);
  });
  return g;
}
