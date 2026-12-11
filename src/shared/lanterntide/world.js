/**
 * Lantern Tide — the archipelago in three.js.
 *
 *  - Islands: the toon sea kit's chalk-cliff heightfield (islandShape.js) meshed
 *    densely across the cliff and shaded by chalkMaterial (Pocket Weather's
 *    ROCK / STRATA / VORONOI / BUMP GLSL through toon bands).
 *  - Rock: polyfork sea stacks, coastal boulders and outcrops (scatter, chalk
 *    toon material) plus Pocket Weather's rockKit shapes as instanced scree.
 *  - Palms and saplings (polyfork, scatter, toon), a pier off each lighthouse
 *    beach (polyfork deck sections, a pier head, rope railings).
 *  - Lighthouses: three polyfork towers in six tints, night zones on a dimmer,
 *    our halo and sweeping beams (lighthouse.js createBeacon).
 *  - Goal rings + light columns (kit pickups.js) and glow-bobs (polyfork dive
 *    marker buoys, instanced, with our glowing bulb).
 */
import * as THREE from 'three';
import { scatter } from '../polyfork/index.js';
import { toonifyModel } from '../toonsea/toon.js';
import { createIslandGeometry, chalkMaterial, toonRocks } from '../toonsea/island.js';
import { profileAt } from '../toonsea/islandShape.js';
import { createLightRing, createLightColumn } from '../toonsea/pickups.js';
import { islandRadiusAt, islandHeightAt, mulberry32, RING_RADIUS } from './rules.js';
import { createLighthouse, createBeacon } from './lighthouse.js';
import { IDS, loadModels, makeLighthouse } from './models.js';

const LOOKS = { 0: 'striped', 1: 'old', 2: 'mole', 3: 'striped-teal', 4: 'mole-red', 5: 'old-green' };

/**
 * @param {THREE.Scene} scene
 * @param {object} arch    makeArchipelago()
 * @param {object} o       { quality, ocean, wet: shared uniform }
 */
