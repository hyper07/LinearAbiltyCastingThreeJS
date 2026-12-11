/**
 * The straw-hat boy: a procedural low-poly kid (no skinned mesh — the rig is
 * a handful of pivot groups), with the reference's walk cycle (swinging arms
 * and legs, a bob in the torso) and a tucked-in-air pose for jumps. Palettes
 * vary shirt, shorts, skin and hat band so the pedestrians read as other kids.
 *
 * The model faces +z; `group.rotation.y` is the heading. `update(dt, state)`
 * takes { speed, grounded, phase } from the controller in game.js.
 */
import * as THREE from 'three';

export const BOY_PALETTES = [
  { shirt: 0xe8e0d0, shorts: 0xa86888, skin: 0xd8a878, hat: 0xd8c088, band: 0x8868a8 },
  { shirt: 0xd8e4e8, shorts: 0x68a878, skin: 0xc89868, hat: 0xd0b880, band: 0x5878a8 },
  { shirt: 0xe8d8c0, shorts: 0x7888c0, skin: 0xe0b888, hat: 0xd8c088, band: 0xa85858 },
];

const lambert = (color) => new THREE.MeshLambertMaterial({ color });

function limb(r, len, color, pivotY) {
  const pivot = new THREE.Group();
  pivot.position.y = pivotY;
  const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 3, 8), lambert(color));
  mesh.position.y = -len / 2 - r * 0.3;
  mesh.castShadow = true;
  pivot.add(mesh);
  return pivot;
}

export function createBoy(palette = BOY_PALETTES[0]) {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);

  const hipY = 0.62;
  const legL = limb(0.075, 0.4, palette.shorts, hipY);
  const legR = limb(0.075, 0.4, palette.shorts, hipY);
  legL.position.x = -0.09;
  legR.position.x = 0.09;
  for (const leg of [legL, legR]) {
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.07, 0.2), lambert(0x8a6a48));
    foot.position.set(0, -0.5, 0.03);
    foot.castShadow = true;
    leg.add(foot);
  }
  body.add(legL, legR);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.155, 0.26, 4, 10), lambert(palette.shirt));
  torso.scale.z = 0.72;
  torso.position.y = hipY + 0.26;
  torso.castShadow = true;
  body.add(torso);

  const armL = limb(0.055, 0.28, palette.shirt, hipY + 0.42);
  const armR = limb(0.055, 0.28, palette.shirt, hipY + 0.42);
  armL.position.x = -0.21;
  armR.position.x = 0.21;
  for (const arm of [armL, armR]) {
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), lambert(palette.skin));
    hand.position.y = -0.36;
    arm.add(hand);
  }
  body.add(armL, armR);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 10, 8), lambert(palette.skin));
  head.scale.set(0.95, 1.05, 0.95);
  head.position.y = hipY + 0.6;
  head.castShadow = true;
  body.add(head);

  // the straw hat: brim, crown and band — the silhouette that sells the kid
  const hat = new THREE.Group();
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.33, 0.035, 12), lambert(palette.hat));
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.15, 10), lambert(palette.hat));
  crown.position.y = 0.08;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.185, 0.045, 10), lambert(palette.band));
  band.position.y = 0.03;
  for (const m of [brim, crown, band]) m.castShadow = true;
  hat.add(brim, crown, band);
  hat.position.y = hipY + 0.74;
  body.add(hat);

  let phase = 0;
  function update(dt, { speed, grounded, moving }) {
    phase += dt * (4.2 + speed * 2.2);
    const amp = Math.min(1, speed / 2.4) * 0.75;
    const swing = Math.sin(phase) * amp;
    if (grounded) {
      legL.rotation.x = swing;
      legR.rotation.x = -swing;
      armL.rotation.x = -swing * 0.85;
      armR.rotation.x = swing * 0.85;
      // a breath of idle sway and a bob with every step
      const idle = moving ? 0 : Math.sin(phase * 0.35) * 0.03;
      armL.rotation.z = 0.06 + idle;
      armR.rotation.z = -0.06 - idle;
      body.position.y = Math.abs(Math.sin(phase)) * 0.035 * amp;
      body.rotation.z = Math.sin(phase) * 0.02 * amp;
      hat.position.y = hipY + 0.74 + body.position.y * 0.4;
    } else {
      // airborne: legs tucked, arms up, hat held on
      legL.rotation.x = THREE.MathUtils.lerp(legL.rotation.x, 0.55, 0.25);
      legR.rotation.x = THREE.MathUtils.lerp(legR.rotation.x, -0.25, 0.25);
      armL.rotation.x = THREE.MathUtils.lerp(armL.rotation.x, -0.9, 0.25);
      armR.rotation.x = THREE.MathUtils.lerp(armR.rotation.x, -0.9, 0.25);
      body.position.y = THREE.MathUtils.lerp(body.position.y, 0, 0.3);
    }
  }

  return { group, body, update };
}