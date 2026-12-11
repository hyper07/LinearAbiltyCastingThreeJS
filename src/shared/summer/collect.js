/**
 * The five postcards: little standing cards with a coloured stripe, bobbing
 * and turning at landmarks around the village (the crosswalk, under the
 * palms, by the rocks, at the far gate, at the red-roofed house). Walk into
 * one and it bursts into a sparkle and joins the album; the counter in the
 * corner is the demo's "0/5".
 */
import * as THREE from 'three';

export const POSTCARDS = [
  { name: 'The crosswalk', x: 0.8, z: -38, color: 0xe86888 },
  { name: 'Under the palms', x: -9.2, z: -7.5, color: 0x3aa06a },
  { name: 'The red roof', x: 8.2, z: -16, color: 0xd87050 },
  { name: 'By the rocks', x: 8.6, z: 14, color: 0x68a8d8 },
  { name: 'The far gate', x: 0, z: -60.5, color: 0xe8b848 },
];

function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,246,214,0.9)');
  grad.addColorStop(0.4, 'rgba(255,238,190,0.35)');
  grad.addColorStop(1, 'rgba(255,238,190,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export function createCollectibles(scene) {
  const glow = glowTexture();
  const items = POSTCARDS.map((spec) => {
    const group = new THREE.Group();
    const card = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.44, 0.03),
      new THREE.MeshLambertMaterial({ color: 0xf6f2e6, emissive: 0x2c281e }),
    );
    card.castShadow = true;
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.12, 0.035),
      new THREE.MeshLambertMaterial({ color: spec.color, emissive: spec.color, emissiveIntensity: 0.25 }),
    );
    stripe.position.y = 0.12;
    group.add(card, stripe);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, transparent: true, depthWrite: false }));
    halo.scale.setScalar(1.5);
    group.add(halo);
    group.position.set(spec.x, 1.15, spec.z);
    scene.add(group);
    return { spec, group, halo, collected: false, burst: 0, phase: Math.random() * 6 };
  });

  function update(dt, t, playerPos) {
    const found = [];
    for (const it of items) {
      if (it.collected) {
        if (it.burst > 0) {
          it.burst -= dt * 2.2;
          const s = 1 + (1 - it.burst) * 1.6;
          it.group.scale.setScalar(Math.max(0.001, s));
          it.halo.material.opacity = Math.max(0, it.burst);
          if (it.burst <= 0) it.group.visible = false;
        }
        continue;
      }
      it.group.position.y = 1.15 + Math.sin(t * 1.6 + it.phase) * 0.09;
      it.group.rotation.y = t * 1.1 + it.phase;
      const dx = it.group.position.x - playerPos.x;
      const dz = it.group.position.z - playerPos.z;
      if (dx * dx + dz * dz < 0.85) {
        it.collected = true;
        it.burst = 1;
        found.push(it.spec.name);
      }
    }
    return found;
  }

  function reset() {
    for (const it of items) {
      it.collected = false;
      it.burst = 0;
      it.group.visible = true;
      it.group.scale.setScalar(1);
      it.halo.material.opacity = 1;
    }
  }

  return { items, update, reset, count: () => items.filter((i) => i.collected).length };
}