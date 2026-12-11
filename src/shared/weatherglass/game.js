// Bootstrap: the renderer, the warm key light and the cool fill, the orbit
// camera (slow idle drift, drag to swing, wheel to zoom), the weather state
// (a turning clock, a turning season, temperature and condition words), the
// five tools on the pointer, and the platform shell. Tools:
//   hand  — grab & fling clouds, hold still to squeeze rain, shake for
//           lightning, drag the sun
//   wind  — sweep across the land to blow
//   cloud — press in the sky to condense a cloud
//   fog   — brush mist into the valley
//   wipe  — wipe condensation off the glass

import * as THREE from 'three';
import { createTerrain, heightAt } from './terrain.js';
import { createGlasshouse } from './glasshouse.js';
import { createSky } from './sky.js';
import { createAnimals } from './animals.js';
import { createWeatherAudio } from './audio.js';
import { createWeatherUI } from './ui.js';

const SEASON_BASE = [18, 26, 14, 2];

export function startWeatherglass(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.06;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 400);

  const hemi = new THREE.HemisphereLight(0xcfe4f4, 0x6a5a44, 0.7);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xfff0d0, 2.2);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -22; key.shadow.camera.right = 22;
  key.shadow.camera.top = 22; key.shadow.camera.bottom = -22;
  key.shadow.camera.far = 90;
  scene.add(key, key.target);
  const fill = new THREE.DirectionalLight(0xbfd8ee, 0.5);
  fill.position.set(-14, 10, 12);
  scene.add(fill);

  const terrain = createTerrain(scene);
  terrain.group.scale.setScalar(1.3);   // the bigger island
  terrain.group.position.y = 2.2;       // it stands proud of the base, strata showing
  const house = createGlasshouse(scene, 40, 26, 40);
  const sky = createSky(scene);
  const animals = createAnimals(scene, (x, z) => heightAt(x / 1.3, z / 1.3) * 1.3 + 2.2);
  const audio = createWeatherAudio();

  // --- weather state ---
  let timeMin = 15 * 60 + 14;          // the artifact opens at 15:14
  let seasonT = 0;                     // continuous, 0..4
  let humidity = 0.3;
  const windDir = new THREE.Vector3(0.6, 0, 0.4).normalize();
  let seasonIdx = 0;

  // --- camera orbit ---
  const orbit = { yaw: 0.5, pitch: 0.3, dist: 74 };
  function applyCamera() {
    const y = 9 + Math.sin(orbit.pitch) * orbit.dist * 0.5;
    camera.position.set(
      Math.sin(orbit.yaw) * Math.cos(orbit.pitch) * orbit.dist,
      y,
      Math.cos(orbit.yaw) * Math.cos(orbit.pitch) * orbit.dist
    );
    camera.lookAt(0, 9, 0);
  }
  applyCamera();

  // --- pointer tools ---
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const planeY = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hit = new THREE.Vector3();
  const drag = { on: false, tool: null, cloud: null, sun: false, last: new THREE.Vector2(), vel: new THREE.Vector2(), still: 0, shake: 0, orbiting: false };

  function setNdc(e) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
  }

  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    drag.on = true;
    drag.tool = ui.tool;
    drag.last.set(e.clientX, e.clientY);
    drag.vel.set(0, 0);
    drag.still = 0;
    drag.shake = 0;
    setNdc(e);
    if (drag.tool === 'hand') {
      const cloudMeshes = [];
      for (const c of sky.clouds) for (const b of c.group.children) if (b.isMesh) cloudMeshes.push(b);
      const hits = ray.intersectObjects([...cloudMeshes, sky.sun], false);
      if (hits.length) {
        const o = hits[0].object;
        if (o === sky.sun) drag.sun = true;
        else {
          drag.cloud = sky.clouds.find((c) => c.group.children.includes(o));
          if (drag.cloud) { drag.cloud.grabbed = true; return; }
        }
      }
    }
    drag.orbiting = true;
  });

  canvas.addEventListener('pointermove', (e) => {
    const dx = e.clientX - drag.last.x, dy = e.clientY - drag.last.y;
    drag.last.set(e.clientX, e.clientY);
    if (!drag.on) return;
    drag.vel.set(dx, dy);
    setNdc(e);
    if (drag.tool === 'hand' && drag.cloud) {
      planeY.set(new THREE.Vector3(0, 1, 0), -drag.cloud.group.position.y);
      if (ray.ray.intersectPlane(planeY, hit)) {
        drag.cloud.group.position.x = THREE.MathUtils.clamp(hit.x, -12, 12);
        drag.cloud.group.position.z = THREE.MathUtils.clamp(hit.z, -12, 12);
      }
      const speed = Math.hypot(dx, dy);
      if (speed < 2) drag.still += 1 / 60; else drag.still = 0;
      drag.cloud.wet = THREE.MathUtils.clamp(drag.cloud.wet + (drag.still > 0.4 ? 0.5 / 60 : -0.2 / 60), 0, 1);
      drag.shake += speed > 26 ? 1 : 0;
      if (drag.shake > 14) {
        drag.shake = 0;
        sky.strike(drag.cloud.group.position);
        audio.thunder();
      }
    } else if (drag.tool === 'hand' && drag.sun) {
      sky.sun.position.x += dx * 0.06;
      sky.sun.position.y = THREE.MathUtils.clamp(sky.sun.position.y - dy * 0.06, 1, 15);
    } else if (drag.tool === 'wind') {
      if (Math.hypot(dx, dy) > 6) {
        windDir.set(dx, 0, -dy).normalize();
        sky.gust(windDir.x, windDir.z);
        audio.wind(0.8);
      }
    } else if (drag.tool === 'fog') {
      planeY.set(new THREE.Vector3(0, 1, 0), -1.2);
      if (ray.ray.intersectPlane(planeY, hit)) sky.mistAt(hit.x, hit.z);
    } else if (drag.tool === 'wipe') {
      planeY.set(new THREE.Vector3(0, 1, 0), -3.2);
      if (ray.ray.intersectPlane(planeY, hit)) sky.clearMistAt(hit.x, hit.z, 8);
    } else if (drag.orbiting) {
      orbit.yaw -= dx * 0.005;
      orbit.pitch = THREE.MathUtils.clamp(orbit.pitch + dy * 0.004, 0.08, 0.9);
      applyCamera();
    }
  });

  canvas.addEventListener('pointerup', (e) => {
    if (drag.cloud) {
      drag.cloud.grabbed = false;
      // fling: the pointer's own velocity becomes the cloud's
      drag.cloud.vel.set(drag.vel.x * 0.06, 0, -drag.vel.y * 0.06);
      drag.cloud = null;
    }
    if (drag.tool === 'cloud' && !drag.orbiting) {
      setNdc(e);
      planeY.set(new THREE.Vector3(0, 1, 0), -12);
      if (ray.ray.intersectPlane(planeY, hit)) {
        sky.condenseAt(THREE.MathUtils.clamp(hit.x, -11, 11), 12, THREE.MathUtils.clamp(hit.z, -11, 11));
        audio.click();
      }
    }
    drag.on = false;
    drag.orbiting = false;
    drag.sun = false;
  });

  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    orbit.dist = THREE.MathUtils.clamp(orbit.dist + e.deltaY * 0.03, 44, 104);
    applyCamera();
  }, { passive: false });

  // --- UI and keys ---
  const ui = createWeatherUI(() => audio.click());
  const $ = (s) => document.querySelector(s);
  $('#sound')?.addEventListener('click', () => $('#sound').classList.toggle('off', audio.toggleMute()));
  addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() === 'm') $('#sound')?.classList.toggle('off', audio.toggleMute());
    if (e.key.toLowerCase() === 'r') {
      timeMin = 15 * 60 + 14; seasonT = 0; humidity = 0.3;
      terrain.applySeason(0);
    }
  });

  // --- the weather loop ---
  const clock = new THREE.Clock();
  let time = 0, first = true, uiTick = 0;
  const nightCol = new THREE.Color(0x141c26);
  const dawnCol = new THREE.Color(0xe8b48a);
  const dayCol = new THREE.Color(0xa8cbe8);
  const tmpCol = new THREE.Color();
  let lastSeason = 0;

  function frame() {
    requestAnimationFrame(frame);
    const dt = Math.min(clock.getDelta(), 0.05);
    time += dt;

    // the clock turns: six in-game minutes a second
    timeMin = (timeMin + dt * 6) % 1440;
    const dayT = timeMin / 1440;
    const elev = Math.sin((dayT - 0.25) * Math.PI * 2) * 0.9;   // noon high, midnight low
    const azim = dayT * Math.PI * 2 + 0.8;

    // the season turns: eighty seconds each, chime on the crossing
    seasonT = (seasonT + dt / 80) % 4;
    const nextIdx = Math.floor(seasonT) % 4;
    if (nextIdx !== lastSeason) { lastSeason = nextIdx; seasonIdx = nextIdx; audio.chime(); }
    terrain.applySeason(seasonT);

    // sun, light and sky from the clock
    sky.sunAt(elev, azim);
    key.position.copy(sky.sun.position);
    key.target.position.set(0, 4, 0);
    const day = THREE.MathUtils.clamp(elev * 2.2, 0, 1);
    key.intensity = 0.25 + day * 2.1 + sky.flash * 2.5;
    hemi.intensity = 0.25 + day * 0.55;
    fill.intensity = 0.15 + day * 0.4;
    tmpCol.copy(nightCol).lerp(dawnCol, THREE.MathUtils.clamp(elev * 3 + 0.4, 0, 1));
    tmpCol.lerp(dayCol, day);
    scene.background = tmpCol.clone();

    // weather: rain raises the fog, sun clears it; the pane regrows
    const raining = sky.raining;
    humidity = THREE.MathUtils.clamp(humidity + raining * dt * 0.05 - day * dt * 0.02, 0.12, 0.95);
    sky.update(dt, time, windDir);
    animals.update(dt, time);
    audio.rain(Math.min(1, raining * 0.7));
    audio.wind(0.2 + Math.abs(windDir.x) * 0.3);

    // idle camera drift
    if (!drag.on) {
      orbit.yaw += dt * 0.02;
      applyCamera();
    }

    // dial and clock, a few times a second
    uiTick += dt;
    if (uiTick > 0.25) {
      uiTick = 0;
      ui.setClock(timeMin);
      const temp = SEASON_BASE[Math.floor(seasonT) % 4] + elev * 6 - raining * 3 - (humidity - 0.3) * 4;
      const conds = [];
      if (sky.storm > 0) conds.push('thunderstorm');
      else if (raining > 0) conds.push(raining > 1 ? 'rain' : 'drizzle');
      const misty = sky.mists.filter((m) => m.userData.life > 0).length;
      if (misty > 6) conds.push('foggy');
      else if (misty > 2) conds.push('misty');
      if (!conds.length) conds.push(elev > 0.25 ? 'sunny' : elev > -0.1 ? 'clear' : 'crisp & clear');
      if (seasonT > 2.7 && temp < 3) conds.push('snow on the peaks');
      ui.setDial(temp, conds, Math.floor(seasonT) % 4);
    }

    renderer.render(scene, camera);
    if (first) { first = false; $('#status')?.classList.add('done'); }
  }
  frame();

  function resize() {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize);
  resize();

  $('#badge').textContent = `WebGL2 · three r${THREE.REVISION}`;
  return { scene, sky, terrain, house, animals, audio, ui };
}