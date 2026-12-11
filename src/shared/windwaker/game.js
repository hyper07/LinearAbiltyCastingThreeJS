/**
 * Wind Waker JS — this platform's answer to Robin Payot's fan recreation of
 * The Wind Waker's ocean (wind-waker-threejs.com): sail a skiff between
 * palm isles on a banded cel-shaded sea, collect the rupees, or play the
 * site's two modes — free exploration and a timed rupee game. The compass in
 * the corner turns with the helm, the rupee counter fills, and the gulls cry.
 *
 * Controls: W / ↑ sail, S / ↓ reverse, A D / ← → steer, C camera, drag to
 * look, M sound, H hide, R back to the start.
 * Page: /windwaker.html.
 */
import * as THREE from 'three';
import '@fontsource-variable/nunito/wght.css';
import { createSea } from './sea.js';
import { createBoat } from './boat.js';
import { createIslands } from './islands.js';
import { createOceanSound } from './audio.js';

export async function startWindwaker() {
  const canvas = document.querySelector('canvas');
  const status = document.querySelector('#status');
  const badge = document.querySelector('#badge');
  const modeOverlay = document.querySelector('#mode');
  const rupeeEl = document.querySelector('#rupees');
  const timerEl = document.querySelector('#timer');
  const rotor = document.querySelector('#compass-rotor');
  const end = document.querySelector('#end');
  const endScore = document.querySelector('#end-score');

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  badge.textContent = `WebGL2 · three r${THREE.REVISION}`;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xd6e9f2, 90, 300);
  const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 600);
  camera.position.set(0, 6, -10);

  // ── sky, light, clouds ──
  const skyGeo = new THREE.SphereGeometry(380, 24, 16);
  const pos = skyGeo.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const top = new THREE.Color(0x3a94d8), mid = new THREE.Color(0x8ecae8), low = new THREE.Color(0xe8f4f8);
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const h = THREE.MathUtils.clamp(pos.getY(i) / 380, 0, 1);
    if (h < 0.07) tmp.copy(low).lerp(mid, h / 0.07);
    else tmp.copy(mid).lerp(top, (h - 0.07) / 0.93);
    col.set([tmp.r, tmp.g, tmp.b], i * 3);
  }
  skyGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  scene.add(new THREE.Mesh(skyGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false })));

  const hemi = new THREE.HemisphereLight(0xd8ecf4, 0x88a878, 0.85);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff2d8, 2.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -40;
  sun.shadow.camera.right = 40;
  sun.shadow.camera.top = 40;
  sun.shadow.camera.bottom = -40;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 160;
  sun.shadow.bias = -0.0006;
  scene.add(sun, sun.target);

  const clouds = new THREE.Group();
  // the reference's clouds: chunky white puffs, flat-shaded bright (a basic
  // material keeps them white instead of letting the light grey them)
  const cloudMat = new THREE.MeshBasicMaterial({ color: 0xfbfdfe });
  for (let i = 0; i < 12; i++) {
    const g = new THREE.Group();
    const n = 4 + Math.floor(Math.random() * 3);
    for (let k = 0; k < n; k++) {
      const r = 2.5 + Math.random() * 3.5;
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), cloudMat);
      m.position.set((k - n / 2) * r * 1.1, Math.random() * 1.4, Math.random() * 1.6);
      m.scale.y = 0.45;
      g.add(m);
    }
    g.position.set(-160 + i * 30 + Math.random() * 14, 10 + Math.random() * 22, -140 + Math.random() * 220);
    clouds.add(g);
  }
  scene.add(clouds);

  // ── world ──
  const sea = createSea(scene);
  const islands = createIslands(scene);
  const boat = createBoat(scene);
  boat.resetTo(0, 0);
  const sound = createOceanSound();

  // ── modes, HUD, loop state ──
  let mode = null;
  let rupees = 0;
  let timeLeft = 60;
  let t = 0;
  const TOTAL = islands.rupees.length;
  rupeeEl.textContent = `0 / ${TOTAL}`;

  function startMode(m) {
    mode = m;
    modeOverlay.classList.add('gone');
    sound.unlock();
    if (m === 'game') {
      timeLeft = 60;
      islands.reset();
      rupees = 0;
      rupeeEl.textContent = `0 / ${TOTAL}`;
      timerEl.style.display = '';
    } else {
      timerEl.style.display = 'none';
    }
  }
  document.querySelector('#mode-explore').addEventListener('click', () => startMode('explore'));
  document.querySelector('#mode-game').addEventListener('click', () => startMode('game'));
  document.querySelector('#again').addEventListener('click', () => {
    end.classList.remove('show');
    startMode('game');
  });

  const input = { up: false, down: false, left: false, right: false };
  const KEYS = {
    KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
    KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  };
  let closeCam = false;
  addEventListener('keydown', (e) => {
    sound.unlock();
    if (KEYS[e.code]) input[KEYS[e.code]] = true;
    else if (e.code === 'KeyC') closeCam = !closeCam;
    else if (e.code === 'KeyM') sound.toggleMute();
    else if (e.code === 'KeyH') document.body.classList.toggle('bare');
    else if (e.code === 'KeyR') boat.resetTo(0, 0);
  });
  addEventListener('keyup', (e) => {
    if (KEYS[e.code]) input[KEYS[e.code]] = false;
  });

  let orbitYaw = 0, orbitPitch = 0, dragging = false, lastX = 0, lastY = 0;
  canvas.addEventListener('pointerdown', (e) => { dragging = true; lastX = e.clientX; lastY = e.clientY; sound.unlock(); });
  canvas.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    orbitYaw = THREE.MathUtils.clamp(orbitYaw + (e.clientX - lastX) * 0.004, -1.3, 1.3);
    orbitPitch = THREE.MathUtils.clamp(orbitPitch + (e.clientY - lastY) * 0.003, -0.25, 0.7);
    lastX = e.clientX; lastY = e.clientY;
  });
  addEventListener('pointerup', () => { dragging = false; });

  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  });

  const wp = new THREE.Vector3();
  const camDesired = new THREE.Vector3();
  const camLook = new THREE.Vector3();
  const fwd = new THREE.Vector3();

  // ── loop ──
  const clock = new THREE.Clock();
  let first = true;
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 1 / 20);
    t += dt;

    if (mode) boat.update(dt, input, t);
    sea.update(t, boat.pos);
    islands.update(t);
    clouds.position.x += dt * 0.4;
    if (clouds.position.x > 90) clouds.position.x = -90;

    // rupees
    for (const r of islands.rupees) {
      if (r.taken) continue;
      islands.worldPos(r, wp);
      const dx = wp.x - boat.pos.x, dz = wp.z - boat.pos.z;
      if (dx * dx + dz * dz < 6.5) {
        r.taken = true;
        r.mesh.visible = false;
        rupees++;
        rupeeEl.textContent = `${rupees} / ${TOTAL}`;
        sound.chime();
      }
    }

    // the timed game
    if (mode === 'game') {
      timeLeft -= dt;
      timerEl.textContent = `${Math.max(0, Math.ceil(timeLeft))} s`;
      if (timeLeft <= 0) {
        endScore.textContent = `${rupees} rupees`;
        end.classList.add('show');
        sound.fanfare();
        mode = null;
      }
    }

    // camera: chase behind the boat, or a close orbit; drag swings it
    fwd.set(Math.sin(boat.heading), 0, Math.cos(boat.heading));
    const yaw = boat.heading + orbitYaw;
    const dist = closeCam ? 4.5 : 7.5;
    // the reference's 3/4 view: off the stern to one side, so the sail's face
    // and the crew show instead of the sail's edge
    const side = closeCam ? 1.6 : 3.4;
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);
    camDesired.set(
      boat.pos.x - Math.sin(yaw) * dist * Math.cos(orbitPitch) + rx * side,
      boat.pos.y + 1.9 + orbitPitch * 5,
      boat.pos.z - Math.cos(yaw) * dist * Math.cos(orbitPitch) + rz * side,
    );
    camLook.copy(boat.pos).addScaledVector(fwd, 3);
    camLook.y += 1.4;
    camera.position.lerp(camDesired, 1 - Math.exp(-dt * 4));
    camera.lookAt(camLook);

    sun.position.set(boat.pos.x - 26, 34, boat.pos.z + 16);
    sun.target.position.copy(boat.pos);

    rotor.style.transform = `rotate(${(-boat.heading * 180 / Math.PI).toFixed(1)}deg)`;
    sound.update(t);

    renderer.render(scene, camera);
    if (first) {
      first = false;
      status.classList.add('done');
    }
  });
}