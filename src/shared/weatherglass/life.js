// Everything alive in the case besides the plants. Rigged animals (deer, a
// bear and her cub, a fox, rabbits, ducks on the lake, an owl in the pines —
// polyfork's models, CC BY 4.0) wander with their walk, idle and run clips:
// they browse, shelter under trees from heavy rain, bed down at night, and
// bolt from lightning or a tap. Fish swim the lake and dart from splashes,
// now and then leaping; a small flock of birds circles and perches on the
// fence; butterflies work the flowers on warm days and fireflies blink on
// summer nights. Leaves fall in autumn and petals in spring; lily pads grow,
// brown and sink with the year; reeds and cattails crowd the shores.

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { NOISE_GLSL, rng, noise2 } from './noise.js';
import { MAP, LAKE, POND, CABIN, CAVE, ISLE, heightAt, waterAt, rockiness, polyDist, RIVER } from './world.js';
import { WIND_GLSL } from './vegetation.js';

const BASE = '/models/animals/';

function onLand(x, z, margin = 1.2) {
  if (x < MAP.X0 + margin || x > MAP.X1 - margin || z < MAP.Z0 + margin || z > MAP.Z1 - margin) return false;
  if (waterAt(x, z) !== null) return false;
  for (const [dx, dz] of [[0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8]]) if (waterAt(x + dx, z + dz) !== null) return false;
  if (Math.hypot(x - CABIN.x, z - CABIN.z) < 3.6) return false;
  return rockiness(x, z) < 0.55;
}
function inLake(x, z) {
  const w = waterAt(x, z);
  return w === LAKE.y && LAKE.y - heightAt(x, z) > 0.4 && Math.hypot(x - ISLE.x, z - ISLE.z) > ISLE.r + 1;
}

