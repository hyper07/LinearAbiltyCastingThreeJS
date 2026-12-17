/**
 * Resources lab — the proof page for knowledge/threejs-resources.md: every
 * piece kept from the three.js resources list running together.
 *
 *   matcaps     src/shared/matcap      ours (procedural) + the nidorx library, picker by tag / colour
 *   camera      src/shared/cameracontrols  yomotsu/camera-controls: fly-to, fit, tour, limits
 *   post        src/shared/retro/badtv.js   Bad TV / VHS / CRT pass after Felix Turner
 *   particles   src/shared/particles        GPU emitter after ShaderParticleEngine
 *   textures    src/shared/vfxtex           procedural VFX textures after EffectTextureMaker
 *   scans       library/threedscans         Three D Scans statues (decimated GLB)
 *   debug       src/shared/debug/spector.js ?spector
 *
 * window.resourcesLab exposes the pieces for tests and the console.
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { MATCAP_LOOKS, MATCAP_TAGS, findMatcaps, generateMatcap, loadMatcap, matcapCatalogue } from '../matcap/index.js';
import { matcapPixels } from '../matcap/catalog.js';
import { createCameraRig } from '../cameracontrols/index.js';
import { BADTV_PRESETS, createBadTVPass } from '../retro/badtv.js';
import { PARTICLE_PRESETS, createGpuEmitter } from '../particles/emitter.js';
import { VFX_KINDS, vfxCanvas, vfxTexture } from '../vfxtex/index.js';
import { spectorHook } from '../debug/spector.js';
import './style.css';

const canvas = document.getElementById('c');
spectorHook(canvas);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight, false);
renderer.toneMapping = THREE.NoToneMapping;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#171a23');
scene.fog = new THREE.Fog('#171a23', 18, 40);
const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.05, 200);
camera.position.set(0, 3.2, 11);

/* ------------------------------------------------------------------ stage */

const floor = new THREE.Mesh(new THREE.CircleGeometry(14, 64), new THREE.MeshBasicMaterial({ color: '#1e2230' }));
floor.rotation.x = -Math.PI / 2;
scene.add(floor);
const floorCells = new THREE.Mesh(new THREE.CircleGeometry(14, 64), new THREE.MeshBasicMaterial({ map: vfxTexture('cells', { period: 6 }), color: '#3a4466', transparent: true, opacity: 0.35, depthWrite: false }));
floorCells.material.map.repeat.set(5, 5);
floorCells.rotation.x = -Math.PI / 2;
floorCells.position.y = 0.002;
scene.add(floorCells);

const heroes = new THREE.Group();
scene.add(heroes);
const knot = new THREE.Mesh(new THREE.TorusKnotGeometry(0.62, 0.22, 220, 32), null);
knot.position.set(-5, 1.2, 0);
const ball = new THREE.Mesh(new THREE.SphereGeometry(0.85, 64, 32), null);
ball.position.set(0, 0.85, 0.7);
const box = new THREE.Mesh(new RoundedBoxGeometry(1.3, 1.3, 1.3, 6, 0.28), null);
box.position.set(2.2, 0.65, -0.2);
box.rotation.y = 0.5;
heroes.add(knot, ball, box);
const statueSlot = new THREE.Group();
statueSlot.position.set(-2.5, 0, -0.6);
heroes.add(statueSlot);
// A stand-in until the scan arrives (or when the library has not been fetched).
const standIn = new THREE.Mesh(new THREE.CapsuleGeometry(0.4, 1.1, 8, 24), null);
standIn.position.y = 0.95;
statueSlot.add(standIn);

