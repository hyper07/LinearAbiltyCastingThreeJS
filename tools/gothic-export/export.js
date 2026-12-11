// Bakes Pendulum Lab's cathedral, its pieces and fittings into standalone
// GLB files and textures (dev tool: `npm run gothic:export` with the dev
// server up; scripts/gothic-export.mjs drives this page).
//
// Two light paths:
//   cathedral   the lab itself runs (startExperiment, WebGPU): its ray-traced
//               radiosity bake (sky + three bounces, no direct sun — the lab
//               lights the sun live) is read back from the GPU, each vertex's
//               record → a light factor E / E_ref in COLOR_0 (E_ref ≈ the
//               98th percentile, catalog `light.referenceLux`); materials keep
//               the albedo. The floor's TSL marble + labyrinth is rendered top
//               down into a texture, the stained glass from the lab's own flat
//               glass atlas (createSunTint).
//   pieces      the gothic kit's builders (src/shared/gothic), CPU ambient
//               occlusion (bake.js) in the vertex colours, canvas glass.
// Geometry is quantised (KHR_mesh_quantization: positions int16 per mesh,
// normals int8, uv int16) and split under 65,536 vertices (16-bit indices).
// window.gothicExport.list() → ids; build(id) → { files: [{ path, base64 }], info }.

import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { potpack } from 'three/examples/jsm/libs/potpack.module.js';
import { startExperiment } from '../../src/shared/pendulum/main.js';
import { BAKE_SCALE } from '../../src/shared/pendulum/vertexbake.js';
import { grisailleGlass } from '../../src/shared/pendulum/materials.js';
import { MeshBasicNodeMaterial, RenderTarget, HalfFloatType, Scene as GPUScene } from 'three/webgpu';
import { MeshBuilder } from '../../src/shared/pendulum/geometry.js';
import { derived, M } from '../../src/shared/pendulum/cathedral.js';
import { chair, choirBenches, pulpit, pulpitAt, pierAltar, choirGate, sanctuary, organ, chandelier, candlestick, candle, portalDoors, portalSculpture, kelvinToLinear } from '../../src/shared/pendulum/furnishings.js';
import * as kit from '../../src/shared/gothic/index.js';

const params = new URLSearchParams(location.search);
const exporter = new GLTFExporter();
const enc = c => Math.round(255 * (c <= .0031308 ? c * 12.92 : 1.055 * Math.min(1, Math.max(0, c)) ** (1 / 2.4) - .055));
const toBase64 = buffer => { let s = ''; const b = new Uint8Array(buffer); for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode.apply(null, b.subarray(i, i + 32768)); return btoa(s); };
const canvasOf = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
async function canvasFile(canvas, path, type = 'image/png', quality = .9) {
  const blob = await new Promise(r => canvas.toBlob(r, type, quality));
  return { path, base64: toBase64(await blob.arrayBuffer()) };
}

// ------------------------------------------------------------ materials (plain)
const lin = (r, g, b) => new THREE.Color().setRGB(r, g, b);
const MAT = {
  stone: () => Object.assign(new THREE.MeshStandardMaterial({ color: lin(.44, .42, .39), roughness: .85 }), { name: 'Limestone' }),
  gilt: () => Object.assign(new THREE.MeshStandardMaterial({ color: lin(1, .71, .29), metalness: 1, roughness: .32 }), { name: 'Gilding' }),
  ultramarine: () => Object.assign(new THREE.MeshStandardMaterial({ color: lin(.016, .032, .15), roughness: .86 }), { name: 'Ultramarine' }),
  foliage: () => Object.assign(new THREE.MeshStandardMaterial({ color: lin(.34, .32, .3), roughness: .88 }), { name: 'Carved foliage' }),
  sculpture: () => Object.assign(new THREE.MeshStandardMaterial({ color: lin(.44, .42, .39), roughness: .8 }), { name: 'Sculpture' }),
  oak: () => Object.assign(new THREE.MeshPhysicalMaterial({ color: lin(.06, .035, .018), roughness: .6, clearcoat: .8, clearcoatRoughness: .12 }), { name: 'Oak' }),
  brass: () => Object.assign(new THREE.MeshStandardMaterial({ color: lin(.82, .6, .3), metalness: 1, roughness: .28 }), { name: 'Brass' }),
  iron: () => Object.assign(new THREE.MeshStandardMaterial({ color: lin(.025, .025, .028), metalness: .85, roughness: .45 }), { name: 'Wrought iron' }),
  rush: () => Object.assign(new THREE.MeshStandardMaterial({ color: lin(.42, .31, .15), roughness: .9 }), { name: 'Rush' }),
  wax: () => Object.assign(new THREE.MeshStandardMaterial({ color: lin(.78, .72, .58), roughness: .5 }), { name: 'Wax' }),
  tin: () => Object.assign(new THREE.MeshStandardMaterial({ color: lin(.72, .72, .7), metalness: 1, roughness: .22 }), { name: 'Organ pipes' }),
  crystal: () => Object.assign(new THREE.MeshStandardMaterial({ color: lin(.9, .92, .95), roughness: .04 }), { name: 'Crystal' }),
  cord: () => Object.assign(new THREE.MeshStandardMaterial({ color: lin(.35, .02, .03), roughness: .8 }), { name: 'Red cord' }),
  flame: () => { const c = kelvinToLinear(1900); return Object.assign(new THREE.MeshStandardMaterial({ color: 0x000000, emissive: new THREE.Color().setRGB(c.r, c.g, c.b), emissiveIntensity: 8 }), { name: 'Flames' }); },
  chrome: () => Object.assign(new THREE.MeshStandardMaterial({ color: lin(.55, .556, .565), metalness: 1, roughness: .05 }), { name: 'Chrome' }),
  steel: () => Object.assign(new THREE.MeshStandardMaterial({ color: lin(.2, .2, .21), metalness: 1, roughness: .45 }), { name: 'Steel wire' }),
  glass: map => Object.assign(new THREE.MeshStandardMaterial({ color: lin(.015, .015, .02), roughness: .05, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 1.6, side: THREE.DoubleSide }), { name: 'Stained glass' })
};
const PAINT_MATS = () => [MAT.stone(), MAT.gilt(), MAT.ultramarine(), MAT.foliage(), MAT.sculpture()];
// The furnishings' builders → material.
const FURNISHING_MAT = { gilt: 'paint', oak: 'oak', oakPanels: 'oak', metal: 'brass', iron: 'iron', rush: 'rush', wax: 'wax', flame: 'flame', tin: 'tin', crystal: 'crystal', cord: 'cord' };