export function createLife(scene, shared, deps) {
  const U = shared.uniforms;
  const R = rng(404);
  const group = new THREE.Group();
  scene.add(group);
  const animals = [];
  const loader = new GLTFLoader();

  // ---------- rigged animals ----------
  const SPEC = {
    deer: { h: 1.45, walk: 1.0, run: 4.2, home: [[-20, -3], [-24, 8], [6, -5]] },
    bear: { h: 1.25, walk: 0.75, run: 3.4, home: [[CAVE.x - 1, CAVE.z + 3.2], [CAVE.x + 1.6, CAVE.z + 3.4]], cub: [1, 0.6] },
    fox: { h: 0.6, walk: 1.1, run: 4.6, home: [[-8, 12]] },
    rabbit: { h: 0.36, walk: 0.9, run: 3.6, home: [[-12, 14], [-4, 9], [2, 15], [-25, 1]] },
    duck: { h: 0.42, walk: 0.5, run: 1.4, home: [[LAKE.x - 3, LAKE.z - 1], [LAKE.x + 2, LAKE.z + 3], [LAKE.x - 6, LAKE.z + 2]], water: true },
    owl: { h: 0.42, walk: 0.5, run: 5, home: [[0, 0]], perch: true },
  };
  const pickTarget = (a) => {
    for (let i = 0; i < 30; i++) {
      const x = a.home[0] + (R() - 0.5) * a.range * 2, z = a.home[1] + (R() - 0.5) * a.range * 2;
      if (a.water ? inLake(x, z) : onLand(x, z)) return new THREE.Vector2(x, z);
    }
    return new THREE.Vector2(a.pos.x, a.pos.z);
  };
  async function loadKind(kind) {
    const gl = await loader.loadAsync(`${BASE}${kind}.glb`);
    const spec = SPEC[kind];
    const size = new THREE.Box3().setFromObject(gl.scene).getSize(new THREE.Vector3());
    const unit = spec.h / size.y;
    spec.home.forEach(([hx, hz], i) => {
      const scales = spec.cub ? spec.cub : [1];
      const reps = kind === 'bear' ? (i === 0 ? scales : [1]) : [1];
      for (const sc of reps) {
        const obj = SkeletonUtils.clone(gl.scene);
        obj.scale.setScalar(unit * sc);
        obj.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; if (m.material) m.material = m.material.clone(); } });
        const mixer = new THREE.AnimationMixer(obj);
        const clip = (n) => gl.animations.find((c) => c.name.toLowerCase() === n);
        const actions = {};
        for (const n of ['idle', 'walk', 'run', 'fly']) { const c = clip(n); if (c) { actions[n] = mixer.clipAction(c); actions[n].play(); actions[n].setEffectiveWeight(0); } }
        actions.idle?.setEffectiveWeight(1);
        mixer.update(R() * 3);
        group.add(obj);
        const a = {
          kind, obj, mixer, actions, spec, scale: sc,
          home: [hx + (sc < 1 ? 1.2 : 0), hz + (sc < 1 ? 0.8 : 0)], range: kind === 'duck' ? 4 : kind === 'rabbit' ? 4 : 7,
          pos: new THREE.Vector3(hx, 0, hz), heading: R() * 6.28, speed: 0, state: 'idle', timer: 1 + R() * 4,
          target: null, flee: 0, fleeFrom: new THREE.Vector2(), water: !!spec.water, weights: { idle: 1, walk: 0, run: 0, fly: 0 },
        };
        if (kind === 'owl') { a.state = 'perch'; }
        animals.push(a);
      }
    });
  }
  const ready = Promise.all(Object.keys(SPEC).map((k) => loadKind(k).catch((e) => console.warn('[life] could not load', k, e.message))));

  // ---------- fish: instanced, swimming with a body wave ----------
  const fishGeo = (() => {
    const body = new THREE.SphereGeometry(0.5, 12, 8); body.scale(1, 0.38, 0.22);
    const tail = new THREE.ConeGeometry(0.22, 0.3, 4); tail.rotateZ(Math.PI / 2); tail.scale(1, 1, 0.25); tail.translate(-0.6, 0, 0);
    return mergeGeometries([body.toNonIndexed(), tail.toNonIndexed()].map((g) => { g.deleteAttribute('uv'); return g; }));
  })();
  const FISH = 9;
  const fishMat = new THREE.MeshStandardMaterial({ color: 0x8a7a5a, roughness: 0.4, metalness: 0.2 });
  fishMat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = U.time;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float ph = float(gl_InstanceID) * 1.7;
        transformed.z += sin(transformed.x * 4.0 - uTime * 9.0 + ph) * 0.06 * (0.6 - transformed.x);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= 0.8;');
  };
  const fishMesh = new THREE.InstancedMesh(fishGeo, fishMat, FISH);
  fishMesh.frustumCulled = false;
  group.add(fishMesh);
  const fish = Array.from({ length: FISH }, () => {
    let x = LAKE.x, z = LAKE.z;
    for (let i = 0; i < 40; i++) { x = LAKE.x + (R() - 0.5) * LAKE.rx * 1.6; z = LAKE.z + (R() - 0.5) * LAKE.rz * 1.4; if (inLake(x, z)) break; }
    return { pos: new THREE.Vector3(x, LAKE.y - 0.6, z), heading: R() * 6.28, speed: 0.6 + R() * 0.5, turn: 0, dart: 0, jump: -1, size: 0.55 + R() * 0.35 };
  });

  // ---------- birds: a small flock with flapping wings ----------
  const birdGeo = (() => {
    const pos = [
      0, 0, 0.18, 0, 0.03, -0.18, 0.05, 0, -0.2, // body
      0, 0.01, 0.04, -0.32, 0.03, -0.06, 0, 0.01, -0.1, // left wing
      0, 0.01, 0.04, 0, 0.01, -0.1, 0.32, 0.03, -0.06, // right wing
    ];
    const wing = [0, 0, 0, 0, 1, 0, 0, 0, 1];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aWing', new THREE.Float32BufferAttribute(wing, 1));
    g.computeVertexNormals();
    return g;
  })();
  const BIRDS = 7;
  const birdMat = new THREE.MeshStandardMaterial({ color: 0x2a2420, roughness: 0.8, side: THREE.DoubleSide });
  const birdFlap = new Float32Array(BIRDS);
  birdGeo.setAttribute('aFlap', new THREE.InstancedBufferAttribute(birdFlap, 1));
  birdMat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = U.time;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; attribute float aWing; attribute float aFlap;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float f = sin(uTime * 14.0 + float(gl_InstanceID) * 2.1) * aFlap;
        transformed.y += aWing * (f * 0.22 + (1.0 - aFlap) * -0.02);
        transformed.x *= mix(1.0, 0.25, (1.0 - aFlap) * aWing);`);
  };
  const birdMesh = new THREE.InstancedMesh(birdGeo, birdMat, BIRDS);
  birdMesh.scale.setScalar(1);
  birdMesh.frustumCulled = false;
  birdMesh.castShadow = true;
  group.add(birdMesh);
  const perches = [];
  for (let i = 0; i < 6; i++) perches.push(new THREE.Vector3(-3.4 + i * 1.3, 0.78, 3.2 / 2 + 2.9).applyAxisAngle(new THREE.Vector3(0, 1, 0), CABIN.rot).add(new THREE.Vector3(CABIN.x, heightAt(CABIN.x, CABIN.z) + 0.05, CABIN.z)));
  const flock = { center: new THREE.Vector3(-4, 15, 2), mode: 'fly', timer: 20 };
  const birds = Array.from({ length: BIRDS }, (_, i) => ({ pos: new THREE.Vector3(-4 + R() * 3, 14 + R() * 2, 2 + R() * 3), vel: new THREE.Vector3(), phase: i * 0.9, perch: perches[i % perches.length] }));

  // ---------- butterflies ----------
  const BF = 10;
  const bfGeo = new THREE.BufferGeometry();
  bfGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.06, -0.12, 0, -0.08, -0.1, 0, 0.07, 0, 0, 0.05, 0, 0, -0.06, 0.12, 0, -0.08, 0.1, 0, 0.07, 0, 0, 0.05], 3));
  bfGeo.setAttribute('aWing', new THREE.Float32BufferAttribute([0, -1, -1, 0, 0, 1, 1, 0], 1));
  bfGeo.setIndex([0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6]);
  bfGeo.computeVertexNormals();
  const bfMat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.6 });
  bfMat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = U.time;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; attribute float aWing;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float f = abs(sin(uTime * 18.0 + float(gl_InstanceID) * 1.3));
        float a = f * 1.2;
        transformed = vec3(transformed.x * cos(a), abs(transformed.x) * sin(a), transformed.z);`);
  };
  const bfMesh = new THREE.InstancedMesh(bfGeo, bfMat, BF);
  bfMesh.frustumCulled = false;
  const BF_COLS = [0xf2a33a, 0xf4f0e4, 0x5a8ee8, 0xe8d040];
  for (let i = 0; i < BF; i++) bfMesh.setColorAt(i, new THREE.Color(BF_COLS[i % 4]));
  group.add(bfMesh);
  const flowerSpots = deps.veg?.flowerSpots || [];
  const butterflies = Array.from({ length: BF }, () => ({ pos: new THREE.Vector3(-10 + R() * 20, 3, 5 + R() * 10), target: new THREE.Vector3(), timer: 0 }));

  // ---------- fireflies ----------
  const FF = 180;
  const ffPos = new Float32Array(FF * 3), ffSeed = new Float32Array(FF);
  for (let i = 0; i < FF; i++) {
    let x = 0, z = 0;
    for (let k = 0; k < 30; k++) { x = MAP.X0 + 3 + R() * (MAP.W - 6); z = -4 + R() * 25; if (onLand(x, z, 2) || waterAt(x, z) === LAKE.y) break; }
    ffPos.set([x, Math.max(heightAt(x, z), LAKE.y) + 0.4 + R() * 1.6, z], i * 3);
    ffSeed[i] = R();
  }
  const ffGeo = new THREE.BufferGeometry();
  ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPos, 3));
  ffGeo.setAttribute('aSeed', new THREE.BufferAttribute(ffSeed, 1));
  const ffMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: U.time, uAmt: { value: 0 }, uPR: { value: devicePixelRatio } },
    vertexShader: `attribute float aSeed; uniform float uTime, uAmt, uPR; varying float vB;
      void main() { vec3 p = position + vec3(sin(uTime * 0.3 + aSeed * 40.0) * 1.2, sin(uTime * 0.5 + aSeed * 20.0) * 0.4, cos(uTime * 0.27 + aSeed * 30.0) * 1.2);
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
        float blink = smoothstep(0.55, 1.0, sin(uTime * (0.8 + aSeed) + aSeed * 60.0));
        vB = blink * uAmt; gl_PointSize = (2.0 + 4.0 * blink) * uPR * (60.0 / -mv.z); }`,
    fragmentShader: `varying float vB; void main() { float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(0.75, 1.0, 0.35) * vB * 2.4 * smoothstep(0.5, 0.0, d), 1.0); }`,
  });
  const fireflies = new THREE.Points(ffGeo, ffMat);
  fireflies.frustumCulled = false;
  group.add(fireflies);

  // ---------- falling leaves and petals ----------
  const LEAVES = 320;
  const leafGeo = new THREE.PlaneGeometry(0.16, 0.1, 2, 1);
  leafGeo.attributes.position.setZ(1, 0.02); leafGeo.attributes.position.setZ(4, 0.02);
  const leafMat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.7 });
  const leafMesh = new THREE.InstancedMesh(leafGeo, leafMat, LEAVES);
  leafMesh.frustumCulled = false;
  leafMesh.count = 0;
  leafMesh.castShadow = false;
  group.add(leafMesh);
  const leaves = [];
  const crowns = (deps.veg?.trees?.broad || []).concat(deps.veg?.trees?.blossom || []);
  const dropLeaf = (x, y, z, col) => {
    if (leaves.length >= LEAVES) leaves.shift();
    leaves.push({ pos: new THREE.Vector3(x, y, z), vel: new THREE.Vector3((R() - 0.5) * 0.4, -0.3, (R() - 0.5) * 0.4), rot: new THREE.Euler(R() * 6, R() * 6, R() * 6), spin: (R() - 0.5) * 6, life: 0, landed: false, col: col.clone().multiplyScalar(0.8 + R() * 0.4) });
  };

  // ---------- lily pads ----------
  const PADS = 46;
  const padGeo = new THREE.CircleGeometry(0.32, 12, 0.35, Math.PI * 2 - 0.7);
  padGeo.rotateX(-Math.PI / 2);
  const padMat = new THREE.MeshStandardMaterial({ roughness: 0.55, side: THREE.DoubleSide });
  const padMesh = new THREE.InstancedMesh(padGeo, padMat, PADS);
  const pads = [];
  for (let i = 0; i < 900 && pads.length < PADS; i++) {
    const x = LAKE.x + (R() - 0.5) * LAKE.rx * 2, z = LAKE.z + (R() - 0.5) * LAKE.rz * 2;
    const d = LAKE.y - heightAt(x, z);
    if (waterAt(x, z) === LAKE.y && d > 0.25 && d < 1.3 && noise2(x * 0.3, z * 0.3) > 0.45) pads.push({ x, z, s: 0.7 + R() * 0.7, r: R() * 6.28, flower: R() < 0.2 });
  }
  padMesh.count = pads.length;
  group.add(padMesh);

  // ---------- reeds and cattails on the shores ----------
  const reedGeo = (() => {
    const parts = [];
    for (let i = 0; i < 6; i++) {
      const h = 0.55 + R() * 0.55;
      const b = new THREE.PlaneGeometry(0.03, h, 1, 3); b.translate(0, h / 2, 0);
      const p = b.attributes.position;
      for (let k = 0; k < p.count; k++) { const t = p.getY(k) / h; p.setX(k, p.getX(k) * (1 - t * 0.9) + t * t * 0.08); }
      b.rotateY(R() * 6.28); b.translate((R() - 0.5) * 0.18, 0, (R() - 0.5) * 0.18);
      parts.push(b);
      if (i < 2) { const c = new THREE.CylinderGeometry(0.03, 0.03, 0.16, 6); c.translate((R() - 0.5) * 0.1, h * 0.92, (R() - 0.5) * 0.1); c.deleteAttribute('uv'); const n = c.attributes.position.count; c.setAttribute('aHead', new THREE.BufferAttribute(new Float32Array(n).fill(1), 1)); parts.push(c.toNonIndexed()); }
    }
    return mergeGeometries(parts.map((g) => { g = g.index ? g.toNonIndexed() : g; if (g.attributes.uv) g.deleteAttribute('uv'); if (!g.attributes.aHead) g.setAttribute('aHead', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count), 1)); return g; }));
  })();
  const reedMat = new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide });
  reedMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uTime: U.time, uWind: U.wind, uWindStr: U.windStr, uDry: U.dry, uSnow: U.snow, uAir: U.air, uAirBox: U.airBox });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${WIND_GLSL}\nattribute float aHead; varying float vHead; varying float vRY;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vHead = aHead; vRY = position.y;
        vec3 wp = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
        transformed += inverse(mat3(modelMatrix * instanceMatrix)) * wgWind(wp, position.y * position.y * 1.6);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uDry, uSnow; varying float vHead; varying float vRY;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 g = mix(vec3(0.16, 0.28, 0.09), vec3(0.45, 0.38, 0.2), uDry) * (0.6 + vRY * 0.6);
        g = mix(g, vec3(0.3, 0.17, 0.08), vHead);
        g = mix(g, vec3(0.88, 0.9, 0.94), uSnow * smoothstep(0.3, 0.9, vRY) * 0.5);
        diffuseColor.rgb = g;`);
  };
  const reedSpots = [];
  for (let i = 0; i < 9000 && reedSpots.length < 520; i++) {
    const x = MAP.X0 + R() * MAP.W, z = MAP.Z0 + R() * MAP.D;
    const h = heightAt(x, z), w = waterAt(x, z);
    const nearLake = Math.abs(h - LAKE.y) < 0.25 && Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz) < 1.25;
    const nearPond = Math.abs(h - POND.y) < 0.3 && Math.hypot(x - POND.x, z - POND.z) < POND.r * 1.5;
    if ((nearLake || nearPond) && (w === null || (w - h) < 0.35)) reedSpots.push([x, h, z]);
  }
  const reeds = new THREE.InstancedMesh(reedGeo, reedMat, reedSpots.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3();
  reedSpots.forEach(([x, h, z], i) => { const sc = 0.7 + R() * 0.6; reeds.setMatrixAt(i, m4.compose(v3.set(x, h - 0.05, z), q.setFromEuler(new THREE.Euler(0, R() * 6, 0)), s3.set(sc, sc, sc))); });
  reeds.castShadow = true;
  group.add(reeds);

  // ---------- behaviour ----------
  const dummy = new THREE.Object3D();
  const lerpAngle = (a, b, t) => { let d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; return a + d * t; };
  const scare = (x, z, r) => {
    for (const a of animals) if (Math.hypot(a.pos.x - x, a.pos.z - z) < r) { a.flee = 3 + R() * 1.5; a.fleeFrom.set(x, z); }
    for (const f of fish) if (Math.hypot(f.pos.x - x, f.pos.z - z) < r * 0.6) { f.dart = 1.2; f.heading = Math.atan2(f.pos.z - z, f.pos.x - x); }
    for (const b of birds) if (Math.hypot(b.pos.x - x, b.pos.z - z) < r * 1.4) { flock.mode = 'fly'; flock.timer = 15; b.vel.y += 4; }
    for (const bf of butterflies) if (bf.pos.distanceTo(v3.set(x, bf.pos.y, z)) < r) bf.timer = 0;
  };

  let t = 0;
  return {
    group, animals, ready, scare, dropLeaf,
    credits: 'Deer, bears, fox, rabbits, ducks and owl: polyfork (polyfork.dev), CC BY 4.0',
    update(dt, cs, st) {
      t += dt;
      const night = U.night.value, sun = U.sunAmount.value;
      const raining = cs.rain > 0.4 || cs.storm > 0.3;
      // ---- rigged animals ----
      for (const a of animals) {
        const sp = a.spec;
        a.mixer.update(dt * (a.kind === 'owl' && a.state !== 'fly' ? 0.5 : 1));
        if (a.kind === 'owl') {
          // perched on a pine top; hunts across to another at night, hides by day
          const pines = deps.veg?.trees?.pine || [];
          if (!a.perchAt && pines.length) { const p = pines[Math.floor(R() * pines.length)]; a.perchAt = new THREE.Vector3(p[0], heightAt(p[0], p[1]) + p[2] * 1.12, p[1]); a.pos.copy(a.perchAt); }
          a.obj.visible = night > 0.4;
          a.timer -= dt;
          if (a.state === 'perch' && a.timer < 0 && night > 0.5 && pines.length) {
            const p = pines[Math.floor(R() * pines.length)];
            a.from = a.pos.clone(); a.to = new THREE.Vector3(p[0], heightAt(p[0], p[1]) + p[2] * 1.12, p[1]); a.state = 'fly'; a.flyT = 0;
          }
          if (a.state === 'fly') {
            a.flyT += dt / Math.max(1, a.from.distanceTo(a.to) / 5);
            const k = Math.min(1, a.flyT);
            a.pos.lerpVectors(a.from, a.to, k); a.pos.y += Math.sin(k * Math.PI) * 3;
            a.heading = Math.atan2(a.to.x - a.from.x, a.to.z - a.from.z);
            if (k >= 1) { a.state = 'perch'; a.timer = 8 + R() * 14; }
          }
          setWeights(a, a.state === 'fly' ? 'fly' : 'idle', dt);
          a.obj.position.copy(a.pos); a.obj.rotation.y = a.heading;
          continue;
        }
        if (a.kind === 'duck' && migrate(a, dt, cs, st)) continue;
        a.timer -= dt;
        let mode = 'idle';
        if (a.flee > 0) {
          a.flee -= dt;
          a.heading = lerpAngle(a.heading, Math.atan2(a.pos.x - a.fleeFrom.x, a.pos.z - a.fleeFrom.y), dt * 6);
          a.speed = sp.run;
          mode = 'run';
        } else {
          // where should it be? shelter in rain, bed down at night, else wander near home
          if (a.timer < 0 || !a.target) {
            if (raining && !a.water) {
              const trees = deps.veg?.trees?.broad || [];
              let best = null, bd = 1e9;
              for (const [tx, tz] of trees) { const d = Math.hypot(tx - a.pos.x, tz - a.pos.z); if (d < bd && onLand(tx + 0.9, tz + 0.9)) { bd = d; best = [tx + 0.9, tz + 0.9]; } }
              if (a.kind === 'bear') best = [CAVE.x + (R() - 0.5), CAVE.z + 2.2];
              a.target = best ? new THREE.Vector2(...best) : pickTarget(a);
              a.timer = 10;
            } else if (night > 0.6 && !a.water) {
              a.target = new THREE.Vector2(a.home[0], a.home[1]); a.timer = 20;
            } else {
              a.target = R() < 0.6 ? pickTarget(a) : null;
              a.timer = 3 + R() * 7;
            }
          }
          if (a.target) {
            const dx = a.target.x - a.pos.x, dz = a.target.y - a.pos.z, d = Math.hypot(dx, dz);
            if (d < 0.4) { a.target = null; a.speed = 0; }
            else { a.heading = lerpAngle(a.heading, Math.atan2(dx, dz), dt * 3); a.speed = sp.walk * (a.water ? 1 : night > 0.6 ? 0.6 : 1); mode = 'walk'; }
          } else a.speed = 0;
        }
        const nx = a.pos.x + Math.sin(a.heading) * a.speed * dt, nz = a.pos.z + Math.cos(a.heading) * a.speed * dt;
        if (a.water ? inLake(nx, nz) || st.ice > 0.5 && waterAt(nx, nz) === LAKE.y : onLand(nx, nz, 0.8)) { a.pos.x = nx; a.pos.z = nz; }
        else { a.heading += Math.PI * (0.5 + R()); a.target = null; }
        const ground = a.water ? LAKE.y - 0.12 + Math.sin(t * 1.6 + a.home[0]) * 0.02 : heightAt(a.pos.x, a.pos.z);
        a.pos.y = ground;
        if (a.water && st.ice < 0.5 && a.speed > 0 && R() < dt * 0.6) deps.water.ripple(a.pos.x, a.pos.z, 0.4);
        setWeights(a, mode, dt);
        a.obj.position.copy(a.pos);
        a.obj.rotation.y = a.heading;
      }
      // ---- fish ----
      const iced = st.ice > 0.6;
      fish.forEach((f, i) => {
        if (f.jump >= 0) {
          f.jump += dt * 1.4;
          const k = f.jump;
          f.pos.x += Math.cos(f.heading) * dt * 2.2; f.pos.z += Math.sin(f.heading) * dt * 2.2;
          f.pos.y = LAKE.y - 0.1 + Math.sin(Math.min(1, k) * Math.PI) * 1.0;
          if (k >= 1) { f.jump = -1; f.pos.y = LAKE.y - 0.5; deps.water.ripple(f.pos.x, f.pos.z, 1); }
        } else {
          f.turn += (R() - 0.5) * dt * 2;
          f.turn *= 0.98;
          f.heading += f.turn * dt + (f.dart > 0 ? 0 : 0);
          f.dart = Math.max(0, f.dart - dt);
          const speed = f.speed * (f.dart > 0 ? 4 : 1);
          const nx = f.pos.x + Math.cos(f.heading) * speed * dt, nz = f.pos.z + Math.sin(f.heading) * speed * dt;
          if (inLake(nx, nz)) { f.pos.x = nx; f.pos.z = nz; } else f.heading += 1.6;
          const depth = LAKE.y - heightAt(f.pos.x, f.pos.z);
          f.pos.y = LAKE.y - Math.min(depth - 0.15, 0.5 + 0.4 * Math.sin(t * 0.3 + i));
          if (!iced && f.dart <= 0 && R() < dt * 0.012) { f.jump = 0; deps.water.ripple(f.pos.x, f.pos.z, 0.8); }
        }
        dummy.position.copy(f.pos);
        dummy.rotation.set(0, -f.heading, f.jump >= 0 ? (0.5 - f.jump) * 1.6 : 0);
        dummy.scale.setScalar(f.size);
        dummy.updateMatrix();
        fishMesh.setMatrixAt(i, dummy.matrix);
      });
      fishMesh.instanceMatrix.needsUpdate = true;
      // ---- birds ----
      flock.timer -= dt;
      if (flock.timer < 0) { flock.mode = flock.mode === 'fly' && night < 0.5 && !raining ? 'perch' : 'fly'; flock.timer = flock.mode === 'perch' ? 12 + R() * 10 : 20 + R() * 20; }
      if (night > 0.6 || raining) flock.mode = 'perch';
      flock.center.set(Math.sin(t * 0.07) * 14, 15 + Math.sin(t * 0.13) * 2, Math.cos(t * 0.05) * 8);
      birds.forEach((b, i) => {
        let flap = 1;
        if (flock.mode === 'perch') {
          const d = b.perch.clone().sub(b.pos);
          if (d.length() > 0.12) { b.vel.lerp(d.normalize().multiplyScalar(5), dt * 2); } else { b.vel.set(0, 0, 0); b.pos.copy(b.perch); flap = 0; }
        } else {
          const ang = t * 0.6 + i * 0.9;
          const goal = flock.center.clone().add(new THREE.Vector3(Math.cos(ang) * 4, Math.sin(ang * 1.3) * 0.8, Math.sin(ang) * 4));
          b.vel.lerp(goal.sub(b.pos).multiplyScalar(0.9), dt * 1.5);
          flap = 0.6 + 0.4 * Math.sin(t * 0.7 + i);
        }
        b.pos.addScaledVector(b.vel, dt);
        birdFlap[i] = flap;
        dummy.position.copy(b.pos);
        dummy.rotation.set(0, Math.atan2(b.vel.x, b.vel.z) || 0, 0);
        dummy.scale.setScalar(1.6);
        dummy.updateMatrix();
        birdMesh.setMatrixAt(i, dummy.matrix);
      });
      birdMesh.geometry.attributes.aFlap.needsUpdate = true;
      birdMesh.instanceMatrix.needsUpdate = true;
      birdMesh.visible = night < 0.7 || flock.mode === 'perch';
      // ---- butterflies: warm, bright, dry, spring and summer ----
      const bfOn = sun > 0.5 && cs.seaTemp > 11 && !raining && cs.season < 2.2;
      bfMesh.visible = bfOn;
      if (bfOn) butterflies.forEach((b, i) => {
        b.timer -= dt;
        if (b.timer <= 0) {
          const fs = flowerSpots.length ? flowerSpots[Math.floor(R() * flowerSpots.length)] : [b.pos.x + (R() - 0.5) * 6, b.pos.z + (R() - 0.5) * 6];
          b.target.set(fs[0], heightAt(fs[0], fs[1]) + 0.35 + R() * 0.8, fs[1]); b.timer = 2 + R() * 4;
        }
        b.pos.lerp(b.target, dt * 0.6);
        b.pos.y += Math.sin(t * 7 + i) * dt * 0.6;
        dummy.position.copy(b.pos);
        dummy.rotation.set(0, Math.atan2(b.target.x - b.pos.x, b.target.z - b.pos.z), 0);
        dummy.scale.setScalar(1.3);
        dummy.updateMatrix();
        bfMesh.setMatrixAt(i, dummy.matrix);
      });
      bfMesh.instanceMatrix.needsUpdate = true;
      // ---- fireflies: summer nights, warm enough; dark while lightning flashes ----
      const summerish = cs.season > 0.55 && cs.season < 2.0 ? 1 : 0;
      const ffWant = summerish * THREE.MathUtils.smoothstep(night, 0.5, 0.9) * (cs.seaTemp > 10 ? 1 : 0) * (1 - Math.min(1, st.flash * 3)) * (raining ? 0.2 : 1);
      ffMat.uniforms.uAmt.value += (ffWant - ffMat.uniforms.uAmt.value) * Math.min(1, dt * 0.8);
      fireflies.visible = ffMat.uniforms.uAmt.value > 0.01;
      // ---- leaves and petals ----
      const s = cs.season;
      const autumnFall = s > 1.55 && s < 2.5 ? 1 : 0, petalFall = U.blossom.value > 0.4 ? 1 : 0;
      const rate = (autumnFall * 18 + petalFall * 8) * (0.4 + cs.windStr);
      for (let k = 0; k < rate * dt; k++) {
        if (!crowns.length) break;
        const c = crowns[Math.floor(R() * crowns.length)];
        const isBlossom = (deps.veg.trees.blossom || []).includes(c);
        if (petalFall && !autumnFall && !isBlossom) continue;
        dropLeaf(c[0] + (R() - 0.5) * c[2] * 0.6, heightAt(c[0], c[1]) + c[2] * (0.5 + R() * 0.35), c[1] + (R() - 0.5) * c[2] * 0.6, isBlossom && petalFall ? new THREE.Color(0.98, 0.74, 0.84) : U.leafCol.value);
      }
      const wind = U.wind.value, ws = U.windStr.value;
      leaves.forEach((l, i) => {
        if (!l.landed) {
          const a = deps.air ? deps.air.sample(l.pos.x, l.pos.z) : { x: 0, z: 0 };
          l.vel.x += (wind.x * ws * 2 + a.x * 0.8 - l.vel.x) * dt * 0.8 + Math.sin(t * 3 + i) * dt * 0.6;
          l.vel.z += (wind.y * ws * 2 + a.z * 0.8 - l.vel.z) * dt * 0.8 + Math.cos(t * 2.6 + i) * dt * 0.6;
          l.vel.y = -0.45 + Math.sin(t * 4 + i) * 0.2;
          l.pos.addScaledVector(l.vel, dt);
          l.rot.x += l.spin * dt; l.rot.z += l.spin * 0.7 * dt;
          const g = Math.max(heightAt(l.pos.x, l.pos.z), waterAt(l.pos.x, l.pos.z) ?? -99);
          if (l.pos.y <= g + 0.02) { l.pos.y = g + 0.02; l.landed = true; l.rot.set(-Math.PI / 2, l.rot.y, 0); }
        }
        l.life += dt;
        const fade = l.landed ? Math.max(0, 1 - (l.life - 8) / 4) : 1;
        dummy.position.copy(l.pos); dummy.rotation.copy(l.rot); dummy.scale.setScalar(fade * 1.4); dummy.updateMatrix();
        leafMesh.setMatrixAt(i, dummy.matrix);
        leafMesh.setColorAt(i, l.col);
      });
      for (let i = leaves.length - 1; i >= 0; i--) if (leaves[i].landed && leaves[i].life > 12) leaves.splice(i, 1);
      leafMesh.count = leaves.length;
      leafMesh.instanceMatrix.needsUpdate = true;
      if (leafMesh.instanceColor) leafMesh.instanceColor.needsUpdate = true;
      // ---- lily pads follow the year: grow, flower, brown, sink under ice ----
      const grow = s < 0.25 ? s / 0.25 * 0.6 : s < 1.6 ? 0.6 + Math.min(1, (s - 0.25) / 0.6) * 0.4 : s < 2.6 ? 1 - (s - 1.6) * 0.3 : Math.max(0, 0.7 - (s - 2.6) * 0.7);
      const padCol = new THREE.Color().setRGB(0.17, 0.33, 0.1).lerp(new THREE.Color(0.42, 0.3, 0.13), THREE.MathUtils.smoothstep(s, 1.7, 2.4));
      padMat.color.copy(padCol);
      pads.forEach((p, i) => {
        const sc = p.s * grow * (1 - st.ice);
        dummy.position.set(p.x, LAKE.y + 0.015 + Math.sin(t * 0.8 + i) * 0.008, p.z);
        dummy.rotation.set(0, p.r + Math.sin(t * 0.2 + i) * 0.1, 0);
        dummy.scale.setScalar(Math.max(0.001, sc));
        dummy.updateMatrix();
        padMesh.setMatrixAt(i, dummy.matrix);
      });
      padMesh.instanceMatrix.needsUpdate = true;
    },
  };

  // ducks leave when the lake freezes (and for the depth of winter): they take
  // off, climb away over the back of the island and are gone; when the ice
  // goes they fly back in and settle on the water
  function migrate(a, dt, cs, st) {
    const winter = st.ice > 0.2 || (cs.season > 2.75 && cs.season < 3.85);
    if (!a.mig) a.mig = winter ? 'gone' : 'here';
    if (a.mig === 'here' && winter) {
      a.mig = 'leaving'; a.flyT = 0; a.from = a.pos.clone();
      const side = a.home[0] > LAKE.x ? 1 : -1;
      a.to = new THREE.Vector3(a.pos.x + side * 10 + (R() - 0.5) * 6, 26 + R() * 6, -30 - R() * 6);
    } else if (a.mig === 'gone' && !winter) {
      a.mig = 'returning'; a.flyT = 0;
      a.from = new THREE.Vector3(a.home[0] + (R() - 0.5) * 12, 26 + R() * 6, -30);
      a.to = new THREE.Vector3(a.home[0], LAKE.y - 0.12, a.home[1]);
      a.pos.copy(a.from);
    }
    if (a.mig === 'here') return false;
    if (a.mig === 'gone') { a.obj.visible = false; return true; }
    a.obj.visible = true;
    a.flyT += dt / Math.max(2.5, a.from.distanceTo(a.to) / 7);
    const k = Math.min(1, a.flyT), e = a.mig === 'leaving' ? k * k : 1 - (1 - k) * (1 - k);
    a.pos.lerpVectors(a.from, a.to, e);
    a.pos.y += Math.sin(k * Math.PI) * 2.5;
    a.heading = Math.atan2(a.to.x - a.from.x, a.to.z - a.from.z);
    setWeights(a, 'fly', dt);
    a.obj.position.copy(a.pos); a.obj.rotation.y = a.heading;
    if (k >= 1) {
      if (a.mig === 'leaving') { a.mig = 'gone'; a.obj.visible = false; }
      else { a.mig = 'here'; a.pos.copy(a.to); a.target = null; a.timer = 2; }
    }
    return true;
  }

  function setWeights(a, mode, dt) {
    for (const n of ['idle', 'walk', 'run', 'fly']) {
      const want = (n === mode) ? 1 : 0;
      a.weights[n] += (want - a.weights[n]) * Math.min(1, dt * 5);
      a.actions[n]?.setEffectiveWeight(a.weights[n]);
    }
    if (a.actions.walk) a.actions.walk.timeScale = Math.max(0.6, a.speed / Math.max(0.1, a.spec.walk));
  }
}
