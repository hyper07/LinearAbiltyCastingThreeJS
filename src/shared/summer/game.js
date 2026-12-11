/**
 * Summer Afternoon — this platform's answer to summer-afternoon.vlucendo.com
 * (Vicente Lucendo's "Summer Afternoon", a WebGL experiment): a straw-hat boy
 * walks a procedural low-poly seaside suburb on a lazy afternoon. WASD or the
 * arrows to walk, Shift to run, Space to jump, drag to orbit the camera and
 * the wheel to dolly it; five postcards hide around the village (the demo's
 * "0/5" counter), and finding all five keeps the afternoon.
 *
 * WebGL2 renderer with the examples' post chain — bloom for the sun on white
 * walls, a bokeh pass focused on the player for the afternoon softness — and
 * one warm shadow-casting sun that follows the walker so the village keeps
 * shadowing them. Everything is procedural: world.js builds the village,
 * boy.js the kid, npcs.js the other life, audio.js the sound (no files).
 *
 * Page: /summer-afternoon.html.
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { BokehPass } from 'three/examples/jsm/postprocessing/BokehPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import '@fontsource-variable/nunito/wght.css';
import { createWorld, BOUNDS } from './world.js';
import { createBoy, BOY_PALETTES } from './boy.js';
import { createNpcs } from './npcs.js';
import { createFollowCamera } from './camera.js';
import { createCollectibles, POSTCARDS } from './collect.js';
import { createSummerSound } from './audio.js';

const WALK_SPEED = 2.6;
const RUN_SPEED = 4.6;
const JUMP_SPEED = 4.9;
const GRAVITY = 12;
const MOVE_CODES = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight']);
const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export async function startSummer() {
  const canvas = document.querySelector('canvas');
  const status = document.querySelector('#status');
  const badge = document.querySelector('#badge');
  const counter = document.querySelector('#counter');
  const card = document.querySelector('#card');
  const cardTime = document.querySelector('#card-time');
  const albumGrid = document.querySelector('#album-grid');
  const overlays = ['album', 'info', 'card'].map((id) => document.getElementById(id));

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  badge.textContent = `WebGL2 · three r${THREE.REVISION}`;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xd3e4d8, 110, 300);
  const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 420);
  camera.position.set(0, 2.4, 15);

  // ── light: a warm sun that follows the walker, sky fill from the hemisphere ──
  const hemi = new THREE.HemisphereLight(0xbfe0f0, 0x86a86a, 0.5);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffe6c0, 3.0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -26;
  sun.shadow.camera.right = 26;
  sun.shadow.camera.top = 26;
  sun.shadow.camera.bottom = -26;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 110;
  sun.shadow.bias = -0.0006;
  scene.add(sun, sun.target);

  const world = createWorld(scene);
  const npcs = createNpcs(scene);
  const collect = createCollectibles(scene);
  const boy = createBoy(BOY_PALETTES[0]);
  scene.add(boy.group);
  const cam = createFollowCamera(camera, canvas);

  // ── post: bloom for the sun on the white walls, bokeh on the player ──
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.12, 0.5, 0.9));
  const bokeh = new BokehPass(scene, camera, { focus: 5, aperture: 0.002, maxblur: 0.008 });
  composer.addPass(bokeh);
  composer.addPass(new OutputPass());

  // ── the player ──
  const pos = new THREE.Vector3(0, 0, 10);
  let vy = 0;
  let grounded = true;
  let heading = Math.PI;
  let speed = 0;
  let stepAcc = 0;
  let t = 0;
  let startedAt = performance.now();
  let won = false;
  const keys = new Set();
  const sound = createSummerSound();

  // ── UI: counter, album, info, win card ──
  const slots = POSTCARDS.map((spec) => {
    const el = document.createElement('div');
    el.className = 'slot';
    el.textContent = spec.name;
    albumGrid.append(el);
    return el;
  });
  const cssColor = (n) => `#${n.toString(16).padStart(6, '0')}`;
  function refreshAlbum() {
    collect.items.forEach((it, i) => {
      slots[i].classList.toggle('filled', it.collected);
      slots[i].style.background = it.collected ? cssColor(it.spec.color) : '';
      slots[i].style.color = it.collected ? '#fffdf8' : '';
    });
  }
  function refreshCounter() {
    counter.textContent = `${collect.count()}/5`;
  }
  refreshAlbum();
  refreshCounter();

  const showOverlay = (id) => {
    for (const el of overlays) el.classList.toggle('show', el.id === id && !el.classList.contains('show'));
  };
  const hideOverlays = () => overlays.forEach((el) => el.classList.remove('show'));

  const soundBtn = document.querySelector('#btn-sound');
  const toggleSound = () => {
    const muted = sound.toggleMute();
    soundBtn.style.opacity = muted ? '0.45' : '1';
  };
  soundBtn.addEventListener('click', () => { sound.unlock(); toggleSound(); });
  document.querySelector('#btn-album').addEventListener('click', () => showOverlay('album'));
  document.querySelector('#btn-info').addEventListener('click', () => showOverlay('info'));

  function restart() {
    collect.reset();
    refreshAlbum();
    refreshCounter();
    won = false;
    card.classList.remove('show');
    startedAt = performance.now();
  }

  // ── input ──
  window.addEventListener('keydown', (e) => {
    sound.unlock();
    if (e.code === 'Space') {
      e.preventDefault();
      if (grounded) { grounded = false; vy = JUMP_SPEED; }
    } else if (e.code === 'KeyM') toggleSound();
    else if (e.code === 'KeyH') document.body.classList.toggle('bare');
    else if (e.code === 'KeyR') restart();
    else if (e.code === 'Escape') hideOverlays();
    else if (MOVE_CODES.has(e.code)) keys.add(e.code);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  canvas.addEventListener('pointerdown', () => sound.unlock());

  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
    composer.setSize(innerWidth, innerHeight);
  });

  // ── loop ──
  const clock = new THREE.Clock();
  const fwd = new THREE.Vector3();
  const right = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const head = new THREE.Vector3();
  let first = true;

  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 1 / 20);
    t += dt;

    // camera-relative movement
    camera.getWorldDirection(fwd);
    fwd.y = 0;
    fwd.normalize();
    right.crossVectors(fwd, camera.up).normalize();
    const iz = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
    const ix = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
    dir.set(0, 0, 0).addScaledVector(fwd, iz).addScaledVector(right, ix);
    const moving = dir.lengthSq() > 0;
    if (moving) {
      dir.normalize();
      const want = Math.atan2(dir.x, dir.z);
      let diff = want - heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      heading += diff * Math.min(1, dt * 12);
    }
    const target = moving ? (keys.has('ShiftLeft') || keys.has('ShiftRight') ? RUN_SPEED : WALK_SPEED) : 0;
    speed = THREE.MathUtils.lerp(speed, target, 1 - Math.exp(-dt * 10));
    if (moving) pos.addScaledVector(dir, speed * dt);

    // solids push out, the village bounds hold
    for (const c of world.colliders) {
      const dx = pos.x - c.x, dz = pos.z - c.z;
      const r = c.r + 0.32;
      const d = Math.hypot(dx, dz);
      if (d < r && d > 1e-4) {
        pos.x = c.x + (dx / d) * r;
        pos.z = c.z + (dz / d) * r;
      }
    }
    pos.x = THREE.MathUtils.clamp(pos.x, BOUNDS.minX, BOUNDS.maxX);
    pos.z = THREE.MathUtils.clamp(pos.z, BOUNDS.minZ, BOUNDS.maxZ);

    if (!grounded) {
      vy -= GRAVITY * dt;
      pos.y += vy * dt;
      if (pos.y <= 0) { pos.y = 0; vy = 0; grounded = true; }
    }
    if (grounded && speed > 0.6) {
      stepAcc += speed * dt;
      if (stepAcc > 0.85) { stepAcc = 0; sound.step(); }
    }

    boy.group.position.copy(pos);
    boy.group.rotation.y = heading;
    boy.update(dt, { speed, grounded, moving: speed > 0.4 });

    npcs.update(dt, t);
    world.clouds.position.x += dt * 0.25;
    if (world.clouds.position.x > 60) world.clouds.position.x = -60;

    const found = collect.update(dt, t, pos);
    if (found.length) {
      sound.chime();
      refreshAlbum();
      refreshCounter();
      if (collect.count() === POSTCARDS.length && !won) {
        won = true;
        cardTime.textContent = fmtTime((performance.now() - startedAt) / 1000);
        card.classList.add('show');
      }
    }

    sun.position.set(pos.x - 26, 30, pos.z + 12);
    sun.target.position.set(pos.x, 0, pos.z);
    cam.update(dt, t, pos, heading, speed > 0.4);
    head.set(pos.x, pos.y + 1.15, pos.z);
    bokeh.uniforms['focus'].value = camera.position.distanceTo(head);
    sound.update(t);

    composer.render();
    if (first) {
      first = false;
      status.classList.add('done');
    }
  });
}