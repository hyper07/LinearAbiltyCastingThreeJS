// Bakes Pocket Weather's 3D objects into standalone GLB files (dev tool; run
// `npm run nature:export` with the dev server up). Three paths:
//   cards   — leaf and bough cards: the shared leaf/needle canvas texture as an
//             alpha-masked map, each card's season colour and soft-crown normal
//             computed into vertex colours and normals, as the game shades them;
//   bake    — everything with a procedural surface: a fresh xatlas UV layout,
//             then the object's own in-game shader rendered into that layout as
//             an albedo texture (cut-outs keep their alpha), edges dilated;
//   animals — the polyfork rigs smoothed (furnish), coat shading baked into the
//             vertex colours, sheen kept, every clip exported.
// window.natureExport.list() → ids; build(id) → { base64, info }.

import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { mergeVertices, mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { UVUnwrapper } from 'xatlas-three';
import { createNatureShared, createTree, createRock, createCabinAsset, createAnimal, ANIMAL_KINDS } from '../../src/shared/nature/index.js';
import { createVegetation } from '../../src/shared/weatherglass/vegetation.js';
import { createLife } from '../../src/shared/weatherglass/life.js';

const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true });
renderer.setSize(64, 64);
document.body.appendChild(renderer.domElement);
const unwrapper = new UVUnwrapper({ BufferAttribute: THREE.BufferAttribute });
// the worker runs from a blob: it needs absolute URLs
const abs = (p) => new URL(p, location.href).href;
const ready = unwrapper.loadLibrary(() => {}, abs('/node_modules/xatlasjs/dist/xatlas.wasm'), abs('/node_modules/xatlasjs/dist/xatlas.js'));
const bakeCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
bakeCam.position.set(0, 50, 0.01); bakeCam.lookAt(0, 0, 0);

// ---------------------------------------------------------------- helpers
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
function autumnCol(r, j) {   // vegetation.js AUTUMN_GLSL, on the CPU
  r = Math.min(1, Math.max(0, r + (j - 0.5) * 0.18));
  let c = mix3([0.93, 0.7, 0.12], [0.92, 0.43, 0.07], ss(0.12, 0.42, r));
  c = mix3(c, [0.8, 0.13, 0.05], ss(0.45, 0.72, r));
  c = mix3(c, [0.52, 0.06, 0.09], ss(0.82, 1, r));
  c = mix3(c, [0.55, 0.55, 0.12], ss(0.86, 1, j) * 0.5);
  c = mix3(c, [0.38, 0.22, 0.1], ss(0.1, 0, j) * 0.7);
  return c.map((v) => v * (0.85 + j * 0.3));
}

/** All instances (or the picked ones) of a mesh as one plain geometry in the object's
 * space: instance attributes become vertex attributes, instance colour multiplies into
 * the vertex colours. opts.local strips each picked instance's translation. */
function flatten(mesh, { pick = null, local = false, offsets = null, extra = null } = {}) {
  const src = mesh.geometry;
  const n = mesh.isInstancedMesh ? mesh.count : 1;
  const ids = pick ?? [...Array(n).keys()];
  const vc = src.attributes.position.count;
  const parts = [];
  const M = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  const col = new THREE.Color();
  ids.forEach((i, k) => {
    const g = new THREE.BufferGeometry();
    for (const [name, attr] of Object.entries(src.attributes)) {
      if (attr.isInstancedBufferAttribute) {
        const isz = attr.itemSize, arr = new Float32Array(vc * isz);
        for (let v = 0; v < vc; v++) for (let c = 0; c < isz; c++) arr[v * isz + c] = attr.array[i * isz + c];
        g.setAttribute(name, new THREE.BufferAttribute(arr, isz));
      } else g.setAttribute(name, attr.clone());
    }
    if (src.index) g.setIndex(src.index.clone());
    if (mesh.isInstancedMesh && mesh.instanceColor) {
      mesh.getColorAt(i, col);
      if (!g.attributes.color) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(vc * 3).fill(1), 3));
      const ca = g.attributes.color;
      for (let v = 0; v < vc; v++) ca.setXYZ(v, ca.getX(v) * col.r, ca.getY(v) * col.g, ca.getZ(v) * col.b);
    }
    if (mesh.isInstancedMesh) mesh.getMatrixAt(i, M); else M.copy(mesh.matrix);
    if (local) { M.decompose(p, q, s); M.compose(offsets ? offsets[k] : p.set(0, 0, 0), q, s); }
    if (extra) M.premultiply(extra);
    g.applyMatrix4(M);
    parts.push(g.index ? g : g);
  });
  const allIndexed = parts.every((g) => g.index), noneIndexed = parts.every((g) => !g.index);
  const list = allIndexed || noneIndexed ? parts : parts.map((g) => (g.index ? g.toNonIndexed() : g));
  return list.length === 1 ? list[0] : mergeGeometries(list);
}

