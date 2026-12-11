// The clay look: one procedural texture, mottled and dented like pressed
// modelling clay, shared by every mesh as both map and bump. Rounded boxes
// for the worked clay (mesas, planks), deformed icosahedra for the hand-rolled
// clay (rocks, clouds, hearts, the explorer). All colours multiply the
// texture's white base, so one texture tints into the whole palette.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

let clayTex = null;

function makeClayTexture() {
  const S = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const g = cv.getContext('2d');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, S, S);
  // soft mottling: big and small translucent blobs, lighter and darker
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 220; i++) {
    const x = rnd() * S, y = rnd() * S, r = 6 + rnd() * 34;
    const dark = rnd() < 0.5;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, dark ? 'rgba(120,100,90,0.14)' : 'rgba(255,255,255,0.16)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  // fingerprint dents: thin arcs, the mark of a thumb pressed in clay
  g.lineCap = 'round';
  for (let i = 0; i < 26; i++) {
    const x = rnd() * S, y = rnd() * S, r = 4 + rnd() * 9, a0 = rnd() * Math.PI * 2;
    for (let k = 0; k < 3; k++) {
      g.strokeStyle = `rgba(110,90,80,${0.10 - k * 0.028})`;
      g.lineWidth = 1.4;
      g.beginPath();
      g.arc(x, y, r + k * 2.4, a0, a0 + 1.5 + rnd());
      g.stroke();
    }
  }
  // fine grain
  const img = g.getImageData(0, 0, S, S);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (rnd() - 0.5) * 14;
    img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n;
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function clayTexture() {
  if (!clayTex) clayTex = makeClayTexture();
  return clayTex;
}

const materials = new Map();

// One shared material per colour: the map tints, the bump sells the press.
export function clayMaterial(color, opts = {}) {
  const key = `${color}|${opts.rough ?? 0.92}|${opts.flat ?? 0}`;
  if (materials.has(key)) return materials.get(key);
  const mat = new THREE.MeshStandardMaterial({
    color,
    map: clayTexture(),
    bumpMap: clayTexture(),
    bumpScale: 1.6,
    roughness: opts.rough ?? 0.92,
    metalness: 0,
    flatShading: !!opts.flat,
  });
  if (opts.repeat) { mat.map = mat.map.clone(); mat.map.repeat.set(...opts.repeat); mat.map.needsUpdate = true; }
  materials.set(key, mat);
  return mat;
}

// Worked clay: a rounded box, the way a paddle shapes a block.
export function clayBox(w, h, d, color, opts = {}) {
  const round = opts.round ?? Math.min(0.16, Math.min(w, h, d) * 0.22);
  const geo = new RoundedBoxGeometry(w, h, d, 3, round);
  const mesh = new THREE.Mesh(geo, clayMaterial(color, opts));
  mesh.castShadow = opts.shadow !== false;
  mesh.receiveShadow = opts.shadow !== false;
  return mesh;
}

// Hand-rolled clay: an icosahedron pushed around by noise.
export function clayBlob(r, color, seed = 1, opts = {}) {
  const geo = new THREE.IcosahedronGeometry(r, opts.detail ?? 2);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n = Math.sin(v.x * 3.1 + seed) * Math.cos(v.y * 2.7 + seed * 2) * Math.sin(v.z * 3.3 + seed * 3);
    v.multiplyScalar(1 + n * (opts.wobble ?? 0.14));
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, clayMaterial(color, { flat: opts.flat ?? 1, ...opts }));
  mesh.castShadow = opts.shadow !== false;
  mesh.receiveShadow = opts.shadow !== false;
  return mesh;
}