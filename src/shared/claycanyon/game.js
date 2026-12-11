// Bootstrap: the renderer, the warm canyon light, the side camera that leans
// ahead of the explorer, the input, the HUD (clay hearts, beads, secret
// flowers), the hint cards, the title plate and the end card. Kneading
// is here too — stand by a mound and hold E to raise its ramp.

import * as THREE from 'three';
import { createWorld } from './world.js';
import { createPlayer } from './player.js';
import { createClayAudio } from './audio.js';

export function startClayCanyon(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 500);
  camera.position.set(-2, 4, 20);

  scene.add(new THREE.HemisphereLight(0xcfe4f4, 0xc07848, 0.95));
  const sun = new THREE.DirectionalLight(0xfff0d0, 2.4);
  sun.position.set(18, 26, 14);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -34; sun.shadow.camera.right = 34;
  sun.shadow.camera.top = 26; sun.shadow.camera.bottom = -14;
  sun.shadow.camera.far = 90;
  sun.shadow.bias = -0.0006;
  scene.add(sun, sun.target);

  const world = createWorld(scene);
  const player = createPlayer(scene);
  const audio = createClayAudio();

  // --- input ---
  const input = { left: false, right: false, jump: false, jumpPressed: false, knead: false };
  let paused = false, running = false, over = false, hearts = 3;
  let beads = 0, flowers = 0, t0 = 0;
  const hintSeen = new Set();

  const $ = (s) => document.querySelector(s);
  const hud = $('#hud'), title = $('#title'), endCard = $('#end'), hintCard = $('#hintcard');

  addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (k === ' ' || k === 'w' || k === 'arrowup') { input.jump = true; if (!e.repeat) input.jumpPressed = true; e.preventDefault(); }
    if (k === 'a' || k === 'arrowleft') input.left = true;
    if (k === 'd' || k === 'arrowright') input.right = true;
    if (k === 'e') input.knead = true;
    if (k === 'm') audio.toggleMute();
    if (k === 'h') document.body.classList.toggle('bare');
    if (k === 'p' && running) paused = !paused;
    if (k === 'r' && running) restart();
  });
  addEventListener('keyup', (e) => {
    const k = e.key.toLowerCase();
    if (k === ' ' || k === 'w' || k === 'arrowup') input.jump = false;
    if (k === 'a' || k === 'arrowleft') input.left = false;
    if (k === 'd' || k === 'arrowright') input.right = false;
    if (k === 'e') input.knead = false;
  });

  $('#play').addEventListener('click', () => {
    title.classList.add('gone');
    hud.classList.remove('hidden');
    audio.start();
    running = true;
    t0 = performance.now();
    showHint('move');
    canvas.focus();
  });
  $('#pause').addEventListener('click', () => { if (running) paused = !paused; });
  $('#again').addEventListener('click', restart);
  $('#dismiss-hintcard').addEventListener('click', () => hintCard.classList.add('hidden'));

  const HINTS = {
    move: ['Move and jump', 'A D or ← → to move. Space, W or ↑ to jump — hold it to go higher.'],
    swing: ['Ride the swing', 'Step onto the log and let it carry you over the chasm. A and D pump it.'],
    knead: ['Knead the clay', 'Stand by the mound and hold E — the clay rises into a ramp to the shelf.'],
  };
  function showHint(id) {
    if (hintSeen.has(id)) return;
    hintSeen.add(id);
    const [t, b] = HINTS[id];
    $('#hintcard-title').textContent = t;
    $('#hintcard-body').textContent = b;
    hintCard.classList.remove('hidden');
  }

  function syncHud() {
    document.querySelectorAll('#hearts i').forEach((el, i) => el.classList.toggle('off', i >= hearts));
    $('#bead-count').textContent = beads;
    document.querySelectorAll('#flower-slots i').forEach((el, i) => el.classList.toggle('on', i < flowers));
  }

  function restart() {
    hearts = 3; beads = 0; flowers = 0; over = false; paused = false;
    for (const b of world.beads) { b.taken = false; b.mesh.visible = true; }
    for (const f of world.flowers) { f.taken = false; f.mesh.visible = true; }
    for (const k of world.kneads) { k.t = 0; k.done = false; }
    player.reset(world.spawn);
    endCard.classList.remove('show');
    t0 = performance.now();
    syncHud();
  }

  function fall() {
    hearts--;
    audio.hurt();
    const cp = world.checkpoints.filter((c) => c.x <= player.state.pos.x + 0.5).pop() || world.spawn;
    player.reset(cp);
    if (hearts <= 0) hearts = 3;
    syncHud();
  }

  function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize);
  resize();

  const clock = new THREE.Clock();
  let time = 0, first = true;
  const tmp = new THREE.Vector3();

  function frame() {
    requestAnimationFrame(frame);
    const dt = Math.min(clock.getDelta(), 0.05);
    time += dt;
    world.update(dt, time);

    if (running && !paused && !over) {
      const ev = player.step(world, dt, input);
      if (ev.jumped) audio.jump();
      if (ev.landed) audio.land();
      const p = player.state.pos;

      // pump the swing while riding it
      if (player.state.onSwing) {
        if (input.left) world.pushSwing(-1.5 * dt);
        if (input.right) world.pushSwing(1.5 * dt);
      }

      // knead: hold E beside a mound and its ramp grows
      let kneading = false;
      for (const k of world.kneads) {
        const near = Math.abs(p.x - k.x) < 2.4 && Math.abs(p.y - k.y) < 2.5;
        // a finished ramp stays put; a half-kneaded one slumps back
        if (k.done) continue;
        if (near && input.knead) { k.t = Math.min(1, k.t + dt / 1.2); kneading = true; if (k.t >= 1) k.done = true; }
        else k.t = Math.max(0, k.t - dt / 0.8);
      }
      audio.knead(kneading);

      // pickups
      tmp.set(p.x, p.y + 0.9, 0.4);
      for (const b of world.beads) {
        if (b.taken) continue;
        if (b.mesh.position.distanceTo(tmp) < 1.1) {
          b.taken = true; b.mesh.visible = false; beads++;
          audio.bead(); syncHud();
        }
      }
      for (const f of world.flowers) {
        if (f.taken) continue;
        if (Math.abs(f.mesh.position.x - p.x) < 0.9 && Math.abs(f.mesh.position.y + 0.8 - (p.y + 0.9)) < 1.2) {
          f.taken = true; f.mesh.visible = false; flowers++;
          audio.flower(); syncHud();
        }
      }

      if (p.x > 7) showHint('swing');
      if (p.x > 15) showHint('knead');
      if (p.y < -7) fall();

      if (p.distanceTo(world.goal) < 1.8) {
        over = true;
        audio.goal();
        const secs = Math.round((performance.now() - t0) / 1000);
        $('#end-stats').textContent =
          `${beads} of ${world.beads.length} beads · ${flowers} of ${world.flowers.length} flowers · ${secs}s`;
        endCard.classList.add('show');
      }
    }

    player.sync(time);
    sun.target.position.set(player.state.pos.x, player.state.pos.y, 0);
    sun.position.set(player.state.pos.x + 18, player.state.pos.y + 26, 14);

    // the side camera, leaning ahead of the explorer
    const p = player.state.pos;
    const tx = p.x + player.state.face * 2.2;
    const ty = p.y + 2.8;
    camera.position.x += (tx - camera.position.x) * Math.min(1, dt * 3.2);
    camera.position.y += (ty - camera.position.y) * Math.min(1, dt * 3.2);
    camera.position.z = 23;
    camera.lookAt(camera.position.x - player.state.face * 0.9, camera.position.y - 0.9, 0);

    renderer.render(scene, camera);
    if (first) { first = false; $('#status').classList.add('done'); }
  }
  frame();

  $('#badge').textContent = `WebGL2 · three r${THREE.REVISION}`;
  syncHud();
  return { world, player, audio, restart };
}