function patchBake(mat) {
  const save = { obc: mat.onBeforeCompile, key: mat.customProgramCacheKey, side: mat.side, blending: mat.blending, depthTest: mat.depthTest, depthWrite: mat.depthWrite, vertexColors: mat.vertexColors };
  mat.onBeforeCompile = (sh, r) => {
    save.obc?.call(mat, sh, r);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aBakeUV;');
    const v = sh.vertexShader.lastIndexOf('}');
    sh.vertexShader = sh.vertexShader.slice(0, v) + '  gl_Position = vec4(aBakeUV * 2.0 - 1.0, 0.0, 1.0);\n}';
    const f = sh.fragmentShader.lastIndexOf('}');
    sh.fragmentShader = sh.fragmentShader.slice(0, f) + `
      {
        vec3 lc = clamp(diffuseColor.rgb, 0.0, 1.0);
        vec3 sc = mix(lc * 12.92, 1.055 * pow(lc, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, lc));
        gl_FragColor = vec4(sc, clamp(diffuseColor.a, 0.0, 1.0));
      }
    }`;
  };
  // unique per material: three keys programs partly by onBeforeCompile's source, which
  // is the same text for every patched material — without this, bakes reuse each other's shader
  mat.customProgramCacheKey = () => `${save.key ? save.key.call(mat) : ''}|bake|${mat.uuid}`;
  mat.side = THREE.DoubleSide; mat.blending = THREE.NoBlending; mat.depthTest = false; mat.depthWrite = false;
  mat.needsUpdate = true;
  return () => { Object.assign(mat, { onBeforeCompile: save.obc, customProgramCacheKey: save.key, side: save.side, blending: save.blending, depthTest: save.depthTest, depthWrite: save.depthWrite, vertexColors: save.vertexColors }); mat.needsUpdate = true; };
}

const coverMat = new THREE.ShaderMaterial({
  side: THREE.DoubleSide, depthTest: false, depthWrite: false,
  vertexShader: 'attribute vec2 aBakeUV; void main() { gl_Position = vec4(aBakeUV * 2.0 - 1.0, 0.0, 1.0); }',
  fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }',
});

function renderUV(object, size) {
  const rt = new THREE.WebGLRenderTarget(size, size, { type: THREE.UnsignedByteType, colorSpace: THREE.NoColorSpace });
  const sc = new THREE.Scene(); sc.add(object);
  renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear();
  renderer.render(sc, bakeCam);
  const px = new Uint8Array(size * size * 4);
  renderer.readRenderTargetPixels(rt, 0, 0, size, size, px);
  renderer.setRenderTarget(null); rt.dispose(); sc.remove(object);
  return px;
}

