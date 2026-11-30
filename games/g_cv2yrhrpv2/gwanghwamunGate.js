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
 *
 * The file has no texture coordinates, so they are made here (box-projected in metres, so a stone block is as
 * big on the wall as on the plinth) for the granite, the roof tiles and the doors, and three textures drawn
 * at load time — ashlar courses, curved roof tiles, door planks and studs — give them a surface. The
 * signboard (the model's cream plate over the middle gateway) gets its 光化門 lettering: black characters on
 * white, read right to left as on the real board. All our own drawing; nothing taken from a photo or a model.
 */
const URL = './models/landmarks/gwanghwamun.glb';

let loading = null;
const model = () =>
  (loading ??= new GLTFLoader()
    .loadAsync(URL)
    .then((gltf) => gltf.scene)
    .catch(() => null));

const canvas = (w, h) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
};
const grey = (v) => `rgb(${v},${v},${v})`;
/** A small deterministic noise, so the textures are the same every load. */
const rng = (seed) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);

const tex = (c, anisotropy = 4) => {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = anisotropy;
  return t;
};

/** Ashlar: 4 × 4 blocks (1.2 m × 0.6 m each) in running bond, mortar joints, a little speckle and block-to-block tone. */
function stoneTexture() {
  const [c, g] = canvas(512, 512);
  const r = rng(11);
  g.fillStyle = grey(236);
  g.fillRect(0, 0, 512, 512);
  const bw = 128;
  const bh = 128;
  for (let row = 0; row < 4; row++) {
    for (let col = -1; col < 5; col++) {
      const x = col * bw + (row % 2 ? bw / 2 : 0);
      const y = row * bh;
      const v = 238 + Math.floor(r() * 14);
      g.fillStyle = grey(v);
      g.fillRect(x, y, bw, bh);
      g.fillStyle = 'rgba(0,0,0,0.02)';
      g.fillRect(x, y + bh - 10, bw, 10); // a block's lower edge a shade darker
    }
  }
  g.strokeStyle = grey(208);
  g.lineWidth = 2;
  for (let row = 0; row < 4; row++) {
    g.beginPath();
    g.moveTo(0, row * bh);
    g.lineTo(512, row * bh);
    g.stroke();
    for (let col = -1; col < 5; col++) {
      const x = col * bw + (row % 2 ? bw / 2 : 0);
      g.beginPath();
      g.moveTo(x, row * bh);
      g.lineTo(x, row * bh + bh);
      g.stroke();
    }
  }
  for (let i = 0; i < 1400; i++) {
    g.fillStyle = `rgba(${r() < 0.5 ? '90,84,72' : '255,255,255'},${0.03 + r() * 0.06})`;
    g.fillRect(r() * 512, r() * 512, 1 + r() * 2, 1 + r() * 2);
  }
  return tex(c);
}

/** Curved roof tiles: ridges and troughs across (u), one tile end every 1/8 along (v). A 1 m square. */
function roofTexture() {
  const [c, g] = canvas(512, 512);
  const r = rng(23);
  const cols = 10;
  const w = 512 / cols;
  for (let i = 0; i < cols; i++) {
    const grad = g.createLinearGradient(i * w, 0, (i + 1) * w, 0);
    grad.addColorStop(0, grey(120));
    grad.addColorStop(0.2, grey(200));
    grad.addColorStop(0.5, grey(250));
    grad.addColorStop(0.8, grey(200));
    grad.addColorStop(1, grey(118));
    g.fillStyle = grad;
    g.fillRect(i * w, 0, w, 512);
  }
  const rows = 8;
  for (let row = 0; row < rows; row++) {
    for (let i = 0; i < cols; i++) {
      const y = row * (512 / rows) + (i % 2 ? 6 : 0);
      const lo = g.createLinearGradient(0, y, 0, y + 14);
      lo.addColorStop(0, 'rgba(0,0,0,0.5)');
      lo.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = lo;
      g.fillRect(i * w + 4, y, w - 8, 14);
    }
  }
  for (let i = 0; i < 1800; i++) {
    g.fillStyle = `rgba(${r() < 0.5 ? '30,34,40' : '255,255,255'},${0.05 + r() * 0.1})`;
    g.fillRect(r() * 512, r() * 512, 1 + r() * 2, 1 + r() * 2);
  }
  return tex(c);
}

