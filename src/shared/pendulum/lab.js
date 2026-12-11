/**
 * Pendulum lab — this platform's Codevember 2026 / 18 ("Pendulum"): two chrome
 * pendulums swinging through a procedural Gothic cathedral, sunlight through
 * stained glass, a mirror floor, and a tour that walks you through it all.
 *
 * WebGPURenderer + TSL like every new thing here — it drops to its own WebGL2
 * backend by itself where WebGPU is missing. The floor mirror is a TSL
 * reflector node (cathedral.js wires it into the floor material); the sky is
 * SkyMesh, baked to an environment map with PMREM so the chrome has something
 * to reflect; the sun is one shadow-casting directional light on SUN_DIR, the
 * same vector the fake volumetric shafts run along.
 *
 * Controls follow the codevember page: drag to look, WASD/arrows to walk,
 * Space to pause, R to (re)join the tour, M for sound, H to hide the UI.
 * Page: /pendulum-lab.html. Proof of the threejs-rendering skill.
 */
import * as THREE from 'three/webgpu';
import { reflector } from 'three/tsl';
import { SkyMesh } from 'three/addons/objects/SkyMesh.js';
import { createCathedral, NAVE, SUN_DIR } from './cathedral.js';
import { createPendulums } from './pendulum.js';
import { createSound } from './sound.js';

/** Seconds for one full tour loop. */
export const TOUR_PERIOD = 110;