// Pulsing shockwave rings under each hero (vfx 'shockwave').
const ringTex = vfxTexture('shockwave', { size: 256, color: '#7aa2ff' });
const rings = [knot, ball, box, statueSlot].map((m, i) => {
  const r = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4), new THREE.MeshBasicMaterial({ map: ringTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  r.rotation.x = -Math.PI / 2;
  r.position.set(m.position.x, 0.01, m.position.z);
  r.userData.phase = i * 0.6;
  scene.add(r);
  return r;
});

/* ----------------------------------------------------------- matcaps */

let current = { kind: 'look', id: 'plush' };
const heroMeshes = () => {
  const list = [knot, ball, box];
  statueSlot.traverse((o) => o.isMesh && list.push(o));
  return list;
};
let sharedMaterial = new THREE.MeshMatcapMaterial({ matcap: generateMatcap('plush') });
function applyMaterial(mat) {
  const old = sharedMaterial;
  sharedMaterial = mat;
  for (const m of heroMeshes()) m.material = mat;
  if (old !== mat) old.dispose();
}
applyMaterial(sharedMaterial);

async function setMatcap(sel) {
  current = sel;
  if (sel.kind === 'look') applyMaterial(new THREE.MeshMatcapMaterial({ matcap: generateMatcap(sel.id) }));
  else applyMaterial(new THREE.MeshMatcapMaterial({ matcap: await loadMatcap(sel.id) }));
  for (const el of document.querySelectorAll('.grid .cap')) el.classList.toggle('on', el.dataset.id === sel.id);
}

/* ---------------------------------------------------------- the scan */

const SCAN = { file: '/library/threedscans/queen-margaret.glb', title: 'Queen Margaret', place: 'The Collection, Lincoln', page: 'https://threedscans.com/lincoln/queen-margaret/' };
let scanLoaded = false;
new GLTFLoader().load(SCAN.file, (gltf) => {
  const model = gltf.scene;
  const size = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
  model.scale.setScalar(1.7 / Math.max(size.y, 0.01));
  statueSlot.remove(standIn);
  statueSlot.add(model);
  model.traverse((o) => { if (o.isMesh) o.material = sharedMaterial; });
  scanLoaded = true;
  credit();
}, undefined, () => { /* not fetched yet: keep the stand-in */ });

/* ---------------------------------------------------------- particles */

const firePos = new THREE.Vector3(4.9, 0.1, 0);
const brazier = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.38, 0.35, 24), new THREE.MeshMatcapMaterial({ matcap: generateMatcap('rubber') }));
brazier.position.set(firePos.x, 0.17, firePos.z);
scene.add(brazier);
const emitters = {};
const maps = { fire: vfxTexture('glow'), smoke: vfxTexture('smokeSheet'), sparks: vfxTexture('dot', { size: 32 }), magic: vfxTexture('star', { size: 64 }), fountain: vfxTexture('glow', { size: 64 }) };
for (const [name, preset] of Object.entries(PARTICLE_PRESETS)) {
  if (name === 'snow') continue;
  const map = maps[name];
  const e = createGpuEmitter({ capacity: name === 'sparks' ? 3000 : 2500, ...preset, map, frames: map.userData.frames ?? null, seed: name.length * 31 });
  e.position.copy(firePos).add(new THREE.Vector3(0, 0.35, 0));
  scene.add(e.object);
  emitters[name] = e;
}
const RATES = { fire: 300, smoke: 70, magic: 160, fountain: 600, sparks: 0 };
let activeFx = 'fire';
function setFx(name) {
  activeFx = name;
  for (const [n, e] of Object.entries(emitters)) e.rate = n === name ? RATES[n] : 0;
  if (name === 'sparks') emitters.sparks.burst(400);
  if (name === 'fire') emitters.smoke.rate = 25;
  for (const b of document.querySelectorAll('[data-fx]')) b.classList.toggle('on', b.dataset.fx === name);
}

/* --------------------------------------------------------------- post */

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new OutputPass());
// After OutputPass: the TV works on the display image (sRGB), as a real screen does —
// grain and snow added before the sRGB encode would blow up in the shadows.
const tv = createBadTVPass('off');
tv.enabled = false;
composer.addPass(tv);
function setTv(name) {
  tv.setPreset(name);
  tv.enabled = name !== 'off';
  for (const b of document.querySelectorAll('[data-tv]')) b.classList.toggle('on', b.dataset.tv === name);
}

/* ------------------------------------------------------------- camera */

const rig = createCameraRig(camera, canvas, { limits: { minDistance: 2.5, maxDistance: 24, minPolarDeg: 15, maxPolarDeg: 86 }, smoothTime: 0.4, boundary: new THREE.Box3(new THREE.Vector3(-9, 0, -9), new THREE.Vector3(9, 6, 9)) });
rig.controls.setLookAt(-1.6, 4.4, 15, -1.9, 0.9, 0, false);
const targets = {
  knot: () => rig.flyTo(knot),
  statue: () => rig.flyTo([statueSlot.position.x + 1.2, 2.1, statueSlot.position.z + 3.6], [statueSlot.position.x, 1.0, statueSlot.position.z]),
  fire: () => rig.flyTo([firePos.x + 2.2, 2.4, 4.6], [firePos.x, 1.3, 0]),
  all: () => rig.flyTo([-1.6, 4.4, 15], [-1.9, 0.9, 0]),
  tour: () => rig.tour([
    { pos: [-7.2, 2.2, 3.5], target: [-5, 1.2, 0], hold: 1.2 },
    { pos: [-1.6, 2.2, 3.2], target: [-2.5, 1.0, -0.6], hold: 1.2 },
    { pos: [firePos.x + 2.2, 2.4, 4.6], target: [firePos.x, 1.3, 0], hold: 1.4 },
    { pos: [-1.6, 4.4, 15], target: [-1.9, 0.9, 0], hold: 0.5 }
  ])
};

