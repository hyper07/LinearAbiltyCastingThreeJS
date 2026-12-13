// Aviary: the bird kit's proof page. Pick one of nine species, see it up
// close on a swaying branch, flush it (take-off, its own flight style, a lap,
// landing back on the branch), watch a mixed flock over a meadow and a lake,
// or inspect its feathers one by one.
// URL: ?species=robin ?scene=perch|flock|feathers ?quality=auto|high|low
//      ?flock=sparrow&count=30 (one-species flock) ?nohelp ?slow=0.25
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { BokehPass } from 'three/examples/jsm/postprocessing/BokehPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { HelpPanel } from '../helpPanel.js';
import * as birdKit from '../birds/index.js';
import { createBird, createFlightController, createFlock, createFlockSim, resolveSpecies, SPECIES, SPECIES_IDS, plumageTiles, resolveBirdQuality, detectGpu, FLIGHT_STYLES } from '../birds/index.js';
import { createSky, createGround, createBranch, heightAt, LAKE } from './world.js';
import { createAviaryAudio } from './audio.js';
import { createInspector } from './inspector.js';
import { createLabLook } from './labLook.js';
import { clamp, damp, lerp } from '../birds/math.js';

const $ = (s) => document.querySelector(s);
const params = new URLSearchParams(location.search);
const canvas = $('#view');
const qChoice = params.get('quality') ?? localStorage.getItem('aviary.quality') ?? 'auto';
// the quality tier first (a throwaway context tells the GPU), so the canvas can be made to suit it
const Q = (() => {
  const gl = document.createElement('canvas').getContext('webgl2');
  const q = resolveBirdQuality(qChoice, detectGpu({ getContext: () => gl }));
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return q;
})();
// The hero coat's barbs and fuzz are cut by alpha-to-coverage, which needs multisampling. High:
// the scene renders into a 4× MSAA HalfFloat target (as Feather Lab's post.ts), then the lens and
// the output pass; the canvas itself needs no antialiasing. Low (the low-GPU path): straight to
// an antialiased canvas, whose multisampling serves the coverage cut too.
const usePost = Q.name === 'high';
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !usePost, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, Q.pixelRatio));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.AgXToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = Q.shadows;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xdcd3b4, 45, 300);
const camera = new THREE.PerspectiveCamera(30, 1, 0.01, 900);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.enablePan = false;

// ------------------------------------------------------------------ world
const sky = createSky();
scene.add(sky);
{
  const envScene = new THREE.Scene();
  envScene.add(createSky());
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(envScene, 0.02).texture;
  scene.environmentIntensity = 0.75;
  pm.dispose();
}
const hemi = new THREE.HemisphereLight(0xe4ecff, 0x4e5a32, 0.75);
scene.add(hemi);
const sunDir = new THREE.Vector3(-0.5, 0.42, 0.75).normalize();
const sun = new THREE.DirectionalLight(0xffe4bc, 2.7);
sun.castShadow = Q.shadows;
sun.shadow.mapSize.set(Q.shadowMap, Q.shadowMap);
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.02;
scene.add(sun, sun.target);
const world = createGround({ quality: Q.name });
scene.add(world.group);
// the close-up's long lens: a shallow depth of field on the bird (high quality, branch scene)
const useBokeh = usePost && !params.has('nopost');
const composer = usePost ? new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 })) : null;
let bokeh = null;
if (composer) {
  composer.addPass(new RenderPass(scene, camera));
  bokeh = new BokehPass(scene, camera, { focus: 1, aperture: 0.0025, maxblur: 0.018 });
  composer.addPass(bokeh);
  composer.addPass(new OutputPass());
}

// the close-up's look: 'lab' (default) is Feather Lab's misty backdrop, light and lens (labLook.js);
// 'meadow' the landscape above. Flights and the flock are always filmed over the meadow.
const lab = createLabLook(renderer, { post: usePost });
lab.group.visible = false;
scene.add(lab.group);
if (lab.post && params.has('nopost')) lab.post.dof.uAperture.value = 0;
const meadowEnv = { environment: scene.environment, intensity: scene.environmentIntensity, fog: scene.fog };
let look = ['lab', 'meadow'].includes(params.get('look')) ? params.get('look') : localStorage.getItem('aviary.look') ?? 'lab';
if (look !== 'lab' && look !== 'meadow') look = 'lab';
let shownLook = '';
function showLook(name) {
  if (name === shownLook) return;
  shownLook = name;
  const isLab = name === 'lab';
  lab.group.visible = isLab;
  sky.visible = world.group.visible = hemi.visible = sun.visible = !isLab;
  scene.fog = isLab ? null : meadowEnv.fog;
  scene.environment = isLab ? lab.environment : meadowEnv.environment;
  scene.environmentIntensity = isLab ? lab.environmentIntensity : meadowEnv.intensity;
  renderer.toneMapping = isLab ? lab.toneMapping : THREE.AgXToneMapping;
  renderer.toneMappingExposure = isLab ? lab.exposure : 1.05;
}
function setLook(name) {
  if (name !== 'lab' && name !== 'meadow') return;
  look = name;
  localStorage.setItem('aviary.look', name);
  renderBar();
  toast(name === 'lab' ? 'Lab light: Feather Lab’s backdrop, light and lens' : 'Meadow light');
}