// ------------------------------------------------------------ quantised meshes
const UVS = 128; // uv metres ÷ UVS into int16 normalised (4 mm steps); texture.repeat × UVS undoes it
/**
 * Triangles of `geometry` (index list `tris`, vertex ids) → Meshes under
 * 65,536 vertices, quantised. light: Float32Array rgb per vertex (or null);
 * uv: 'metres' | 'unit' | null (which uv to keep); uvOf(v) → [u, v] override.
 */
function quantisedMeshes(geometry, tris, material, { light = null, uv = null, uvOf = null, name = 'mesh' } = {}) {
  const out = [], pos = geometry.attributes.position, nor = geometry.attributes.normal, uvA = geometry.attributes.uv;
  let start = 0;
  while (start < tris.length) {
    const map = new Map(), idx = [];
    let t = start;
    for (; t < tris.length; t += 3) {
      let fresh = 0; for (let k = 0; k < 3; k++) if (!map.has(tris[t + k])) fresh++;
      if (map.size + fresh > 65535) break;
      for (let k = 0; k < 3; k++) { const v = tris[t + k]; if (!map.has(v)) map.set(v, map.size); idx.push(map.get(v)); }
    }
    start = t;
    const n = map.size, verts = [...map.keys()];
    const box = new THREE.Box3();
    const p = new THREE.Vector3();
    for (const v of verts) box.expandByPoint(p.fromBufferAttribute(pos, v));
    const c = box.getCenter(new THREE.Vector3()), h = Math.max(1e-4, ...box.getSize(new THREE.Vector3()).toArray()) / 2;
    const P = new Int16Array(n * 3), N = new Int8Array(n * 3);
    verts.forEach((v, i) => {
      P[i * 3] = Math.round((pos.getX(v) - c.x) / h * 32767); P[i * 3 + 1] = Math.round((pos.getY(v) - c.y) / h * 32767); P[i * 3 + 2] = Math.round((pos.getZ(v) - c.z) / h * 32767);
      const nx = nor.getX(v), ny = nor.getY(v), nz = nor.getZ(v), l = Math.hypot(nx, ny, nz) || 1;
      N[i * 3] = Math.round(nx / l * 127); N[i * 3 + 1] = Math.round(ny / l * 127); N[i * 3 + 2] = Math.round(nz / l * 127);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3, true));
    g.setAttribute('normal', new THREE.BufferAttribute(N, 3, true));
    if (light) {
      // 8 bits a channel (linear): a step is 0.4 % of the reference light
      const C = new Uint8Array(n * 3);
      verts.forEach((v, i) => { for (let k = 0; k < 3; k++) C[i * 3 + k] = Math.round(Math.min(1, Math.max(0, light[v * 3 + k])) * 255); });
      g.setAttribute('color', new THREE.BufferAttribute(C, 3, true));
    }
    if (uv === 'metres' && uvA) {
      const U = new Int16Array(n * 2);
      verts.forEach((v, i) => { U[i * 2] = Math.round(Math.max(-1, Math.min(1, uvA.getX(v) / UVS)) * 32767); U[i * 2 + 1] = Math.round(Math.max(-1, Math.min(1, uvA.getY(v) / UVS)) * 32767); });
      g.setAttribute('uv', new THREE.BufferAttribute(U, 2, true));
    } else if (uv === 'unit') {
      const U = new Float32Array(n * 2);
      verts.forEach((v, i) => { const [a, b] = uvOf ? uvOf(v) : [uvA.getX(v), uvA.getY(v)]; U[i * 2] = a; U[i * 2 + 1] = b; });
      g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
    }
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(idx), 1));
    const mesh = new THREE.Mesh(g, material);
    mesh.position.copy(c); mesh.scale.setScalar(h);
    mesh.name = `${name}${out.length ? ` ${out.length + 1}` : ''}`;
    out.push(mesh);
  }
  return out;
}
const allTris = g => Array.from(g.index.array);
// (Object3D.add() with no arguments logs an error.)
const addAll = (root, list) => { if (list.length) root.add(...list); };
// The triangles of a builder geometry by paint (0–4).
function trisByPaint(g) {
  const paint = g.attributes.paint, idx = g.index.array, out = [[], [], [], [], []];
  for (let t = 0; t < idx.length; t += 3) out[paint ? Math.max(0, Math.min(4, Math.round(paint.getX(idx[t])))) : 0].push(idx[t], idx[t + 1], idx[t + 2]);
  return out;
}
const stoneMeshes = (g, light, mats, name, uv = null) => trisByPaint(g).flatMap((tris, k) => tris.length ? quantisedMeshes(g, tris, mats[k], { light, name: `${name} ${mats[k].name}`, uv }) : []);

