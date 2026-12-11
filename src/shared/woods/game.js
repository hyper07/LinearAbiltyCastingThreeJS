/**
 * Rainy Woods — this platform's answer to rainyworlds.com (mkcuriosity's
 * "Rainy Worlds", scene: woods): an ambient first-person walk in the rain,
 * with a little game inside it. Seven wisps are hidden in the forest; walk
 * into one to light it (a hum swells as you near it, a pentatonic note plays
 * when you find it). Light all seven and the rain stops — fog thins, a warm
 * sun rises, and the page shows how long you took.
 *
 * WebGPURenderer + TSL like the pendulum lab, dropping to its own WebGL2
 * backend where WebGPU is missing (`?webgl=1` forces that). The overcast look
 * is a vertex-coloured gradient sphere baked to an environment with PMREM, so
 * the puddles and the wet ground have something cold to reflect; one
 * shadow-casting light follows the walker so the canopy keeps shadowing them.
 *
 * Controls follow the site: click to lock the mouse and look, WASD to walk,
 * Shift to run, M for sound, H to hide the UI, R to walk it again, 1/2/3 for
 * quality. Page: /rainy-woods.html.
 */
import * as THREE from 'three/webgpu';
import { WORLD, createForest, groundY, glowTexture, wispLayout } from './forest.js';
import { createRain } from './rain.js';
import { createWoodsSound } from './sound.js';

/** Eye height above the ground function, and the two walking speeds. */
export const EYE = 1.62;
export const WALK_SPEED = 4.2;
export const RUN_SPEED = 8.4;

/** Quality presets: pixel ratio, rain density, shadows, mist sheets. */
export const QUALITY = {
  low: { pixelRatio: 0.75, rain: 0.45, shadows: false, mist: 4 },
  medium: { pixelRatio: 1.25, rain: 0.75, shadows: true, mist: 7 },
  high: { pixelRatio: 2, rain: 1, shadows: true, mist: 9 },
};

