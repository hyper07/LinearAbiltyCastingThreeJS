/**
 * The village's other life: pedestrians pacing the sidewalks on waypoints,
 * cats sitting by the houses with flicking tails, and bird silhouettes
 * circling the sky on loops — all of them the same procedural kit as the
 * player, so the afternoon feels inhabited without a single asset file.
 */
import * as THREE from 'three';
import { createBoy, BOY_PALETTES } from './boy.js';

const lambert = (color) => new THREE.MeshLambertMaterial({ color });

function createPedestrian(waypoints, paletteIndex) {
  const boy = createBoy(BOY_PALETTES[paletteIndex % BOY_PALETTES.length]);
  let wp = 0;
  let pause = 0;
  let speed = 0;
  const pos = new THREE.Vector3(waypoints[0].x, 0, waypoints[0].z);
  function update(dt) {
    let moving = false;
    if (pause > 0) pause -= dt;
    else {
      const goal = waypoints[wp];
      const dx = goal.x - pos.x, dz = goal.z - pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.3) {
        wp = (wp + 1) % waypoints.length;
        pause = 1.2 + Math.random() * 2.5;
      } else {
        const step = Math.min(dist, 1.5 * dt);
        pos.x += (dx / dist) * step;
        pos.z += (dz / dist) * step;
        boy.group.rotation.y = Math.atan2(dx, dz);
        speed = 1.5;
        moving = true;
      }
    }
    if (!moving) speed = THREE.MathUtils.lerp(speed, 0, 0.2);
    boy.group.position.copy(pos);
    boy.update(dt, { speed, grounded: true, moving });
  }
  boy.group.position.copy(pos);
  return { group: boy.group, update };
}

function createCat(x, z, rotY, fur) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), lambert(fur));
  body.scale.set(1, 1.25, 1);
  body.position.y = 0.26;
  body.castShadow = true;
  g.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), lambert(fur));
  head.position.y = 0.56;
  head.castShadow = true;
  g.add(head);
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.1, 4), lambert(fur));
    ear.position.set(side * 0.08, 0.68, 0);
    g.add(ear);
  }
  const tail = new THREE.Group();
  tail.position.set(0, 0.16, -0.18);
  const tailMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.045, 0.42, 5), lambert(fur));
  tailMesh.position.y = 0.2;
  tail.add(tailMesh);
  g.add(tail);
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  const flick = Math.random() * 10;
  function update(dt, t) {
    tail.rotation.x = -0.5 + Math.sin(t * 1.7 + flick) * 0.25;
    tail.rotation.z = Math.sin(t * 0.9 + flick) * 0.3;
    head.rotation.y = Math.sin(t * 0.4 + flick) * 0.5;
  }
  return { group: g, update };
}

function createBirds(count) {
  const birds = [];
  const wingGeo = new THREE.BufferGeometry();
  // one triangle per wing: a silhouette that reads as a bird at distance
  wingGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 0.55, 0.06, -0.12, 0.5, 0, 0.16]), 3));
  wingGeo.computeVertexNormals();
  const mat = lambert(0x3a3f46);
  mat.side = THREE.DoubleSide;
  for (let i = 0; i < count; i++) {
    const g = new THREE.Group();
    const left = new THREE.Mesh(wingGeo, mat);
    const right = new THREE.Mesh(wingGeo, mat);
    right.scale.x = -1;
    g.add(left, right);
    birds.push({
      group: g, left, right,
      cx: -14 + Math.random() * 28, cz: -50 + Math.random() * 70,
      r: 6 + Math.random() * 9, y: 6 + Math.random() * 6,
      speed: (0.12 + Math.random() * 0.1) * (Math.random() < 0.5 ? -1 : 1),
      phase: Math.random() * Math.PI * 2,
      flap: 7 + Math.random() * 4,
    });
  }
  function update(dt, t) {
    for (const b of birds) {
      b.phase += b.speed * dt;
      b.group.position.set(b.cx + Math.cos(b.phase) * b.r, b.y + Math.sin(t * 0.7 + b.phase) * 0.6, b.cz + Math.sin(b.phase) * b.r);
      b.group.rotation.y = -b.phase - (b.speed > 0 ? Math.PI / 2 : -Math.PI / 2);
      const flap = Math.sin(t * b.flap + b.phase) * 0.7;
      b.left.rotation.z = flap;
      b.right.rotation.z = -flap;
    }
  }
  return { update };
}

export function createNpcs(scene) {
  const pedestrians = [
    createPedestrian([{ x: -4.5, z: -46 }, { x: -4.5, z: -8 }, { x: -4.5, z: 22 }], 1),
    createPedestrian([{ x: 4.5, z: 18 }, { x: 4.5, z: -20 }, { x: 4.5, z: -52 }], 2),
  ];
  const cats = [
    createCat(-6.4, -18, 1.2, 0x4a4a48),
    createCat(6.7, -30, -0.9, 0xc8a068),
    createCat(-5.4, 6, 2.4, 0x8a8a88),
  ];
  const birds = createBirds(6);
  for (const p of pedestrians) scene.add(p.group);
  for (const c of cats) scene.add(c.group);
  return {
    update(dt, t) {
      for (const p of pedestrians) p.update(dt);
      for (const c of cats) c.update(dt, t);
      birds.update(dt, t);
    },
  };
}