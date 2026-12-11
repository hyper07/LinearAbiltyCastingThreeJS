/**
 * Lantern Tide — relight six lighthouses before night.
 *
 * A small catboat in a chalk-cliff archipelago, on the toon sea kit
 * (src/shared/toonsea/). The day runs dawn → day → sunset → night on a clock;
 * a squall with lightning rolls through mid-way; a light column marks the
 * nearest dark lighthouse and its ring lights it when you sail through.
 * Speed follows a sailing polar (no-go into the wind, fastest on a beam
 * reach); Space trims; glow-bobs give a short burst.
 *
 * Headless hooks: window.lanternTide = { state, renderer, scene, camera, ocean, boat, sky, world, ... }.
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { createToonOcean } from '../toonsea/ocean.js';
import { createToonSky, createRain } from '../toonsea/sky.js';
import { createLightning } from '../toonsea/lightning.js';
import { createWindStreaks } from '../toonsea/wind.js';
import { createSailboat } from '../toonsea/boat.js';
import { createCompass } from '../toonsea/compass.js';
import { setToonPalette, toonLightIntensity } from '../toonsea/toon.js';
import { PALETTES, paletteAt, mixPalette, lightDirection } from '../toonsea/palettes.js';
import { resolveQuality, detectGpu } from '../toonsea/quality.js';
import { stepBoat, headingVector, vectorHeading, trueWindAngle, windSide, damp, clamp, NO_GO_DEG, angleDiff, wrapAngle } from '../toonsea/math.js';
import { HelpPanel } from '../helpPanel.js';
import { makeArchipelago, seaDistance, islandHeightAt, relativeBearing, resolveShore, phaseAt, squallAt, windAt, pointOfSail, nextTarget, newState, DAY_SECONDS, WORLD_RADIUS, BOB_RADIUS, BOOST_SECONDS, LIGHTHOUSES } from './rules.js';
import { createWorld } from './world.js';
import { BEAM_RANGE } from './lighthouse.js';
import { createAudio } from './audio.js';
import { makeHull, modelCredits } from './models.js';
import { createSailor } from './sailor.js';

const $ = (s) => document.querySelector(s);

export const CONTROLS = {
  title: 'How to play — Lantern Tide',
  goal: 'Relight all six lighthouses before full night: sail into the glowing ring off each one. A light column marks the nearest dark lighthouse and the gold diamond on the compass points to it. You cannot sail straight into the wind (the shaded wedge on the compass); you are fastest sailing across it. Glow-bobs give a short burst of speed. A squall blows through at midday.',
  groups: [
    { name: 'Sail', rows: [
      { id: 'steer', keys: ['A', 'D'], codes: ['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight'], does: 'Steer (or ← →)', touch: 'Stick left / right', hint: true },
      { id: 'full', keys: ['W'], codes: ['KeyW', 'ArrowUp'], does: 'Full sail (or ↑)', touch: 'Stick up' },
      { id: 'ease', keys: ['S'], codes: ['KeyS', 'ArrowDown'], does: 'Ease the sail to slow down (or ↓)', touch: 'Stick down' },
      { id: 'trim', keys: ['Space'], codes: ['Space'], does: 'Hold to trim the sail for extra speed', touch: 'TRIM button', hint: true }
    ] },
    { name: 'Camera', rows: [
      { id: 'cam', keys: ['C'], codes: ['KeyC'], does: 'Chase / high / orbit camera', touch: '◎ button', hint: true },
      { id: 'look', keys: ['Left-drag'], codes: [], does: 'Look around the boat' },
      { id: 'zoom', keys: ['Wheel'], codes: [], does: 'Zoom' }
    ] },
    { name: 'Menus', rows: [
      { id: 'help', keys: ['H'], codes: ['KeyH'], does: 'How to play', touch: '? button' },
      { id: 'mute', keys: ['M'], codes: ['KeyM'], does: 'Sound on / off', touch: '♪ button' }
    ] }
  ]
};

export async function startLanternTide() {
  const params = new URLSearchParams(location.search);
  const qChoice = params.get('quality') ?? localStorage.getItem('lanternTide.quality') ?? 'auto';
  const canvas = $('#view');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const Q = resolveQuality(qChoice, detectGpu(renderer));
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, Q.pixelRatio));
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = Q.shadows;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.info.autoReset = false; // count every pass of a frame (heightmap, wake, shadow, bloom)

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(52, innerWidth / innerHeight, 0.5, 9000);
  const arch = makeArchipelago(Number(params.get('seed')) || 20261211);

  const ocean = createToonOcean({
    renderer, scene, quality: Q, palette: PALETTES.sunset, amplitude: 0.5,
    wind: { windFrom: arch.windFrom, strength: 0.7 },
    shore: { distance: (x, z) => seaDistance(arch.islands, x, z), bounds: arch.bounds, resolution: Q.name === 'low' ? 512 : 1024 },
    fogDensity: 0.0011
  });
  const sky = createToonSky({ palette: PALETTES.sunset, quality: Q });
  scene.add(sky.group);
  const rain = createRain({ count: Q.rain });
  scene.add(rain.mesh);
  const lightning = createLightning({ ocean });
  scene.add(lightning.group);
  const streaks = createWindStreaks({ count: Q.streaks });
  scene.add(streaks.group);
  const wet = { value: 0 }; // rain darkens the chalk in the squall
  $('#status span').textContent = 'Raising the lighthouses…';
  const [world, hull] = await Promise.all([createWorld(scene, arch, { quality: Q, ocean, wet }), makeHull(5.4).catch((e) => (console.warn('hull model missing, using the lofted hull', e.message), null))]);
  const boat = createSailboat({ quality: Q, hull });
  const sailor = hull ? await createSailor(boat, hull).catch((e) => (console.warn('sailor model missing', e.message), null)) : null;
  scene.add(boat.object);
  const HDR = (c, k) => new THREE.Color(c).multiplyScalar(Q.bloom ? k : 1);
  for (const l of world.lights) {
    l.column.mesh.material.uniforms.uColor.value.copy(HDR('#ffc25e', 0.85));
    l.ring.mesh.material.uniforms.uColor.value.copy(HDR('#ffe3a0', 1.25));
  }

  const sun = new THREE.DirectionalLight('#ffffff', 2.4);
  sun.castShadow = Q.shadows;
  sun.shadow.mapSize.set(Q.shadowMap, Q.shadowMap);
  Object.assign(sun.shadow.camera, { left: -55, right: 55, top: 55, bottom: -55, near: 1, far: 400 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target);

  let composer = null;
  let bloom = null;
  if (Q.bloom) {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.55, 0.5, 1.0);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
  }

  const audio = createAudio();
  const compass = createCompass($('#compassHost'), { size: 138 });

  // ---------------------------------------------------------------- state
  let S = newState(arch);
  const pal0 = PALETTES.sunset;
  const view = { mode: 'chase', yaw: 0, pitch: 0, userYaw: 0, userPitch: 0, dist: 17, dragging: false, dragT: 9, pos: new THREE.Vector3(0, 20, 80), look: new THREE.Vector3() };
  const keys = new Set();
  const touch = { steer: 0, ease: 0, trim: false };
  let phaseOverride = null; // title / win / lost drive the sky directly
  let shownPhase = 2;
  let lightningT = 3;
  let toastT = 0;
  let paused = false;
  let endT = -1;
  let edgeWarned = false;
  const wind = { from: arch.windFrom, strength: 0.7 };

  function resetGame() {
    S = newState(arch);
    // never start in irons: turn the bow off the wind if needed
    const twa = trueWindAngle(S.heading, arch.windFrom);
    if (twa < (75 * Math.PI) / 180) S.heading = wrapAngle(arch.windFrom + (angleDiff(arch.windFrom, S.heading) >= 0 ? 1 : -1) * (80 * Math.PI) / 180);
    for (const l of world.lights) {
      l.lh.setLit(false);
      l.ring.reset();
    }
    for (const b of world.bobs) b.taken = false;
    lightningT = 3;
    edgeWarned = false;
    renderPips();
  }

  // ---------------------------------------------------------------- HUD
  const pipsEl = $('#pips');
  pipsEl.innerHTML = Array.from({ length: LIGHTHOUSES }, () => '<span class="pip"><i></i></span>').join('');
  function renderPips() {
    [...pipsEl.children].forEach((p, i) => p.classList.toggle('lit', i < S.lit.size));
  }
  function toast(text, seconds = 2.8) {
    const t = $('#toast');
    t.textContent = text;
    t.classList.add('show');
    toastT = seconds;
  }
  const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

  const help = new HelpPanel({ host: document.body, id: 'lantern-tide', table: CONTROLS, onOpen: () => (paused = true), onClose: () => (paused = false) });

  // quality selector (applies by reloading; the choice is remembered)
  const seg = $('#qualitySeg');
  seg.querySelectorAll('button').forEach((b) => {
    b.classList.toggle('on', b.dataset.q === qChoice);
    b.addEventListener('click', () => {
      localStorage.setItem('lanternTide.quality', b.dataset.q);
      if (b.dataset.q !== qChoice) {
        const u = new URL(location.href);
        u.searchParams.set('quality', b.dataset.q);
        location.href = u.toString();
      }
    });
  });

  function play() {
    audio.start();
    resetGame();
    S.mode = 'play';
    phaseOverride = null;
    view.endYaw = null;
    view.mode = 'chase';
    $('#title').classList.add('hide');
    $('#end').classList.add('hide');
    $('#hud').classList.remove('off');
    document.body.classList.add('playing');
    canvas.focus();
    help.openFirstTime();
    toast('Relight the six lighthouses before night');
  }
  $('#play').addEventListener('click', play);
  $('#again').addEventListener('click', play);

  function finish(won) {
    S.mode = won ? 'won' : 'lost';
    endT = 0;
    phaseOverride = { from: shownPhase, to: 3, t: 0, dur: won ? 5 : 3 };
    if (won) {
      $('#endTitle').textContent = 'All six lights burn';
      $('#endText').textContent = 'The lamps sweep the dark water again. Every boat in the archipelago will find its way home tonight.';
    } else {
      $('#endTitle').textContent = 'Night has fallen';
      $('#endText').textContent = `${S.lit.size} of ${LIGHTHOUSES} lighthouses burn tonight. Catch the breeze earlier and sail across the wind — it is fastest on a beam reach.`;
    }
    $('#stLit').textContent = `${S.lit.size} / ${LIGHTHOUSES}`;
    $('#stTime').textContent = fmt(S.time);
    $('#stBobs').textContent = String(S.bobs.size);
  }

  // ---------------------------------------------------------------- input
  addEventListener('keydown', (e) => {
    if (help.isOpen) return;
    if (e.code === 'KeyH') {
      help.toggle();
      e.preventDefault();
      return;
    }
    if (e.code === 'KeyM') return toggleMute();
    if (e.code === 'KeyC') return cycleCamera();
    if (e.code === 'Enter' && S.mode !== 'play') return play();
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    keys.add(e.code);
    audio.start();
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());
  function toggleMute() {
    audio.setMuted(!audio.muted);
    $('#btnMute').textContent = audio.muted ? '×' : '♪';
  }
  function cycleCamera() {
    const order = ['chase', 'high', 'orbit'];
    view.mode = order[(order.indexOf(view.mode) + 1) % order.length];
    view.userYaw = view.userPitch = 0;
    if (view.mode === 'orbit') {
      view.yaw = view.curYaw ?? 0;
      view.pitch = 0.35;
      view.dist = 30;
    }
    if (S.mode === 'play') toast({ chase: 'Chase camera', high: 'High camera', orbit: 'Orbit camera — drag to look' }[view.mode], 1.4);
  }
  $('#btnCam').addEventListener('click', cycleCamera);
  $('#btnMute').addEventListener('click', toggleMute);
  $('#btnHelp').addEventListener('click', () => help.toggle());

  let drag = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    drag = { x: e.clientX, y: e.clientY, id: e.pointerId };
    canvas.setPointerCapture(e.pointerId);
    audio.start();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    drag.x = e.clientX;
    drag.y = e.clientY;
    view.dragging = true;
    view.dragT = 0;
    if (view.mode === 'orbit') {
      view.yaw -= dx * 0.006;
      view.pitch = clamp(view.pitch + dy * 0.004, 0.05, 1.35);
    } else {
      view.userYaw -= dx * 0.006;
      view.userPitch = clamp(view.userPitch + dy * 0.004, -0.25, 0.9);
    }
  });
  const endDrag = () => {
    drag = null;
    view.dragging = false;
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    view.zoom = clamp((view.zoom ?? 1) * Math.exp(e.deltaY * 0.001), 0.45, 3.5);
  }, { passive: false });

  // touch controls
  if (matchMedia('(pointer: coarse)').matches || params.has('touch')) document.body.classList.add('touch');
  const stick = $('#stick');
  const knob = $('#knob');
  let stickId = null;
  const stickMove = (e) => {
    const r = stick.getBoundingClientRect();
    let dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
    let dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
    const l = Math.hypot(dx, dy);
    if (l > 1) {
      dx /= l;
      dy /= l;
    }
    touch.steer = Math.abs(dx) > 0.12 ? dx : 0;
    touch.ease = dy > 0.45 ? 1 : 0;
    knob.style.transform = `translate(${dx * 40}px, ${dy * 40}px)`;
  };
  stick.addEventListener('pointerdown', (e) => {
    stickId = e.pointerId;
    stick.setPointerCapture(e.pointerId);
    stickMove(e);
    audio.start();
  });
  stick.addEventListener('pointermove', (e) => e.pointerId === stickId && stickMove(e));
  const stickEnd = () => {
    stickId = null;
    touch.steer = 0;
    touch.ease = 0;
    knob.style.transform = '';
  };
  stick.addEventListener('pointerup', stickEnd);
  stick.addEventListener('pointercancel', stickEnd);
  const trimBtn = $('#trimBtn');
  trimBtn.addEventListener('pointerdown', (e) => {
    touch.trim = true;
    trimBtn.classList.add('on');
    trimBtn.setPointerCapture(e.pointerId);
  });
  const trimOff = () => {
    touch.trim = false;
    trimBtn.classList.remove('on');
  };
  trimBtn.addEventListener('pointerup', trimOff);
  trimBtn.addEventListener('pointercancel', trimOff);

  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight, false);
    composer?.setSize(innerWidth, innerHeight);
  });

  // ---------------------------------------------------------------- frame
  const clock = new THREE.Timer();
  const fwd = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  let fpsAcc = 0;
  let fpsN = 0;
  let fps = 60;
  let palette = pal0;

  function applyPalette(pal, storm) {
    palette = pal;
    ocean.setPalette(pal);
    sky.setPalette(pal);
    setToonPalette(pal);
    sun.color.set(pal.light);
    sun.intensity = toonLightIntensity(pal) * (1 - storm * 0.35);
    const d = lightDirection(pal);
    sun.position.set(S.x + d.x * 160, d.y * 160, S.z + d.z * 160);
    sun.target.position.set(S.x, 0, S.z);
    streaks.setColor(pal.foam);
    boat.setSprayColors(pal.foam, pal.seaLit);
    ocean.setFog(0.0011 + storm * 0.0019);
  }

  function steerInput() {
    let s = 0;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) s -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) s += 1;
    return clamp(s + touch.steer, -1, 1);
  }

  function frame() {
    clock.update();
    const dt = Math.min(clock.getDelta(), 0.05);
    fpsAcc += dt;
    fpsN++;
    if (fpsAcc > 0.5) {
      fps = fpsN / fpsAcc;
      fpsAcc = 0;
      fpsN = 0;
    }
    const live = S.mode === 'play' && !paused;
    if (live) {
      S.time += dt;
      S.frac = S.time / DAY_SECONDS;
    }

    // wind and weather
    const w = windAt(S.mode === 'title' ? 0.7 : S.frac, arch.windFrom);
    const storm = S.mode === 'play' || S.mode === 'won' || S.mode === 'lost' ? squallAt(S.frac) * (S.mode === 'play' ? 1 : 0) : 0;
    wind.from = w.from;
    wind.strength = w.strength;
    ocean.setWind(wind.from, wind.strength);

    // the boat
    let steer = 0;
    let trim = false;
    let sailAmt = 1;
    if (S.mode === 'play' && !paused) {
      steer = steerInput();
      trim = keys.has('Space') || touch.trim;
      const ease = keys.has('KeyS') || keys.has('ArrowDown') || touch.ease > 0;
      S.sail = damp(S.sail, ease ? 0.15 : 1, 2.5, dt);
      sailAmt = S.sail;
      S.boost = Math.max(0, S.boost - dt);
    } else if (S.mode === 'title') {
      steer = 0.22; // the boat idles round in a wide circle behind the title
      sailAmt = 0.8;
    } else {
      steer = 0.12;
      sailAmt = 0.22;
    }
    if (!paused && !window.lanternTide?.hold) {
      const nb = stepBoat({ heading: S.heading, speed: S.speed }, { steer, trim, sail: sailAmt, boost: S.boost > 0 ? 1 : 0 }, wind, dt);
      S.heading = nb.heading;
      S.speed = nb.speed;
      S.twa = nb.twa;
      S.trim = trim;
      const f = headingVector(S.heading);
      let nx = S.x + f.x * S.speed * dt;
      let nz = S.z + f.z * S.speed * dt;
      const hit = resolveShore(arch.islands, nx, nz);
      if (hit.hit) {
        nx = hit.x;
        nz = hit.z;
        if (S.speed > 1.5 && live) {
          audio.bump();
          S.bumps++;
          boat.jumpSplash(0.6);
        }
        S.speed *= Math.pow(0.15, dt * 4);
      }
      const r = Math.hypot(nx, nz);
      if (r > WORLD_RADIUS) {
        nx *= WORLD_RADIUS / r;
        nz *= WORLD_RADIUS / r;
        S.speed *= 0.96;
        if (live && !edgeWarned) {
          toast('The open sea is too rough — turn back to the islands');
          edgeWarned = true;
        }
      } else if (r < WORLD_RADIUS - 60) edgeWarned = false;
      S.x = nx;
      S.z = nz;
    }
    const target0 = S.mode === 'play' ? nextTarget(arch.lighthouses, S.lit, S.x, S.z) : null;
    boat.group.position.set(S.x, 0, S.z);
    boat.group.rotation.y = -S.heading;
    boat.update(dt, { ocean, speed: S.speed, twa: S.twa ?? 1.5, side: windSide(S.heading, wind.from), trim: S.trim, steer, sail: sailAmt, strength: wind.strength });
    sailor?.update(dt, { steer, bearing: target0 ? relativeBearing(S.x, S.z, S.heading, target0.ring.x, target0.ring.z) : 0 });
    const splash = boat.takeSplash();
    if (splash) {
      ocean.splash(splash.x, splash.z, 5, 0.9, true);
      audio.splash(splash.power);
    }

    // goals
    const target = S.mode === 'play' ? nextTarget(arch.lighthouses, S.lit, S.x, S.z) : null;
    for (const l of world.lights) {
      const lit = S.lit.has(l.id);
      const isTarget = target && target.id === l.id;
      l.column.setOpacity(damp(l.column.mesh.material.uniforms.uOpacity.value, isTarget ? 0.55 + 0.45 * clamp((shownPhase - 1.6) / 1.2, 0, 1) : 0, 2, dt));
      l.ring.mesh.position.y = 0;
      if (!lit) l.ring.setOpacity(S.mode === 'play' ? 1 : 0.7);
      l.ring.update(dt);
      l.column.update(dt);
      if (live && !lit && l.ring.contains(S.x, S.z)) {
        S.lit.add(l.id);
        S.litTimes.push(S.time);
        l.lh.setLit(true);
        l.ring.burst();
        audio.chime(S.lit.size - 1);
        sailor?.cheer();
        ocean.splash(l.ring.mesh.position.x, l.ring.mesh.position.z, 12, 1.1, true);
        renderPips();
        if (S.lit.size >= LIGHTHOUSES) {
          toast('All six lighthouses burn!', 4);
          finish(true);
        } else toast(`Lighthouse relit — ${S.lit.size} of ${LIGHTHOUSES}`);
      }
    }
    // glow-bobs
    const t = performance.now() / 1000;
    world.updateBobs(t, ocean.heightAt, ocean.normalAt);
    for (const b of world.bobs) {
      if (b.taken) continue;
      if (live && Math.hypot(b.x - S.x, b.z - S.z) < BOB_RADIUS + 1.5) {
        b.taken = true;
        S.bobs.add(b.i);
        S.boost = BOOST_SECONDS;
        audio.glint();
        ocean.splash(b.x, b.z, 4, 1, true);
        boat.jumpSplash(0.5);
        toast('Glow-bob — a burst of speed!', 1.6);
      }
    }

    // day, sky and weather
    let phase;
    if (phaseOverride) {
      phaseOverride.t += dt;
      phase = phaseOverride.from + (phaseOverride.to - phaseOverride.from) * Math.min(1, phaseOverride.t / phaseOverride.dur);
    } else if (S.mode === 'title') phase = 2.02;
    else phase = phaseAt(S.frac);
    if (window.lanternTide?.forcePhase != null) phase = window.lanternTide.forcePhase;
    shownPhase = phase;
    const stormK = window.lanternTide?.forceStorm ?? storm;
    let pal = paletteAt(phase);
    if (stormK > 0) pal = mixPalette(pal, PALETTES.storm, stormK * 0.85);
    applyPalette(pal, stormK);
    wet.value = damp(wet.value, stormK, 0.5, dt);
    const night = clamp((phase - 2.2) / 0.7, 0, 1);
    sky.setStorm(stormK);
    rain.setAmount(stormK);
    const wv = headingVector(wind.from + Math.PI);
    sky.setWind(wv.x * wind.strength * 6, wv.z * wind.strength * 6);
    boat.setLamp(night);

    // lightning in the squall
    if (stormK > 0.55 && (live || window.lanternTide?.forceStorm != null)) {
      lightningT -= dt;
      if (lightningT <= 0) {
        lightningT = 2.2 + Math.random() * 4;
        const a = S.heading + (Math.random() - 0.5) * 2.2;
        const d = 90 + Math.random() * 200;
        const p = headingVector(a);
        const x = S.x + p.x * d;
        const z = S.z + p.z * d;
        if (seaDistance(arch.islands, x, z) > 5) {
          lightning.strike(x, z, { top: 210 });
          audio.thunder(d);
        }
      }
    }
    const flash = lightning.update(dt);
    ocean.setFlash(flash * 0.35);
    sky.setFlash(flash * 0.7);

    // lighthouses and their pools on the sea
    const pools = [];
    for (const l of world.lights) {
      l.lh.update(dt, night);
      if (l.lh.on > 0.02) pools.push({ x: l.isl.lamp.x, z: l.isl.lamp.z, angle: l.lh.beamAngle, range: BEAM_RANGE * (0.4 + 0.6 * night) * l.lh.on });
    }
    ocean.setLightPools(pools, '#ffe2a0');

    // camera
    updateCamera(dt);
    ocean.update(dt, camera, boat.group.position);
    sky.update(dt, camera);
    rain.update(dt, camera, wv.x * wind.strength * 4, wv.z * wind.strength * 4);
    streaks.update(dt, boat.group.position, wind.from, wind.strength * (S.mode === 'play' ? 1 : 0.6));
    const sp = S.mode === 'play' ? S.speed : S.speed * 0.6;
    audio.update(dt, { speed: sp, wind: wind.strength, storm: stormK, turn: steer, night, playing: S.mode === 'play' });

    // HUD
    if (S.mode === 'play') {
      $('#kn').textContent = (S.speed * 1.944).toFixed(1);
      const pos = $('#pos');
      const ps = pointOfSail(S.twa ?? 1.5);
      if (pos.textContent !== ps) pos.textContent = ps;
      pos.classList.toggle('irons', ps === 'In irons');
      $('#tagTrim').classList.toggle('on', S.trim);
      $('#tagGlow').classList.toggle('on', S.boost > 0);
      $('#clockMark').style.left = `${clamp(S.frac, 0, 1) * 100}%`;
      $('#clockText').textContent = S.frac < 1 ? `Night falls in ${fmt(Math.max(0, DAY_SECONDS - S.time))}` : 'Night';
      if (S.frac >= 1 && S.mode === 'play') finish(false);
    }
    compass.update({ heading: S.heading, windFrom: wind.from, target: target ? vectorHeading(target.ring.x - S.x, target.ring.z - S.z) : null, noGoDeg: NO_GO_DEG });
    if (toastT > 0) {
      toastT -= dt;
      if (toastT <= 0) $('#toast').classList.remove('show');
    }
    if (endT >= 0) {
      endT += dt;
      if (endT > (S.mode === 'won' ? 3.2 : 2.2) && $('#end').classList.contains('hide')) {
        $('#end').classList.remove('hide');
        $('#hud').classList.add('off');
        document.body.classList.remove('playing');
        endT = -1;
      }
    }

    renderer.info.reset();
    if (composer) composer.render();
    else renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }

  function nearestLamp() {
    let best = null;
    let bd = Infinity;
    for (const isl of arch.lighthouses) {
      const d = Math.hypot(isl.lamp.x - S.x, isl.lamp.z - S.z);
      if (d < bd) { bd = d; best = isl.lamp; }
    }
    return best;
  }

  /** Highest island ground within a few metres of (x, z) — keeps the camera out of the cliffs. */
  function groundUnder(x, z) {
    let g = -Infinity;
    for (const isl of arch.islands) {
      if (Math.hypot(x - isl.x, z - isl.z) > isl.r * 1.6 + 12) continue;
      for (const [ox, oz] of [[0, 0], [6, 0], [-6, 0], [0, 6], [0, -6]]) g = Math.max(g, islandHeightAt(isl, x + ox, z + oz) + (seaDistance([isl], x, z) < 6 ? isl.h * 0.3 : 0));
    }
    return g;
  }

  function updateCamera(dt) {
    const p = boat.group.position;
    const zoom = view.zoom ?? 1;
    view.dragT += dt;
    if (!view.dragging && view.dragT > 1.6) {
      view.userYaw = damp(view.userYaw, 0, 1.6, dt);
      view.userPitch = damp(view.userPitch, 0, 1.6, dt);
    }
    let yaw;
    let pitch;
    let dist;
    let rate = 3.2;
    const behind = -S.heading; // camera offset (sin yaw, cos yaw) = astern of the bow
    if (S.mode === 'title') {
      yaw = performance.now() / 1000 * 0.05 + 2.2;
      pitch = 0.16;
      dist = 26;
      rate = 2;
    } else if (S.mode === 'won' || S.mode === 'lost') {
      // frame the boat against the nearest lighthouse, drifting slowly round
      if (view.endYaw == null) {
        const l = nearestLamp();
        view.endYaw = l ? Math.atan2(S.x - l.x, S.z - l.z) : behind;
        view.endT = 0;
      }
      view.endT += dt;
      yaw = view.endYaw + Math.sin(view.endT * 0.08) * 0.5;
      pitch = 0.22 + Math.min(0.18, view.endT * 0.02);
      dist = 34 + Math.min(40, view.endT * 3);
      rate = 1.5;
    } else if (view.mode === 'free') {
      // a fixed shot (headless checks): view.free = { pos: [x, y, z], look: [x, y, z] }
      view.pos.set(...view.free.pos);
      camera.position.copy(view.pos);
      camera.lookAt(view.look.set(...view.free.look));
      return;
    } else if (view.mode === 'chase') {
      yaw = behind + view.userYaw;
      pitch = 0.3 + view.userPitch;
      dist = 17 * zoom;
    } else if (view.mode === 'high') {
      yaw = behind + view.userYaw;
      pitch = 0.95 + view.userPitch * 0.5;
      dist = 58 * zoom;
      rate = 2;
    } else {
      yaw = view.yaw;
      pitch = view.pitch;
      dist = 30 * zoom;
      rate = 6;
    }
    // ease yaw the short way round
    const cy = view.curYaw ?? yaw;
    view.curYaw = S.mode === 'won' || S.mode === 'lost' || S.mode === 'title' ? yaw : cy + angleDiff(cy, yaw) * (1 - Math.exp(-rate * dt));
    view.curPitch = pitch;
    view.curDist = dist;
    const cyw = view.curYaw;
    const target = tmp.set(Math.sin(cyw) * Math.cos(pitch) * dist, Math.sin(pitch) * dist + 2.4, Math.cos(cyw) * Math.cos(pitch) * dist).add(p);
    const floor = Math.max(ocean.heightAt(target.x, target.z) + 1.6, groundUnder(target.x, target.z) + 5);
    if (target.y < floor) target.y = floor;
    view.pos.lerp(target, 1 - Math.exp(-6 * dt));
    if (view.pos.distanceTo(target) > 200) view.pos.copy(target);
    camera.position.copy(view.pos);
    view.look.set(p.x, p.y + 2.6 + boat.body.position.y * 0.5, p.z);
    if ((S.mode === 'won' || S.mode === 'lost') && view.endYaw != null) {
      const l = nearestLamp();
      if (l && Math.hypot(l.x - p.x, l.z - p.z) < 260) view.look.lerp(tmp.set(l.x, l.y + 8, l.z), 0.35);
    }
    camera.lookAt(view.look);
  }

  // ---------------------------------------------------------------- boot
  resetGame();
  S.heading = 1.2;
  S.speed = 4;
  window.lanternTide = {
    get state() { return S; },
    renderer, scene, camera, ocean, boat, sky, world, arch, lightning, audio, quality: Q, compass, help, sailor,
    get fps() { return fps; },
    get view() { return view; },
    play, finish, cycleCamera,
    forcePhase: null,
    forceStorm: null,
    /** Jump the day clock (0..1). */
    setFrac(f) { S.time = f * DAY_SECONDS; S.frac = f; },
    /** Put the boat somewhere: x, z, compass heading. */
    teleport(x, z, h = S.heading) { S.x = x; S.z = z; S.heading = h; view.pos.set(x, 20, z + 30); },
    /** Light lighthouses by index (for checks). */
    light(ids) { for (const i of ids) { const l = world.lights[i]; if (!S.lit.has(l.id)) { S.lit.add(l.id); l.lh.setLit(true); l.ring.burst(); } } renderPips(); },
    strike(x, z) { lightning.strike(x, z, { top: 210 }); },
    /** Triangles in the scene by top-level group (instances counted). */
    census() {
      const out = {};
      for (const top of scene.children) {
        let n = 0;
        top.traverse((o) => {
          if (!o.isMesh || !o.visible) return;
          const g = o.geometry;
          const t = (g.index ? g.index.count : g.attributes.position.count) / 3;
          n += t * (o.isInstancedMesh ? o.count : 1);
        });
        out[top.name || top.type] = (out[top.name || top.type] ?? 0) + Math.round(n);
      }
      return out;
    },
    info() { return { hull: hull?.source, quality: Q.name, fps, lit: S.lit.size, mode: S.mode, frac: S.frac, x: S.x, z: S.z, speed: S.speed, boatY: boat.body.position.y, sea: ocean.heightAt(S.x, S.z), spray: boat.spray.alive, calls: renderer.info.render.calls, tris: renderer.info.render.triangles }; }
  };
  modelCredits().then((list) => {
    const box = $('#modelCredits');
    if (!box || !list.length) return;
    box.innerHTML = list.map((c) => `<li><a href="${c.page}" target="_blank" rel="noopener">${c.title}</a> — polyfork, ${c.licence}</li>`).join('');
  });
  $('#status').classList.add('done');
  clock.update();
  requestAnimationFrame(frame);
}