// ---- ambient occlusion: how much sky each texel sees, from depth maps of the
// object taken from many directions over the sky (the ground blocks the rest)
const AO_DIRS = (() => {
  const out = [], n = 48, g = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) { const y = 0.06 + 0.94 * (i + 0.5) / n, r = Math.sqrt(1 - y * y), a = g * i; out.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r)); }
  return out;
})();
const aoMat = new THREE.ShaderMaterial({
  side: THREE.DoubleSide, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, transparent: true,
  uniforms: { uVP: { value: new THREE.Matrix4() }, uDepth: { value: null }, uDir: { value: new THREE.Vector3() }, uBias: { value: 0.003 } },
  vertexShader: `attribute vec2 aBakeUV; uniform mat4 uVP; varying vec4 vL; varying vec3 vN;
    void main() { vL = uVP * vec4(position, 1.0); vN = normal; gl_Position = vec4(aBakeUV * 2.0 - 1.0, 0.0, 1.0); }`,
  fragmentShader: `uniform sampler2D uDepth; uniform vec3 uDir; uniform float uBias; varying vec4 vL; varying vec3 vN;
    void main() {
      vec3 p = vL.xyz / vL.w * 0.5 + 0.5;
      float w = max(dot(normalize(vN), uDir), 0.0);
      // soft compare over a few taps so the occlusion has no stair-steps
      float vis = 0.0;
      for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) vis += step(p.z - uBias, texture2D(uDepth, p.xy + vec2(i, j) / 512.0).r);
      gl_FragColor = vec4(vis / 9.0 * w, w, 0.0, 1.0);
    }`,
});
function bakeAO(geo, occluders, size) {
  const box = new THREE.Box3().setFromObject(occluders), ctr = box.getCenter(new THREE.Vector3()), rad = box.getSize(new THREE.Vector3()).length() * 0.5 + 0.01;
  const drt = new THREE.WebGLRenderTarget(512, 512, { depthTexture: new THREE.DepthTexture(512, 512, THREE.FloatType) });
  const acc = new THREE.WebGLRenderTarget(size, size, { type: THREE.FloatType });
  const cam = new THREE.OrthographicCamera(-rad, rad, rad, -rad, 0.01, rad * 4);
  const occ = new THREE.Scene(); occ.add(occluders);
  const bakeSc = new THREE.Scene(); const bm = new THREE.Mesh(geo, aoMat); bm.frustumCulled = false; bakeSc.add(bm);
  renderer.setRenderTarget(acc); renderer.setClearColor(0x000000, 0); renderer.clear();
  for (const d of AO_DIRS) {
    cam.position.copy(ctr).addScaledVector(d, rad * 2); cam.lookAt(ctr); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
    renderer.setRenderTarget(drt); renderer.clear(); renderer.render(occ, cam);
    aoMat.uniforms.uVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    aoMat.uniforms.uDepth.value = drt.depthTexture; aoMat.uniforms.uDir.value.copy(d); aoMat.uniforms.uBias.value = 0.006;
    renderer.setRenderTarget(acc); renderer.autoClear = false; renderer.render(bakeSc, bakeCam); renderer.autoClear = true;
  }
  const px = new Float32Array(size * size * 4);
  renderer.readRenderTargetPixels(acc, 0, 0, size, size, px);
  renderer.setRenderTarget(null); drt.dispose(); acc.dispose(); occ.remove(occluders);
  const ao = new Float32Array(size * size);
  // faces that see no sky look at the ground: they get the ground's bounce, about half
  for (let i = 0; i < size * size; i++) ao[i] = px[i * 4 + 1] > 1e-4 ? px[i * 4] / px[i * 4 + 1] : 0.55;
  return ao;
}

// grow each chart's colour out into the empty texels round it, so mips and
// filtering never pull in black; alpha comes from the coverage, cut-outs stay cut
function compose(A, B, size, wantAlpha, gain = 1, ao = null, aoStrength = 0.85) {
  const N = size * size, rgb = new Float32Array(N * 3), have = new Uint8Array(N), alpha = new Uint8Array(N), haveA = new Uint8Array(N);
  let cut = false;
  for (let i = 0; i < N; i++) {
    if (A[i * 4 + 3] > 2) {
      have[i] = 1;
      const occl = ao ? 1 - aoStrength * (1 - Math.min(1, Math.max(0, ao[i]))) : 1;
      for (let k = 0; k < 3; k++) rgb[i * 3 + k] = gain === 1 && occl === 1 ? A[i * 4 + k] : 255 * Math.min(1, ((A[i * 4 + k] / 255) ** 2.2 * gain * occl) ** (1 / 2.2));
    }
    if (B[i * 4 + 3] > 0) { haveA[i] = 1; alpha[i] = A[i * 4 + 3]; if (wantAlpha && A[i * 4 + 3] < 250) cut = true; }
  }
  for (let it = 0; it < 24; it++) {
    const nh = have.slice(), na = haveA.slice(); let grew = false;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const i = y * size + x;
      if (have[i] && haveA[i]) continue;
      let r = 0, g = 0, b = 0, k = 0, a = 0, ka = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= size || yy >= size) continue;
        const j = yy * size + xx;
        if (have[j]) { r += rgb[j * 3]; g += rgb[j * 3 + 1]; b += rgb[j * 3 + 2]; k++; }
        if (haveA[j]) { a += alpha[j]; ka++; }
      }
      if (!have[i] && k) { rgb[i * 3] = r / k; rgb[i * 3 + 1] = g / k; rgb[i * 3 + 2] = b / k; nh[i] = 1; grew = true; }
      if (!haveA[i] && ka) { alpha[i] = a / ka; na[i] = 1; grew = true; }
    }
    have.set(nh); haveA.set(na);
    if (!grew) break;
  }
  const c = document.createElement('canvas'); c.width = c.height = size;
  const ctx = c.getContext('2d'), img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x, o = ((size - 1 - y) * size + x) * 4;   // GL rows run bottom-up; canvas rows top-down
    img.data[o] = rgb[i * 3]; img.data[o + 1] = rgb[i * 3 + 1]; img.data[o + 2] = rgb[i * 3 + 2];
    img.data[o + 3] = cut ? (haveA[i] ? alpha[i] : 0) : 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.mimeType = cut ? 'image/png' : 'image/jpeg';
  tex.anisotropy = 8;
  return { tex, cut };
}