// ------------------------------------------------------------------ state
const audio = createAviaryAudio();
let sceneName = ['perch', 'flock', 'feathers'].includes(params.get('scene')) ? params.get('scene') : 'perch';
let speciesId = SPECIES[params.get('species')] ? params.get('species') : localStorage.getItem('aviary.species') ?? 'robin';
if (!SPECIES[speciesId]) speciesId = 'robin';
let branch = null, bird = null, fc = null;
let timeScale = +(params.get('slow') || 1);
let camMode = 'orbit'; // orbit | follow | return
let lapTimer = -1, hoverTimer = -1, songTimer = 6;
const camPerch = new THREE.Vector3();
const lookAt = new THREE.Vector3();
let baseFov = 30;

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('on');
  clearTimeout(toast.h);
  toast.h = setTimeout(() => t.classList.remove('on'), 1800);
}

const STYLE_LABEL = { hover: 'hovering, figure-eight stroke', bounding: 'bounding: flap bursts, folded glides', direct: 'direct, whirring beats', flapGlide: 'flap-gliding, swooping', soar: 'soaring on slotted wings', buoyant: 'buoyant, slow deep beats' };

function buildPerch(id) {
  if (bird) {
    scene.remove(bird.root);
    bird.dispose();
  }
  if (branch) scene.remove(branch.group);
  const sp = resolveSpecies(id);
  const scale = clamp(sp.legs.toe * 32, 0.12, 2.6);
  branch = createBranch({ scale, at: new THREE.Vector3(0, 2.4 + scale * 0.4, 0), seed: id.length * 7 });
  scene.add(branch.group);
  bird = createBird(id, { lod: Q.heroLod, lods: Q.heroLods, quality: Q.tile });
  scene.add(bird.root);
  fc = createFlightController(bird, { perch: branch.perch, seed: 5, onPush: (p, m) => branch.push(Math.min(0.6, (m * 1.6) / (scale * scale))) });
  fc.perchAt(branch.perch, { facing: -1 });
  fc.timeScale = timeScale;
  branch.setLoad(sp.size.mass);
  fc.on('land', () => { branch.setLoad(sp.size.mass); toast('Landed'); camMode = 'return'; });
  fc.on('leave', () => branch.setLoad(0));
  fc.perchLayer.setAttention(camera.position, 0.3);
  // frame: a long lens on a tripod in front of the branch
  const f = branch.perch.at({ point: new THREE.Vector3(), up: new THREE.Vector3(), tangent: new THREE.Vector3(), radius: 0 });
  const d = Math.max(0.3, sp.size.length * 2.5 + sp.size.span * 0.25);
  lookAt.copy(f.point).add(new THREE.Vector3(0, sp.size.length * 0.3, 0));
  // a three-quarter view: the bill and the tail both read
  camPerch.copy(lookAt).add(new THREE.Vector3(d * 0.78, d * 0.12, d * 0.62));
  if (sceneName === 'perch') {
    camera.position.copy(camPerch);
    controls.target.copy(lookAt);
    camera.fov = baseFov = 30;
    camera.updateProjectionMatrix();
  }
  controls.minDistance = d * 0.35;
  controls.maxDistance = d * 3;
  // shadows round the perch
  const s = Math.max(0.5, sp.size.span * 0.9);
  Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 0.1, far: 60 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.position.copy(f.point).addScaledVector(sunDir, 20);
  sun.target.position.copy(f.point);
  lapTimer = hoverTimer = -1;
  camMode = 'orbit';
  renderInfo();
  renderBar();
  if (sceneName === 'feathers') buildInspectorPanel();
}

// ------------------------------------------------------------------ flock
let flocks = [];
const MIXED = [
  { id: 'sparrow', count: 12, centre: [-5, 3.5, -2], radius: [10, 1.6, 7], floor: 1.2, ceiling: 7, speed: [6, 9] },
  { id: 'swallow', count: 10, centre: [LAKE.centre.x, 3.5, LAKE.centre.z], radius: [18, 2.5, 18], floor: 0.8, ceiling: 9, speed: [8, 13] },
  { id: 'bluejay', count: 4, centre: [8, 5.5, -4], radius: [10, 1.5, 7], floor: 3, ceiling: 10, speed: [7, 10] },
  { id: 'macaw', count: 3, centre: [-4, 13, -18], radius: [20, 2, 14], floor: 8, ceiling: 20, speed: [10, 14] },
  { id: 'barnowl', count: 1, centre: [-14, 3.5, -10], radius: [10, 1, 8], floor: 2, ceiling: 6, speed: [5, 7] },
  { id: 'eagle', count: 1, centre: [5, 26, -24], radius: [30, 3, 30], floor: 18, ceiling: 34, speed: [11, 14] },
];
function buildFlocks() {
  disposeFlocks();
  const only = params.get('flock');
  const list = only && SPECIES[only] ? [{ id: only, count: +(params.get('count') || 30), centre: [0, 7, -6], radius: [22, 4, 18], floor: 2, ceiling: 16, speed: [resolveSpecies(only).flight.cruise * 0.6, resolveSpecies(only).flight.cruise] }] : MIXED;
  for (const F of list) {
    const sp = resolveSpecies(F.id);
    const sim = createFlockSim({ count: F.count, spacing: sp.flight.spacing, centre: F.centre, radius: F.radius, floor: F.floor, ceiling: F.ceiling, minSpeed: F.speed[0], maxSpeed: F.speed[1], seed: F.id.length * 13 });
    const flock = createFlock(() => createBird(F.id, { lods: Q.flockLods, lod: Q.flockLods[Q.flockLods.length - 1], quality: Q.tile, shadows: false }), sim, { lodNear: 7, lodFar: 26 });
    flock.timeScale = timeScale;
    scene.add(flock.group);
    flocks.push(flock);
  }
}
function disposeFlocks() {
  for (const f of flocks) {
    scene.remove(f.group);
    f.dispose();
  }
  flocks = [];
}

