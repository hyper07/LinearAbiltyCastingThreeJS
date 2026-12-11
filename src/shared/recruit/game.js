/**
 * Haru-ni Recruit — this platform's answer to haru-ni.net/recruit: the voxel
 * office of the Kagoshima game factory, seen from the reference's dollhouse
 * corner. Their own draco-compressed world.glb (public/haruni/, the same town
 * the /haruni.html page flies) carries the office on a mid floor of the tower:
 * desks, monitors, the chart whiteboard, the sofa, the bookshelf and the
 * voxel crew, all merged into their meshes. Four speech-bubble hotspots hang
 * over the room — 働き方, 数字, スタッフ, 募集要項 — and clicking one flies the
 * camera to it and opens the section card; HOME returns to the overview.
 *
 * WebGL2 renderer; the office lives at fixed world coordinates found by
 * probing the GLB (the room is x 16–25, z −16…−8, floor y 12.6), so the
 * camera rig is absolute, not fraction-of-box.
 *
 * Controls: drag to look, wheel to lean in, click a bubble, HOME / Esc back,
 * M sound, H hide, R overview.
 * Page: /recruit.html.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import '@fontsource-variable/nunito/wght.css';
import { createSky, createLights } from '../haruni/world.js';
import { createRecruitSound } from './audio.js';

const BASE = import.meta.env.BASE_URL;

/** The reference's framing: the dollhouse corner the office is seen from. */
const OVERVIEW = { pos: [27.3, 16.9, -19.4], look: [18.5, 12.8, -11.7] };

/** The four bubbles, their anchors in the room, and the card copy. The
 *  anchors sit on what each section is about: the chart whiteboard, the sofa,
 *  the staff at their desks, the front-left desk — placed by watching where
 *  earlier anchors projected. */
const SECTIONS = [
  {
    id: 'work', ja: 'はるniの働き方', en: 'How we work', anchor: [17.3, 14.8, -12.8],
    body: '人との出会いを大切にし、新しい価値を生み出す。 — Valuing encounters with people, and making new value from them. A flex-time factory floor in Kagoshima, by the bay: engineers, artists, planners and a sound maker at one table.',
  },
  {
    id: 'numbers', ja: '数字で見るはるni', en: 'Haruni in numbers', anchor: [21.9, 14.8, -9.4],
    body: '10年 · 約20人 · 30+作品 — Ten years in business, around twenty people, thirty-plus shipped works, and two IT Adventure classrooms for the town’s kids.',
  },
  {
    id: 'staff', ja: 'スタッフ紹介', en: 'Staff', anchor: [19.7, 14.0, -11.5],
    body: '机についている voxel の仲間たち。 — The voxel crew at their desks: every character in the town is a colleague — engineers, artists, planners, sound. Drag around the room and say hello.',
  },
  {
    id: 'positions', ja: '募集要項', en: 'Open positions', anchor: [21.9, 13.5, -9.9],
    body: 'エンジニア積極採用中！ — Engineers actively hired, with designers, planners and sound makers too. Kagoshima, flex time, and a town that plays your games in the park.',
  },
];