async function glb(root, animations = []) {
  root.updateMatrixWorld(true);
  const buffer = await exporter.parseAsync(root, { binary: true, animations, onlyVisible: false });
  return buffer;
}
function stats(root) {
  let triangles = 0, vertices = 0; const materials = new Set();
  root.traverse(o => { if (o.isMesh) { triangles += o.geometry.index ? o.geometry.index.count / 3 : o.geometry.attributes.position.count / 3; vertices += o.geometry.attributes.position.count; materials.add(o.material.name); } });
  const box = new THREE.Box3().setFromObject(root);
  return { triangles, vertices, materials: [...materials], bounds: { min: box.min.toArray().map(v => +v.toFixed(2)), max: box.max.toArray().map(v => +v.toFixed(2)) } };
}

// ------------------------------------------------------------ glass atlases (canvas)
// Window shapes drawn with the kit's canvas glass and packed into one image;
// returns { texture, canvas, uvOf(tag, x, y) }.
function canvasGlassAtlas(tags, { pxPerMetre = 40, palette = 'medieval', seed = 0, grisaille = 0 } = {}) {
  const shapes = new Map();
  for (const tag of tags) {
    const key = tag.map(v => +v.toFixed(3)).join();
    if (shapes.has(key)) continue;
    const img = kit.renderStainedGlass(tag, { palette, seed, grisaille, pxPerMetre, maxSize: 1024 });
    shapes.set(key, { tag, img, w: img.width + 4, h: img.height + 4 });
  }
  const list = [...shapes.values()], { w, h } = potpack(list);
  const W = 2 ** Math.ceil(Math.log2(w)), H = 2 ** Math.ceil(Math.log2(h));
  const canvas = canvasOf(W, H), ctx = canvas.getContext('2d');
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  for (const s of list) {
    const c = canvasOf(s.img.width, s.img.height); c.getContext('2d').putImageData(new ImageData(s.img.data, s.img.width, s.img.height), 0, 0);
    ctx.drawImage(c, s.x + 2, s.y + 2);
  }
  const texture = new THREE.CanvasTexture(canvas); texture.flipY = false; texture.colorSpace = THREE.SRGBColorSpace; texture.userData.mimeType = 'image/jpeg';
  const uvOf = (tag, x, y) => {
    const s = shapes.get(tag.map(v => +v.toFixed(3)).join()), [x0, y0, x1, y1] = s.img.bounds;
    return [(s.x + 2 + (x - x0) / (x1 - x0) * s.img.width) / W, (s.y + 2 + (y1 - y) / (y1 - y0) * s.img.height) / H];
  };
  return { texture, canvas, uvOf };
}
// Glass geometry (with `tag` per vertex and local-metre uv) → meshes on an atlas.
function glassMeshes(geometry, atlas, name = 'Glass') {
  const tag = geometry.attributes.tag, uv = geometry.attributes.uv, mat = MAT.glass(atlas.texture);
  return quantisedMeshes(geometry, allTris(geometry), mat, { uv: 'unit', name, uvOf: v => atlas.uvOf([tag.getX(v), tag.getY(v), tag.getZ(v), tag.getW(v)], uv.getX(v), uv.getY(v)) });
}
const glassTags = g => { const t = g.attributes.tag, out = []; for (let i = 0; i < t.count; i++) out.push([t.getX(i), t.getY(i), t.getZ(i), t.getW(i)]); return out; };

// ------------------------------------------------------------ CPU-baked kit pieces
function aoLight(meshes, opts) {
  kit.bakeVertexAO(meshes, { rays: 24, radius: 2.5, floor: .25, ...opts });
  return meshes.map(m => m.geometry.attributes.color.array);
}
function marbleTexture() { const t = kit.marbleTexture(); t.flipY = false; t.userData.mimeType = 'image/jpeg'; t.repeat.multiplyScalar(UVS); return t; }
function ashlarTexture() { const t = kit.ashlarTexture(); t.flipY = false; t.userData.mimeType = 'image/jpeg'; t.repeat.multiplyScalar(UVS); return t; }

/**
 * A kit piece: stone (+ glass, floor, oak) geometries → baked, quantised,
 * centred on x = z = 0 if `centre`, its floor at y = 0 if `ground`.
 */
async function piece({ stone, glass = null, floor = null, oak = null }, { centre = true, ground = false, ao = {}, textured = true } = {}) {
  const meshes = [stone, floor, oak].filter(Boolean).map(g => new THREE.Mesh(g));
  const lights = aoLight(meshes, ao);
  const mats = PAINT_MATS();
  if (textured) { mats[0].map = ashlarTexture(); }
  const root = new THREE.Group();
  addAll(root, stoneMeshes(meshes[0].geometry, lights[0], mats, 'Stone', textured ? 'metres' : null));
  let k = 1;
  if (floor) { const m = MAT.stone(); m.name = 'Marble'; m.color.setRGB(1, 1, 1); m.roughness = .18; m.map = marbleTexture(); addAll(root, quantisedMeshes(meshes[k].geometry, allTris(meshes[k].geometry), m, { light: lights[k], uv: 'metres', name: 'Floor' })); k++; }
  if (oak) { addAll(root, quantisedMeshes(meshes[k].geometry, allTris(meshes[k].geometry), MAT.oak(), { light: lights[k], name: 'Oak' })); k++; }
  if (glass && glass.index.count) addAll(root, glassMeshes(glass, canvasGlassAtlas(glassTags(glass))));
  return place(root, { centre, ground });
}
function place(root, { centre = true, ground = true } = {}) {
  const box = new THREE.Box3().setFromObject(root), c = box.getCenter(new THREE.Vector3());
  const wrap = new THREE.Group();
  wrap.add(root);
  root.position.set(centre ? -c.x : 0, ground ? -box.min.y : 0, centre ? -c.z : 0);
  return wrap;
}