const MOVE_CODES = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight']);
const v = (x, y, z) => new THREE.Vector3(x, y, z);
const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export async function startExperiment() {
  const canvas = document.querySelector('canvas');
  const status = document.querySelector('#status');
  const badge = document.querySelector('#badge');
  const timerEl = document.querySelector('#tour-time');

  const renderer = new THREE.WebGPURenderer({ canvas, antialias: true, powerPreference: 'high-performance', forceWebGL: new URLSearchParams(location.search).has('webgl') });
  await renderer.init();
  renderer.toneMapping = THREE.ACESFilmicToneMapping; // filmic: sunlit glass rolls off, it doesn't clip
  renderer.toneMappingExposure = 0.95;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setSize(innerWidth, innerHeight);
  badge.textContent = `${renderer.backend?.isWebGPUBackend ? 'WebGPU' : 'WebGL2'} · three r185`;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 400);
  camera.rotation.order = 'YXZ';

  // ── sky, environment, sun ──
  const sky = new SkyMesh();
  sky.scale.setScalar(100);
  sky.turbidity.value = 4;
  sky.rayleigh.value = 1.4;
  sky.mieCoefficient.value = 0.004;
  sky.mieDirectionalG.value = 0.85;
  sky.sunPosition.value.copy(SUN_DIR).multiplyScalar(90);
  const skyScene = new THREE.Scene();
  skyScene.add(sky);
  sky.showSunDisc.value = false; // the sun disc would smear the environment map
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRT = pmrem.fromScene(skyScene, 0, 1, 500);
  sky.showSunDisc.value = true;
  pmrem.dispose();
  scene.add(sky);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.25;
  // A whisper of warm fog so the far end of the nave recedes instead of flattening.
  scene.fog = new THREE.Fog(0x241d15, 26, 95);

  const sun = new THREE.DirectionalLight(0xffe3bd, 6.5);
  sun.position.copy(SUN_DIR).multiplyScalar(80);
  sun.target.position.set(0, 4, 0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 20, far: 170 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);
  // A warm-neutral fill so the shade side of the nave reads as dusk, not as
  // blue water: the vault shadows the floor, and a blue fill here is what
  // turned the mirror floor into a blue pool.
  scene.add(new THREE.HemisphereLight(0xa8a49a, 0x40342a, 0.16));

  // ── the building, its floor a mirror ──
  const mirror = reflector({ resolutionScale: 0.5, generateMipmaps: true, bounces: false });
  const cat = createCathedral({ reflectorNode: mirror });
  scene.add(cat.group);

  // ── the pendulums, and the room's voice ──
  const pendulums = createPendulums();
  scene.add(pendulums.group);
  const sound = createSound();

  // ── the tour: a slow walk down the nave, with paired look-at targets ──
  const tourPos = new THREE.CatmullRomCurve3([
    v(0, 2.0, -21.5), v(0, 1.9, -12), v(1.5, 2.2, -4), v(0, 3.2, 1.5),
    v(-3.5, 2.6, 4), v(-2, 2.2, 12), v(2.5, 2.0, 17), v(4.5, 2.2, 8), v(2, 2.0, -6)
  ], true, 'catmullrom', 0.5);
  const tourLook = new THREE.CatmullRomCurve3([
    v(0, 4.5, -6), v(0, 8, 0), v(0, 9, 0), v(0, 9, 0),
    v(0, 9, 0), v(0, 13, 24), v(0, 13, 24), v(0, 10, -6), v(0, 12, -24)
  ], true, 'catmullrom', 0.5);

  let mode = 'tour';   // 'tour' | 'free'
  let paused = false;
  let tourT = 0;
  let t = 0;           // scene time: pendulums, dust
  let yaw = 0, pitch = 0;
  const keys = new Set();
  const lookSmooth = tourLook.getPointAt(0);
  const fwd = new THREE.Vector3();
  camera.position.copy(tourPos.getPointAt(0));
  camera.lookAt(lookSmooth);

  /** Hand the camera to the visitor: derive yaw/pitch from wherever the tour left it. */
  const toFree = () => {
    if (mode === 'free') return;
    mode = 'free';
    camera.getWorldDirection(fwd);
    yaw = Math.atan2(-fwd.x, -fwd.z);
    pitch = Math.asin(THREE.MathUtils.clamp(fwd.y, -1, 1));
  };

  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    let lx = e.clientX, ly = e.clientY, moved = 0;
    const move = (ev) => {
      moved += Math.abs(ev.clientX - lx) + Math.abs(ev.clientY - ly);
      if (moved > 3) toFree();
      if (mode === 'free') {
        yaw -= (ev.clientX - lx) * 0.0026;
        pitch = THREE.MathUtils.clamp(pitch - (ev.clientY - ly) * 0.0026, -1.2, 1.2);
      }
      lx = ev.clientX; ly = ev.clientY;
    };
    const up = () => {
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', up);
    };
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
  });

  addEventListener('keydown', (e) => {
    if (e.code === 'Space') { paused = !paused; e.preventDefault(); return; }
    if (e.code === 'KeyR') { mode = 'tour'; return; }
    if (e.code === 'KeyH') { document.body.classList.toggle('bare'); return; }
    if (e.code === 'KeyM') {
      const on = sound.toggle();
      badge.textContent = badge.textContent.replace(/ · sound( on)?$/, '') + (on ? ' · sound on' : '');
      return;
    }
    if (MOVE_CODES.has(e.code)) { keys.add(e.code); toFree(); e.preventDefault(); }
  });
  addEventListener('keyup', (e) => keys.delete(e.code));

  /** WASD walking at eye height, clamped to the nave. Shift to hurry. */
  function walk(dt) {
    const speed = (keys.has('ShiftLeft') || keys.has('ShiftRight')) ? 9 : 4.5;
    let f = 0, r = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) f += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) f -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) r += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) r -= 1;
    if (!f && !r) return;
    const sy = Math.sin(yaw), cy = Math.cos(yaw);
    // forward = (−sin yaw, 0, −cos yaw); right = (cos yaw, 0, −sin yaw)
    camera.position.x += (-sy * f + cy * r) * speed * dt;
    camera.position.z += (-cy * f - sy * r) * speed * dt;
    camera.position.x = THREE.MathUtils.clamp(camera.position.x, -6.6, 6.6);
    camera.position.z = THREE.MathUtils.clamp(camera.position.z, -22.8, 22.8);
    camera.position.y = NAVE.eyeHeight;
  }

  // ── the tick-tock: fire when a bob changes direction near an extreme ──
  const prevAngle = [0, 0], prevDelta = [0, 0];
  function ticks(angles) {
    angles.forEach((a, i) => {
      const d = a - prevAngle[i];
      if (Math.abs(a) > 0.12 && prevDelta[i] !== 0 && Math.sign(d) !== Math.sign(prevDelta[i])) {
        sound.tick(0.6 + Math.min(1, Math.abs(a)) * 0.6);
      }
      prevDelta[i] = d;
      prevAngle[i] = a;
    });
  }

  // ── the frame loop ──
  let last = performance.now() / 1000;
  let firstFrame = true;
  renderer.setAnimationLoop(() => {
    const now = performance.now() / 1000;
    const dt = Math.min(now - last, 0.05);
    last = now;
    if (!paused) {
      t += dt;
      if (mode === 'tour') tourT += dt;
      cat.updateDust(t);
    }
    ticks(pendulums.update(t));
    if (mode === 'tour') {
      const u = (((tourT % TOUR_PERIOD) + TOUR_PERIOD) % TOUR_PERIOD) / TOUR_PERIOD;
      const k = 1 - Math.exp(-dt * 2.5); // exponential catch-up: smooth on R, no snap
      camera.position.lerp(tourPos.getPointAt(u), k);
      lookSmooth.lerp(tourLook.getPointAt(u), k);
      camera.lookAt(lookSmooth);
    } else {
      walk(dt);
      camera.rotation.set(pitch, yaw, 0);
    }
    timerEl.textContent = fmtTime(((tourT % TOUR_PERIOD) + TOUR_PERIOD) % TOUR_PERIOD);
    renderer.render(scene, camera);
    if (firstFrame) {
      firstFrame = false;
      setTimeout(() => status.classList.add('done'), 250);
    }
  });

  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  });

  // A handle for the e2e checks and for poking at the scene from the console.
  window.pendulumLab = { renderer, scene, camera, cat, pendulums, sky, sun, THREE };
}