/** Bake one mesh's procedural surface into a texture; returns a plain glTF-ready Mesh. */
async function bake(mesh, { size = 1024, roughness = 0.9, flat = null, name = mesh.name, alpha = null, gain = 1, occluders = null, aoStrength = 0.85 } = {}) {
  await ready;
  let geo = flat || flatten(mesh);
  for (const k of Object.keys(geo.attributes)) if (geo.attributes[k].isInterleavedBufferAttribute) geo.setAttribute(k, geo.attributes[k].clone());
  if (!geo.attributes.normal) geo.computeVertexNormals();
  // a NaN or zero normal turns the shader's colour to NaN, which bakes black
  { const nn = geo.attributes.normal; for (let i = 0; i < nn.count; i++) if (!(Math.hypot(nn.getX(i), nn.getY(i), nn.getZ(i)) > 0.5)) nn.setXYZ(i, 0, 1, 0); }
  geo = mergeVertices(geo, 1e-5);
  unwrapper.packOptions = { ...unwrapper.packOptions, resolution: size, padding: Math.max(2, size / 256), bilinear: true, rotateCharts: true, blockAlign: false, bruteForce: false };
  await unwrapper.packAtlas([geo], 'uv2', 'uv');
  geo.setAttribute('aBakeUV', geo.getAttribute('uv2'));
  const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
  const hadColor = !!geo.attributes.color;
  const restore = patchBake(mat);
  if (hadColor && !mat.vertexColors && mesh.isInstancedMesh && mesh.instanceColor) { mat.vertexColors = true; }
  const bm = new THREE.InstancedMesh(geo, mat, 1); bm.setMatrixAt(0, new THREE.Matrix4()); bm.frustumCulled = false;
  const A = renderUV(bm, size);
  restore();
  const cm = new THREE.Mesh(geo, coverMat); cm.frustumCulled = false;
  const B = renderUV(cm, size);
  // only surfaces that really cut holes keep alpha (alpha-tested, see-through, or told so)
  const wantAlpha = alpha ?? (mat.alphaTest > 0 || mat.transparent);
  const ao = bakeAO(geo, occluders || new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), size);
  const { tex, cut } = compose(A, B, size, wantAlpha, gain, ao, aoStrength);
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', geo.attributes.position);
  out.setAttribute('normal', geo.attributes.normal);
  out.setAttribute('uv', geo.attributes.uv2);
  out.setIndex(geo.index);
  // see-through surfaces (insect wings) blend; cut-outs (leaves, fronds) are alpha-tested
  const blend = cut && mat.transparent;
  const m = new THREE.Mesh(out, new THREE.MeshStandardMaterial({ name, map: tex, roughness, metalness: 0, side: cut || mat.side === THREE.DoubleSide ? THREE.DoubleSide : THREE.FrontSide, alphaTest: cut && !blend ? 0.5 : 0, transparent: blend, depthWrite: !blend }));
  m.name = name;
  m.castShadow = m.receiveShadow = true;
  return m;
}