// ------------------------------------------------------------------ inspector
const inspector = createInspector(renderer);
let tileName = null;
const edits = {};
function tileLabel(name) {
  const [kind, n] = name.split('.');
  const nice = n.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());
  return kind === 'look' ? `${nice} (body)` : kind === 'tail' ? `${nice} rectrix` : nice;
}
function buildInspectorPanel() {
  const tiles = { ...plumageTiles(bird.species, bird.rig), 'look.down': { type: 'down', length: bird.species.body.length * 0.12, base: 0xd8d0c4 } };
  if (!tiles[tileName]) tileName = 'wing.primary';
  const el = $('#inspect');
  const base = tiles[tileName];
  const cur = { ...base, ...edits };
  const pattern = cur.pattern ?? [];
  el.innerHTML = `<h3>${bird.species.name}: feathers</h3>
    <div class="tiles">${Object.keys(tiles).map((n) => `<button data-tile="${n}" aria-pressed="${n === tileName}">${tileLabel(n)}</button>`).join('')}</div>
    <div class="sliders"></div>
    <label>Pattern <select id="pat"><option value="">as the bird</option>${['plain', 'bars', 'spots', 'edging', 'gradient', 'eyespot', 'tipBand', 'streak'].map((p) => `<option ${edits._pat === p ? 'selected' : ''}>${p}</option>`).join('')}</select><span></span></label>
    <p style="font-size:12px;color:var(--muted);margin:8px 0 0">${base.type} feather · ${(cur.length * 100).toFixed(1)} cm · ${pattern.length ? pattern.map((p) => p.kind).join(', ') : 'plain'}${cur.iridescence ? ' · structural colour' : ''}. The bird's whole atlas:</p>
    <canvas id="atlasView"></canvas>`;
  const S = [
    ['length', 'Length ×', 0.5, 2, 0.05, 1],
    ['curvature', 'Curvature', -0.1, 0.3, 0.01, cur.curvature ?? 0.05],
    ['asymmetry', 'Asymmetry', 0, 0.9, 0.01, cur.asymmetry ?? 0.2],
    ['barbDensity', 'Barbs / cm', 2, 16, 0.5, cur.barbDensity ?? 8],
    ['barbAngle', 'Barb angle', 15, 70, 1, cur.barbAngle ?? 35],
    ['loose', 'Downiness', 0, 1, 0.05, cur.loose ?? 0.2],
    ['iri', 'Iridescence', 0, 2.5, 0.05, cur.iridescence?.strength ?? 0],
  ];
  const box = el.querySelector('.sliders');
  for (const [key, label, min, max, step, v] of S) {
    const val = edits[`_${key}`] ?? v;
    const l = document.createElement('label');
    l.innerHTML = `${label}<input type="range" min="${min}" max="${max}" step="${step}" value="${val}"><output>${(+val).toFixed(2)}</output>`;
    const input = l.querySelector('input');
    input.addEventListener('input', () => {
      edits[`_${key}`] = +input.value;
      l.querySelector('output').textContent = (+input.value).toFixed(2);
      showFeather(tiles);
    });
    box.append(l);
  }
  el.querySelectorAll('[data-tile]').forEach((b) => b.addEventListener('click', () => {
    tileName = b.dataset.tile;
    for (const k of Object.keys(edits)) delete edits[k];
    buildInspectorPanel();
  }));
  el.querySelector('#pat').addEventListener('change', (e) => {
    edits._pat = e.target.value || undefined;
    showFeather(tiles);
  });
  const av = el.querySelector('#atlasView');
  const src = bird.atlas.canvas;
  av.width = 280;
  av.height = Math.round((280 * src.height) / src.width);
  av.getContext('2d').drawImage(src, 0, 0, av.width, av.height);
  showFeather(tiles);
}
const PATTERNS = {
  plain: [],
  bars: [{ kind: 'bars', colour: 0x1a1614, count: 6, width: 0.3, start: 0.2, end: 0.95 }],
  spots: [{ kind: 'spots', colour: 0xf4f0e8, ring: 0x1a1612, count: 3, size: 0.08, start: 0.35, end: 0.85 }],
  edging: [{ kind: 'edging', colour: 0xe8d8b0, width: 0.2 }],
  gradient: [{ kind: 'gradient', to: 0xf2e8d0, start: 0.2, end: 1 }],
  eyespot: [{ kind: 'eyespot', colour: 0x1a6a5a, ring: 0xd8b040, pupil: 0x101830, centre: 0.78, size: 0.2 }],
  tipBand: [{ kind: 'tipBand', colour: 0xf6f4ee, width: 0.18 }],
  streak: [{ kind: 'streak', colour: 0x1a1410, width: 0.35 }],
};
function showFeather(tiles) {
  const base = tiles[tileName];
  const e = edits;
  const spec = { ...base };
  if (e._length) spec.length = base.length * e._length;
  for (const k of ['curvature', 'asymmetry', 'barbDensity', 'barbAngle', 'loose']) if (e[`_${k}`] != null) spec[k] = e[`_${k}`];
  if (spec.width && e._length) spec.width = base.width * e._length;
  if (e._iri != null) spec.iridescence = e._iri > 0 ? { colour: base.iridescence?.colour ?? 0x40c0ff, graze: base.iridescence?.graze ?? 0x6a3ab8, strength: e._iri } : null;
  if (e._pat) spec.pattern = PATTERNS[e._pat];
  inspector.show(spec);
}

