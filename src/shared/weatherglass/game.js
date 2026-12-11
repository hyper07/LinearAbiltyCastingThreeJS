// Pocket Weather: a miniature living landscape in a glass case. This module
// wires it together — the renderer and post chain, the land, water, plants,
// cabin, case, sky, climate, clouds and mist — and runs the hands: the
// camera (orbit, pan, zoom, an idle drift, a shake on lightning) and the
// five tools.
//   hand  — grab and fling clouds; hold one and it rains or snows, and after
//           three seconds it fires lightning (shaking still charges it); shake
//           it to charge a storm; drag the sun or moon to turn the time;
//           click water to splash it; brush a tree to rustle it, press one
//           to shake off snow, leaves, petals or dust, drag across it to bend it
//   wind  — sweep across the land: the air moves only where you sweep
//   cloud — press in the sky to condense a cloud; hold to grow it, drag to
//           stretch it
//   fog   — brush mist into the valleys

import * as THREE from 'three';
import { createRender } from './render.js';
import { createTerrain, heightTexture } from './terrain.js';
import { createWater } from './water.js';
import { createVegetation } from './vegetation.js';
import { createCase, CASE } from './case.js';
import { createSky, timeFromPoint } from './sky.js';
import { createCabin } from './cabin.js';
import { createClimate } from './climate.js';
import { createClouds, CLOUD_Y } from './clouds.js';
import { createFog } from './fog.js';
import { createLife } from './life.js';
import { createWeatherAudio } from './audio.js';
import { createWeatherUI, createCameraPad } from './ui.js';
import { createCameraRig } from './camera.js';
import { createAir } from './air.js';
import { createCave, caveUniform } from './cave.js';
import { LAKE, heightAt, waterAt } from './world.js';

const K = 5.2;

export function createShared() {
  return {
    uniforms: {
      time: { value: 0 }, snow: { value: 0 }, wet: { value: 0 }, dry: { value: 0.15 }, frost: { value: 0 },
      grassA: { value: new THREE.Color(0.085, 0.19, 0.04) }, grassB: { value: new THREE.Color(0.2, 0.32, 0.07) },
      grassDry: { value: new THREE.Color(0.55, 0.5, 0.25) }, lakeY: { value: LAKE.y }, cave: caveUniform(), autumn: { value: 0 }, peakSnow: { value: 0.35 },
      sunAmount: { value: 1 }, wind: { value: new THREE.Vector2(0.8, 0.3) }, windStr: { value: 0.35 },
      glassFrost: { value: 0 }, humidity: { value: 0.45 }, cloudCover: { value: 0.1 }, aurora: { value: 0 }, rainbow: { value: 0 },
      windowGlow: { value: 0 }, smoke: { value: 0.5 }, field: { value: null }, fieldBox: { value: new THREE.Vector4() }, flash: { value: 0 }, gold: { value: 0 }, keyI: { value: 1 }, air: { value: null }, airBox: { value: new THREE.Vector4(-62, -44, 124, 88) },
      rainLocal: { value: 0 }, ice: { value: 0 }, night: { value: 0 }, fallsFrozen: { value: 0 },
      pineCol: { value: new THREE.Color(0.11, 0.2, 0.1) }, flowers: { value: 1 }, leafCol: { value: new THREE.Color(0.17, 0.3, 0.08) }, leafAmount: { value: 1 }, blossom: { value: 1 },
      sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color(1, 0.95, 0.85) },
      skyTop: { value: new THREE.Color(0.38, 0.55, 0.75) }, skyHorizon: { value: new THREE.Color(0.75, 0.8, 0.82) },
    },
  };
}

