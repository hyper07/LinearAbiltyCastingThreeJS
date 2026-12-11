/**
 * Ride Tales — this platform's answer to ridetales.lumaris.works: a title
 * menu, the "What's the plan?" hub (free ride, races, missions, challenges,
 * achievements) and the island behind them — a heightfield with a bay, a city
 * and a closed road, a yellow car with arcade drift handling (the racing
 * kit's maths, lifted), gems to collect and a chase camera. The plans set the
 * light: the touge at night, the arc at sunset, the free ride in daylight.
 *
 * WebGL2 renderer; the hub lives in the page (src/shared/ridetales/hub.js),
 * this module owns the world, the car and the loop.
 *
 * Controls: W/↑ throttle, S/↓ brake & reverse, A D/← → steer, Space handbrake
 * (drift), Shift burn nitro, C camera, M sound, H hide, R back to the road,
 * Esc the hub.
 * Page: /ridetales.html.
 */
import * as THREE from 'three';
import '@fontsource-variable/nunito/wght.css';
import { createRoad, createWorld, heightAt, CITY, BAY } from './terrain.js';
import { createCar, stepCar } from './car.js';
import { createHub } from './hub.js';
import { createRideSound } from './audio.js';

/** The light each plan drives in. */
const TINTS = {
  day: { top: 0x5aa8d8, mid: 0x9fd0e8, low: 0xe8f0e8, sun: 0xfff2d8, sunI: 2.2, hemiI: 0.85, fog: 0xdfe8ea },
  dusk: { top: 0x5a4a8a, mid: 0xc86a7a, low: 0xf0a06a, sun: 0xffb070, sunI: 1.8, hemiI: 0.7, fog: 0xe8c0a0 },
  sunset: { top: 0x8a6aa0, mid: 0xe09060, low: 0xf0c078, sun: 0xff9050, sunI: 1.9, hemiI: 0.7, fog: 0xe8b088 },
  night: { top: 0x101828, mid: 0x1c2c44, low: 0x2c4060, sun: 0x8090c0, sunI: 0.9, hemiI: 0.5, fog: 0x243048 },
  canyon: { top: 0x7ab0d8, mid: 0xd8a060, low: 0xe8b878, sun: 0xffc080, sunI: 2.0, hemiI: 0.8, fog: 0xe0c098 },
};