// ------------------------------------------------------------------ actions
function flush() {
  if (!fc || fc.state !== 'perched') return;
  audio.start();
  const sp = bird.species;
  // a lap at a comfortable bank (soarers circle wide and flat, small birds turn tight)
  const bank = (sp.flight.style === 'soar' ? 32 : sp.flight.style === 'buoyant' ? 38 : 48) * Math.PI / 180;
  const R = clamp((sp.flight.cruise ** 2) / (9.81 * Math.tan(bank)), 1.6, 28);
  const dir = new THREE.Vector3(0.75, 0, -0.66).normalize();
  fc.takeOff({ toward: dir, climb: 0.55 });
  const f = branch.perch.at({ point: new THREE.Vector3(), up: new THREE.Vector3(), tangent: new THREE.Vector3(), radius: 0 });
  fc.wander({ centre: f.point.clone().add(new THREE.Vector3(R * 0.2, 0, -R * 0.75)), radius: R, height: Math.min(4, R * 0.25) });
  lapTimer = (2 * Math.PI * R) / sp.flight.cruise * 0.95 + 1.2;
  audio.whirr(sp);
  camMode = 'follow';
  toast(`Take-off — ${STYLE_LABEL[sp.flight.style]}`);
}
function hover() {
  if (!fc || fc.state !== 'perched' || !bird.species.flight.hover) return;
  audio.start();
  const sp = bird.species;
  const f = branch.perch.at({ point: new THREE.Vector3(), up: new THREE.Vector3(), tangent: new THREE.Vector3(), radius: 0 });
  const toCam = camera.position.clone().sub(f.point).setY(0).normalize();
  const at = f.point.clone().addScaledVector(toCam, sp.size.length * 3.2).add(new THREE.Vector3(sp.size.length * 0.6, sp.size.length * 1.4, 0));
  fc.takeOff({ toward: toCam, climb: 0.4 });
  fc.hover(at, camera.position);
  hoverTimer = 4.5;
  audio.whirr(sp);
  camMode = 'follow';
  toast(sp.id === 'hummingbird' ? `Hovering — ${Math.round(sp.flight.hz)} beats a second, too fast to see: a blur` : 'Hovering, head held still');
}
function land() {
  if (!fc || !fc.gait.airborne) return;
  fc.land(branch.perch, { facing: -1 });
  lapTimer = hoverTimer = -1;
}
function sing() {
  if (!fc || fc.state !== 'perched') return;
  audio.start();
  const len = audio.sing(bird.species);
  fc.perchLayer.sing(len + 0.1);
}
// the real mating / advertising call (a recording, credited in the corner): the bird takes its
// calling pose and opens its bill with the sound; with no recording, the synthesised song
let callBusy = 0;
function matingCall({ gain = 0.85 } = {}) {
  if (!fc || fc.state !== 'perched' || performance.now() < callBusy) return;
  audio.start();
  const id = bird.species.id;
  callBusy = performance.now() + 600;
  audio.call(bird.species, { gain }).then((c) => {
    if (!bird || bird.species.id !== id || fc.state !== 'perched') return;
    if (!c) { sing(); return; }
    fc.perchLayer.call(c.env, { rate: c.rate, duration: c.duration });
    callBusy = performance.now() + c.duration * 1000 + 300;
    toast(`${bird.species.name}: ${c.meta.call}${c.meta.note?.startsWith('Stand-in') ? ` (a stand-in: ${c.meta.recorded})` : ''}${audio.muted ? ' (sound off)' : ''}`);
    renderCredit();
  });
}
function ruffle() {
  if (fc?.state === 'perched') fc.perchLayer.ruffle();
}
function preen() {
  if (fc?.state === 'perched') fc.perchLayer.preen(Math.random() < 0.5 ? 1 : -1);
}
function hop(dir) {
  if (fc?.state !== 'perched') return;
  const sp = bird.species;
  const d = dir * Math.max(sp.size.length * 0.5, 0.04);
  const next = branch.perch.offsetAlong + d;
  if (Math.abs(next) > branch.scale * 0.35) return toast('End of the branch');
  fc.hopBy(d);
}
function setSlow(on) {
  timeScale = on ? 0.25 : 1;
  if (fc) fc.timeScale = timeScale;
  for (const f of flocks) f.timeScale = timeScale;
  toast(on ? 'Slow motion ¼×' : 'Real time');
  renderBar();
}
function setSpecies(id) {
  if (!SPECIES[id]) return;
  speciesId = id;
  localStorage.setItem('aviary.species', id);
  buildPerch(id);
  renderSpecies();
  renderCredit();
}
function setScene(name) {
  sceneName = name;
  document.body.classList.toggle('feathers', name === 'feathers');
  if (name === 'flock' && !flocks.length) buildFlocks();
  flockCam = name === 'flock' && !params.has('overview') ? 1 : 0;
  if (name !== 'flock') disposeFlocks();
  if (name === 'flock') {
    camera.position.set(-3, 2.6, 13);
    controls.target.set(4, 5.5, -10);
    camera.fov = baseFov = 50;
    controls.minDistance = 4;
    controls.maxDistance = 120;
    camMode = 'orbit';
    Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 1, far: 200 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.position.copy(sunDir).multiplyScalar(80);
    sun.target.position.set(0, 0, 0);
    audio.setLake(1);
  } else if (name === 'perch') {
    buildPerch(speciesId);
    audio.setLake(0.3);
  } else buildInspectorPanel();
  camera.updateProjectionMatrix();
  for (const b of document.querySelectorAll('#scenes button')) b.setAttribute('aria-pressed', String(b.dataset.scene === name));
  renderBar();
}