/** Leaf or needle cards: shared texture, colour per card in the vertex colours. */
function cards(mesh, U, { kind = 'leaf', tint = [1, 1, 1], blossom = false, name = 'leaves' } = {}) {
  const src = mesh.geometry, P = src.attributes.position, Nn = src.attributes.normal, UVs = src.attributes.uv, idx = src.index;
  const C = src.attributes.aCenter, T = src.attributes.aTree;
  const pos = [], nor = [], uv = [], col = [], ind = [];
  const M = new THREE.Matrix4(), v = new THREE.Vector3(), c = new THREE.Color(), ctr = new THREE.Vector3(), o = new THREE.Vector3();
  const leaf = U.leafCol.value, pine = U.pineCol.value, aut = U.autumn.value, keepAmt = blossom ? Math.max(U.leafAmount.value, U.blossom.value) : U.leafAmount.value;
  for (let i = 0; i < mesh.count; i++) {
    const rand = C.getW(i);
    if (kind === 'leaf' && rand > keepAmt) continue;
    mesh.getMatrixAt(i, M);
    if (mesh.instanceColor) mesh.getColorAt(i, c); else c.setRGB(1, 1, 1);
    ctr.set(C.getX(i), C.getY(i), C.getZ(i));
    let rgb;
    if (kind === 'leaf') {
      const up = Math.min(1, Math.max(0, (new THREE.Vector3().setFromMatrixPosition(M).y - ctr.y) * 0.9));
      rgb = [leaf.r * (0.8 + rand * 0.4) * tint[0], leaf.g * (0.8 + rand * 0.4) * tint[1], leaf.b * (0.8 + rand * 0.4) * tint[2]];
      if (aut > 0) rgb = mix3(rgb, autumnCol(T ? T.getX(i) : 0.3, rand), aut * ss(0, 0.35, aut * 1.3 - rand * 0.3 + up * 0.2));
      if (blossom) rgb = mix3(rgb, mix3([0.98, 0.72, 0.82], [1, 0.9, 0.94], rand), U.blossom.value);
      // (×1.3 over the game: a GLB is lit by plain lights, without the game's sun and exposure)
      rgb = rgb.map((x, k) => x * 1.1 * 1.3 * [c.r, c.g, c.b][k]);
    } else {
      const n = 0.75 + rand * 0.5;
      rgb = [pine.r * n * c.r * 1.25, pine.g * n * c.g * 1.25, pine.b * n * c.b * 1.25];
    }
    const base = pos.length / 3;
    for (let k = 0; k < P.count; k++) {
      v.fromBufferAttribute(P, k).applyMatrix4(M);
      pos.push(v.x, v.y, v.z);
      // light the cards as the game does: a crown as a soft ball, a fir as a cone
      o.copy(v).sub(ctr); if (kind !== 'leaf') o.y = o.y * 0.25 + 0.9;
      o.normalize(); nor.push(o.x, o.y, o.z);
      uv.push(UVs.getX(k), UVs.getY(k));
      col.push(...rgb);
    }
    for (let k = 0; k < idx.count; k++) ind.push(base + idx.getX(k));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(ind);
  const map = mesh.material.map;
  map.userData.mimeType = 'image/png';
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ name, map, alphaTest: 0.45, side: THREE.DoubleSide, vertexColors: true, roughness: 0.85, metalness: 0 }));
  m.name = name;
  m.castShadow = m.receiveShadow = true;
  return m;
}

// ---------------------------------------------------------------- the assets
const TINT = { birch: [1.05, 1.08, 0.82], willow: [1.12, 1.15, 0.7], maple: [0.95, 1.05, 0.85] };
const SEASON = { spring: 0.12, summer: 1.0, autumn: 1.95 };

async function treeAsset(kind, season = 'summer', size = 3.2) {
  const shared = createNatureShared({ season: SEASON[season] });
  const U = shared.uniforms;
  const tree = createTree(kind, { size, seed: 11, shared });
  tree.updateMatrixWorld(true);
  const out = new THREE.Group(); out.name = `${kind}-${season}`;
  const meshes = []; tree.traverse((m) => { if (m.isMesh && m.count !== 0) meshes.push(m); });
  for (const m of meshes) {
    const g = m.geometry, isCard = g.attributes.position.count <= 12 && m.material.map && g.attributes.aCenter;
    if (isCard) out.add(cards(m, U, { kind: g.attributes.aTree ? 'leaf' : 'needles', tint: TINT[kind] || [1, 1, 1], blossom: kind === 'cherry', name: g.attributes.aTree ? 'leaves' : 'needles' }));
    else {
      const isCore = !!g.attributes.aTree, isBark = !!(m.material.vertexColors && g.attributes.aLeaf);
      out.add(await bake(m, { size: isCore ? 1024 : 2048, roughness: isCore ? 0.85 : 0.95, name: isCore ? 'crown' : isBark ? 'bark' : 'core', alpha: isCore, gain: isCore ? 1.7 : isBark ? 1.15 : 0.75, occluders: tree, aoStrength: isCore ? 0.6 : 0.85 }));
    }
  }
  return { object: out, info: { kind: 'tree', tree: kind, season, size, heightM: +new THREE.Box3().setFromObject(out).getSize(new THREE.Vector3()).y.toFixed(2) } };
}

