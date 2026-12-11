/**
 * The two chrome pendulums of codevember 2026 / 18, rebuilt for this platform:
 * a mirror-polished bob on a steel wire under a brass anchor, swung by
 * swingAngle() — a cosine whose amplitude envelope decays and is re-energised
 * every `rekick` seconds, so the page loops for minutes without anyone pushing.
 * The pure maths (swingEnvelope, swingAngle) is unit-tested in
 * tests/unit/pendulum.test.mjs; ω = √(g/L) is the small-angle pendulum rate.
 */
import * as THREE from 'three/webgpu';

export const G = 9.81;

/** The amplitude envelope: 1 at a re-kick, decaying to `floor`, repeating every `rekick` s. */
export function swingEnvelope(t, { rekick = 40, decay = 0.055, floor = 0.3 } = {}) {
  const tau = ((t % rekick) + rekick) % rekick;
  return floor + (1 - floor) * Math.exp(-decay * tau);
}

/** The swing angle in radians at time t. */
export function swingAngle(t, { amplitude = 0.42, length = 12, phase = 0, rekick = 40, decay = 0.055, floor = 0.3 } = {}) {
  const omega = Math.sqrt(G / length);
  return amplitude * swingEnvelope(t, { rekick, decay, floor }) * Math.cos(omega * t + phase);
}

/**
 * Builds both pendulums under the vault: one at the crossing swinging across
 * the nave (rotation.z), one further east swinging along it (rotation.x).
 * Returns { group, update(t), bobs } — bobs[i].position is world-space, used
 * by the tour's look-at and by the tick-tock sound.
 */
export function createPendulums() {
  const chrome = new THREE.MeshStandardMaterial({ color: 0xf4f6fa, metalness: 1, roughness: 0.035, envMapIntensity: 1.6 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x3a3d44, metalness: 0.9, roughness: 0.35 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xc9a34e, metalness: 1, roughness: 0.28, envMapIntensity: 1.2 });

  const group = new THREE.Group();
  group.name = 'Pendulums';

  const defs = [
    { anchor: new THREE.Vector3(0, 20.9, 0), length: 12, radius: 0.9, axis: 'z', phase: 0, amplitude: 0.42 },
    { anchor: new THREE.Vector3(0, 20.9, 12), length: 10.5, radius: 0.75, axis: 'x', phase: 2.1, amplitude: 0.36 }
  ];

  const items = defs.map((def) => {
    // The anchor mount: a brass boss and a ring the wire turns on.
    const boss = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.45, 0.5, 12), brass);
    boss.position.copy(def.anchor).y += 0.25;
    boss.castShadow = true;
    group.add(boss);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.045, 8, 20), brass);
    ring.position.copy(def.anchor);
    group.add(ring);

    const pivot = new THREE.Group();
    pivot.position.copy(def.anchor);
    group.add(pivot);

    const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, def.length, 6), steel);
    wire.position.y = -def.length / 2;
    wire.castShadow = true;
    pivot.add(wire);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 0.3, 10), brass);
    collar.position.y = -def.length + def.radius * 0.92;
    pivot.add(collar);

    const bob = new THREE.Mesh(new THREE.SphereGeometry(def.radius, 40, 28), chrome);
    bob.position.y = -def.length;
    bob.castShadow = true;
    pivot.add(bob);

    return { pivot, def, bob };
  });

  /** Swing both pendulums to time t; returns the angles, for the tick-tock. */
  function update(t) {
    const angles = [];
    for (const { pivot, def } of items) {
      const a = swingAngle(t, def);
      if (def.axis === 'z') pivot.rotation.z = a; else pivot.rotation.x = a;
      angles.push(a);
    }
    return angles;
  }

  return { group, update, bobs: items.map(i => i.bob) };
}