/** Where a bubble's camera goes: back along the overview direction. */
const VIEW_OFFSET = new THREE.Vector3(4.6, 2.0, -3.6);
export async function startRecruit() {
  const canvas = document.querySelector('canvas');
  const status = document.querySelector('#status');
  const badge = document.querySelector('#badge');
  const bubbleLayer = document.querySelector('#bubbles');
  const card = document.querySelector('#card');
  const cardJa = card.querySelector('.ja');
  const cardEn = card.querySelector('.en');
  const cardBody = card.querySelector('.body');
  const homeBtn = document.querySelector('#home');

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  badge.textContent = `WebGL2 · three r${THREE.REVISION}`;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xdfe8ea, 90, 320);
  const camera = new THREE.PerspectiveCamera(48, innerWidth / innerHeight, 0.1, 500);
  camera.position.set(...OVERVIEW.pos);

  createSky(scene);
  const { sun } = createLights(scene);
  sun.position.set(6, 40, 8);
  sun.target.position.set(19, 13, -12);
  const sound = createRecruitSound();

  // ── their town, draco-compressed; the office is a mid floor of the tower ──
  const draco = new DRACOLoader().setDecoderPath(`${BASE}haruni/draco/`);
  const loader = new GLTFLoader().setDRACOLoader(draco);
  const worldGltf = await loader.loadAsync(`${BASE}haruni/world.glb`);
  scene.add(worldGltf.scene);
  worldGltf.scene.traverse((o) => {
    if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
  });

  // ── the bubbles ──
  const bubbles = SECTIONS.map((s, i) => {
    const btn = document.createElement('button');
    btn.className = 'bubble';
    btn.innerHTML = `<span class="dot"></span><span class="lab">${s.ja}<i>${s.en}</i></span>`;
    btn.addEventListener('click', () => flyTo(i));
    bubbleLayer.appendChild(btn);
    return { btn, anchor: new THREE.Vector3(...s.anchor), view: new THREE.Vector3(...s.anchor).add(VIEW_OFFSET) };
  });

  // ── the camera rig: a damped base pose plus the visitor's offsets ──
  const basePos = new THREE.Vector3(...OVERVIEW.pos);
  const baseLook = new THREE.Vector3(...OVERVIEW.look);
  const wantPos = basePos.clone();
  const wantLook = baseLook.clone();
  let yaw = 0, pitch = 0, dolly = 1;
  let open = -1;

  function flyTo(i) {
    sound.unlock();
    sound.chime();
    open = i;
    wantPos.copy(bubbles[i].view);
    wantLook.copy(bubbles[i].anchor);
    yaw = 0; pitch = 0; dolly = 1;
    const s = SECTIONS[i];
    cardJa.textContent = s.ja;
    cardEn.textContent = s.en;
    cardBody.textContent = s.body;
    card.classList.add('show');
    bubbles.forEach((b, k) => b.btn.classList.toggle('active', k === i));
    sound.paper();
  }

  function goHome() {
    sound.unlock();
    sound.paper();
    open = -1;
    wantPos.set(...OVERVIEW.pos);
    wantLook.set(...OVERVIEW.look);
    yaw = 0; pitch = 0; dolly = 1;
    card.classList.remove('show');
    bubbles.forEach((b) => b.btn.classList.remove('active'));
  }

  homeBtn.addEventListener('click', goHome);
  card.querySelector('.close').addEventListener('click', goHome);
  // drag to look around the current target, wheel to lean in
  let dragging = false, lastX = 0, lastY = 0;
  canvas.addEventListener('pointerdown', (e) => { dragging = true; lastX = e.clientX; lastY = e.clientY; sound.unlock(); });
  canvas.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    yaw = THREE.MathUtils.clamp(yaw + (e.clientX - lastX) * 0.004, -1.2, 1.2);
    pitch = THREE.MathUtils.clamp(pitch + (e.clientY - lastY) * 0.003, -0.5, 0.7);
    lastX = e.clientX; lastY = e.clientY;
  });
  addEventListener('pointerup', () => { dragging = false; });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    dolly = THREE.MathUtils.clamp(dolly + e.deltaY * 0.0012, 0.45, 2.2);
  }, { passive: false });

  addEventListener('keydown', (e) => {
    if (e.code === 'KeyM') sound.toggleMute();
    else if (e.code === 'KeyH') document.body.classList.toggle('bare');
    else if (e.code === 'KeyR') goHome();
    else if (e.code === 'Escape') goHome();
  });

  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  });

  // ── loop ──
  const clock = new THREE.Clock();
  const off = new THREE.Vector3();
  const proj = new THREE.Vector3();
  const camDir = new THREE.Vector3();
  const toAnchor = new THREE.Vector3();
  let t = 0;
  let first = true;
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 1 / 20);
    t += dt;
    const k = 1 - Math.exp(-dt * 3);
    basePos.lerp(wantPos, k);
    baseLook.lerp(wantLook, k);

    // the visitor's offsets, applied about the look target
    off.subVectors(basePos, baseLook).multiplyScalar(dolly);
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const ox = off.x * cy - off.z * sy;
    const oz = off.x * sy + off.z * cy;
    off.set(ox, off.y + pitch * off.length() * 0.6, oz);
    camera.position.copy(baseLook).add(off);
    camera.position.y += Math.sin(t * 0.7) * 0.03; // a breath, as on the site
    camera.lookAt(baseLook);
    camDir.set(0, 0, -1).applyQuaternion(camera.quaternion);

    // hang the bubbles over their anchors, hidden when behind the camera
    for (const b of bubbles) {
      proj.copy(b.anchor).project(camera);
      toAnchor.subVectors(b.anchor, camera.position);
      const behind = proj.z > 1 || toAnchor.dot(camDir) < 0.4;
      b.btn.style.display = behind ? 'none' : '';
      if (!behind) {
        b.btn.style.left = `${(proj.x * 0.5 + 0.5) * 100}%`;
        b.btn.style.top = `${(-proj.y * 0.5 + 0.5) * 100}%`;
      }
    }

    sound.update(t);
    renderer.render(scene, camera);
    if (first) {
      first = false;
      status.classList.add('done');
    }
  });

  window.recruit = { renderer, scene, camera, bubbles, flyTo, goHome, SECTIONS };
}