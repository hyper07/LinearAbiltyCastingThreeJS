import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/**
 * King Sejong on Gwanghwamun Square: a photo scan of the real monument — the king seated on his throne,
 * a book open in his hand, on the granite pedestal carved 세종대왕 — "세종대왕" by totalitystudio.io
 * (sketchfab.com/3d-models/7878f0aa89e44057869457cced5391f6), CC BY 4.0, credited in the game's credits.
 * Shrunk from 1,000,154 triangles to about 45,000 and cleaned of the scanned ground, a neighbouring
 * structure and stray sky (scripts/models/glb-simplify.mjs, then glb-crop.mjs); its own photo texture.
 *
 * Feet on y = 0, facing +z (south, down the square), true size: about 10.2 m from the pavement to the
 * crown, the pedestal about 11 m across. After dark it glows softly from below (its emissive, `under`).
 * The scan's pedestal was cut off flat at its back (where a neighbouring structure was scanned onto it):
 * `backBlock` closes it — a granite wall and lid in the scan's own stone, inside its footprint (plaza.js's
 * solid), so a rider coming down the square toward its back sees stone, not a hollow shell.
 */
const URL = './models/landmarks/king-sejong.glb';

/** The scan's photo, lit by the scene (its texture for the glow after dark too). */
export function sejongMaterial() {
  return new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85, metalness: 0, emissive: '#6e6250', emissiveIntensity: 0 });
}

let loading = null;
const geometry = () =>
  (loading ??= new GLTFLoader()
    .loadAsync(URL)
    .then((gltf) => {
      let mesh = null;
      gltf.scene.traverse((o) => o.isMesh && !mesh && (mesh = o));
      if (!mesh) return null;
      mesh.geometry.computeVertexNormals();
      return { geometry: mesh.geometry, map: mesh.material.map };
    })
    .catch(() => null));

/**
 * The pedestal's back where the scan was cut (model metres, facing −z): a wall on the cut (z = −5.28), the
 * pedestal's section — 11.4 m across at the foot narrowing to 9.5 m at 3.36 m up — and a prism 2 m in from
 * it whose lid and sides lie just inside the scan's, so where the scan has stone it shows and where it has
 * none this does. Textured from a patch of the scan's granite (the uv nearest a point on its west side).
 */
function backBlock(geometry, material) {
  const P = geometry.attributes.position;
  const T = geometry.attributes.uv;
  let best = 0;
  let bd = Infinity;
  for (let i = 0; i < P.count; i++) {
    const d = Math.hypot(P.getX(i) + 5.45, P.getY(i) - 1.4, P.getZ(i) - 0.5);
    if (d < bd) [bd, best] = [d, i];
  }
  const u = T ? T.getX(best) : 0;
  const v = T ? T.getY(best) : 0;
  const z0 = -5.28;
  const z1 = -3.3;
  const h = 3.36;
  // the back face on the cut, out to the scan's own edges (11.36 m at the foot, 9.48 m at the top); the lid and
  // the sides a little inside the scan's (its sides slope in 0.28 m a metre up), so they never show through it
  const back = [[5.68, 0, z0], [-5.68, 0, z0], [-4.74, h, z0], [4.74, h, z0]];
  const [b, t] = [5.5, 4.6];
  const c = [[-b, 0, z0], [b, 0, z0], [t, h, z0], [-t, h, z0], [-b, 0, z1], [b, 0, z1], [t, h, z1], [-t, h, z1]];
  // the lid and both sides (the front and the underside are inside the stone)
  const quads = [back, [c[3], c[7], c[6], c[2]], [c[0], c[4], c[7], c[3]], [c[5], c[1], c[2], c[6]]];
  const pos = [];
  const uv = [];
  const k = 0.012;
  for (const q of quads) {
    for (const p of [q[0], q[1], q[2], q[0], q[2], q[3]]) {
      pos.push(...p);
      uv.push(u + (p[0] / 5.68) * k, v + (p[1] / h) * k);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, material);
  m.name = 'pedestal back';
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** The monument: a group at once, the scan in it as soon as it has come. */
export function sejongStatue(material = sejongMaterial()) {
  const g = new THREE.Group();
  g.name = 'King Sejong';
  geometry().then((got) => {
    if (!got) return;
    material.map = got.map;
    material.emissiveMap = got.map;
    material.needsUpdate = true;
    const m = new THREE.Mesh(got.geometry, material);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m, backBlock(got.geometry, material));
  });
  return g;
}