const MOVE_CODES = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight']);
const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export async function startWoods() {
  const canvas = document.querySelector('canvas');
  const status = document.querySelector('#status');
  const badge = document.querySelector('#badge');
  const card = document.querySelector('#card');
  const wispsEl = document.querySelector('#wisps');

  const renderer = new THREE.WebGPURenderer({ canvas, antialias: true, powerPreference: 'high-performance', forceWebGL: new URLSearchParams(location.search).has('webgl') });
  await renderer.init();
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setSize(innerWidth, innerHeight);
  badge.textContent = `${renderer.backend?.isWebGPUBackend ? 'WebGPU' : 'WebGL2'} · three r185`;

  const scene = new THREE.Scene();
  const FOG = 0x8fa2a9;
  scene.background = new THREE.Color(FOG);
  scene.fog = new THREE.FogExp2(FOG, 0.012);
  const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 320);
  camera.rotation.order = 'YXZ';

  // ── overcast environment: a gradient sphere baked with PMREM ──
  const envScene = new THREE.Scene();
  const envGeo = new THREE.SphereGeometry(60, 20, 14);
  const ep = envGeo.attributes.position;
  const ecol = new Float32Array(ep.count * 3);
  const top = new THREE.Color(0x9fb2ba), bottom = new THREE.Color(0x2c332c), tmp = new THREE.Color();
  for (let i = 0; i < ep.count; i++) {
    tmp.copy(bottom).lerp(top, THREE.MathUtils.clamp(ep.getY(i) / 60 * 0.5 + 0.5, 0, 1));
    ecol.set([tmp.r, tmp.g, tmp.b], i * 3);
  }
  envGeo.setAttribute('color', new THREE.BufferAttribute(ecol, 3));
  envScene.add(new THREE.Mesh(envGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRT = pmrem.fromScene(envScene, 0, 1, 200);
  pmrem.dispose();
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.3;

  const hemi = new THREE.HemisphereLight(0xb9c7cd, 0x39423a, 0.35);
  scene.add(hemi);
  // The cool key light follows the walker: the canopy keeps shadowing them.
  const key = new THREE.DirectionalLight(0xcfd8dc, 0.45);
  key.position.set(24, 40, 14);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 5, far: 120 });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.bias = -0.0005;
  key.shadow.normalBias = 0.04;
  scene.add(key, key.target);
  // The win's warm sun, off until the last wisp lights.
  const warm = new THREE.DirectionalLight(0xffd9a4, 0);
  warm.position.set(-30, 34, -18);
  scene.add(warm, warm.target);

  // ── the woods, the rain, the voice ──
  const forest = createForest();
  scene.add(forest.group);
  const rain = createRain();
  scene.add(rain.group);
  const sound = createWoodsSound();

  // ── the seven wisps ──
  const haloMap = glowTexture('rgba(255,214,150,0.95)');
  const wisps = wispLayout(20261210).map((w, i) => {
    const group = new THREE.Group();
    group.position.set(w.x, w.y, w.z);
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.09, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0x1a1208, emissive: 0xffd9a0, emissiveIntensity: 0.35, roughness: 0.4 })
    );
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloMap, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending }));
    halo.scale.setScalar(0.8);
    const light = new THREE.PointLight(0xffc27a, 0, 10, 2);
    group.add(core, halo, light);
    scene.add(group);
    return { ...w, group, core, halo, light, lit: false, dot: null };
  });
  wisps.forEach((w, i) => {
    const dot = document.createElement('i');
    wispsEl.appendChild(dot);
    w.dot = dot;
  });

  // ── controls: pointer lock when clicked, drag-look otherwise ──
  let yaw = 0.6, pitch = -0.05;
  const keys = new Set();
  let locked = false;
  document.addEventListener('pointerlockchange', () => { locked = document.pointerLockElement === canvas; });
  canvas.addEventListener('click', () => { sound.start(); canvas.requestPointerLock?.(); });
  canvas.addEventListener('pointerdown', (e) => {
    sound.start();
    canvas.setPointerCapture(e.pointerId);
    let lx = e.clientX, ly = e.clientY;
    const move = (ev) => {
      if (locked) return;
      yaw -= (ev.clientX - lx) * 0.0032;
      pitch = THREE.MathUtils.clamp(pitch - (ev.clientY - ly) * 0.0032, -1.25, 1.25);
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
  addEventListener('mousemove', (e) => {
    if (!locked) return;
    yaw -= e.movementX * 0.0026;
    pitch = THREE.MathUtils.clamp(pitch - e.movementY * 0.0026, -1.25, 1.25);
  });

  addEventListener('keydown', (e) => {
    if (e.code === 'KeyM') { badge.textContent = badge.textContent.replace(/ · sound( on)?$/, '') + (sound.toggle() ? ' · sound on' : ''); return; }
    if (e.code === 'KeyH') { document.body.classList.toggle('bare'); return; }
    if (e.code === 'KeyR') { reset(); return; }
    if (e.code === 'Digit1') setQuality('low');
    if (e.code === 'Digit2') setQuality('medium');
    if (e.code === 'Digit3') setQuality('high');
    if (MOVE_CODES.has(e.code)) { keys.add(e.code); e.preventDefault(); }
  });
  addEventListener('keyup', (e) => keys.delete(e.code));

  // ── quality: pixel ratio, rain density, shadows, mist ──
  let quality = 'medium';
  function setQuality(name) {
    if (!QUALITY[name]) return;
    quality = name;
    const q = QUALITY[name];
    renderer.setPixelRatio(Math.min(devicePixelRatio, q.pixelRatio));
    renderer.shadowMap.enabled = q.shadows;
    key.castShadow = q.shadows;
    scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; });
    rain.curtains.forEach((c) => { c.mesh.count = Math.floor(c.count * q.rain); });
    rain.mists.forEach((m, i) => { m.s.visible = i < q.mist; });
    document.querySelectorAll('#quality button').forEach((b) => b.classList.toggle('on', b.dataset.q === name));
  }
  document.querySelectorAll('#quality button').forEach((b) => b.addEventListener('click', () => { sound.start(); setQuality(b.dataset.q); }));
  setQuality('medium');

  // ── the walker: WASD at eye height, head-bob, trunk collision, bounds ──
  let bobT = 0, moveK = 0;
  const pos = new THREE.Vector3(0, 0, 14);
  function walk(dt) {
    let f = 0, r = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) f += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) f -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) r += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) r -= 1;
    const running = keys.has('ShiftLeft') || keys.has('ShiftRight');
    const moving = f !== 0 || r !== 0;
    const speed = running ? RUN_SPEED : WALK_SPEED;
    moveK += ((moving ? 1 : 0) - moveK) * Math.min(1, dt * 8);
    if (moving) {
      const sy = Math.sin(yaw), cy = Math.cos(yaw);
      pos.x += (-sy * f + cy * r) * speed * dt;
      pos.z += (-cy * f - sy * r) * speed * dt;
      bobT += dt * speed * 1.55;
    }
    // Trunks push the walker out; the world edge closes in.
    for (const t of forest.trees) {
      const dx = pos.x - t.x, dz = pos.z - t.z;
      const d2 = dx * dx + dz * dz;
      const min = t.r + 0.45;
      if (d2 < min * min && d2 > 1e-6) {
        const d = Math.sqrt(d2);
        pos.x = t.x + (dx / d) * min;
        pos.z = t.z + (dz / d) * min;
      }
    }
    const rad = Math.hypot(pos.x, pos.z);
    if (rad > WORLD.radius - 3) {
      pos.x *= (WORLD.radius - 3) / rad;
      pos.z *= (WORLD.radius - 3) / rad;
    }
    camera.position.set(pos.x, groundY(pos.x, pos.z) + EYE + Math.sin(bobT) * 0.05 * moveK, pos.z);
    key.position.set(pos.x + 24, 40, pos.z + 14);
    key.target.position.set(pos.x, 0, pos.z);
    warm.position.set(pos.x - 30, 34, pos.z - 18);
    warm.target.position.set(pos.x, 0, pos.z);
  }

  // ── the game: light the wisps, then the rain stops ──
  let litCount = 0;
  let winT = -1;                 // <0 until the last wisp; then 0..1
  let elapsed = 0;
  function collect() {
    for (const w of wisps) {
      if (w.lit) continue;
      const dx = camera.position.x - w.x, dz = camera.position.z - w.z;
      const dy = camera.position.y - w.group.position.y;
      if (dx * dx + dz * dz + dy * dy < 1.6 * 1.6) {
        w.lit = true;
        litCount++;
        w.dot.classList.add('lit');
        sound.chime(w.note);
      }
    }
    // The win check lives outside the loop: litAll() (the debug handle) lights
    // wisps without walking into them, and the ramp must start either way.
    if (litCount === wisps.length && winT < 0) { winT = 0; card.classList.add('show'); }
    // The hum swells near the closest unlit wisp.
    let nearest = Infinity;
    for (const w of wisps) {
      if (w.lit) continue;
      nearest = Math.min(nearest, Math.hypot(camera.position.x - w.x, camera.position.z - w.z));
    }
    sound.setProximity(nearest === Infinity ? 0 : THREE.MathUtils.clamp(1 - (nearest - 1.6) / 7, 0, 1));
  }

  function reset() {
    litCount = 0;
    winT = -1;
    elapsed = 0;
    card.classList.remove('show');
    wisps.forEach((w) => { w.lit = false; w.dot.classList.remove('lit'); });
    pos.set(0, 0, 14);
    yaw = 0.6; pitch = -0.05;
    rain.setIntensity(1);
    sound.setRain(1);
    scene.fog.density = 0.012;
    warm.intensity = 0;
    hemi.intensity = 0.35;
    renderer.toneMappingExposure = 1.0;
  }

  /** The win ramp: rain out, fog thin, warm sun up, exposure up. */
  function winStep(dt) {
    if (winT < 0) return;
    winT = Math.min(1, winT + dt / 7);
    const k = winT * winT * (3 - 2 * winT);   // smoothstep
    rain.setIntensity(1 - k);
    sound.setRain(1 - k);
    scene.fog.density = 0.012 - 0.007 * k;
    warm.intensity = 3.4 * k;
    hemi.intensity = 0.35 + 0.3 * k;
    renderer.toneMappingExposure = 1.0 + 0.14 * k;
    if (winT >= 1) card.querySelector('#card-time').textContent = fmtTime(elapsed);
  }

  // ── the frame loop ──
  let t = 0;
  let last = performance.now() / 1000;
  let firstFrame = true;
  renderer.setAnimationLoop(() => {
    const now = performance.now() / 1000;
    const dt = Math.min(now - last, 0.05);
    last = now;
    t += dt;
    elapsed += dt;
    forest.updateSway(t);
    walk(dt);
    camera.rotation.set(pitch, yaw, 0);
    for (const w of wisps) {
      w.group.position.y = w.y + Math.sin(t * 1.3 + w.phase) * w.hover;
      if (w.lit) {
        w.core.material.emissiveIntensity = 2.6;
        w.halo.material.opacity = 0.6;
        w.halo.scale.setScalar(0.95 + Math.sin(t * 2.2) * 0.06);
        w.light.intensity = 1.5;
      } else {
        w.core.material.emissiveIntensity = 0.35 + Math.sin(t * 2 + w.phase) * 0.12;
        w.halo.material.opacity = 0.22 + Math.sin(t * 2 + w.phase) * 0.07;
      }
    }
    collect();
    winStep(dt);
    rain.update(t, dt, camera.position.x, camera.position.z, groundY);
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
  window.rainyWoods = {
    renderer, scene, camera, forest, rain, sound, wisps, THREE,
    litAll: () => wisps.forEach((w) => { if (!w.lit) { w.lit = true; litCount++; w.dot.classList.add('lit'); } }),
    place: (x, z, y = yaw, p = pitch) => { pos.set(x, 0, z); yaw = y; pitch = p; },
    state: () => ({ litCount, winT, quality, pos: pos.toArray() }),
  };
}