// ------------------------------------------------------------------ UI
const SCENES = [['perch', 'Branch', 'B'], ['flock', 'Flock', 'L'], ['feathers', 'Feathers', 'I']];
$('#scenes').innerHTML = SCENES.map(([id, label, k]) => `<button data-scene="${id}" aria-pressed="${id === sceneName}" title="${label} (${k})">${label}</button>`).join('');
$('#scenes').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) setScene(b.dataset.scene); });
function renderSpecies() {
  $('#species').innerHTML = SPECIES_IDS.map((id, i) => `<button data-sp="${id}" aria-pressed="${id === speciesId}"><kbd>${i + 1}</kbd><span>${SPECIES[id].name}<i>${SPECIES[id].latin}</i></span></button>`).join('');
}
$('#species').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { setSpecies(b.dataset.sp); if (sceneName === 'flock') setScene('perch'); } });
// credits for the recordings: the hero's call in the corner, every recording in the list under it
let callCredits = [];
fetch('/assets/birds/calls/calls.json').then((r) => r.json()).then((j) => { callCredits = j.calls ?? []; renderCredit(); }).catch(() => {});
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const creditLine = (c) => `${esc(SPECIES[c.species]?.name ?? c.species)} — ${esc(c.call)}${c.species === 'hummingbird' ? ' (Anna’s hummingbird stands in)' : ''}: ${esc(c.recordist)}, <a href="${esc(c.source)}" target="_blank" rel="noopener">Wikimedia Commons</a>, ${c.licenceUrl ? `<a href="${esc(c.licenceUrl)}" target="_blank" rel="noopener">${esc(c.licence)}</a>` : esc(c.licence)} (trimmed)`;
function renderCredit() {
  const el = $('#callCredit');
  if (!el || !callCredits.length) return;
  const mine = callCredits.find((c) => c.species === speciesId);
  el.innerHTML = `${mine ? `Call: ${creditLine(mine)}. ` : ''}<details><summary>All bird-call recordings</summary><ul>${callCredits.map((c) => `<li>${creditLine(c)}</li>`).join('')}</ul></details>`;
}
function renderInfo() {
  const sp = bird.species;
  const F = sp.flight;
  const st = fc?.state ?? 'perched';
  const label = st === 'flying' ? `flying · ${F.style === 'hover' ? 'darting' : F.style}` : st;
  $('#info').innerHTML = `<h2>${sp.name}</h2><div class="latin">${sp.latin}</div>
    <dl><dt>Length</dt><dd>${Math.round(sp.size.length * 100)} cm · span ${Math.round(sp.size.span * 100)} cm</dd>
    <dt>Mass</dt><dd>${sp.size.mass < 1 ? `${Math.round(sp.size.mass * 1000)} g` : `${sp.size.mass} kg`}</dd>
    <dt>Wingbeat</dt><dd>${F.hz.toFixed(F.hz < 10 ? 1 : 0)} Hz <span style="color:var(--muted)">(size model ${F.hzModel.toFixed(1)})</span></dd>
    <dt>Flight</dt><dd>${STYLE_LABEL[F.style]}</dd>
    <dt>Wing · tail</dt><dd>${sp.wing.planform} · ${sp.tail.shape}</dd></dl>
    <p>${sp.note}</p><div class="state">${label}${timeScale < 1 ? ' · ¼×' : ''}</div>`;
}
const BTN = [
  ['flush', 'Flush', 'F', flush],
  ['hover', 'Hover', 'V', hover],
  ['land', 'Land', 'N', land],
  ['call', 'Mating call', '0', () => matingCall()],
  ['sing', 'Sing', 'S', sing],
  ['ruffle', 'Ruffle', 'R', ruffle],
  ['preen', 'Preen', 'G', preen],
  ['hopL', '◀ Hop', 'A', () => hop(-1)],
  ['hopR', 'Hop ▶', 'D', () => hop(1)],
  ['slow', 'Slow ¼×', 'T', () => setSlow(timeScale === 1)],
  ['look', 'Meadow', 'K', () => setLook(look === 'lab' ? 'meadow' : 'lab')],
];
function renderBar() {
  const perched = fc?.state === 'perched';
  const show = sceneName === 'perch';
  if (sceneName === 'flock') {
    $('#bar').style.display = '';
    $('#bar').innerHTML = `<button data-act="follow">Follow a flock / overview<kbd>C</kbd></button><button data-act="slow">${timeScale < 1 ? 'Real time' : 'Slow ¼×'}<kbd>T</kbd></button>`;
    return;
  }
  $('#bar').style.display = show ? '' : 'none';
  $('#bar').innerHTML = BTN.map(([id, label, k]) => {
    const off = (id === 'hover' && (!bird?.species.flight.hover || !perched)) || (['flush', 'call', 'sing', 'ruffle', 'preen', 'hopL', 'hopR'].includes(id) && !perched) || (id === 'land' && perched);
    const text = id === 'slow' && timeScale < 1 ? 'Real time' : id === 'look' ? (look === 'lab' ? 'Meadow light' : 'Lab light') : label;
    return `<button data-act="${id}" ${off ? 'disabled' : ''} aria-pressed="${id === 'slow' && timeScale < 1}">${text}<kbd>${k}</kbd></button>`;
  }).join('');
}
$('#bar').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.act === 'follow') return cycleFlockCam(); BTN.find((x) => x[0] === b.dataset.act)?.[3](); });
$('#quality').value = qChoice;
$('#quality').addEventListener('change', (e) => {
  localStorage.setItem('aviary.quality', e.target.value);
  const u = new URL(location.href);
  u.searchParams.delete('quality');
  location.href = u.href;
});
const muteBtn = $('#btnMute');
const syncMute = () => { muteBtn.style.opacity = audio.muted ? 0.45 : 1; };
syncMute();
muteBtn.addEventListener('click', () => { audio.start(); audio.setMuted(!audio.muted); syncMute(); });