/** A gateway's leaf: vertical planks, two cross-battens, rows of brass studs. A 2.4 m × 2.4 m square. */
function doorTexture() {
  const [c, g] = canvas(256, 256);
  const r = rng(37);
  g.fillStyle = grey(240);
  g.fillRect(0, 0, 256, 256);
  const planks = 12;
  for (let i = 0; i < planks; i++) {
    const v = 232 + Math.floor(r() * 22);
    g.fillStyle = grey(v);
    g.fillRect((i * 256) / planks, 0, 256 / planks, 256);
    g.fillStyle = 'rgba(0,0,0,0.22)';
    g.fillRect((i * 256) / planks, 0, 1.5, 256);
  }
  g.fillStyle = 'rgba(0,0,0,0.25)';
  g.fillRect(0, 70, 256, 12);
  g.fillRect(0, 176, 256, 12);
  g.fillStyle = 'rgba(255,230,170,0.9)';
  for (let y = 0; y < 8; y++) for (let x = 0; x < 12; x++) g.fillRect(x * 21.3 + 8, y * 32 + 12, 4, 4);
  return tex(c);
}

/** The signboard: black 光化門 on white in a thin black frame, read right to left (so 門 is on the left). */
function signTexture() {
  const [c, g] = canvas(1024, 320);
  g.fillStyle = '#f4f1e8';
  g.fillRect(0, 0, 1024, 320);
  g.strokeStyle = '#1a1714';
  g.lineWidth = 14;
  g.strokeRect(14, 14, 996, 292);
  g.fillStyle = '#16130f';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '800 230px "Noto Serif CJK KR", "Noto Serif KR", "Apple SD Gothic Neo", "Songti SC", serif';
  g.fillText('門', 195, 168);
  g.fillText('化', 512, 168);
  g.fillText('光', 829, 168);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}


