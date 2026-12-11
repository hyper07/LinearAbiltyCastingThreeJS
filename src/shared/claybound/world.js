// The world: the canyon sky and its pink strata, the drifting clay clouds,
// and one continuous level in the demo's idiom — a starting mesa with the
// flag and fence, a chasm crossed on a swinging rope log, a knead mound that
// raises a ramp to a high shelf, and a goal flag on a pedestal. Colliders are
// plain boxes plus the knead slope; `update` drives the swing, the beads, the
// clouds and the knead growth.

import * as THREE from 'three';
import { clayBox, clayBlob, clayMaterial, clayTexture as clayTextureRef } from './clay.js';

const ORANGE = 0xe85a28, ORANGE_TOP = 0xd14a1e, PINK = 0xe9b6bd, PINK_FAR = 0xdcc3d4;
const CACTUS = 0x2e7d44, WOOD = 0xa8703c, ROPE = 0xc8a86a, BEAD = 0xf2b23a;

export function createWorld(scene) {
  const root = new THREE.Group();
  scene.add(root);

  // --- sky: a gradient dome, blue over warm cream, plus a pale sun ---
  const skyCv = document.createElement('canvas');
  skyCv.width = 4; skyCv.height = 256;
  const sg = skyCv.getContext('2d');
  const grad = sg.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#5f9fd8');
  grad.addColorStop(0.42, '#a8cbe8');
  grad.addColorStop(0.62, '#f4e3c2');
  grad.addColorStop(0.8, '#ffe9c0');
  sg.fillStyle = grad; sg.fillRect(0, 0, 4, 256);
  const skyTex = new THREE.CanvasTexture(skyCv);
  skyTex.colorSpace = THREE.SRGBColorSpace;
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(240, 24, 16),
    new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false })
  );
  root.add(sky);
  const sun = new THREE.Mesh(
    new THREE.CircleGeometry(9, 32),
    new THREE.MeshBasicMaterial({ color: 0xfff3cf, fog: false })
  );
  sun.position.set(70, 46, -150);
  root.add(sun);

  // --- strata: layered pink mesas far behind, no shadows ---
  const strata = new THREE.Group();
  root.add(strata);
  let seed = 3;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const [z, col, hMin, hMax] of [[-80, PINK_FAR, 10, 20], [-55, PINK, 6, 13]]) {
    for (let x = -60; x < 120; x += 9 + rnd() * 8) {
      const h = hMin + rnd() * (hMax - hMin);
      const w = 7 + rnd() * 9;
      const m = clayBox(w, h, 6, col, { shadow: false, rough: 1 });
      m.position.set(x + rnd() * 4, h / 2 - 9, z);
      strata.add(m);
      if (rnd() < 0.5) {
        const cap = clayBox(w * 0.6, h * 0.4, 5, col, { shadow: false, rough: 1 });
        cap.position.set(x + rnd() * 4, h - 9 + h * 0.2, z);
        strata.add(cap);
      }
    }
  }

  // --- clouds: hand-rolled white clay, drifting ---
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xfbf7ef, map: clayTextureRef(), bumpMap: clayTextureRef(), bumpScale: 0.6,
    roughness: 1, emissive: 0xb8b2a6, emissiveIntensity: 0.55,
  });
  const clouds = [];
  for (let i = 0; i < 9; i++) {
    const g = new THREE.Group();
    const n = 3 + Math.floor(rnd() * 3);
    for (let k = 0; k < n; k++) {
      const b = clayBlob(1.4 + rnd() * 1.6, 0xf6f2ea, i * 7 + k, { wobble: 0.2, shadow: false });
      b.material = cloudMat;
      b.position.set(k * 2.2 - n, rnd() * 0.8, rnd() * 1.4);
      g.add(b);
    }
    g.position.set(-40 + rnd() * 140, 16 + rnd() * 14, -34 - rnd() * 20);
    g.userData.speed = 0.25 + rnd() * 0.4;
    root.add(g);
    clouds.push(g);
  }

  // --- level ---
  const colliders = [];   // {x0,x1,y0,y1} solid boxes
  const slopes = [];      // {x0,x1,y0,y1,t} the knead ramp, t = growth 0..1
  const beads = [];
  const flowers = [];

  const box = (x0, x1, y0, y1, col = ORANGE) => {
    const w = x1 - x0, h = y1 - y0, d = 7;
    const m = clayBox(w, h, d, col);
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, 0);
    root.add(m);
    // a darker worked top lip, like the pressed crust of the demo's mesas
    const lip = clayBox(w * 0.995, 0.5, d * 1.01, ORANGE_TOP);
    lip.position.set((x0 + x1) / 2, y1 - 0.24, 0);
    root.add(lip);
    colliders.push({ x0, x1, y0, y1 });
    return m;
  };

  // mesa A — the start; chasm 6..14 (the swing crosses it);
  // mesa B — low floor plus the high shelf; mesa D — the goal
  box(-10, 6, -8, 0);
  box(14, 30, -8, 0);
  box(21, 30, 0, 3.5);
  box(34, 46, -8, 3.5);

  const flag = (x, y, col = 0xe84a28) => {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 3.4, 8), clayMaterial(WOOD));
    pole.position.y = 1.7; pole.castShadow = true;
    const cloth = clayBox(1.5, 0.9, 0.12, col, { round: 0.06 });
    cloth.position.set(0.78, 2.9, 0);
    g.add(pole, cloth);
    g.position.set(x, y, 1.2);
    root.add(g);
    return g;
  };
  flag(-6, 0);                       // the start flag
  const goalFlag = flag(41, 3.5);    // the goal
  const ped = clayBox(2.6, 0.8, 2.6, 0xc9b8a4);
  ped.position.set(41, 3.9, 1.2);
  root.add(ped);
  colliders.push({ x0: 39.7, x1: 42.3, y0: 3.5, y1: 4.3 });

  // fence on the start mesa
  for (let x = -9; x <= -7.4; x += 0.8) {
    const p = clayBox(0.22, 1.1, 0.22, WOOD, { round: 0.05 });
    p.position.set(x, 0.55, 1.6);
    root.add(p);
  }
  const rail = clayBox(2.2, 0.2, 0.18, WOOD, { round: 0.05 });
  rail.position.set(-8.2, 0.85, 1.6);
  root.add(rail);

  // cacti and rocks
  const cactus = (x, y, s = 1) => {
    const g = new THREE.Group();
    const trunk = clayBox(0.5 * s, 1.7 * s, 0.5 * s, CACTUS, { round: 0.2 * s });
    trunk.position.y = 0.85 * s;
    g.add(trunk);
    const arm = clayBox(0.34 * s, 0.8 * s, 0.34 * s, CACTUS, { round: 0.14 * s });
    arm.position.set(0.42 * s, 1.0 * s, 0); arm.rotation.z = -0.5;
    const arm2 = arm.clone(); arm2.position.x = -0.42 * s; arm2.rotation.z = 0.5;
    g.add(arm, arm2);
    g.position.set(x, y, 1.4);
    root.add(g);
  };
  cactus(2, 0, 1.1); cactus(15.4, 0, 0.8); cactus(36.5, 3.5, 1);
  for (const [x, y, s] of [[3.6, 0, 0.5], [4.6, 0, 0.34], [16.2, 0, 0.44], [24, 3.5, 0.4], [38, 3.5, 0.5]]) {
    const r = clayBlob(s, 0xe0703c, x * 3, { wobble: 0.24, flat: 1 });
    r.position.set(x, y + s * 0.6, 1.5);
    root.add(r);
  }

  // --- the rope swing over the chasm ---
  const pivot = new THREE.Vector3(10, 7.5, 0);
  const swing = new THREE.Group();
  swing.position.copy(pivot);
  root.add(swing);
  const rope = new THREE.CylinderGeometry(0.06, 0.06, 5, 6);
  const ropeL = new THREE.Mesh(rope, clayMaterial(ROPE));
  ropeL.position.set(-1.5, -2.5, 0);
  const ropeR = new THREE.Mesh(rope, clayMaterial(ROPE));
  ropeR.position.set(1.5, -2.5, 0);
  const log = clayBox(3.4, 0.55, 0.9, WOOD, { round: 0.24 });
  log.position.y = -5;
  swing.add(ropeL, ropeR, log);
  for (const sx of [-1.5, 1.5]) {
    const knob = clayBlob(0.22, 0xd84a3a, sx * 5, { flat: 1 });
    knob.position.set(sx, -4.6, 0.5);
    swing.add(knob);
  }
  for (const sx of [-1.5, 1.5]) {
    const beam = clayBox(0.5, 0.5, 3, WOOD, { round: 0.12 });
    beam.position.set(pivot.x + sx, pivot.y + 0.2, 0);
    root.add(beam);
  }
  const swingCollider = { x0: 0, x1: 0, y0: 0, y1: 0 };

  // --- knead mounds: hold E and the clay rises into a ramp ---
  const kneads = [];
  const mound = (x, y, toX, toY) => {
    const blob = clayBlob(0.9, 0xb0603a, x, { wobble: 0.2 });
    blob.position.set(x, y + 0.4, -1.7);
    blob.scale.y = 0.7;
    root.add(blob);
    const ramp = clayBox(4.6, 0.6, 4.4, 0xc06a3e, { round: 0.28 });
    ramp.position.set(x + 2.1, y + 1.6, 0);
    ramp.rotation.z = Math.atan2(toY - y, toX - x);
    ramp.scale.set(0.001, 1, 1);
    ramp.visible = false;
    root.add(ramp);
    const slope = { x0: x - 0.4, x1: toX + 0.4, y0: y, y1: toY, t: 0 };
    slopes.push(slope);
    kneads.push({ x, y, blob, ramp, slope, t: 0 });
  };
  mound(17.4, 0, 21, 3.5);

  // --- beads and flowers ---
  const beadGeo = new THREE.TorusGeometry(0.3, 0.14, 10, 20);
  const bead = (x, y) => {
    const m = new THREE.Mesh(beadGeo, clayMaterial(BEAD, { rough: 0.5 }));
    m.position.set(x, y, 0.6);
    m.castShadow = true;
    root.add(m);
    beads.push({ mesh: m, taken: false, phase: beads.length * 1.3 });
  };
  bead(-3, 1.1); bead(-1.6, 1.1); bead(-0.2, 1.1);
  bead(10, 4.4);                                  // over the chasm, on the swing
  bead(23, 4.7); bead(25, 4.7); bead(27, 4.7);    // the high shelf
  bead(31.6, 5.4); bead(33, 5.0);                 // the jump arc
  const flower = (x, y, col) => {
    const g = new THREE.Group();
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.8, 6), clayMaterial(CACTUS));
    stem.position.y = 0.4;
    g.add(stem);
    for (let k = 0; k < 5; k++) {
      const p = clayBlob(0.16, col, k, { flat: 1 });
      p.position.set(Math.cos(k / 5 * Math.PI * 2) * 0.22, 0.85 + Math.sin(k / 5 * Math.PI * 2) * 0.22, 0);
      g.add(p);
    }
    const heart = clayBlob(0.14, 0xf2d24a, 9, { flat: 1 });
    heart.position.y = 0.85;
    g.add(heart);
    g.position.set(x, y, 1.5);
    root.add(g);
    flowers.push({ mesh: g, taken: false });
  };
  flower(0.9, 0, 0x6fc8e8);
  flower(28.4, 3.5, 0xf47fb0);
  flower(35.2, 3.5, 0xb98ae8);

  let swingA = 0.5, swingV = 0;

  return {
    root, colliders, slopes, beads, flowers, kneads,
    spawn: new THREE.Vector3(-4, 1, 0),
    checkpoints: [
      new THREE.Vector3(-4, 1, 0),
      new THREE.Vector3(16, 1, 0),
      new THREE.Vector3(24, 4.5, 0),
      new THREE.Vector3(36, 4.5, 0),
    ],
    goal: new THREE.Vector3(41, 4.3, 0),
    swingState: swingCollider,
    update(dt, time) {
      for (const c of clouds) {
        c.position.x += c.userData.speed * dt;
        if (c.position.x > 130) c.position.x = -60;
      }
      // the swing: a pendulum the player can pump
      swingV += (-Math.sin(swingA) * 9.8 / 5) * dt;
      swingV *= 1 - 0.12 * dt;
      swingA += swingV * dt;
      swing.rotation.z = swingA;
      swingCollider.x0 = pivot.x + Math.sin(swingA) * 5 - 1.7;
      swingCollider.x1 = pivot.x + Math.sin(swingA) * 5 + 1.7;
      swingCollider.y1 = pivot.y - Math.cos(swingA) * 5 + 0.28;
      swingCollider.y0 = swingCollider.y1 - 0.56;
      for (const b of beads) {
        if (b.taken) continue;
        b.mesh.rotation.y = time * 2.4 + b.phase;
        b.mesh.position.y += Math.sin(time * 2 + b.phase) * 0.0025;
      }
      for (const f of flowers) {
        if (!f.taken) f.mesh.rotation.y = Math.sin(time * 1.4) * 0.2;
      }
      goalFlag.children[1].rotation.y = Math.sin(time * 3) * 0.12;
      for (const k of kneads) {
        k.ramp.scale.x = Math.max(0.001, k.t);
        k.ramp.visible = k.t > 0.02;
        k.blob.scale.y = 0.7 + k.t * 0.5;
        k.slope.t = k.t;
      }
    },
    pushSwing(v) { swingV += v; },
  };
}