/** Where a ray meets the ground (marched against the heightfield), or null. */
function groundHit(ray, out) {
  const o = ray.origin, d = ray.direction;
  let t = 0;
  for (let i = 0; i < 400; i++) {
    const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t;
    const g = Math.max(heightAt(x, z), waterAt(x, z) ?? -99);
    if (y <= g && Math.abs(x) < CASE.X && Math.abs(z) < CASE.Z) { out.set(x, g, z); return out; }
    t += Math.max(0.15, (y - g) * 0.5);
    if (t > 600) break;
  }
  return null;
}

export function startWeatherglass(canvas) {
  const R = createRender(canvas);
  const shared = createShared();
  shared.heightTex = heightTexture();
  const state = {
    time: (15 * 60 + 14) / 1440, playing: true, dayLength: 300, moonPhase: 0.36,
    storm: 0, cloudCover: 0.1, flash: 0, auroraOn: false, rainbowOn: false, dusk: 0, cold: 0, ice: 0,
  };
  shared.state = state;

  const terrain = createTerrain(R.scene, shared);
  const water = createWater(R.scene, shared);
  const cave = createCave(R.scene, shared);
  const veg = createVegetation(R.scene, shared);
  const air = createAir(R.scene, shared);
  const glassCase = createCase(R.scene, R.renderer, shared);
  const sky = createSky(R.scene, R, shared);
  const cabin = createCabin(R.scene, shared);
  const climate = createClimate(shared, glassCase.panes);
  const fog = createFog(R.scene, shared);
  const life = createLife(R.scene, shared, { veg, water, air, cave });
  const audio = createWeatherAudio();
  let camShake = 0;
  const clouds = createClouds(R.scene, shared, climate, {
    strikeTarget(x, z) {
      // the tallest thing near: a pine, a peak, else the ground (or the water)
      // lightning takes the shortest way down: the tallest tree near, a peak, a crag
      let best = null, bestH = -1;
      for (const kind of ['pine', 'broad', 'maple', 'birch', 'willow', 'blossom']) for (const t of veg.trees[kind] || []) {
        const [tx, tz, sz, slim] = t, d = Math.hypot(tx - x, tz - z);
        if (d > 9) continue;
        const top = heightAt(tx, tz) + sz * (kind === 'pine' ? 1.1 * (slim < 1 ? 1.28 : 1) : 1.0);
        if (top - d * 0.15 > bestH) { bestH = top - d * 0.15; best = new THREE.Vector3(tx, top, tz); best.tree = { kind, x: tx, z: tz, sz, y: top, r: sz * 0.5, t }; }
      }
      for (let k = 0; k < 14; k++) {
        const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * 8;
        const gx = x + Math.cos(a) * r, gz = z + Math.sin(a) * r;
        const gh = Math.max(heightAt(gx, gz), waterAt(gx, gz) ?? -99);
        if (gh - r * 0.15 > bestH + 0.3) { bestH = gh - r * 0.15; best = new THREE.Vector3(gx, gh, gz); }
      }
      return best;
    },
    onCrackle(c) { if (c.grabbed) audio.zap(c.charge); },
    onStrike(p) {
      audio.crack(1);
      ui.done('storm');
      const d = p.distanceTo(R.camera.position) / K;
      setTimeout(() => audio.thunder(), (0.12 + d * 0.025) * 1000);
      if (waterAt(p.x, p.z) !== null) water.ripple(p.x, p.z, 2);
      if (p.tree) shakeTree(p.tree, 1.2);
      life.scare(p.x, p.z, 16);
      camShake = 0.6;
    },
    onMerge() { audio.click(); },
    airAt(x, z) { return air.sample(x, z); },
    onShowers(list) { water.setShowers(list); },
  });

  // ---------- camera ----------
  const rig = createCameraRig(R.camera);
  const { orbit, goal } = rig;
  let idle = 0;
  function applyCamera(dt = 1) {
    rig.step(dt);
    if (camShake > 0) R.camera.position.add(new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, 0).multiplyScalar(camShake * 0.6));
    // the sharp band of the tilt-shift widens as the camera pulls back
    const zoom = THREE.MathUtils.clamp((orbit.dist - 60) / 240, 0, 1);
    R.setTilt(0.47, 0.22 + zoom * 0.08, 5 - zoom * 1.5);
  }
  const snapCamera = () => { orbit.yaw = goal.yaw; orbit.pitch = goal.pitch; orbit.dist = goal.dist; orbit.target.copy(goal.target); applyCamera(); };

  // ---------- pointer tools ----------
  const ui = createWeatherUI({ audio, state, climate });
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const plane = new THREE.Plane();
  const hit = new THREE.Vector3();
  const drag = {
    on: false, mode: null, cloud: null, last: new THREE.Vector2(), lastTime: 0, still: 0,
    worldVel: new THREE.Vector3(), lastWorld: new THREE.Vector3(), prevDir: new THREE.Vector2(), lastPuff: new THREE.Vector3(),
  };
  const setRay = (e) => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, R.camera);
  };
  // ---------- trees: the crown under a ray, and what touching one does ----------
  const treeSphere = new THREE.Sphere();
  function pickTree(r) {
    let best = null, bestT = Infinity;
    for (const kind of ['pine', 'broad', 'blossom', 'birch', 'maple', 'willow', 'shrub']) for (const t of veg.trees[kind] || []) {
      const [x, z, sz] = t, g = heightAt(x, z);
      const parts = kind === 'pine' ? [[0.42, 0.34], [0.78, 0.22]] : kind === 'shrub' ? [[0.34, 0.42]] : [[kind === 'birch' ? 0.78 : 0.66, kind === 'birch' ? 0.38 : 0.55]];
      for (const [hy, hr] of parts) {
        treeSphere.center.set(x, g + sz * hy, z); treeSphere.radius = sz * hr;
        if (r.intersectSphere(treeSphere, hit)) { const d = hit.distanceTo(r.origin); if (d < bestT) { bestT = d; best = { kind, x, z, sz, y: g + sz * hy, r: sz * hr, t }; } }
      }
    }
    if (best && groundHit(r, tmpHit) && tmpHit.distanceTo(r.origin) < bestT - 1.5) return null;   // the ground is in front
    return best;
  }
  const tmpHit = new THREE.Vector3();
  const snowLoad = new Map();   // tree id → snow left on its boughs
  function shakeTree(tr, strength) {
    air.addShake(tr.x, tr.z, strength, tr.r * 1.3 + 0.8);
    const cs = climate.state, s = cs.season;
    const snowy = climate.snowAt(tr.x, tr.z) > 0.06 || shared.uniforms.snow.value > 0.15;
    const frosty = shared.uniforms.frost.value > 0.45;
    const n = Math.round(strength * 10);
    if (snowy || frosty) {
      // snow (or rime on a frosty night) shaken loose from the boughs. Each tree
      // holds only so much: the first touch lets most of it go, later touches a
      // little, and the load builds back slowly (faster while it is snowing).
      const now = performance.now() / 1000, rec = snowLoad.get(tr.t) ?? { load: 1, at: now };
      const refill = 0.012 + shared.uniforms.snow.value * 0.02 + (cs.rain ?? 0) * 0.05;
      rec.load = Math.min(1, rec.load + (now - rec.at) * refill); rec.at = now;
      const take = rec.load * Math.min(1, strength * 0.8);
      rec.load -= take; snowLoad.set(tr.t, rec);
      const n = Math.round(take * (snowy ? 70 : 30) * (0.6 + tr.r * 0.25));
      if (n > 0) air.burst(tr.x, tr.y + tr.r * 0.25, tr.z, tr.r * 0.85, 'snow', n);
    } else if (tr.kind === 'blossom' && shared.uniforms.blossom.value > 0.3) {
      for (let i = 0; i < n * 1.4; i++) life.dropLeaf(tr.x + (Math.random() - 0.5) * tr.r * 1.4, tr.y + (Math.random() - 0.3) * tr.r, tr.z + (Math.random() - 0.5) * tr.r * 1.4, new THREE.Color(0.98, 0.74, 0.84));
    } else if (tr.kind !== 'pine' && s > 1.45 && s < 2.75 && shared.uniforms.leafAmount.value > 0.1) {
      for (let i = 0; i < n * 1.2; i++) life.dropLeaf(tr.x + (Math.random() - 0.5) * tr.r * 1.4, tr.y + (Math.random() - 0.3) * tr.r, tr.z + (Math.random() - 0.5) * tr.r * 1.4, shared.uniforms.leafCol.value);
    } else {
      air.burst(tr.x, tr.y, tr.z, tr.r * 0.8, 'dust', Math.round(strength * 34));
      if (tr.kind !== 'pine' && shared.uniforms.leafAmount.value > 0.3 && strength > 0.6) for (let i = 0; i < 3; i++) life.dropLeaf(tr.x + (Math.random() - 0.5) * tr.r, tr.y, tr.z + (Math.random() - 0.5) * tr.r, shared.uniforms.leafCol.value);
    }
    life.scare(tr.x, tr.z, 4 + strength * 4);
    audio.rustle?.(strength);
  }
  let hoverTree = null, hoverAt = 0;

  const onPlaneY = (y) => { plane.set(new THREE.Vector3(0, 1, 0), -y); return ray.ray.intersectPlane(plane, hit); };

  function applyTool(e) {
    setRay(e);
    if (drag.mode === 'fog' && groundHit(ray.ray, hit)) { climate.splatFog(hit.x, hit.z, 3.6, 0.22); audio.whoosh?.(); }
    if (drag.mode === 'wipe') {
      const hits = ray.intersectObjects(glassCase.panes.map((p) => p.mesh));
      if (hits.length) {
        const p = glassCase.panes.find((q) => q.mesh === hits[0].object);
        climate.wipe(p, hits[0].uv.x, hits[0].uv.y);
        audio.squeak?.();
        ui.hintOnce('wipe', 'Wiped glass slowly mists back over');
      }
    }
  }

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    audio.start();
    idle = 0;
    setRay(e);
    Object.assign(drag, { on: true, mode: null, cloud: null, still: 0 });
    drag.last.set(e.clientX, e.clientY);
    drag.lastTime = performance.now();
    drag.worldVel.set(0, 0, 0);
    if (e.button === 1 || (e.button === 2 && e.shiftKey)) { drag.mode = 'pan'; return; }
    if (e.button === 2) { drag.mode = 'orbit'; return; }
    const tool = ui.tool;
    if (tool === 'hand') {
      if (sky.sun.material.uniforms.uVis.value > 0.1 && ray.intersectObject(sky.sunGrab).length) { drag.mode = 'sun'; audio.chime(); ui.done('sun'); return; }
      if (sky.moon.material.uniforms.uVis.value > 0.1 && ray.intersectObject(sky.moonGrab).length) { drag.mode = 'moon'; audio.chime(); ui.done('sun'); return; }
      const c = clouds.pick(ray.ray);
      if (c) {
        drag.mode = 'cloud'; drag.cloud = c; c.grabbed = true;
        c.target = c.pos.clone();
        drag.lastWorld.copy(c.pos);
        audio.click();
        ui.done('grab');
        return;
      }
      const tr = pickTree(ray.ray);
      if (tr) {
        drag.mode = 'tree'; drag.tree = tr;
        shakeTree(tr, 1);
        if (groundHit(ray.ray, hit)) drag.lastWorld.copy(hit);
        ui.hintOnce('tree', 'Drag across a tree to bend it in the wind');
        return;
      }
      if (groundHit(ray.ray, hit)) {
        life.scare(hit.x, hit.z, 3.5);
        if (waterAt(hit.x, hit.z) !== null) { water.ripple(hit.x, hit.z, 1.2); audio.splash?.(); drag.mode = 'wake'; return; }
      }
      drag.mode = 'orbit';
    } else if (tool === 'cloud') {
      if (onPlaneY(CLOUD_Y)) {
        const c = clouds.addCloud(THREE.MathUtils.clamp(hit.x, -CASE.X + 6, CASE.X - 6), CLOUD_Y, THREE.MathUtils.clamp(hit.z, -CASE.Z + 6, CASE.Z - 6), 0.22, 0.25, 3);
        c.grabbed = true; c.target = c.pos.clone();
        drag.mode = 'grow'; drag.cloud = c; drag.lastPuff.copy(c.pos); drag.lastWorld.copy(c.pos);
        audio.click();
      }
    } else if (tool === 'wind') {
      drag.mode = 'wind';
      if (groundHit(ray.ray, hit)) drag.lastWorld.copy(hit);
    } else if (tool === 'fog') drag.mode = 'fog';
    else if (tool === 'wipe') drag.mode = 'wipe';
    applyTool(e);
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!drag.on) {
      // brushing over a tree with the hand rustles it
      const now = performance.now();
      if (ui.tool === 'hand' && now - hoverAt > 90) {
        hoverAt = now;
        setRay(e);
        const tr = pickTree(ray.ray);
        if (tr && (!hoverTree || hoverTree.t !== tr.t)) shakeTree(tr, 0.35);
        hoverTree = tr;
        canvas.style.cursor = tr ? 'grab' : '';
      }
      return;
    }
    const now = performance.now();
    const dtp = Math.max(1, now - drag.lastTime) / 1000;
    const dx = e.clientX - drag.last.x, dy = e.clientY - drag.last.y;
    drag.last.set(e.clientX, e.clientY);
    drag.lastTime = now;
    idle = 0;
    const speed = Math.hypot(dx, dy) / dtp;
    if (drag.mode === 'orbit') {
      rig.rotate(-dx * 0.005);
      rig.tilt(dy * 0.004);
    } else if (drag.mode === 'pan') {
      const s = orbit.dist * 0.0012;
      const right = new THREE.Vector3().setFromMatrixColumn(R.camera.matrixWorld, 0);
      goal.target.addScaledVector(right, -dx * s).add(new THREE.Vector3(0, dy * s, 0));
      rig.clampGoal(); rig.manual();
    } else if (drag.mode === 'cloud' || drag.mode === 'grow') {
      setRay(e);
      const c = drag.cloud;
      if (onPlaneY(c.pos.y)) {
        c.target.set(hit.x, c.pos.y, hit.z);
        drag.worldVel.multiplyScalar(0.4).addScaledVector(hit.clone().sub(drag.lastWorld).divideScalar(dtp), 0.6);
        if (drag.mode === 'grow' && hit.distanceTo(drag.lastPuff) > 0.32 * K && c.puffs.length < 13) {
          const r = c.size * K;
          c.puffs.push({ x: (hit.x - c.pos.x) / r * 0.8, y: (Math.random() - 0.3) * 0.3, z: (hit.z - c.pos.z) / r * 0.8, r: 0.5 + Math.random() * 0.25 });
          drag.lastPuff.copy(hit);
        }
        drag.lastWorld.copy(hit);
      }
      if (drag.mode === 'cloud') {
        // shaking: quick reversals of a fast hand build the charge
        const dir = new THREE.Vector2(dx, dy).normalize();
        if (speed > 900 && dir.dot(drag.prevDir) < -0.2) {
          c.charge += 0.11;
          if (c.charge >= 1) { c.charge = 0.15; clouds.strike(c, R.camera); ui.done('storm'); }
        }
        drag.prevDir.copy(dir);
      }
    } else if (drag.mode === 'sun' || drag.mode === 'moon') {
      setRay(e);
      plane.set(new THREE.Vector3(0, 0, 1), 10);
      if (ray.ray.intersectPlane(plane, hit)) state.time = timeFromPoint(hit.x, hit.y, drag.mode === 'moon');
    } else if (drag.mode === 'wind') {
      setRay(e);
      if (groundHit(ray.ray, hit)) {
        const d = hit.clone().sub(drag.lastWorld);
        const len = Math.hypot(d.x, d.z);
        if (len > 0.15) {
          // push the air only where the hand goes, as fast as it moves
          const sp = Math.min(30, len / dtp * 0.9);
          const steps = Math.max(1, Math.ceil(len / 1.5));
          for (let i = 1; i <= steps; i++) air.splat(drag.lastWorld.x + d.x * i / steps, drag.lastWorld.z + d.z * i / steps, d.x / len * sp, d.z / len * sp, 4.2, 0.55);
          audio.wind(Math.min(1, 0.2 + sp / 30));
          if (sp > 8) ui.done('wind');
        }
        drag.lastWorld.copy(hit);
      }
    } else if (drag.mode === 'tree') {
      setRay(e);
      if (groundHit(ray.ray, hit)) {
        const d = hit.clone().sub(drag.lastWorld), len = Math.hypot(d.x, d.z);
        if (len > 0.1) {
          const sp = Math.min(26, len / dtp * 0.8), tr = drag.tree;
          air.splat(tr.x, tr.z, d.x / len * sp, d.z / len * sp, tr.r + 1.5, 0.7);
          if (Math.random() < 0.15) air.addShake(tr.x, tr.z, 0.5, tr.r + 0.8);
        }
        drag.lastWorld.copy(hit);
      }
    } else if (drag.mode === 'wake') {
      setRay(e);
      if (groundHit(ray.ray, hit) && waterAt(hit.x, hit.z) !== null && Math.random() < 0.3) water.ripple(hit.x, hit.z, 0.6);
    } else applyTool(e);
  });

  const release = () => {
    if (!drag.on) return;
    const c = drag.cloud;
    if (c) {
      c.grabbed = false;
      if (drag.mode === 'cloud') {
        c.vel.set(drag.worldVel.x, 0, drag.worldVel.z);
        const v = Math.hypot(c.vel.x, c.vel.z), cap = 7 * K;
        if (v > cap) c.vel.multiplyScalar(cap / v);
      }
    }
    drag.on = false; drag.mode = null; drag.cloud = null;
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    idle = 0;
    setRay(e);
    const c = ui.tool === 'hand' ? clouds.pick(ray.ray) : null;
    if (c) { c.squeeze = Math.min(1.5, c.squeeze + 0.12); ui.done('squeeze'); return; }
    rig.zoom(Math.exp(e.deltaY * 0.0011));
  }, { passive: false });

  // ---------- keys ----------
  addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement) return;
    const k = e.key.toLowerCase();
    if (k === 'r') reset();
    if (k === ' ') { state.playing = !state.playing; e.preventDefault(); }
  });
  // the camera pad: hold to rotate, tilt, zoom, pan; named views; Shift+arrows, +/−, 0 and V
  createCameraPad(rig, { onUse: () => { idle = 0; audio.start(); } });
  function reset() {
    state.time = (15 * 60 + 14) / 1440;
    state.playing = true;
    climate.reset();
    for (const c of [...clouds.clouds]) c.dissolving = true;
    clouds.addCloud(-12, CLOUD_Y, -4, 1.1, 0.35);
    clouds.addCloud(6, CLOUD_Y + 1.5, 2, 0.9, 0.3);
    clouds.addCloud(17, CLOUD_Y - 0.8, -7, 0.8, 0.25);
    audio.chime();
  }
  function clearSkies() {
    for (const c of clouds.clouds) c.dissolving = true;
    climate.clearFog();
    audio.whoosh?.();
  }
  ui.bind({ reset, clearSkies });

  // ---------- the loop ----------
  const clock = new THREE.Clock();
  let time = 0, first = true, uiTick = 0;
  function frame() {
    requestAnimationFrame(frame);
    const dt = Math.min(clock.getDelta(), 0.05);
    time += dt;
    idle += dt;
    shared.uniforms.time.value = time;
    if (state.playing) {
      const before = state.time;
      state.time = (state.time + dt / state.dayLength) % 1;
      if (state.time < before) state.moonPhase = (state.moonPhase + 1 / 29.5) % 1;
    }

    // a held cloud is squeezed: it rains (or snows, below freezing) while you hold it,
    // harder when you hold it still — and it charges for a bolt meanwhile (clouds.js)
    if (drag.mode === 'cloud' && drag.cloud) {
      const sp = Math.hypot(drag.cloud.vel.x, drag.cloud.vel.z);
      drag.still = sp < 1.2 ? drag.still + dt : 0;
      drag.cloud.squeeze = Math.min(1.5, drag.cloud.squeeze + (drag.still > 0.2 ? 0.6 : 0.4) * dt);
      if (drag.cloud.squeeze > 0.3) ui.done('squeeze');
      if (drag.still > 0.2 && Math.random() < dt * 2) audio.squish?.();
    }
    if (drag.mode === 'grow' && drag.cloud) {
      drag.cloud.size = Math.min(1.8, drag.cloud.size + dt * (0.25 + climate.state.humidity * 0.6));
      drag.cloud.water = Math.min(0.9, drag.cloud.water + dt * 0.08);
    }

    // idle: after a while, the camera drifts on its own
    if (idle > 30 && !drag.on && !rig.holding) goal.yaw += dt * 0.02;
    camShake = Math.max(0, camShake - dt * 2);
    applyCamera(dt);

    const L = sky.update(dt, state, R.camera);
    climate.update(dt, { time: state.time, night: shared.uniforms.night.value, sun: shared.uniforms.sunAmount.value, clock: time, elev: L.elev });
    const cs = climate.state;
    air.update(dt, R.camera, climate.state);
    water.update(dt);
    clouds.update(dt, R.camera);
    Object.assign(state, { storm: cs.storm, cloudCover: cs.cloudCover, auroraOn: cs.auroraOn, rainbowOn: cs.rainbowOn, cold: cs.cold, ice: cs.lakeIce });
    state.dusk = 1 - THREE.MathUtils.smoothstep(L.elev, -0.02, 0.18);
    cabin.update(dt, state, R.camera, (x, z) => air.sample(x, z), climate.tempAt(2.6));
    life.update(dt, cs, state);
    glassCase.setGauge(cs.seaTemp, cs.humidity);
    audio.rain(Math.min(1, cs.rain * 0.6));
    audio.wind(Math.min(1, 0.12 + cs.windStr * 0.4));

    uiTick += dt;
    if (uiTick > 0.2) { uiTick = 0; ui.update(state, cs); }

    R.render(time);
    if (first) { first = false; document.querySelector('#status')?.classList.add('done'); }
  }
  // the lake's mirror: rendered before each frame, without the grass and flowers
  water.setMirrorHide([veg.grass, veg.flowers, air.wisps]);
  R.beforeRender.push((renderer, scene, camera) => water.renderMirror(renderer, scene, camera));
  function resize() {
    R.setSize(innerWidth, innerHeight); rig.resize();
    const pr = R.renderer.getPixelRatio();
    water.setMirrorSize(innerWidth * pr, innerHeight * pr);
  }
  addEventListener('resize', resize);
  resize();
  rig.setView('whole', true);
  snapCamera();
  frame();
  document.querySelector('#badge').textContent = `WebGL2 · three r${THREE.REVISION}`;
  return { R, shared, terrain, water, veg, glassCase, sky, cabin, climate, clouds, fog, life, state, orbit: goal, rig, air, applyCamera: snapCamera, scene: R.scene, ui, reset, clearSkies };
}