async function rockAsset(shape, seed) {
  const shared = createNatureShared();
  const r = createRock(shape, { size: 1, seed, shared });
  const m = await bake(r, { size: 1024, roughness: 0.9, name: 'stone' });
  const g = new THREE.Group(); g.add(m);
  return { object: g, info: { kind: 'rock', shape, sizeM: 1 } };
}

async function cabinAssets(which) {
  const shared = createNatureShared();
  const c = createCabinAsset({ shared, dock: { x: 0, z: 0, waterY: 0, rot: 0 } });
  c.group.updateMatrixWorld(true);
  const g = new THREE.Group();
  if (which === 'cabin') {
    c.cabin.position.set(0, 0, 0); c.cabin.rotation.set(0, 0, 0); c.cabin.updateMatrix();
    g.add(await bake(c.cabin, { size: 4096, roughness: 0.85, name: 'cabin' }));
    return { object: g, info: { kind: 'building', notes: 'log cabin with porch, chimney, yard, woodpile, rain barrel, stump and axe, split-rail fence' } };
  }
  const m = which === 'jetty' ? c.jetty : c.boat;
  m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); m.updateMatrix();
  g.add(await bake(m, { size: 2048, roughness: which === 'jetty' ? 0.9 : 0.6, name: which }));
  return { object: g, info: { kind: 'prop', notes: which === 'jetty' ? 'wooden jetty on piles; deck at y = 0' : 'rowboat with thwarts, floorboards and an oar; waterline near y = -0.2' } };
}

async function animalAsset(kind) {
  const a = await createAnimal(kind);
  const obj = a.object;
  obj.traverse((m) => {
    if (!m.isMesh) return;
    m.geometry = m.geometry.clone();
    const g = m.geometry, p = g.attributes.position, n = g.attributes.normal, c = g.attributes.color;
    g.computeBoundingBox();
    const y0 = g.boundingBox.min.y, h = Math.max(1e-4, g.boundingBox.max.y - y0);
    // the coat shader's shading, kept in the colours: darker legs and belly
    if (c) for (let i = 0; i < p.count; i++) {
      const t = (p.getY(i) - y0) / h, k = (0.62 + 0.38 * ss(0.05, 0.42, t)) * (1 - ss(-0.2, -0.85, n.getY(i)) * 0.28);
      c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k);
    }
    const feathered = kind === 'duck' || kind === 'owl';
    m.material = new THREE.MeshPhysicalMaterial({ name: `${kind}-coat`, vertexColors: !!c, roughness: feathered ? 0.7 : 0.88, metalness: 0, sheen: kind === 'frog' ? 0 : 1, sheenRoughness: 0.55, sheenColor: new THREE.Color(feathered ? 0x8a8a8a : 0x9a8a72), clearcoat: kind === 'frog' ? 0.6 : 0, clearcoatRoughness: 0.35, side: THREE.DoubleSide });
  });
  return { object: obj, animations: a.animations, info: { kind: 'animal', animal: kind, clips: a.clips, credit: 'polyfork (https://polyfork.dev), CC BY 4.0' } };
}

// the small life and the undergrowth are taken from the island's own systems
let island = null;
async function islandSystems() {
  if (island) return island;
  const shared = createNatureShared({ season: 1.0 });
  const scene = new THREE.Scene();
  const veg = createVegetation(scene, shared);
  const life = createLife(scene, shared, { veg, water: { ripple() {} }, air: { sample: () => ({ x: 0, z: 0 }) } });
  island = { scene, shared, veg, life };
  return island;
}
const byName = (root, name) => { let f = null; root.traverse((m) => { if (!f && m.name === name) f = m; }); return f; };
async function smallAsset(name, { scale = 1, size = 512, pick = [0], roughness = 0.8, offsets = null, find = null, label = name, kind = 'plant' } = {}) {
  const { scene } = await islandSystems();
  const mesh = byName(scene, name);
  if (!mesh) throw new Error(`no mesh named ${name}`);
  let ids = pick;
  if (find) { const col = new THREE.Color(); ids = []; for (let i = 0; i < mesh.count && ids.length < (offsets ? offsets.length : 1); i++) { mesh.getColorAt(i, col); if (find(col, ids)) ids.push(i); } }
  const flat = flatten(mesh, { pick: ids, local: true, offsets, extra: new THREE.Matrix4().makeScale(scale, scale, scale) });
  const g = new THREE.Group(); g.add(await bake(mesh, { flat, size, roughness, name: label }));
  return { object: g, info: { kind } };
}