// Furnishings: one builder per material key, as createFurnishings has them.
const builders = () => Object.fromEntries(Object.keys(FURNISHING_MAT).map(k => [k, new MeshBuilder()]));
function crop(g, box) {
  const idx = g.index.array, pos = g.attributes.position, keep = [];
  const c = new THREE.Vector3(), a = new THREE.Vector3(), b2 = new THREE.Vector3();
  for (let t = 0; t < idx.length; t += 3) {
    c.fromBufferAttribute(pos, idx[t]).add(a.fromBufferAttribute(pos, idx[t + 1])).add(b2.fromBufferAttribute(pos, idx[t + 2])).multiplyScalar(1 / 3);
    if (box.containsPoint(c)) keep.push(idx[t], idx[t + 1], idx[t + 2]);
  }
  const out = g.clone(); out.setIndex(keep); out.userData = g.userData; return out;
}
async function furnishing(build, { box = null, ao = {}, ground = true } = {}) {
  const b = builders(), candles = [];
  build(b, candles);
  for (const c of candles) candle(b, ...c);
  const parts = Object.entries(b).filter(([, builder]) => builder.count).map(([key, builder]) => [key, box ? crop(builder.geometry(), box) : builder.geometry()]).filter(([, g]) => g.index.count);
  const meshes = parts.map(([key, g]) => Object.assign(new THREE.Mesh(g), { userData: { key } }));
  const lit = meshes.filter(m => m.userData.key !== 'flame');
  kit.bakeVertexAO(lit, { rays: 24, radius: 1.2, floor: .3, maxEdge: .6, ...ao });
  const root = new THREE.Group();
  for (const m of meshes) {
    const key = m.userData.key, kind = FURNISHING_MAT[key], light = m.geometry.attributes.color?.array ?? null;
    if (kind === 'paint') addAll(root, stoneMeshes(m.geometry, light, PAINT_MATS(), key));
    else addAll(root, quantisedMeshes(m.geometry, allTris(m.geometry), MAT[kind](), { light, name: key }));
  }
  return place(root, { centre: true, ground });
}

// ------------------------------------------------------------ the lab (WebGPU)
let lab = null;
async function startLab() {
  if (lab) return lab;
  const api = await startExperiment();
  await new Promise(resolve => { const check = () => api.bake.state === 'done' ? resolve() : setTimeout(check, 250); check(); });
  api.manual = true;
  const light = new Float32Array(await api.renderer.getArrayBufferAsync(api.bake.lightAttribute));
  lab = { api, light };
  return lab;
}
// Each baked mesh's vertex light in lux (sky + bounces; the sun is live in the lab).
function labLight(mesh, light) {
  const uv1 = mesh.geometry.attributes.uv1, n = uv1.count, E = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const r = uv1.getX(i) | 0; for (let k = 0; k < 3; k++) E[i * 3 + k] = light[r * 4 + k] / BAKE_SCALE; }
  return E;
}
const lum = (E, i) => E[i * 3] * .2126 + E[i * 3 + 1] * .7152 + E[i * 3 + 2] * .0722;
let reference = null;
function referenceLux(meshes, light) {
  if (reference) return reference;
  const values = [];
  for (const m of meshes) { const E = labLight(m, light); for (let i = 0; i < E.length / 3; i += 3) { const l = lum(E, i); if (l > 1) values.push(l); } }
  values.sort((a, b) => a - b);
  reference = { p98: values[Math.floor(values.length * .98)], p50: values[Math.floor(values.length * .5)], p05: values[Math.floor(values.length * .05)] };
  return reference;
}
// Light factor: E / E_ref, rolled off smoothly above 0.75 so the brightest
// spots (the floor under the west rose) reach 1 without a clipped edge; the
// unlit (exterior) faces a neutral grey.
const SHOULDER = .75;
const shoulder = x => x < SHOULDER ? x : SHOULDER + (1 - SHOULDER) * (1 - Math.exp(-(x - SHOULDER) / (1 - SHOULDER)));
function factor(E, ref, exterior = .45) {
  const f = new Float32Array(E.length);
  for (let i = 0; i < E.length / 3; i++) {
    const l = lum(E, i);
    if (l < .5) { f.fill(exterior, i * 3, i * 3 + 3); continue; }
    const k = shoulder(l / ref) / (l / ref);
    for (let c = 0; c < 3; c++) f[i * 3 + c] = E[i * 3 + c] / ref * k;
  }
  return f;
}

// WebGPU reads rows back padded to 256 bytes (all but the last): drop the padding.
function unpad(px, W, H, channels) {
  const want = W * channels, row = H > 1 ? (px.length - want) / (H - 1) : want;
  if (row === want) return px;
  const out = new px.constructor(want * H);
  for (let j = 0; j < H; j++) out.set(px.subarray(j * row, j * row + want), j * want);
  return out;
}