const CONTROLS = {
  title: 'Aviary — how to play',
  goal: 'Nine real birds, built feather by feather. Pick a species and watch it on its branch: it breathes, glances (head held still while the branch sways), blinks, flicks its tail, preens and ruffles. Flush it to see its own flight — a robin\'s bounding, a swallow\'s swoops, an eagle soaring on slotted wings, a hummingbird hovering in a blur — and watch it land back on the branch. The Flock scene shows mixed flocks over a meadow and a lake; Feathers lets you take any feather apart.',
  groups: [
    { name: 'Birds', rows: [
      { id: 'species', keys: ['1', '…', '9'], codes: ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9'], does: 'Pick a species', touch: 'Species list' },
      { id: 'flush', keys: ['F'], codes: ['KeyF'], does: 'Flush: take off, fly a lap, land back', touch: 'Flush button' },
      { id: 'hover', keys: ['V'], codes: ['KeyV'], does: 'Hover in front of you (hummingbird, kingfisher)', touch: 'Hover button' },
      { id: 'land', keys: ['N'], codes: ['KeyN'], does: 'Land now', touch: 'Land button' },
      { id: 'call', keys: ['0'], codes: ['Digit0'], does: 'Mating call: a real recording of its call (credited in the corner); it calls with it, bill and throat in time with the sound. Clicking the bird does it too', touch: 'Mating call button, or tap the bird' },
      { id: 'sing', keys: ['S'], codes: ['KeyS'], does: 'Sing a short synthesised phrase', touch: 'Sing button' },
      { id: 'ruffle', keys: ['R'], codes: ['KeyR'], does: 'Ruffle and shake', touch: 'Ruffle button' },
      { id: 'preen', keys: ['G'], codes: ['KeyG'], does: 'Preen', touch: 'Preen button' },
      { id: 'hop', keys: ['A', 'D'], codes: ['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight'], does: 'Hop along the branch (or ← →)', touch: 'Hop buttons' },
    ] },
    { name: 'Camera', rows: [
      { id: 'orbit', keys: ['Left-drag'], codes: [], does: 'Look around the bird' },
      { id: 'zoom', keys: ['Wheel'], codes: [], does: 'Zoom' },
      { id: 'slow', keys: ['T'], codes: ['KeyT'], does: 'Slow motion ¼× (see the wingbeats)', touch: 'Slow button' },
      { id: 'look', keys: ['K'], codes: ['KeyK'], does: 'Lab light (Feather Lab’s misty backdrop, light and lens) or meadow light, on the branch', touch: 'Light button' },
    ] },
    { name: 'Scenes', rows: [
      { id: 'branch', keys: ['B'], codes: ['KeyB'], does: 'The bird on its branch', touch: 'Branch tab' },
      { id: 'flock', keys: ['L'], codes: ['KeyL'], does: 'Mixed flocks over the meadow and the lake', touch: 'Flock tab' },
      { id: 'feathers', keys: ['I'], codes: ['KeyI'], does: 'Feather inspector', touch: 'Feathers tab' },
      { id: 'follow', keys: ['C'], codes: ['KeyC'], does: 'Flock scene: follow a flock / overview', touch: 'Follow button' },
    ] },
    { name: 'Menus', rows: [
      { id: 'help', keys: ['H'], codes: ['KeyH'], does: 'How to play', touch: '? button' },
      { id: 'mute', keys: ['M'], codes: ['KeyM'], does: 'Sound on / off', touch: '♪ button' },
    ] },
  ],
};
let paused = false;
const help = new HelpPanel({ host: document.body, id: 'aviary', table: CONTROLS, onOpen: () => (paused = true), onClose: () => (paused = false) });
$('#btnHelp').addEventListener('click', () => help.toggle());

const KEYS = {
  KeyF: flush, KeyV: hover, KeyN: land, KeyS: sing, KeyR: ruffle, KeyG: preen, Digit0: () => matingCall(), Numpad0: () => matingCall(),
  KeyA: () => hop(-1), ArrowLeft: () => hop(-1), KeyD: () => hop(1), ArrowRight: () => hop(1),
  KeyT: () => setSlow(timeScale === 1),
  KeyK: () => sceneName === 'perch' && setLook(look === 'lab' ? 'meadow' : 'lab'),
  KeyB: () => setScene('perch'), KeyL: () => setScene('flock'), KeyI: () => setScene('feathers'),
  KeyM: () => { audio.start(); audio.setMuted(!audio.muted); syncMute(); },
  KeyC: cycleFlockCam,
};
window.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.('input, select')) return;
  if (help.isOpen) return;
  if (e.code === 'KeyH') return help.toggle();
  audio.start();
  const n = /^Digit([1-9])$/.exec(e.code);
  if (n) { setSpecies(SPECIES_IDS[+n[1] - 1]); if (sceneName === 'flock') setScene('perch'); return; }
  if (KEYS[e.code]) { e.preventDefault(); KEYS[e.code](); }
});
canvas.addEventListener('pointerdown', () => audio.start());
// a click on the bird (not a drag: left-drag orbits) makes it call
{
  let down = null;
  canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  canvas.addEventListener('pointerup', (e) => {
    if (!down || sceneName !== 'perch' || !bird) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    const quick = performance.now() - down.t < 500;
    down = null;
    if (moved > 6 || !quick) return;
    // the bird's middle and its size on screen
    const c = bird.root.position.clone().lerp(bird.headPosition(new THREE.Vector3()), 0.45);
    const edge = c.clone().addScaledVector(camera.up, bird.species.size.length * 0.42);
    const r = canvas.getBoundingClientRect();
    const toPx = (v) => { v.project(camera); return [(v.x * 0.5 + 0.5) * r.width + r.left, (-v.y * 0.5 + 0.5) * r.height + r.top]; };
    const [cx, cy] = toPx(c), [ex, ey] = toPx(edge);
    if (Math.hypot(e.clientX - cx, e.clientY - cy) < Math.max(24, Math.hypot(ex - cx, ey - cy))) matingCall();
  });
}