export async function createWorld(scene, arch, { quality, ocean, wet = { value: 0 } }) {
  const low = quality.name === 'low';
  const group = new THREE.Group();
  group.name = 'archipelago';
  scene.add(group);
  const rnd = mulberry32(arch.seed ^ 0x5eed);
  const models = await loadModels();

  // ---------------------------------------------------------------- islands
  const islandMat = chalkMaterial({ mode: 'island', wet });
  for (const isl of arch.islands) {
    const m = new THREE.Mesh(createIslandGeometry(isl.shape, { segments: low ? 80 : isl.lighthouse ? 176 : 128, cliffSteps: low ? 7 : 12 }), islandMat);
    m.castShadow = true;
    m.receiveShadow = true;
    m.name = `island-${isl.id}`;
    group.add(m);
  }

  // keep props off the goal ring, the pier and the lighthouse
  const clear = (isl, x, z, r) => {
    if (isl.lamp && Math.hypot(x - isl.lamp.x, z - isl.lamp.z) < 9 + r) return false;
    if (isl.ring && Math.hypot(x - isl.ring.x, z - isl.ring.z) < RING_RADIUS + 6 + r) return false;
    for (const p of arch.piers) {
      const vx = p.bx - p.ax;
      const vz = p.bz - p.az;
      const t = Math.max(0, Math.min(1, ((x - p.ax) * vx + (z - p.az) * vz) / (vx * vx + vz * vz)));
      if (Math.hypot(x - p.ax - vx * t, z - p.az - vz * t) < p.w + 3 + r) return false;
    }
    return true;
  };

  // ---------------------------------------------------------------- rock
  const rockMat = chalkMaterial({ mode: 'rock', wet, turfAbove: 7 });
  const stackPts = [];
  const boulderPts = [];
  const outcropPts = [];
  const scree = [[], [], []];
  for (const isl of arch.islands) {
    const nStacks = (isl.lighthouse ? 2 : 1) + Math.floor(rnd() * 2) - (low ? 1 : 0);
    for (let k = 0, tries = 0; k < nStacks && tries < 20; tries++) {
      const a = rnd() * Math.PI * 2;
      const rr = islandRadiusAt(isl, a) * (1.06 + rnd() * 0.16) + 4;
      const x = isl.x + Math.sin(a) * rr;
      const z = isl.z - Math.cos(a) * rr;
      if (!clear(isl, x, z, 8)) continue;
      stackPts.push({ x, y: -1.5, z, ry: rnd() * 6.3, s: 2.2 + rnd() * 1.6 });
      k++;
    }
    const nB = Math.round(isl.r * (low ? 0.12 : 0.3));
    for (let k = 0; k < nB; k++) {
      const a = rnd() * Math.PI * 2;
      const p = profileAt(isl.shape, a);
      const atFoot = rnd() < 0.6;
      const d = atFoot ? p.rBase + 0.5 + rnd() * 1.5 : p.rW + rnd() * 4 - 1;
      const x = isl.x + Math.sin(a) * d;
      const z = isl.z - Math.cos(a) * d;
      if (!clear(isl, x, z, 2)) continue;
      const y = Math.max(-0.6, islandHeightAt(isl, x, z)) - 0.3;
      (rnd() < 0.55 ? boulderPts : outcropPts).push({ x, y, z, ry: rnd() * 6.3, s: 0.8 + rnd() * 1.4 });
    }
    const nS = Math.round(isl.r * (low ? 0.06 : 0.2));
    for (let k = 0; k < nS; k++) {
      const a = rnd() * Math.PI * 2;
      const p = profileAt(isl.shape, a);
      const d = p.rBase + (p.rW - p.rBase) * rnd() * 0.9 + 0.3;
      const x = isl.x + Math.sin(a) * d;
      const z = isl.z - Math.cos(a) * d;
      if (!clear(isl, x, z, 0)) continue;
      scree[(() => { const u = rnd(); return low ? 1 : u < 0.18 ? 0 : u < 0.88 ? 1 : 2; })()].push({ x, y: islandHeightAt(isl, x, z) + 0.05, z, s: 0.25 + rnd() * 0.55, ry: rnd() * 6.3, rx: rnd() * 0.4 });
    }
  }
  const asRock = (g) => {
    g.traverse((o) => {
      if (o.isMesh) {
        o.material = rockMat;
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    return g;
  };
  const placed = [];
  if (models.seaStack && stackPts.length) placed.push(scatter(IDS.seaStack, stackPts).then(asRock));
  if (models.boulder && boulderPts.length) placed.push(scatter(IDS.boulder, boulderPts).then(asRock));
  if (models.outcrop && outcropPts.length) placed.push(scatter(IDS.outcrop, outcropPts).then(asRock));
  const rocks = toonRocks({ wet, turfAbove: 99 });
  const dummy = new THREE.Object3D();
  scree.forEach((list, i) => {
    if (!list.length) return;
    const im = new THREE.InstancedMesh(rocks.shapes[i], rocks.material, list.length);
    list.forEach((p, k) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(p.rx, p.ry, 0);
      dummy.scale.setScalar(p.s);
      dummy.updateMatrix();
      im.setMatrixAt(k, dummy.matrix);
    });
    im.castShadow = false;
    im.receiveShadow = true;
    group.add(im);
  });

  // ---------------------------------------------------------------- palms
  const palmPts = [];
  const saplingPts = [];
  for (const isl of arch.islands) {
    const n = Math.round((isl.lighthouse ? 7 : 4) * (low ? 0.6 : 1) + rnd() * 3);
    for (let k = 0, tries = 0; k < n && tries < 40; tries++) {
      const a = rnd() * Math.PI * 2;
      const p = profileAt(isl.shape, a);
      const d = Math.sqrt(rnd()) * p.rTop * 0.85;
      const x = isl.x + Math.sin(a) * d;
      const z = isl.z - Math.cos(a) * d;
      if (!clear(isl, x, z, 2)) continue;
      const y = islandHeightAt(isl, x, z) - 0.1;
      (rnd() < 0.62 ? palmPts : saplingPts).push({ x, y, z, ry: rnd() * 6.3, s: 1.2 + rnd() * 0.6 });
      k++;
    }
  }
  const asToon = (g) => toonifyModel(g, { rim: 0.22, cast: !low });
  if (models.palm && palmPts.length) placed.push(scatter(IDS.palm, palmPts).then(asToon));
  if (models.sapling && saplingPts.length) placed.push(scatter(IDS.sapling, saplingPts).then(asToon));

  // ---------------------------------------------------------------- piers
  const deckPts = [];
  const headPts = [];
  const railPts = [];
  for (const p of arch.piers) {
    const ry = Math.PI / 2 - p.angle; // local +x along the pier
    const dir = { x: Math.sin(p.angle), z: -Math.cos(p.angle) };
    const side = { x: -dir.z, z: dir.x };
    for (let k = 0; k < 3; k++) {
      const t = 2 + k * 4;
      deckPts.push({ x: p.ax + dir.x * t, y: -0.25, z: p.az + dir.z * t, ry });
      for (const sgn of [-1, 1]) if (k > 0) railPts.push({ x: p.ax + dir.x * t + side.x * 1.35 * sgn, y: 1.05, z: p.az + dir.z * t + side.z * 1.35 * sgn, ry });
    }
    headPts.push({ x: p.ax + dir.x * 14, y: -0.9, z: p.az + dir.z * 14, ry });
  }
  if (models.pierDeck && deckPts.length) placed.push(scatter(IDS.pierDeck, deckPts).then(asToon));
  if (models.pierHead && headPts.length) placed.push(scatter(IDS.pierHead, headPts).then(asToon));
  if (models.pierRail && railPts.length) placed.push(scatter(IDS.pierRail, railPts).then(asToon));
  for (const g of await Promise.all(placed)) group.add(g);

  // ---------------------------------------------------------------- lighthouses
  const lights = await Promise.all(
    arch.lighthouses.map(async (isl, i) => {
      let lh;
      try {
        lh = createBeacon(await makeLighthouse(LOOKS[i] ?? 'striped'));
        lh.group.rotation.y = Math.atan2(isl.ring.x - isl.lamp.x, isl.ring.z - isl.lamp.z);
      } catch (e) {
        console.warn('lighthouse model missing, using the procedural tower', e.message);
        lh = createLighthouse({ facing: Math.atan2(isl.ring.x - isl.lamp.x, -(isl.ring.z - isl.lamp.z)) });
      }
      let foot = isl.lamp.y;
      for (let k = 0; k < 12; k++) foot = Math.min(foot, islandHeightAt(isl, isl.lamp.x + Math.sin(k * 0.52) * 3.5, isl.lamp.z + Math.cos(k * 0.52) * 3.5));
      lh.group.position.set(isl.lamp.x, foot - 0.2, isl.lamp.z);
      group.add(lh.group);
      const ring = createLightRing({ radius: RING_RADIUS, height: 3.6, ocean });
      ring.mesh.position.set(isl.ring.x, 0, isl.ring.z);
      group.add(ring.mesh);
      const column = createLightColumn({ height: 190, radius: 3.4 });
      column.mesh.position.set(isl.ring.x, 0, isl.ring.z);
      column.setOpacity(0);
      group.add(column.mesh);
      return { isl, id: isl.id, lh, ring, column };
    })
  );

  // ---------------------------------------------------------------- glow-bobs
  const N = arch.bobs.length;
  const bobGroup = new THREE.Group();
  group.add(bobGroup);
  const buoyParts = [];
  const BUOY_S = 2;
  if (models.buoy) {
    toonifyModel(models.buoy, { rim: 0.25 });
    models.buoy.updateMatrixWorld(true);
    models.buoy.traverse((o) => {
      if (!o.isMesh) return;
      const im = new THREE.InstancedMesh(o.geometry, o.material, N);
      im.castShadow = !low;
      im.receiveShadow = true;
      im.frustumCulled = false;
      buoyParts.push({ im, local: o.matrixWorld.clone() });
      bobGroup.add(im);
    });
  }
  const bulbTop = models.buoy ? 3.05 * BUOY_S : 1.4;
  const sink = models.buoy ? -2.35 * BUOY_S : 0;
  const bulbGeo = new THREE.SphereGeometry(0.32, 12, 8);
  const bulbMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffe9a6').multiplyScalar(quality.bloom ? 2.2 : 1) });
  const bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, N);
  bulbs.frustumCulled = false;
  bobGroup.add(bulbs);
  const haloTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    grd.addColorStop(0, 'rgba(255,240,190,1)');
    grd.addColorStop(0.25, 'rgba(255,214,120,0.5)');
    grd.addColorStop(1, 'rgba(255,200,90,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const haloPos = new Float32Array(N * 3);
  const haloGeo = new THREE.BufferGeometry();
  haloGeo.setAttribute('position', new THREE.BufferAttribute(haloPos, 3).setUsage(THREE.DynamicDrawUsage));
  const halos = new THREE.Points(haloGeo, new THREE.PointsMaterial({ map: haloTex, size: 5, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  halos.frustumCulled = false;
  bobGroup.add(halos);
  const bobs = arch.bobs.map((p, i) => ({ i, x: p.x, z: p.z, taken: false, phase: i * 1.7 }));
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const v = new THREE.Vector3();
  const sc = new THREE.Vector3();
  /** Place every bob on the waves (y, tilt) — call each frame. */
  function updateBobs(t, heightAt, normalAt) {
    const n = new THREE.Vector3();
    for (const b of bobs) {
      const h = heightAt(b.x, b.z) + Math.sin(t * 2 + b.phase) * 0.05;
      normalAt(b.x, b.z, n);
      e.set(n.z * 0.8, b.phase, -n.x * 0.8);
      q.setFromEuler(e);
      sc.setScalar(b.taken ? 0 : BUOY_S);
      m4.compose(v.set(b.x, h + sink, b.z), q, sc);
      for (const part of buoyParts) {
        part.im.setMatrixAt(b.i, tmpM.multiplyMatrices(m4, part.local));
        part.im.instanceMatrix.needsUpdate = true;
      }
      sc.setScalar(b.taken ? 0 : 1);
      m4.compose(v.set(b.x, h + sink + bulbTop + 0.25, b.z), q, sc);
      bulbs.setMatrixAt(b.i, m4);
      haloPos.set(b.taken ? [0, -999, 0] : [b.x, h + sink + bulbTop + 0.25, b.z], b.i * 3);
    }
    bulbs.instanceMatrix.needsUpdate = true;
    haloGeo.attributes.position.needsUpdate = true;
  }
  const tmpM = new THREE.Matrix4();

  return { group, lights, bobs, updateBobs, models };
}