export async function startRideTales() {
  const canvas = document.querySelector('canvas');
  const status = document.querySelector('#status');
  const badge = document.querySelector('#badge');
  const hubLayer = document.querySelector('#hub');
  const gemEl = document.querySelector('#hud .gems');
  const speedEl = document.querySelector('#hud .speed');
  const kmEl = document.querySelector('#hud .km');
  const missionEl = document.querySelector('#mission');
  const missionTxt = missionEl.querySelector('.txt');
  const toastEl = document.querySelector('#toast');

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  badge.textContent = `WebGL2 · three r${THREE.REVISION}`;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xdfe8ea, 170, 500);
  const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 700);

  // ── sky: a gradient dome, retinted per plan ──
  const skyGeo = new THREE.SphereGeometry(420, 24, 16);
  const skyCol = new Float32Array(skyGeo.attributes.position.count * 3);
  skyGeo.setAttribute('color', new THREE.BufferAttribute(skyCol, 3));
  const sky = new THREE.Mesh(skyGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false }));
  scene.add(sky);
  const hemi = new THREE.HemisphereLight(0xd8ecf4, 0xb8a888, 0.85);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff2d8, 2.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 1, far: 260 });
  sun.shadow.bias = -0.0006;
  scene.add(sun, sun.target);

  const cTop = new THREE.Color(), cMid = new THREE.Color(), cLow = new THREE.Color(), tmp = new THREE.Color();
  function setTint(name) {
    const t = TINTS[name] || TINTS.day;
    cTop.set(t.top); cMid.set(t.mid); cLow.set(t.low);
    const pos = skyGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const h = THREE.MathUtils.clamp(pos.getY(i) / 420, 0, 1);
      if (h < 0.05) tmp.copy(cLow).lerp(cMid, h / 0.05);
      else tmp.copy(cMid).lerp(cTop, (h - 0.05) / 0.95);
      skyCol.set([tmp.r, tmp.g, tmp.b], i * 3);
    }
    skyGeo.attributes.color.needsUpdate = true;
    sun.color.set(t.sun);
    sun.intensity = t.sunI;
    hemi.intensity = t.hemiI;
    scene.fog.color.set(t.fog);
  }
  setTint('day');

  // ── the island ──
  const road = createRoad();
  const world = createWorld(scene, road);
  const car = createCar();
  scene.add(car.group);
  const sound = createRideSound();

  const start = road.samples[0];
  const startNext = road.samples[3];
  const state = {
    x: start.x, z: start.z,
    heading: Math.atan2(startNext.x - start.x, startNext.z - start.z),
    vx: 0, vz: 0, nitro: 0, driftScore: 0, chain: 0, chainT: 0,
    topSpeed: 0, offTrack: false, km: 0,
  };
  const input = { throttle: 0, brake: 0, steer: 0, drift: false, nitro: false };
  const KEYS = {
    KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
    KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  };
  const held = new Set();
  let closeCam = false;
  addEventListener('keydown', (e) => {
    sound.unlock();
    if (KEYS[e.code]) held.add(KEYS[e.code]);
    else if (e.code === 'Space') held.add('drift');
    else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') held.add('nitro');
    else if (e.code === 'KeyC') closeCam = !closeCam;
    else if (e.code === 'KeyM') sound.toggleMute();
    else if (e.code === 'KeyH') document.body.classList.toggle('bare');
    else if (e.code === 'KeyR') resetCar();
    else if (e.code === 'Escape') { hub.showMenu(); hubLayer.classList.remove('gone'); }
    if (KEYS[e.code] || e.code === 'Space') e.preventDefault();
  });
  addEventListener('keyup', (e) => {
    if (KEYS[e.code]) held.delete(KEYS[e.code]);
    else if (e.code === 'Space') held.delete('drift');
    else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') held.delete('nitro');
  });

  function resetCar() {
    state.x = start.x; state.z = start.z;
    state.heading = Math.atan2(startNext.x - start.x, startNext.z - start.z);
    state.vx = state.vz = 0;
  }

  // ── the hub and the plans ──
  let plan = null;
  let goalLeft = 0, timeLeft = 0, gems = 0, visitedCity = false, visitedBay = false;
  const BAY_SPOT = { x: BAY.x + 60, z: BAY.z + 62 };
  const hub = createHub({ onEnter: startPlan });

  function toast(text) {
    toastEl.textContent = text;
    toastEl.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => toastEl.classList.remove('show'), 2600);
  }

  function startPlan(p) {
    plan = p;
    setTint(p.tint);
    goalLeft = p.goal.n;
    timeLeft = p.goal.time;
    gems = 0;
    world.reset();
    resetCar();
    hubLayer.classList.add('gone');
    missionEl.classList.add('show');
    missionTxt.textContent = goalText();
    toast(p.title);
    sound.fanfare();
  }

  function goalText() {
    if (!plan) return '';
    const g = plan.goal;
    if (g.type === 'gems') return g.n ? `${plan.title} · gems ${gems}/${g.n}${g.time ? ` · ${Math.ceil(timeLeft)} s` : ''}` : `${plan.title} · gems ${gems}`;
    if (g.type === 'drift') return `${plan.title} · drift ${Math.round(state.driftScore)}/${g.n}${g.time ? ` · ${Math.ceil(timeLeft)} s` : ''}`;
    if (g.type === 'km') return `${plan.title} · ${state.km.toFixed(1)}/${g.n} km`;
    if (g.type === 'visit') return `${plan.title} · city ${visitedCity ? '✓' : '—'} · bay ${visitedBay ? '✓' : '—'}${g.time ? ` · ${Math.ceil(timeLeft)} s` : ''}`;
    return `${plan.title} · gems ${gems}`;
  }

  function goalDone() {
    const g = plan.goal;
    if (g.type === 'gems') return g.n > 0 && gems >= g.n;
    if (g.type === 'drift') return state.driftScore >= g.n;
    if (g.type === 'km') return state.km >= g.n;
    if (g.type === 'visit') return visitedCity && visitedBay;
    return false;
  }

  function checkGoal() {
    if (!plan || plan.done) return;
    if (goalDone()) {
      plan.done = true;
      toast(`${plan.title} — done!`);
      sound.fanfare();
      hub.unlock('first-drive');
    } else if (plan.goal.time > 0 && timeLeft <= 0) {
      plan.done = true;
      toast(`${plan.title} — time. R drives again.`);
    }
  }

  function unlockAchievements() {
    if (state.km > 1) hub.unlock('km1');
    if (state.km > 10) hub.unlock('km10');
    if (gems >= 10) hub.unlock('gems10');
    if (state.driftScore >= 500) hub.unlock('drift500');
    if (visitedCity && visitedBay) hub.unlock('traveler');
  }
  // ── camera ──
  const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), fwd = new THREE.Vector3();
  function updateCamera(dt, speed) {
    fwd.set(Math.sin(state.heading), 0, Math.cos(state.heading));
    const dist = closeCam ? 5.2 : 9.5 + speed * 0.06;
    const height = closeCam ? 1.9 : 4.4 + speed * 0.02;
    camPos.set(state.x - fwd.x * dist, heightAt(state.x, state.z) + height, state.z - fwd.z * dist);
    camLook.set(state.x + fwd.x * 6, heightAt(state.x, state.z) + 1.4, state.z + fwd.z * 6);
    const k = 1 - Math.exp(-dt * (closeCam ? 14 : 4.5));
    camera.position.lerp(camPos, k);
    camera.lookAt(camLook);
    sun.position.set(state.x - 50, 70, state.z + 30);
    sun.target.position.set(state.x, 0, state.z);
  }

  // ── loop ──
  const clock = new THREE.Clock();
  let t = 0, first = true, wheelSpin = 0;
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 1 / 20);
    t += dt;

    input.throttle = held.has('up') ? 1 : 0;
    input.brake = held.has('down') ? 1 : 0;
    input.steer = (held.has('left') ? 1 : 0) - (held.has('right') ? 1 : 0);
    input.drift = held.has('drift');
    input.nitro = held.has('nitro');

    const playing = hubLayer.classList.contains('gone');
    if (playing) {
      const tele = stepCar(state, input, dt, road.dist(state.x, state.z));
      if (plan && plan.goal.time > 0 && !plan.done) timeLeft = Math.max(0, timeLeft - dt);

      // gems
      for (const g of world.gems) {
        if (g.taken) continue;
        const dx = g.mesh.position.x - state.x, dz = g.mesh.position.z - state.z;
        if (dx * dx + dz * dz < 5.3) {
          g.taken = true;
          g.mesh.visible = false;
          gems++;
          sound.chime();
        }
      }
      // the two overlooks
      if (!visitedCity && Math.hypot(state.x - CITY.x, state.z - CITY.z) < CITY.r * 0.55) { visitedCity = true; toast('The city.'); }
      if (!visitedBay && Math.hypot(state.x - BAY_SPOT.x, state.z - BAY_SPOT.z) < 34) { visitedBay = true; toast('The bay overlook.'); }

      checkGoal();
      unlockAchievements();
      missionTxt.textContent = goalText();
      gemEl.textContent = `💎 ${gems}`;
      speedEl.textContent = `${Math.round(tele.speed * 3.6)} km/h`;
      kmEl.textContent = `${state.km.toFixed(2)} km · drift ${Math.round(state.driftScore)}`;
      sound.update(tele.speed, tele.rpm, input.throttle, tele.drifting, t);
    }

    // the car's pose: ride the terrain, lean with the slip
    const y = heightAt(state.x, state.z);
    car.group.position.set(state.x, y, state.z);
    car.group.rotation.set(0, state.heading, 0);
    const hF = heightAt(state.x + Math.sin(state.heading) * 2, state.z + Math.cos(state.heading) * 2);
    const hB = heightAt(state.x - Math.sin(state.heading) * 2, state.z - Math.cos(state.heading) * 2);
    car.group.rotateX(-Math.atan2(hF - hB, 4) * 0.8);
    car.group.rotateZ(-input.steer * Math.min(1, Math.abs(state.vx) / 20) * 0.06);
    wheelSpin += (state.vx * Math.sin(state.heading) + state.vz * Math.cos(state.heading)) * dt / 0.36;
    for (const w of car.wheels) w.rotation.x = wheelSpin;
    for (const f of car.fronts) f.rotation.y = input.steer * 0.42;

    world.update(t, dt);
    updateCamera(dt, Math.hypot(state.vx, state.vz));
    renderer.render(scene, camera);
    if (first) {
      first = false;
      status.classList.add('done');
    }
  });

  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  });

  window.ridetales = { renderer, scene, camera, state, world, road, hub, startPlan, TINTS };
}