// The floor's marble and labyrinth, rendered top down from the lab's TSL material.
async function floorTexture(api, floorMesh, size = [1536, 3072]) {
  floorMesh.geometry.computeBoundingBox();
  const b = floorMesh.geometry.boundingBox, [W, H] = size;
  const material = new MeshBasicNodeMaterial();
  material.colorNode = api.materials.floor.colorNode;
  const scene = new GPUScene(), mesh = new THREE.Mesh(floorMesh.geometry, material);
  scene.add(mesh);
  const cx = (b.min.x + b.max.x) / 2, cz = (b.min.z + b.max.z) / 2, hx = (b.max.x - b.min.x) / 2, hz = (b.max.z - b.min.z) / 2;
  const cam = new THREE.OrthographicCamera(-hx, hx, hz, -hz, 1, 200);
  cam.position.set(cx, 100, cz); cam.up.set(0, 0, -1); cam.lookAt(cx, 0, cz); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  const rt = new RenderTarget(W, H, { type: HalfFloatType });
  const r = api.renderer, previous = r.getRenderTarget();
  r.setRenderTarget(rt); r.render(scene, cam); r.setRenderTarget(previous);
  const px = unpad(await r.readRenderTargetPixelsAsync(rt, 0, 0, W, H), W, H, 4);
  rt.dispose(); material.dispose();
  const canvas = canvasOf(W, H), ctx = canvas.getContext('2d'), img = ctx.createImageData(W, H);
  const half = THREE.DataUtils.fromHalfFloat;
  for (let i = 0; i < W * H; i++) for (let k = 0; k < 3; k++) img.data[i * 4 + k] = enc(half(px[i * 4 + k]));
  for (let i = 0; i < W * H; i++) img.data[i * 4 + 3] = 255;
  ctx.putImageData(img, 0, 0);
  // uv = (x − x0) / sx, (z − z0) / sz: row 0 is the camera's top, −z.
  return { canvas, uv: (x, z) => [(x - b.min.x) / (2 * hx), (z - b.min.z) / (2 * hz)], bounds: b };
}

// The lab's flat stained-glass atlas (createSunTint), read back.
async function labGlassAtlas(api, grisaille) {
  const tint = api.tint, r = api.renderer, before = grisailleGlass.value;
  grisailleGlass.value = grisaille; tint.renderGlass(r);
  const W = tint.atlas.width, H = tint.atlas.height;
  const px = unpad(await r.readRenderTargetPixelsAsync(tint.atlas, 0, 0, W, H), W, H, 4);
  grisailleGlass.value = before; tint.renderGlass(r);
  return { W, H, px };
}
function atlasCanvas({ W, H, px }, gain = 1.9, alpha = false) {
  const canvas = canvasOf(W, H), ctx = canvas.getContext('2d'), img = ctx.createImageData(W, H);
  for (let i = 0; i < W * H; i++) {
    for (let k = 0; k < 3; k++) img.data[i * 4 + k] = enc(px[i * 4 + k] / 255 * gain);
    img.data[i * 4 + 3] = alpha ? px[i * 4 + 3] : 255;
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}
function scaled(canvas, max) {
  const k = Math.min(1, max / Math.max(canvas.width, canvas.height));
  if (k === 1) return canvas;
  const c = canvasOf(Math.round(canvas.width * k), Math.round(canvas.height * k));
  const ctx = c.getContext('2d'); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(canvas, 0, 0, c.width, c.height);
  return c;
}
const SHAPE_NAMES = { '2.75,34,5.6,26': 'nave-clerestory', '1.05,35.2,3.2,26': 'apse-clerestory', '2.1,13.6,3.6,6.8': 'aisle', '0.7,24.4,1.3,21.6': 'west-lancet', '0.8,22,1.9,13.4': 'transept-lancet', '5.4,31.5,0,-1': 'west-rose', '5.7,31,0,-1': 'transept-rose' };
// The shapes written out as PNGs (the transept rose is the west rose's twin).
const PNG_SHAPES = new Set(['nave-clerestory', 'apse-clerestory', 'aisle', 'west-lancet', 'transept-lancet', 'west-rose']);
const shapeName = tag => SHAPE_NAMES[tag.map(v => +v.toFixed(3)).join()] ?? (tag[3] < 0 ? `rose-${tag[0]}` : `lancet-${(2 * tag[0]).toFixed(2)}x${(tag[1] + tag[2] - tag[3]).toFixed(1)}m`);

async function cathedralGLB({ furnishings = false } = {}) {
  const { api, light } = await startLab();
  const byName = n => api.scene.getObjectByName(n);
  const stoneMeshesLab = api.scene.children.filter(o => o.isMesh && /^Stone \d+$/.test(o.name));
  const ref = referenceLux([...stoneMeshesLab, byName('Floor')], light);
  const root = new THREE.Group();
  if (!furnishings) {
    const mats = PAINT_MATS();
    for (const m of stoneMeshesLab) addAll(root, stoneMeshes(m.geometry, factor(labLight(m, light), ref.p98), mats, m.name));
    // floor with the lab's marble + labyrinth texture
    const floor = byName('Floor'), ft = await floorTexture(api, floor);
    const tex = new THREE.CanvasTexture(ft.canvas); tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace; tex.userData.mimeType = 'image/jpeg'; tex.anisotropy = 8;
    const fm = new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex, roughness: .18 }); fm.name = 'Marble paving';
    const pos = floor.geometry.attributes.position;
    addAll(root, quantisedMeshes(floor.geometry, allTris(floor.geometry), fm, { light: factor(labLight(floor, light), ref.p98), uv: 'unit', uvOf: v => ft.uv(pos.getX(v), pos.getZ(v)), name: 'Floor' }));
    for (const n of ['Oak', 'Oak panels']) { const m = byName(n); addAll(root, quantisedMeshes(m.geometry, allTris(m.geometry), MAT.oak(), { light: factor(labLight(m, light), ref.p98), name: n })); }
    // glass on the lab's atlas
    const glass = byName('Glass'), atlas = await labGlassAtlas(api, .7), shapes = api.tint.shapes;
    const c = scaled(atlasCanvas(atlas), 2048);
    const tex2 = new THREE.CanvasTexture(c); tex2.flipY = false; tex2.colorSpace = THREE.SRGBColorSpace; tex2.userData.mimeType = 'image/jpeg';
    const g = glass.geometry, win = g.attributes.window, uv = g.attributes.uv, windows = g.userData.windows;
    addAll(root, quantisedMeshes(g, allTris(g), MAT.glass(tex2), { uv: 'unit', name: 'Glass', uvOf: v => { const a = shapes.get(windows[win.getX(v) | 0].tag.join()).atlas; return [a.x + uv.getX(v) * a.z, a.y + uv.getY(v) * a.w]; } }));
    floorTex = ft;
  } else {
    const f = api.furnishings;
    for (const [key, mesh] of Object.entries(f.meshes)) {
      const kind = FURNISHING_MAT[key], baked = f.baked.includes(mesh);
      const lightF = baked ? factor(labLight(mesh, light), ref.p98, .3) : null;
      if (kind === 'paint') addAll(root, stoneMeshes(mesh.geometry, lightF, PAINT_MATS(), mesh.name));
      else addAll(root, quantisedMeshes(mesh.geometry, allTris(mesh.geometry), MAT[kind](), { light: lightF, name: mesh.name }));
    }
  }
  return root;
}
let floorTex = null;

