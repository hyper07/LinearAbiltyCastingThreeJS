/**
 * The rain — three instanced-streak curtains that wrap around the camera, a
 * pool of splash rings that land on the ground, and drifting mist sheets.
 *
 * Rain drops are baked at random offsets inside a tall box and the whole
 * curtain falls in lockstep (mesh.position.y wraps modulo the box height),
 * which reads as natural rain because the three curtains run at different
 * speeds and phases. The curtains follow the camera in x/z so the woods never
 * run out of rain. Splashes are one InstancedMesh of flat rings: each has a
 * life, grows, and fades through its instance colour (additive blending, so
 * black is invisible). `fade(k)` dims everything for the moment the rain
 * stops at the end of the game.
 */
import * as THREE from 'three/webgpu';
import { glowTexture } from './forest.js';

/** Wrap a falling y into [0, H) — the curtain's only maths. */
export function wrapY(y, H) {
  return ((y % H) + H) % H;
}

const CURTAINS = [
  { speed: 16, count: 900, size: 0.95, opacity: 0.34, slant: 0.10 },
  { speed: 22, count: 700, size: 1.2, opacity: 0.26, slant: 0.14 },
  { speed: 11, count: 500, size: 0.75, opacity: 0.18, slant: 0.07 },
];
const RADIUS = 26;      // the curtain follows the camera inside this radius
const HEIGHT = 30;      // fall height; wrapY keeps drops inside it

export function createRain(seed = 99) {
  const group = new THREE.Group();
  const rnd = (() => { let a = seed; return () => (a = (a * 16807) % 2147483647) / 2147483647; })();
  const dummy = new THREE.Object3D();

  // Streaks are instanced thin cylinders, not Points: the WebGPU backend
  // ignores PointsMaterial's size uniform (points come out 1 px), while an
  // instanced mesh reads its size from the instance matrix on both backends.
  // The whole curtain falls in lockstep (mesh.position.y wraps), so the
  // instance matrices are written once and never touched again.
  const streakGeo = new THREE.CylinderGeometry(0.011, 0.011, 1, 3, 1, true);
  const curtains = CURTAINS.map((c) => {
    const mat = new THREE.MeshBasicMaterial({
      transparent: true, opacity: c.opacity, depthWrite: false, color: 0xdfe9ec,
    });
    const mesh = new THREE.InstancedMesh(streakGeo, mat, c.count);
    mesh.frustumCulled = false;
    for (let i = 0; i < c.count; i++) {
      const a = rnd() * Math.PI * 2;
      const r = Math.sqrt(rnd()) * RADIUS;
      // Twice the fall height: the curtain origin sinks by `fall` each frame,
      // so the band must start tall enough that [origin, origin+2H] always
      // covers the camera's [0, H] — otherwise the rain sinks below the feet.
      dummy.position.set(Math.cos(a) * r, rnd() * HEIGHT * 2, Math.sin(a) * r);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, c.size, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    group.add(mesh);
    return { mesh, mat, ...c };
  });

  // Splashes: a pool of flat rings, grown and faded through instance colour.
  const SPLASHES = 110;
  const ringGeo = new THREE.RingGeometry(0.62, 0.72, 18);
  ringGeo.rotateX(-Math.PI / 2);
  const splashMat = new THREE.MeshBasicMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xcfdde2,
  });
  const splashes = new THREE.InstancedMesh(ringGeo, splashMat, SPLASHES);
  splashes.frustumCulled = false;
  const pool = Array.from({ length: SPLASHES }, () => ({ life: -1, x: 0, z: 0, y: 0 }));
  group.add(splashes);
  const black = new THREE.Color(0, 0, 0);
  const white = new THREE.Color(0.8, 0.9, 0.95);

  // Mist: a few huge soft sheets drifting at head height.
  const mistMap = glowTexture('rgba(210,222,226,0.5)');
  const mists = [];
  for (let i = 0; i < 9; i++) {
    const mat = new THREE.SpriteMaterial({ map: mistMap, transparent: true, opacity: 0.09, depthWrite: false });
    const s = new THREE.Sprite(mat);
    const a = rnd() * Math.PI * 2;
    const r = 10 + rnd() * 70;
    s.position.set(Math.cos(a) * r, 2.5 + rnd() * 3.5, Math.sin(a) * r);
    s.scale.setScalar(26 + rnd() * 34);
    group.add(s);
    mists.push({ s, mat, phase: rnd() * 6.28, speed: 0.14 + rnd() * 0.2 });
  }

  let intensity = 1;    // 1 = full rain, 0 = stopped (the win)
  let splashAcc = 0;

  /** Spawn one splash ring at a random point near the camera. */
  function spawn(camX, camZ, groundY) {
    const slot = pool.find((p) => p.life < 0);
    if (!slot) return;
    const a = Math.random() * Math.PI * 2;
    const r = 1.5 + Math.random() * 14;
    slot.x = camX + Math.cos(a) * r;
    slot.z = camZ + Math.sin(a) * r;
    slot.y = groundY(slot.x, slot.z) + 0.03;
    slot.life = 0;
  }

  /**
   * Per frame: fall and wrap the curtains around the camera, age the splash
   * pool, drift the mist. `intensity` scales spawn rate and opacity.
   */
  function update(t, dt, camX, camZ, groundY) {
    curtains.forEach((c, i) => {
      const fall = (t * c.speed) % HEIGHT;
      c.mesh.position.set(camX, -fall, camZ);
      c.mesh.rotation.z = c.slant + Math.sin(t * 0.23 + i) * 0.03;
      c.mat.opacity = c.opacity * intensity;
      c.mesh.visible = intensity > 0.01;
    });

    splashAcc += dt * 13 * intensity;
    while (splashAcc >= 1) { splashAcc -= 1; spawn(camX, camZ, groundY); }
    pool.forEach((p, i) => {
      if (p.life < 0) {
        dummy.position.set(0, -50, 0);
        dummy.scale.setScalar(0.001);
      } else {
        p.life += dt;
        const k = p.life / 0.55;
        if (k >= 1) { p.life = -1; }
        dummy.position.set(p.x, p.y, p.z);
        dummy.scale.setScalar(0.1 + k * 0.35);
      }
      dummy.updateMatrix();
      splashes.setMatrixAt(i, dummy.matrix);
      const k = p.life < 0 ? 0 : 1 - p.life / 0.55;
      splashes.setColorAt(i, black.copy(white).multiplyScalar(k * k * 0.3));
    });
    splashes.instanceMatrix.needsUpdate = true;
    if (splashes.instanceColor) splashes.instanceColor.needsUpdate = true;

    mists.forEach((m) => {
      m.s.position.x += Math.sin(t * m.speed + m.phase) * dt * 0.5;
      m.s.position.z += Math.cos(t * m.speed * 0.8 + m.phase) * dt * 0.5;
      m.mat.opacity = 0.09 * intensity;
    });
  }

  function setIntensity(k) { intensity = THREE.MathUtils.clamp(k, 0, 1); }

  return { group, update, setIntensity, curtains, splashes, mists };
}