// ------------------------------------------------------------------ loop
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  composer?.setSize(w, h);
  lab.setSize(w, h, renderer.getPixelRatio());
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  inspector.resize(w, h);
}
addEventListener('resize', resize);
resize();

const frameTimes = [];
let lastState = '';
const timer = new THREE.Timer();
timer.connect(document);
const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), camHeading = new THREE.Vector3(0.75, 0, -0.66).normalize();
let followIn = 0;
let flockCam = 0; // 0 overview, 1… follow the first bird of flock n
const flockHeading = new THREE.Vector3(1, 0, 0);
function updateFlockCamera(dt) {
  if (sceneName !== 'flock' || !flockCam || !flocks[flockCam - 1]) return;
  const F = flocks[flockCam - 1];
  const M = F.members[0];
  const p = M.bird.root.position;
  const i = 0;
  const v = tmp.set(F.sim.vel[i * 3], 0, F.sim.vel[i * 3 + 2]).normalize();
  flockHeading.lerp(v, 1 - Math.exp(-dt * 1.2)).normalize();
  const sp = M.bird.species;
  const D = Math.max(sp.size.span * 4, 1.1);
  const side = new THREE.Vector3(-flockHeading.z, 0, flockHeading.x);
  camera.fov = damp(camera.fov, 32, 3, dt);
  camera.updateProjectionMatrix();
  const want = tmp2.copy(p).addScaledVector(flockHeading, -D).addScaledVector(side, D * 0.45).add(new THREE.Vector3(0, D * 0.3, 0));
  camera.position.lerp(want, 1 - Math.exp(-dt * 3));
  lookAt.lerp(p, 1 - Math.exp(-dt * 8));
  camera.lookAt(lookAt);
  controls.enabled = false;
}
function cycleFlockCam() {
  if (sceneName !== 'flock') return;
  flockCam = (flockCam + 1) % (flocks.length + 1);
  if (!flockCam) {
    camera.position.set(-3, 2.6, 13);
    controls.target.set(4, 5.5, -10);
    camera.fov = 50;
    camera.updateProjectionMatrix();
    controls.enabled = true;
    toast('Overview');
  } else toast(`Following the ${flocks[flockCam - 1].members[0].bird.species.name}${flocks[flockCam - 1].members.length > 1 ? ' flock' : ''}`);
}
function updateCamera(dt) {
  updateFlockCamera(dt);
  if (sceneName !== 'perch' || !bird) return;
  const sp = bird.species;
  const airborne = fc.gait.airborne;
  if (airborne && fc.state === 'landing') camMode = 'return';
  if (fc.state === 'hovering' || (hoverTimer > 0 && airborne)) camMode = 'tripod';
  if (camMode === 'tripod') {
    // a hover is filmed from the tripod: the bird holds still in front of the lens
    controls.enabled = false;
    lookAt.lerp(bird.root.position, 1 - Math.exp(-dt * 6));
    camera.position.lerp(tmp.copy(camPerch).addScaledVector(tmp2.copy(camPerch).sub(lookAt).normalize(), sp.size.length * 1.5), 1 - Math.exp(-dt * 2));
    camera.lookAt(lookAt);
    camera.fov = damp(camera.fov, baseFov, 3, dt);
    camera.updateProjectionMatrix();
    if (!airborne || fc.state === 'landing') camMode = 'return';
    return;
  }
  if (camMode === 'follow' || (airborne && camMode === 'orbit')) {
    camMode = 'follow';
    controls.enabled = false;
    // a tracking shot: behind and beside the bird, a few spans back, leading it a little
    const p = tmp2.copy(bird.root.position).addScaledVector(fc.vel, 0.06);
    lookAt.lerp(p, 1 - Math.exp(-dt * 16));
    // the heading the camera keeps to turns slowly; its distance is held exactly (no lag)
    if (fc.vel.lengthSq() > 0.04) camHeading.lerp(tmp.copy(fc.vel).setY(0).normalize(), 1 - Math.exp(-dt * 1.4)).normalize();
    const v = camHeading;
    const side = new THREE.Vector3(-v.z, 0, v.x);
    const D = Math.max(sp.size.span * 3.2, sp.size.length * 5);
    const want = new THREE.Vector3().copy(bird.root.position).addScaledVector(v, -D * 0.75).addScaledVector(side, D * 0.7).add(new THREE.Vector3(0, D * 0.22, 0));
    followIn = Math.min(1, followIn + dt / 0.9);
    camera.position.lerp(want, followIn < 1 ? 1 - Math.exp(-dt * 5) : 1);
    camera.lookAt(lookAt);
    camera.fov = damp(camera.fov, 34, 3, dt);
    camera.updateProjectionMatrix();
  } else if (camMode === 'return') {
    followIn = 0;
    const f = bird.headPosition(tmp);
    lookAt.lerp(f, 1 - Math.exp(-dt * (airborne ? 12 : 4)));
    camera.position.lerp(camPerch, 1 - Math.exp(-dt * (airborne ? 1.6 : 3)));
    camera.lookAt(lookAt);
    camera.fov = damp(camera.fov, baseFov, 4, dt);
    camera.updateProjectionMatrix();
    camera.position.y = Math.max(camera.position.y, camPerch.y - sp.size.length * 2);
    if (!airborne && camera.position.distanceTo(camPerch) < sp.size.length * 0.05) {
      camMode = 'orbit';
      controls.target.copy(lookAt);
      controls.enabled = true;
    }
  } else {
    controls.enabled = true;
    // the orbit follows the bird gently (it hops, the branch sways)
    const head = bird.headPosition(tmp).add(new THREE.Vector3(0, -sp.size.length * 0.12, 0));
    controls.target.lerp(head, 1 - Math.exp(-dt * 2));
  }
}
renderer.setAnimationLoop((now) => {
  timer.update(now);
  const raw = Math.min(timer.getDelta(), 1 / 15);
  frameTimes.push(raw);
  if (frameTimes.length > 90) frameTimes.shift();
  const dt = paused ? 0 : raw;
  sky.position.copy(camera.position);
  if (sceneName === 'feathers') {
    inspector.update(dt);
    renderer.render(inspector.scene, inspector.camera);
  } else {
    if (branch) branch.update(dt * timeScale);
    if (sceneName === 'perch' && fc) {
      fc.update(dt);
      if (lapTimer > 0 && (lapTimer -= dt * timeScale) <= 0) land();
      if (hoverTimer > 0 && (hoverTimer -= dt * timeScale) <= 0) land();
      // it calls on its own now and then (the recording, softer; the synthesised song if none)
      if (fc.state === 'perched' && audio.ctx && !audio.muted && (songTimer -= dt) <= 0) {
        matingCall({ gain: 0.45 });
        songTimer = 14 + Math.random() * 16;
      }
      const st = fc.state;
      if (st !== lastState) { lastState = st; renderInfo(); renderBar(); }
    }
    if (sceneName === 'flock') for (const f of flocks) f.update(dt, camera);
    updateCamera(dt);
    // never let a follow shot sink into the hills (a low flyer pulls the camera down)
    const floor = Math.max(heightAt(camera.position.x, camera.position.z), -0.35) + 0.25; // ground or lake
    if (camera.position.y < floor) { camera.position.y = floor; if (!controls.enabled) camera.lookAt(lookAt); }
    if (controls.enabled) controls.update();
    // the Lab look for close-ups on the branch; flights (the tracking shot) and the flock over the meadow
    const labNow = look === 'lab' && sceneName === 'perch' && !!bird && camMode !== 'follow';
    showLook(labNow ? 'lab' : 'meadow');
    if (branch) for (const m of branch.extras) m.visible = !labNow;
    if (labNow) {
      lab.update(dt * timeScale, camera, bird.root.position, Math.max(bird.species.size.length, 0.06), bird.headPosition(tmp));
      lab.render(scene, camera);
    } else if (composer) {
      bokeh.enabled = useBokeh && sceneName === 'perch' && !!bird;
      if (bokeh.enabled) {
        // focus on the bird; the aperture opens as the lens zooms in on a flying bird
        const d = camera.position.distanceTo(bird.headPosition(tmp));
        bokeh.uniforms.focus.value = d;
        bokeh.uniforms.aperture.value = 0.00022 / Math.max(0.05, bird.species.size.length) * (30 / camera.fov);
      }
      composer.render(dt);
    } else renderer.render(scene, camera);
  }
  audio.update(dt);
  if (frameTimes.length % 15 === 0) $('#fps').textContent = `${fps().toFixed(0)} fps`;
});
function fps() {
  const n = frameTimes.length;
  return n ? n / frameTimes.reduce((a, b) => a + b, 0) : 0;
}

// ------------------------------------------------------------------ start
renderSpecies();
buildPerch(speciesId);
setScene(sceneName);
document.body.classList.remove('loading');
if (params.has('clean')) document.body.classList.add('clean');
if (!params.has('nohelp')) help.openFirstTime();

window.aviary = {
  get scene() { return sceneName; },
  get species() { return speciesId; },
  get state() { return fc?.state; },
  get bird() { return bird; },
  get fc() { return fc; },
  get flocks() { return flocks; },
  get branch() { return branch; },
  get birdCount() { return sceneName === 'flock' ? flocks.reduce((n, f) => n + f.members.length, 0) : 1; },
  quality: Q.name,
  renderer, camera, controls, inspector,
  fps,
  get look() { return look; },
  lab,
  // (the kit itself, for tools and tests poking at species and rig constants)
  kit: birdKit,
  setSpecies, setScene, flush, hover, land, sing, matingCall, ruffle, preen, hop, setSlow, cycleFlockCam, setLook, audio,
  ready: true,
};