// The pendulum: anchor plate, wire, chuck and ball under a pivot, with a
// "Swing" clip of the exact solution (physics.js), one period, looping.
function pendulumAsset({ length = 12, radius = .4, amplitude = 2.5 } = {}) {
  const root = new THREE.Group(); root.name = 'Foucault pendulum';
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(.16, .16, .05, 32), MAT.brass()); plate.name = 'Anchor'; plate.position.y = .02;
  const pivot = new THREE.Group(); pivot.name = 'Pivot';
  const wireLength = length - radius;
  const wire = new THREE.Mesh(new THREE.CylinderGeometry(.004, .004, wireLength, 8, 1, true), MAT.steel()); wire.name = 'Wire'; wire.position.y = -wireLength / 2;
  const chrome = MAT.chrome();
  const chuck = new THREE.Mesh(new THREE.CylinderGeometry(.045 * radius, .045 * radius, .07 * radius, 24), chrome); chuck.name = 'Chuck'; chuck.position.y = -wireLength + .015 * radius;
  const ball = new THREE.Mesh(new THREE.SphereGeometry(radius, 64, 48), chrome); ball.name = 'Ball'; ball.position.y = -length;
  pivot.add(wire, chuck, ball); root.add(plate, pivot);
  const steps = 120, period = kit.pendulumState(0, { length, amplitude }).period, times = [], values = [];
  const q = new THREE.Quaternion(), axis = new THREE.Vector3(1, 0, 0);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps * period, s = kit.pendulumState(t, { length, amplitude, earth: 0, azimuth: Math.PI / 2 });
    // swinging along +z: rotation about x by θ
    q.setFromAxisAngle(axis, s.theta); times.push(t); values.push(q.x, q.y, q.z, q.w);
  }
  const clip = new THREE.AnimationClip('Swing', period, [new THREE.QuaternionKeyframeTrack('Pivot.quaternion', times, values)]);
  return { root, clip, period };
}