/** The dark band along the pavilion platform's front: black, with a row of white square lattice panels (13 of them across 17.6 m). */
function bandTexture() {
  const [c, g] = canvas(2048, 128);
  g.fillStyle = '#25272b';
  g.fillRect(0, 0, 2048, 128);
  const n = 13;
  const w = 2048 / n;
  for (let i = 0; i < n; i++) {
    const x = i * w + w / 2;
    g.fillStyle = '#ece9e1';
    g.fillRect(x - 50, 22, 100, 84);
    g.strokeStyle = '#7d7466';
    g.lineWidth = 3;
    g.strokeRect(x - 42, 30, 84, 68);
    if (i % 3 === 1) {
      g.lineWidth = 3; // a lattice panel
      for (let k = -30; k <= 30; k += 15) {
        g.beginPath(); g.moveTo(x + k, 32); g.lineTo(x + k, 96); g.stroke();
        g.beginPath(); g.moveTo(x - 40, 64 + k); g.lineTo(x + 40, 64 + k); g.stroke();
      }
    } else {
      g.fillStyle = '#c86a58';
      g.beginPath(); g.arc(x, 64, 14, 0, Math.PI * 2); g.fill();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/**
 * Texture coordinates by box projection, in metres / `size` (so a tile repeats every `size` metres).
 * `roof`: ridges run down the slope — across them is x on the long fronts, y on the hip ends.
 * Wall faces: the front and back (x, z), the ends (y, z), the tops (x, y).
 */
function project(mesh, size, roof) {
  const src = mesh.geometry;
  const geo = src.index ? src.toNonIndexed() : src.clone();
  mesh.updateMatrixWorld(true);
  const p = geo.attributes.position;
  const uv = new Float32Array(p.count * 2);
  const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(p, i + k).applyMatrix4(mesh.matrixWorld);
    n.crossVectors(e1.subVectors(v[1], v[0]), e2.subVectors(v[2], v[0]));
    const ax = Math.abs(n.x);
    const ay = Math.abs(n.y);
    const az = Math.abs(n.z);
    for (let k = 0; k < 3; k++) {
      let u;
      let w;
      if (roof) {
        if (ax > ay) [u, w] = [v[k].y, v[k].x];
        else [u, w] = [v[k].x, v[k].y];
      } else if (az >= ax && az >= ay) [u, w] = [v[k].x, v[k].y];
      else if (ay >= ax) [u, w] = [v[k].x, v[k].z];
      else [u, w] = [v[k].y, v[k].z];
      uv[(i + k) * 2] = u / size[0];
      uv[(i + k) * 2 + 1] = w / size[1];
    }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  mesh.geometry = geo;
}

/**
 * The gate: a group at once (`scale` × the model's 27 m-wide front), the model in it as soon as it has come.
 * `lit`: the list of materials the game glows after dark (skyline.js sets their emissiveIntensity with the
 * night) — the gate's go in as the model arrives: floodlit, each in its own colour (the stone by its own
 * texture), as the real gate is.
 */
export function gwanghwamunGate({ scale = 1, lit = [] } = {}) {
  const g = new THREE.Group();
  g.name = 'Gwanghwamun';
  model().then((scene) => {
    if (!scene) return;
    const m = scene.clone(true);
    m.updateMatrixWorld(true);
    const drop = [];
    const surfaces = typeof document === 'undefined' ? null : { stone: stoneTexture(), roof: roofTexture(), door: doorTexture() };
    // material name → [texture, metres per repeat, roof?]
    const plan = surfaces && {
      stone_light: [surfaces.stone, [4.8, 2.4], false],
      stone_dark: [surfaces.stone, [4.8, 2.4], false],
      stone: [surfaces.stone, [4.8, 2.4], false],
      roof: [surfaces.roof, [1.2, 1.2], true],
      door: [surfaces.door, [2.4, 2.4], false]
    };
    // what the real gate looks like by night and day: near-white granite, vermilion doors, near-black roof tiles
    const tint = { stone_light: 0xf4f1ea, stone: 0xefece4, door: 0xd8562a, roof: 0x252b31, roof_hi: 0x363c43 };
    const done = new Map(); // a material is cloned once: its parts share it, so they merge
    let sign = null;
    m.traverse((o) => {
      if (!o.isMesh) return;
      const name = o.material?.name;
      if (name === 'ground' || /^Sign[ _]glyph/.test(o.name)) return void drop.push(o); // (the model's three bars on the board: the real lettering replaces them)
      o.castShadow = true;
      o.receiveShadow = true;
      if (name === 'cream') sign = o;
      const p = plan?.[name];
      if (!p) {
        if (tint[name]) {
          if (!done.has(name)) done.set(name, Object.assign(o.material.clone(), { color: new THREE.Color(tint[name]) }));
          o.material = done.get(name);
        }
        return;
      }
      project(o, p[1], p[2]);
      if (!done.has(name)) {
        const mat = o.material.clone();
        if (tint[name]) mat.color.set(tint[name]);
        mat.map = p[0];
        // (the model's roofs are single sheets facing up: seen from below, as the race camera does, they were
        // culled and the sky showed through — the underside is below, a second mesh painted as the eaves)
        done.set(name, mat);
      }
      o.material = done.get(name);
      if (p[2]) {
        if (!done.has('eave')) done.set('eave', new THREE.MeshStandardMaterial({ color: 0x3f8062, roughness: 0.8, metalness: 0, flatShading: true, side: THREE.BackSide }));
        const under = new THREE.Mesh(o.geometry, done.get('eave'));
        under.castShadow = false;
        under.receiveShadow = true;
        o.parent.add(under);
        under.position.copy(o.position);
        under.quaternion.copy(o.quaternion);
        under.scale.copy(o.scale);
      }
    });
    for (const o of drop) o.removeFromParent();
    // the lettering, a hair in front of the model's cream plate (model space: Z up, front toward −Y)
    if (sign && typeof document !== 'undefined') {
      const box = new THREE.Box3().setFromObject(sign);
      const c = box.getCenter(new THREE.Vector3());
      const board = new THREE.Mesh(new THREE.PlaneGeometry(box.max.x - box.min.x, box.max.z - box.min.z), (() => { const t = signTexture(); return new THREE.MeshStandardMaterial({ map: t, roughness: 0.7, metalness: 0, emissive: '#fff0d0', emissiveMap: t, emissiveIntensity: 0 }); })());
      board.rotation.x = Math.PI / 2; // faces −Y, its up is +Z, its right is +x: not mirrored
      board.position.set(c.x, box.min.y - 0.01, c.z);
      board.castShadow = false;
      m.add(board);
    }
    if (surfaces) {
      const band = new THREE.Mesh(new THREE.PlaneGeometry(17.6, 0.5), (() => { const t = bandTexture(); return new THREE.MeshStandardMaterial({ map: t, roughness: 0.8, metalness: 0, emissive: '#ffe8c0', emissiveMap: t, emissiveIntensity: 0 }); })());
      band.rotation.x = Math.PI / 2; // (faces −Y like the board)
      band.position.set(0, -3.03, 4.65); // the pavilion platform's front face is y = −3, its top z 4.9
      m.add(band);
    }
    // after dark: each material glows in its own colour (and by its own texture): a floodlit gate
    const seen = new Set();
    m.traverse((o) => {
      const mat = o.isMesh && o.material;
      if (!mat || seen.has(mat) || !mat.emissive) return;
      seen.add(mat);
      mat.emissive.copy(mat.color).lerp(new THREE.Color(0xffe2b0), 0.35);
      if (mat.map) mat.emissiveMap = mat.map;
      mat.needsUpdate = true;
      lit.push(mat);
    });
    // Z-up → Y-up, its front (−Y) to +z
    m.rotation.x = -Math.PI / 2;
    m.scale.setScalar(scale);
    g.add(m);
    mergeStatic(g);
  });
  return g;
}