/* ----------------------------------------------------------------- UI */

const panel = document.createElement('aside');
panel.className = 'panel';
panel.innerHTML = `
  <h1>Resources lab</h1>
  <p class="sub">What we kept from the three.js resources list — <code>knowledge/threejs-resources.md</code></p>
  <h2>Matcaps</h2>
  <div class="row"><button data-src="ours" class="on">Ours</button><button data-src="lib">Library</button>
    <select id="tag"><option value="">any tag</option>${MATCAP_TAGS.map((t) => `<option>${t}</option>`).join('')}</select>
    <input id="col" type="color" value="#d08a60" title="closest colour" /></div>
  <div class="grid" id="caps"></div>
  <p class="note" id="capnote">Our procedural looks — licence-free, ship anywhere.</p>
  <h2>Camera (camera-controls)</h2>
  <div class="row">${Object.keys(targets).map((k) => `<button data-cam="${k}">${k}</button>`).join('')}</div>
  <h2>Bad TV / CRT</h2>
  <div class="row">${Object.keys(BADTV_PRESETS).map((k) => `<button data-tv="${k}">${k}</button>`).join('')}<button id="glitch">glitch</button></div>
  <h2>GPU particles</h2>
  <div class="row">${Object.keys(emitters).map((k) => `<button data-fx="${k}">${k}</button>`).join('')}</div>
  <h2>VFX textures</h2>
  <div class="vfx" id="vfx"></div>
  <p class="note">Click a texture to put it on the active particles.</p>`;
document.body.append(panel);
const stat = document.createElement('div');
stat.className = 'stat';
document.body.append(stat);
const credits = document.createElement('div');
credits.className = 'credits';
document.body.append(credits);
function credit() {
  credits.innerHTML = [
    'Matcaps: ours (procedural)' + (current.kind === 'lib' ? ' · this one: <a href="https://github.com/nidorx/matcaps">MatCaps by nidorx</a> (no licence upstream — prototyping only)' : ''),
    '<a href="https://github.com/yomotsu/camera-controls">camera-controls</a> by yomotsu (MIT)',
    'Bad TV after <a href="https://github.com/felixturner/bad-tv-shader">Felix Turner</a> (MIT)',
    'particles after <a href="https://github.com/squarefeet/ShaderParticleEngine">ShaderParticleEngine</a> by Luke Moody (MIT)',
    'VFX textures after <a href="https://mebiusbox.github.io/contents/EffectTextureMaker/">EffectTextureMaker</a> by mebiusbox',
    scanLoaded ? `statue: <a href="${SCAN.page}">${SCAN.title}</a>, ${SCAN.place} — <a href="https://threedscans.com">Three D Scans</a> (Oliver Laric)` : null,
    'list: <a href="https://github.com/Fasani/three-js-resources">Fasani/three-js-resources</a> (MIT)'
  ].filter(Boolean).join(' · ');
}
credit();