// ------------------------------------------------------------ the list
const T = (min, max) => new THREE.Box3(new THREE.Vector3(...min), new THREE.Vector3(...max));
const ASSETS = {
  // the lab's building, baked on the GPU
  cathedral: { kind: 'building', light: 'radiosity', about: 'Notre-Dame d\'Amiens as Pendulum Lab builds it: nave, transepts, choir, apse, ambulatory and chapels, the floor with its labyrinth and brass meridian, all the stained glass and the choir stalls. Interior model (the outside is plain wall backs). Floor y = 0, nave along +z (west at z ≈ −51), the crossing at z 0–14.6.', build: () => cathedralGLB() },
  'cathedral-furnishings': { kind: 'furnishings', light: 'radiosity', about: 'Every fitting of Pendulum Lab in place (same coordinates as cathedral.glb): rush chairs, choir benches, pulpit, two pier altars, choir gate, high altar and Gloire, organ, portal doors and sculpture, chandeliers, candles.', build: () => cathedralGLB({ furnishings: true }) },
  // complete small building, CPU-baked
  chapel: { kind: 'building', light: 'ao', about: 'A three-bay vaulted chapel with a five-sided apse and a rose front (gothic kit plan "chapel"): Sainte-Chapelle\'s scheme at 19.3 m. 14.6 m wide, 29 m long.', build: async () => { const p = kit.buildPlan({ plan: 'chapel', bays: 3 }); return piece({ stone: p.stone, glass: p.glass, floor: p.floor, oak: p.oak }, { centre: true, ao: { radius: 2.5 } }); } },
  'nave-bay': { kind: 'module', light: 'ao', about: 'A repeatable bay of an Amiens nave with aisles, 7.3 m along z: both three-storey elevations, the high vault, both aisle vaults, both aisle walls with windows, the piers at its west edge, the floor. Repeat every 7.3 m along z (origin at the bay\'s west edge centre, y = 0 the floor).', build: async () => { const p = kit.createNaveBay(); const w = await piece({ stone: p.stone, glass: p.glass, floor: p.floor }, { centre: false, ao: { radius: 3 } }); return w; } },
  'elevation-bay': { kind: 'module', light: 'ao', about: 'One bay of the three-storey main-vessel wall (arcade, foliage frieze, triforium, four-light clerestory) between two pier axes 7.3 m apart, along x; the vessel side faces −z.', build: () => { const e = kit.createElevation(); return piece({ stone: e.stone, glass: e.glass }, { centre: false }); } },
  'aisle-window-wall': { kind: 'module', light: 'ao', about: 'An aisle wall 7.3 m long along x, outside at +z: a two-light window with an oculus, string course, the blind trefoiled dado arcade and its stone bench.', build: () => { const e = kit.createWindowWall(); return piece({ stone: e.stone, glass: e.glass }, { centre: false }); } },
  'lancet-window-wall': { kind: 'module', light: 'ao', about: 'A chapel wall 7.3 m long with one tall plain lancet (3.8–16.8 m), outside at +z.', build: () => { const e = kit.createWindowWall({ height: 20.8, sill: 3.8, spring: 13, rise: 3.8, half: 2.6, lights: 1 }); return piece({ stone: e.stone, glass: e.glass }, { centre: false }); } },
  'rose-front': { kind: 'module', light: 'ao', about: 'Amiens\'s west front from inside, 14.6 m wide and 43.8 m high: the rose (5.4 m radius) over five lancets, the portal with its rolls and tympanum, outside at +z.', build: () => { const e = kit.createRoseFront(); return piece({ stone: e.stone, glass: e.glass }, { centre: false }); } },
  'rose-window': { kind: 'piece', light: 'ao', about: 'The rose tracery (rings, sixteen spokes, rosettes) and its glass, 11 m across, centred at y = 31.5 m in the x–y plane.', build: () => { const e = kit.createTracery({ kind: 'rose' }); return piece({ stone: e.stone, glass: e.glass }, { centre: false, textured: false }); } },
  'tracery-four-light': { kind: 'piece', light: 'ao', about: 'Amiens\'s clerestory tracery and glass (four lights in two pairs under oculi, a large oculus), 5.5 m wide, sill 26 m, in the x–y plane.', build: () => { const e = kit.createTracery({ kind: 'four-light', half: 2.75, sill: 26, spring: 34, rise: 5.6 }); return piece({ stone: e.stone, glass: e.glass }, { centre: false, textured: false }); } },
  'vault-quadripartite': { kind: 'piece', light: 'ao', about: 'A nave vault bay 14.6 × 7.3 m (webs, diagonal, transverse and wall ribs, gilt boss), springing at 30 m, crown 42.3 m.', build: () => piece({ stone: kit.createVault() }, { centre: true }) },
  'vault-star': { kind: 'piece', light: 'ao', about: 'The crossing\'s star vault 14.6 × 14.6 m: quadripartite with tiercerons, liernes and small gilt bosses, springing at 30 m.', build: () => piece({ stone: kit.createVault({ length: 14.6, kind: 'star' }) }, { centre: true }) },
  'vault-aisle': { kind: 'piece', light: 'ao', about: 'An aisle vault 7.3 × 7.3 m springing at 14 m, crown 19.7 m.', build: () => piece({ stone: kit.createVault({ width: 7.3, length: 7.3, spring: 14, rise: 5.7 }) }, { centre: true }) },
  'pier-cantonne': { kind: 'piece', light: 'ao', about: 'Amiens\'s pilier cantonné: a 1.38 m drum with four colonnettes, the one towards the vessel (−x) rising to the vault springing at 30 m; attic bases on an octagonal plinth, crocket capitals at 14 m.', build: () => piece({ stone: kit.createPier({ kind: 'cantonne' }) }, { centre: true }) },
  'pier-aisle': { kind: 'piece', light: 'ao', about: 'The lighter pier between double aisles, to 14 m.', build: () => piece({ stone: kit.createPier({ kind: 'aisle' }) }, { centre: true }) },
  'pier-crossing': { kind: 'piece', light: 'ao', about: 'A crossing pier: eight shafts round a 2 m drum, the major four rising to 30 m.', build: () => piece({ stone: kit.createPier({ kind: 'crossing' }) }, { centre: true }) },
  respond: { kind: 'piece', light: 'ao', about: 'A respond against a wall (the wall plane z = 0, facing +z): half drum and three shafts to 14 m.', build: () => piece({ stone: kit.createPier({ kind: 'respond' }) }, { centre: false }) },
  archway: { kind: 'piece', light: 'ao', about: 'A pointed archway in a wall 0.8 m thick: 4 m span, springing at 3 m, rolls and a hood on both faces.', build: () => piece({ stone: kit.createArch() }, { centre: true }) },
  // fittings, CPU-baked
  chair: { kind: 'furnishing', light: 'ao', about: 'A rush-seated chair (chaise paillée), seat at 45 cm, back 92 cm.', build: () => furnishing(b => chair(b, 0, 0)) },
  'choir-bench': { kind: 'furnishing', light: 'ao', about: 'A plain oak bench with a back, 3.8 m long.', build: () => furnishing(b => choirBenches(b), { box: T([1, -1, 2 * M + 2.2], [5.2, 2, 2 * M + 3]) }) },
  pulpit: { kind: 'furnishing', light: 'ao', about: 'The gilded Baroque pulpit (Dupuis, 1773): three Virtues bear the tub, oak back panel with a gilt glory, sounding board with an angel, a stair.', build: () => furnishing(b => pulpit(b, { x: 0, z: 0 }), { box: T([-6, -1, -6], [1.5, 14, 4]) }) },
  'pier-altar': { kind: 'furnishing', light: 'ao', about: 'A Baroque pier altar: steps, table, retable with twisted columns, a statue in a niche, gilt crest, candlesticks and an iron stand of votive candles.', build: () => furnishing((b, c) => pierAltar(b, 1, c)) },
  'high-altar': { kind: 'furnishing', light: 'ao', about: 'The high altar on three steps with six candlesticks, and behind it the Gloire (1768): gilded clouds with cherubs rising to a sunburst, two kneeling angels.', build: () => furnishing((b, c) => sanctuary(b, c)) },
  organ: { kind: 'furnishing', light: 'ao', about: 'The great organ: a Flamboyant oak case with gilt tracery, three towers and two flats of tin pipes, on a stone gallery with a pierced balustrade (14 m wide, the gallery at 11.2 m).', build: () => furnishing(b => organ(b), { ground: false }) },
  chandelier: { kind: 'furnishing', light: 'ao', about: 'A crystal chandelier: two tiers of arms with candle bulbs and cut-glass drops (hang it from your own cord: the lab\'s runs to the vault).', build: () => furnishing(b => chandelier(b, 0, 7.2, 0), { box: T([-2, 0, -2], [2, 9.5, 2]) }) },
  candlestick: { kind: 'furnishing', light: 'ao', about: 'A brass altar candlestick 62 cm high with its candle and flame.', build: () => furnishing((b, c) => candlestick(b, 0, 0, 0, .62, c)) },
  'choir-gate': { kind: 'furnishing', light: 'ao', about: 'The wrought-iron choir gate, 11.8 m wide and 4.6 m high, with a gilt crest.', build: () => furnishing(b => choirGate(b)) },
  'portal-doors': { kind: 'furnishing', light: 'ao', about: 'One portal\'s oak doors (two pairs either side of the trumeau) with scrolled wrought-iron straps, studs and lion-mask rings.', build: () => furnishing(b => portalDoors(b), { box: T([-4, -1, derived.z0 - 3], [4, 9, derived.z0 + 3]) }) },
  'portal-sculpture': { kind: 'furnishing', light: 'ao', about: 'The west portal\'s sculpture: jamb figures under canopies, the trumeau figure, archivolt figures, Christ in majesty and the apostles in the tympanum.', build: () => furnishing(b => portalSculpture(b), { box: T([-8, -1, derived.z0 - 3], [8, 16, derived.z0 + 3]) }) },
  pendulum: { kind: 'pendulum', light: 'none', about: 'A Foucault pendulum: brass anchor plate at the origin, a 12 m steel wire, chrome chuck and a 0.4 m chrome ball, under a "Pivot" node with a looping "Swing" clip of the exact large-swing solution (2.5 m half swing). Scale "Pivot" to change the length (the period goes with √length).', build: null }
};