const ASSETS = {};
for (const k of ['pine', 'spruce', 'snag']) ASSETS[`tree-${k}`] = () => treeAsset(k, 'summer', k === 'spruce' ? 3.4 : 3.2);
for (const k of ['oak', 'maple', 'birch']) for (const s of ['summer', 'autumn']) ASSETS[`tree-${k}-${s}`] = () => treeAsset(k, s, k === 'oak' ? 3.6 : 3.1);
ASSETS['tree-willow'] = () => treeAsset('willow', 'summer', 3.2);
ASSETS['tree-cherry-blossom'] = () => treeAsset('cherry', 'spring', 2.8);
ASSETS['tree-cherry-summer'] = () => treeAsset('cherry', 'summer', 2.8);
ASSETS['shrub'] = () => treeAsset('shrub', 'summer', 1.4);
ASSETS['rock-boulder-a'] = () => rockAsset('round', 3);
ASSETS['rock-boulder-b'] = () => rockAsset('round', 9);
ASSETS['rock-block'] = () => rockAsset('block', 5);
ASSETS['rock-slab'] = () => rockAsset('slab', 7);
ASSETS['cabin'] = () => cabinAssets('cabin');
ASSETS['jetty'] = () => cabinAssets('jetty');
ASSETS['rowboat'] = () => cabinAssets('rowboat');
for (const k of ANIMAL_KINDS) ASSETS[`animal-${k}`] = () => animalAsset(k);
ASSETS['fern'] = () => smallAsset('fern', { size: 1024, roughness: 0.8 });
ASSETS['thistle'] = () => smallAsset('thistle');
ASSETS['seed-grass'] = () => smallAsset('seed-grass');
ASSETS['grass-tuft'] = () => smallAsset('grass-tuft', { roughness: 0.9 });
ASSETS['heather'] = () => smallAsset('heather', { roughness: 0.95 });
ASSETS['toadstool-fly-agaric'] = () => smallAsset('toadstool', { find: (c) => c.r > 0.6 && c.g < 0.2, roughness: 0.55 });
ASSETS['toadstool-bolete'] = () => smallAsset('toadstool', { find: (c) => c.g > 0.25, roughness: 0.55 });
ASSETS['cattails'] = () => smallAsset('cattails', { size: 512 });
ASSETS['trout'] = () => smallAsset('trout', { scale: 0.7, kind: 'animal', roughness: 0.35 });
ASSETS['swallow'] = () => smallAsset('swallow', { scale: 1.25, kind: 'animal', roughness: 0.55 });
ASSETS['butterfly'] = () => smallAsset('butterfly', { scale: 1.3, kind: 'insect', roughness: 0.6 });
ASSETS['dragonfly'] = () => smallAsset('dragonfly', { scale: 2.2, kind: 'insect', roughness: 0.3 });
ASSETS['bumblebee'] = () => smallAsset('bee', { scale: 1.6, kind: 'insect', roughness: 0.7 });
ASSETS['snake'] = () => smallAsset('snake', { kind: 'reptile', roughness: 0.45 });
ASSETS['lizard'] = () => smallAsset('lizard', { scale: 1.5, kind: 'reptile', roughness: 0.5 });

const exporter = new GLTFExporter();
async function build(id) {
  const made = await ASSETS[id]();
  const obj = made.object;
  obj.name = id;
  let tris = 0; obj.traverse((m) => { if (m.isMesh) tris += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; });
  const box = new THREE.Box3().setFromObject(obj), sz = box.getSize(new THREE.Vector3());
  const glb = await exporter.parseAsync(obj, { binary: true, animations: made.animations || [], maxTextureSize: 4096 });
  const bytes = new Uint8Array(glb);
  let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return { base64: btoa(bin), info: { id, ...made.info, triangles: Math.round(tris), size: [sz.x, sz.y, sz.z].map((v) => +v.toFixed(2)), bytes: bytes.length } };
}

window.natureExport = { list: () => Object.keys(ASSETS), build, ready };
document.title = 'nature export ready';