const capsEl = panel.querySelector('#caps');
const note = panel.querySelector('#capnote');
let source = 'ours';
function thumb(pixels, size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  c.getContext('2d').putImageData(new ImageData(pixels, size, size), 0, 0);
  return c;
}
async function fillCaps() {
  capsEl.textContent = '';
  if (source === 'ours') {
    note.textContent = 'Our procedural looks — licence-free, ship anywhere.';
    for (const look of Object.keys(MATCAP_LOOKS)) {
      const c = thumb(matcapPixels(64, look), 64);
      c.className = 'cap';
      c.dataset.id = look;
      c.title = look;
      c.onclick = () => { setMatcap({ kind: 'look', id: look }); credit(); };
      capsEl.append(c);
    }
  } else {
    const tag = panel.querySelector('#tag').value || undefined;
    const color = panel.querySelector('#col').value;
    const rows = (await findMatcaps({ tag, color })).slice(0, 36);
    const cat = await matcapCatalogue();
    note.textContent = `${rows.length} of ${cat.items.length} (nidorx/matcaps, ${Object.entries(cat.tags).map(([k, v]) => `${k} ${v}`).join(', ')}) — closest to the colour first.`;
    for (const r of rows) {
      const img = document.createElement('img');
      img.className = 'cap';
      img.loading = 'lazy';
      img.src = r.url;
      img.dataset.id = r.id;
      img.title = `${r.tag} · ${r.words.join(' ')}`;
      img.onclick = () => { setMatcap({ kind: 'lib', id: r.id }); credit(); };
      capsEl.append(img);
    }
  }
  for (const el of capsEl.querySelectorAll('.cap')) el.classList.toggle('on', el.dataset.id === current.id);
}
panel.querySelectorAll('[data-src]').forEach((b) => b.addEventListener('click', () => {
  source = b.dataset.src;
  panel.querySelectorAll('[data-src]').forEach((x) => x.classList.toggle('on', x === b));
  fillCaps();
}));
panel.querySelector('#tag').addEventListener('change', () => { source = 'lib'; panel.querySelectorAll('[data-src]').forEach((x) => x.classList.toggle('on', x.dataset.src === 'lib')); fillCaps(); });
panel.querySelector('#col').addEventListener('change', () => { if (source === 'lib') fillCaps(); });
panel.querySelectorAll('[data-cam]').forEach((b) => b.addEventListener('click', () => targets[b.dataset.cam]()));
panel.querySelectorAll('[data-tv]').forEach((b) => b.addEventListener('click', () => setTv(b.dataset.tv)));
panel.querySelector('#glitch').addEventListener('click', () => { if (!tv.enabled) setTv('vhs'); tv.glitch(0.9); });
panel.querySelectorAll('[data-fx]').forEach((b) => b.addEventListener('click', () => setFx(b.dataset.fx)));

const vfxEl = panel.querySelector('#vfx');
for (const kind of VFX_KINDS) {
  const c = vfxCanvas(kind, kind === 'smokeSheet' ? { cell: 32 } : { size: 96 });
  c.title = kind;
  c.dataset.kind = kind;
  c.onclick = () => {
    const tex = vfxTexture(kind, kind === 'beam' ? { size: 128 } : {});
    emitters[activeFx].set({ map: tex, frames: tex.userData.frames ?? null });
    vfxEl.querySelectorAll('canvas').forEach((x) => x.classList.toggle('on', x === c));
  };
  vfxEl.append(c);
}
fillCaps();
setFx('fire');
setTv('off');

canvas.addEventListener('dblclick', () => emitters.sparks.burst(300, { at: firePos.clone().add(new THREE.Vector3(0, 0.6, 0)).toArray() }));

/* --------------------------------------------------------------- loop */

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight, false);
  composer.setSize(innerWidth, innerHeight);
});
composer.setSize(innerWidth, innerHeight);

const timer = new THREE.Timer();
timer.connect(document);
renderer.info.autoReset = false;
let frames = 0, fpsT = 0, fps = 0;
renderer.setAnimationLoop((now) => {
  timer.update(now);
  const dt = Math.min(timer.getDelta(), 0.05);
  const t = timer.getElapsed();
  renderer.info.reset();
  rig.update(dt);
  knot.rotation.y += dt * 0.4;
  box.rotation.y -= dt * 0.25;
  for (const r of rings) {
    const k = ((t * 0.5 + r.userData.phase) % 1);
    r.scale.setScalar(0.6 + k * 0.8);
    r.material.opacity = 1 - k;
  }
  for (const e of Object.values(emitters)) e.update(dt);
  tv.tick(dt);
  composer.render(dt);
  frames++; fpsT += dt;
  if (fpsT > 0.5) {
    fps = Math.round(frames / fpsT); frames = 0; fpsT = 0;
    stat.textContent = `${fps} fps · ${renderer.info.render.calls} draw calls · ${Object.values(emitters).reduce((n, e) => n + e.capacity, 0)} particle slots`;
  }
});

window.resourcesLab = { renderer, scene, camera, rig, emitters, tv, setMatcap, setFx, setTv, findMatcaps, get scanLoaded() { return scanLoaded; } };