async function build(id) {
  const t0 = performance.now(), a = ASSETS[id];
  if (!a) throw new Error(`unknown asset ${id}`);
  let root, animations = [], extra = {};
  if (id === 'pendulum') { const p = pendulumAsset(); root = p.root; animations = [p.clip]; extra = { period: +p.period.toFixed(4), length: 12, radius: .4, amplitude: 2.5, clips: ['Swing'] }; }
  else root = await a.build();
  root.name = id;
  const buffer = await glb(root, animations);
  const info = { kind: a.kind, light: a.light, about: a.about, bytes: buffer.byteLength, ...stats(root), seconds: +((performance.now() - t0) / 1000).toFixed(1), ...extra };
  if (a.light === 'radiosity') info.referenceLux = Math.round(reference.p98);
  const files = [{ path: `${id}.glb`, base64: toBase64(buffer) }];
  return { files, info };
}

// Textures: the lab's glass shapes (both palettes), the lab's floor, the
// kit's canvas textures.
async function textures() {
  const { api } = await startLab();
  const files = [], info = {};
  for (const [palette, grisaille] of [['lab', .7], ['medieval', 0]]) {
    const atlas = await labGlassAtlas(api, grisaille), full = atlasCanvas(atlas, 1.9, true);
    for (const [key, shape] of api.tint.shapes) {
      // the seven shapes with names (the chapels' and triforium's are variants)
      if (!PNG_SHAPES.has(SHAPE_NAMES[shape.tag.map(v => +v.toFixed(3)).join()])) continue;
      const pad = 32, c = canvasOf(shape.w - 2 * pad, shape.h - 2 * pad);
      c.getContext('2d').drawImage(full, shape.x + pad, shape.y + pad, c.width, c.height, 0, 0, c.width, c.height);
      const out = scaled(c, 512), name = `textures/glass-${palette}-${shapeName(shape.tag)}.png`;
      files.push(await canvasFile(out, name));
      info[name] = { kind: 'stained-glass', palette, tag: shape.tag, metres: [+(c.width / 100).toFixed(2), +(c.height / 100).toFixed(2)], pixels: [out.width, out.height] };
    }
  }
  if (!floorTex) { const floor = api.scene.getObjectByName('Floor'); floorTex = await floorTexture(api, floor); }
  files.push(await canvasFile(scaled(floorTex.canvas, 4096), 'textures/floor-amiens.jpg', 'image/jpeg', .88));
  info['textures/floor-amiens.jpg'] = { kind: 'floor', about: 'The lab\'s marble paving, labyrinth and brass meridian, top down: u = (x − minX)/sizeX, v = (z − minZ)/sizeZ (v down the image) over the floor bounds', bounds: { min: floorTex.bounds.min.toArray(), max: floorTex.bounds.max.toArray() } };
  for (const [name, make] of [['ashlar', () => kit.ashlarTexture()], ['marble', () => kit.marbleTexture()], ['ultramarine-stars', () => kit.createUltramarineMaterial().map]]) {
    const t = make(); files.push(await canvasFile(t.image, `textures/${name}.jpg`, 'image/jpeg', .9));
    info[`textures/${name}.jpg`] = { kind: 'tile', about: name === 'ashlar' ? '2.1 m square of running-bond ashlar (five 42 cm courses), tileable, around 1: multiply the stone albedo' : name === 'marble' ? '1.018 m tile of 72 cm diagonal Carrara/Nero slabs, tileable' : 'ultramarine with gilt stars, tileable' };
  }
  return { files, info };
}

window.gothicExport = {
  list: () => Object.keys(ASSETS),
  build,
  textures,
  lab: () => startLab().then(() => true),
  ready: Promise.resolve(true)
};
