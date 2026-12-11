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
import { MAP, LAKE, POND, MARSH, CABIN, CAVE, ISLE, caveLocal, heightAt, waterAt, rockiness, polyDist, RIVER, OUTFLOW } from './world.js';
import { WIND_GLSL } from './vegetation.js';
import { createCritters } from './critters.js';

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

// a goat's footing: dry, inside the map, and not so steep it would hang off a cliff
function onCrag(x, z) {
  if (x < MAP.X0 + 1 || x > MAP.X1 - 1 || z < MAP.Z0 + 1 || z > MAP.Z1 - 1) return false;
  if (waterAt(x, z) !== null) return false;
  const e = 0.4, sl = Math.hypot(heightAt(x + e, z) - heightAt(x - e, z), heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e);
  return sl < 1.5 && heightAt(x, z) > 3.5;
}
// a frog's footing: dry ground at the water's edge
function onShore(x, z) {
  if (waterAt(x, z) !== null) return false;
  for (let a = 0; a < 6.28; a += 0.785) if (waterAt(x + Math.cos(a) * 1.3, z + Math.sin(a) * 1.3) !== null) return true;
  return false;
}

// The models come faceted (every face its own flat colour). Smooth them: one
// normal per corner, averaged over the faces that meet there, and the colours
// half-blended across the seams so the coat shades round instead of in plates;
// then a coat shader — fine hair streaks, the tips catching the light (sheen),
// darker legs and belly, a pale muzzle-and-belly lift where the colour is pale.
export function furnish(mesh, kind) {
  const g = mesh.geometry;
  const p = g.attributes.position, c = g.attributes.color;
  if (g.index || !p) return;
  const key = (i) => `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`;
  const acc = new Map();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), n = new THREE.Vector3();
  for (let f = 0; f < p.count; f += 3) {
    a.fromBufferAttribute(p, f); b.fromBufferAttribute(p, f + 1); d.fromBufferAttribute(p, f + 2);
    n.subVectors(d, b).cross(a.clone().sub(b));   // area-weighted face normal
    for (let k = 0; k < 3; k++) {
      const id = key(f + k);
      let e = acc.get(id);
      if (!e) { e = { n: new THREE.Vector3(), c: [0, 0, 0], w: 0 }; acc.set(id, e); }
      e.n.add(n);
      if (c) { e.c[0] += c.getX(f + k); e.c[1] += c.getY(f + k); e.c[2] += c.getZ(f + k); e.w++; }
    }
  }
  const nor = new Float32Array(p.count * 3), col = c ? new Float32Array(p.count * c.itemSize) : null;
  for (let i = 0; i < p.count; i++) {
    const e = acc.get(key(i));
    // keep a crease where faces really fold (ears, hooves): fall back to the face normal there
    n.copy(e.n).normalize();
    nor.set([n.x, n.y, n.z], i * 3);
    if (col) {
      for (let k = 0; k < 3; k++) col[i * c.itemSize + k] = c.getComponent(i, k) * 0.55 + (e.c[k] / e.w) * 0.45;
      if (c.itemSize === 4) col[i * 4 + 3] = c.getW(i);
    }
  }
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  if (col) g.setAttribute('color', new THREE.BufferAttribute(col, c.itemSize, c.normalized));
  g.computeBoundingBox();
  const bb = g.boundingBox, hgt = Math.max(1e-4, bb.max.y - bb.min.y);
  const feathered = kind === 'duck' || kind === 'owl';
  const m = new THREE.MeshPhysicalMaterial({
    vertexColors: !!c, roughness: feathered ? 0.7 : 0.88, metalness: 0,
    sheen: kind === 'frog' ? 0 : 1, sheenRoughness: 0.55, sheenColor: new THREE.Color(feathered ? 0x8a8a8a : 0x9a8a72),
    clearcoat: kind === 'frog' ? 0.6 : 0, clearcoatRoughness: 0.35, side: THREE.DoubleSide,
  });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uY = { value: new THREE.Vector2(bb.min.y, hgt) };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFP; varying vec3 vFN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFP = position; vFN = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        uniform vec2 uY; varying vec3 vFP; varying vec3 vFN; ${NOISE_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          vec3 q = vFP / uY.y;                       // the model in units of its own height
          float h = (vFP.y - uY.x) / uY.y;           // 0 at the hooves → 1 at the top
          // hair: fine streaks running down the body, and a coarser mottle
          float hair = wgNoise(vec3(q.x * 160.0, q.y * 40.0, q.z * 160.0)) * 0.6 + wgNoise(q * 420.0) * 0.4;
          float mott = wgNoise(q * 14.0);
          float lum = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
          diffuseColor.rgb *= ${kind === 'frog' ? '0.85 + mott * 0.3' : '0.78 + hair * 0.32 + (mott - 0.5) * 0.18'};
          // legs and underside in shadow of the body; the back a shade darker (a dorsal stripe)
          diffuseColor.rgb *= mix(0.62, 1.0, smoothstep(0.05, 0.42, h));
          diffuseColor.rgb *= 1.0 - smoothstep(-0.2, -0.85, normalize(vFN).y) * 0.28;
          diffuseColor.rgb *= 1.0 - smoothstep(0.75, 0.98, normalize(vFN).y) * smoothstep(0.5, 0.9, h) * 0.12 * step(lum, 0.5);
        }`);
  };
  mesh.material = m;
}

export function createLife(scene, shared, deps) {
  const U = shared.uniforms;
  const R = rng(404);
  const group = new THREE.Group();
  scene.add(group);
  const animals = [];
  const loader = new GLTFLoader();
  const critters = createCritters(scene, shared, deps);

  // ---------- rigged animals ----------
  const SPEC = {
    deer: { h: 1.45, walk: 1.0, run: 4.2, home: [[-20, -25], [-24, -14], [6, -27], [-30, 20], [-46, 4], [8, 14]] },
    bear: { h: 1.25, walk: 0.75, run: 3.4, home: [[CAVE.x + Math.sin(CAVE.dir) * 4.5, CAVE.z + Math.cos(CAVE.dir) * 4.5], [CAVE.x + Math.sin(CAVE.dir) * 9 + 3, CAVE.z + Math.cos(CAVE.dir) * 9]], cub: [1, 0.6], den: true },
    fox: { h: 0.6, walk: 1.1, run: 4.6, home: [[-8, -10], [-26, 30]] },
    rabbit: { h: 0.36, walk: 0.9, run: 3.6, home: [[-12, -8], [-4, -13], [2, -7], [-25, -21], [4, 20], [-16, 34]] },
    duck: { h: 0.42, walk: 0.5, run: 1.4, home: [[LAKE.x - 3, LAKE.z - 1], [LAKE.x + 2, LAKE.z + 3], [LAKE.x - 6, LAKE.z + 2]], water: true },
    owl: { h: 0.42, walk: 0.5, run: 5, home: [[0, -22]], perch: true },
    // a wolf pack in the western foothills, goats on the eastern crags,
    // mountain hares in the open country, frogs at the marsh and the pond
    wolf: { h: 0.82, walk: 1.25, run: 5.2, home: [[-46, -10], [-43, -7], [-49, -13]], range: 12 },
    goat: { h: 0.95, walk: 0.7, run: 3.2, home: [[50, -4], [46, -4], [55, -2]], range: 6, crag: true },
    hare: { h: 0.4, walk: 1.0, run: 4.4, home: [[12, 28], [-28, 12], [34, 20]], range: 6 },
    frog: { h: 0.22, walk: 0.45, run: 1.6, home: [[MARSH.x + MARSH.r * 1.15, MARSH.z], [MARSH.x - MARSH.r * 1.1, MARSH.z + 1], [MARSH.x, MARSH.z - MARSH.r], [MARSH.x + 1.5, MARSH.z + MARSH.r * 0.95], [POND.x + POND.r * 1.1, POND.z], [POND.x - 1, POND.z - POND.r * 1.05]], range: 2.2, shore: true, months: [3.92, 1.85] },
  };
  // the bears' den: the trodden apron and the cave floor, rocky or not
  const inDen = (x, z) => { const c = caveLocal(x, z); return c.u > -6 && c.u < CAVE.L - 0.6 && Math.abs(c.v) < (c.u < 0 ? 4.5 : CAVE.W - 0.55); };
  const canGo = (a, x, z) => (a.water ? inLake(x, z) : a.spec.crag ? onCrag(x, z) : a.spec.shore ? onShore(x, z) : (a.spec.den && inDen(x, z)) || onLand(x, z, 0.8));
  const pickTarget = (a) => {
    for (let i = 0; i < 30; i++) {
      const x = a.home[0] + (R() - 0.5) * a.range * 2, z = a.home[1] + (R() - 0.5) * a.range * 2;
      if (canGo(a, x, z)) return new THREE.Vector2(x, z);
    }
    return new THREE.Vector2(a.pos.x, a.pos.z);
  };
  async function loadKind(kind) {
    const gl = await loader.loadAsync(`${BASE}${kind}.glb`);
    const spec = SPEC[kind];
    const size = new THREE.Box3().setFromObject(gl.scene).getSize(new THREE.Vector3());
    gl.scene.traverse((m) => { if (m.isMesh) furnish(m, kind); });
    const unit = spec.h / size.y;
    spec.home.forEach(([hx, hz], i) => {
      const scales = spec.cub ? spec.cub : [1];
      const reps = kind === 'bear' ? (i === 0 ? scales : [1]) : [1];
      for (const sc of reps) {
        const obj = SkeletonUtils.clone(gl.scene);
        obj.scale.setScalar(unit * sc);
        obj.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
        const mixer = new THREE.AnimationMixer(obj);
        const clip = (n) => gl.animations.find((c) => c.name.toLowerCase() === n);
        const actions = {};
        for (const n of ['idle', 'walk', 'run', 'fly']) { const c = clip(n); if (c) { actions[n] = mixer.clipAction(c); actions[n].play(); actions[n].setEffectiveWeight(0); } }
        actions.idle?.setEffectiveWeight(1);
        mixer.update(R() * 3);
        group.add(obj);
        const a = {
          kind, obj, mixer, actions, spec, scale: sc,
          home: [hx + (sc < 1 ? 1.2 : 0), hz + (sc < 1 ? 0.8 : 0)], range: spec.range ?? (kind === 'duck' ? 4 : kind === 'rabbit' ? 4 : 7),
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
    // a trout: a spindle body, a forked tail fin, a dorsal fin
    const body = new THREE.SphereGeometry(0.5, 18, 12); body.scale(1, 0.3, 0.17);
    const bp = body.attributes.position;
    for (let i = 0; i < bp.count; i++) { const x = bp.getX(i); bp.setY(i, bp.getY(i) * (1 - Math.max(0, -x - 0.1) * 0.9)); bp.setZ(i, bp.getZ(i) * (1 - Math.max(0, -x - 0.1) * 0.9)); }
    body.computeVertexNormals();
    const fin = (pts) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); g.computeVertexNormals(); return g; };
    const tail = fin([-0.42, 0, 0, -0.72, 0.2, 0, -0.62, 0, 0, -0.42, 0, 0, -0.62, 0, 0, -0.72, -0.2, 0]);
    const dorsal = fin([0.05, 0.13, 0, -0.12, 0.13, 0, -0.08, 0.24, 0]);
    return mergeGeometries([body.toNonIndexed(), tail, dorsal].map((g) => { if (g.attributes.uv) g.deleteAttribute('uv'); return g; }));
  })();
  const FISH = 16;
  const fishMat = new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.25, side: THREE.DoubleSide });
  fishMat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = U.time;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; varying vec3 vFO;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vFO = position;
        float ph = float(gl_InstanceID) * 1.7;
        transformed.z += sin(transformed.x * 4.0 - uTime * 9.0 + ph) * 0.06 * (0.6 - transformed.x);`);
    // olive back, a rosy lateral band, silver-white belly, dark spots above the band
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vFO; ${NOISE_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float yy = vFO.y / 0.15;
        vec3 c = mix(vec3(0.78, 0.8, 0.76), vec3(0.62, 0.58, 0.42), smoothstep(-0.6, 0.1, yy));
        c = mix(c, vec3(0.7, 0.42, 0.38), smoothstep(0.25, 0.0, abs(yy - 0.05)) * 0.6);
        c = mix(c, vec3(0.2, 0.24, 0.14), smoothstep(0.1, 0.7, yy));
        c *= 1.0 - step(0.82, wgNoise(vFO * 40.0)) * smoothstep(0.0, 0.3, yy) * 0.7;
        diffuseColor.rgb = c * 0.85;`);
  };
  const fishMesh = new THREE.InstancedMesh(fishGeo, fishMat, FISH); fishMesh.name = 'trout';
  fishMesh.frustumCulled = false;
  group.add(fishMesh);
  const fish = Array.from({ length: FISH }, () => {
    let x = LAKE.x, z = LAKE.z;
    for (let i = 0; i < 80; i++) { const tx = LAKE.x + (R() - 0.5) * LAKE.rx * 1.6, tz = LAKE.z + (R() - 0.5) * LAKE.rz * 1.4; if (inLake(tx, tz)) { x = tx; z = tz; break; } }
    return { pos: new THREE.Vector3(x, LAKE.y - 0.6, z), heading: R() * 6.28, speed: 0.6 + R() * 0.5, turn: 0, dart: 0, jump: -1, size: 0.55 + R() * 0.35 };
  });

  // ---------- birds: a small flock with flapping wings ----------
  // swallows: a sleek dark-blue body with a pale belly and a red throat, a
  // forked tail, long swept wings (aWing runs 0 at the root → 1 at the tip, so
  // the flap curves the wing, not hinges it)
  const birdGeo = (() => {
    const parts = [];
    const tint = (g, top, bottom, wing = 0, throat = null) => {
      const p = g.attributes.position, col = new Float32Array(p.count * 3), w = new Float32Array(p.count);
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i), z = p.getZ(i);
        let c = y > -0.004 ? top : bottom;
        if (throat && z > 0.085 && y < 0.01) c = throat;
        col.set(c, i * 3);
        w[i] = wing ? Math.min(1, Math.abs(p.getX(i)) / 0.3) : 0;
      }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.setAttribute('aWing', new THREE.BufferAttribute(w, 1));
      if (g.attributes.uv) g.deleteAttribute('uv');
      parts.push(g.index ? g.toNonIndexed() : g);
    };
    const back = [0.05, 0.07, 0.16], belly = [0.86, 0.8, 0.7], red = [0.6, 0.16, 0.1];
    const body = new THREE.SphereGeometry(0.05, 12, 8); body.scale(0.8, 0.75, 2.1); tint(body, back, belly);
    const head = new THREE.SphereGeometry(0.036, 10, 8); head.translate(0, 0.012, 0.1); tint(head, back, belly, 0, red);
    const beak = new THREE.ConeGeometry(0.008, 0.03, 5); beak.rotateX(Math.PI / 2); beak.translate(0, 0.008, 0.145); tint(beak, [0.05, 0.05, 0.05], [0.05, 0.05, 0.05]);
    // the forked tail: two long streamers
    for (const sg of [-1, 1]) {
      const t = new THREE.BufferGeometry();
      t.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.08, sg * 0.03, 0, -0.1, sg * 0.055, 0, -0.27], 3));
      t.computeVertexNormals(); tint(t, back, back);
    }
    // the wings: swept back, narrow at the tips, four stations root → tip
    for (const sg of [-1, 1]) {
      const st = [[0.02, 0.035, -0.05], [0.12, 0.03, -0.07], [0.22, -0.01, -0.075], [0.32, -0.07, -0.085]];
      const pos = [];
      for (let k = 0; k < st.length - 1; k++) {
        const [x0, l0, t0] = st[k], [x1, l1, t1] = st[k + 1];
        pos.push(sg * x0, 0, l0, sg * x1, 0, l1, sg * x0, 0, t0, sg * x1, 0, l1, sg * x1, 0, t1, sg * x0, 0, t0);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.computeVertexNormals(); tint(g, back, [0.12, 0.12, 0.16], 1);
    }
    for (const g of parts) for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color', 'aWing'].includes(k)) g.deleteAttribute(k);
    return mergeGeometries(parts);
  })();
  const BIRDS = 14;
  const birdMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide });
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
  birdMesh.frustumCulled = false; birdMesh.name = 'swallow';
  birdMesh.castShadow = true;
  group.add(birdMesh);
  const perches = [];
  for (let i = 0; i < 6; i++) perches.push(new THREE.Vector3(-3.4 + i * 1.3, 0.78, 3.2 / 2 + 2.9).applyAxisAngle(new THREE.Vector3(0, 1, 0), CABIN.rot).add(new THREE.Vector3(CABIN.x, heightAt(CABIN.x, CABIN.z) + 0.05, CABIN.z)));
  const flock = { center: new THREE.Vector3(-4, 15, -20), mode: 'fly', timer: 20 };
  const birds = Array.from({ length: BIRDS }, (_, i) => ({ pos: new THREE.Vector3(-4 + R() * 3, 14 + R() * 2, 2 + R() * 3), vel: new THREE.Vector3(), phase: i * 0.9, perch: perches[i % perches.length] }));

  // ---------- butterflies ----------
  const BF = 26;
  const bfGeo = new THREE.BufferGeometry();
  {
    // real wing outlines: a broad forewing swept forward, a rounder hindwing, as fans from the body
    const fore = [[0.0, 0.012], [0.035, 0.05], [0.085, 0.07], [0.12, 0.062], [0.128, 0.035], [0.1, 0.005], [0.05, -0.005]];
    const hind = [[0.0, -0.005], [0.05, -0.01], [0.09, -0.03], [0.1, -0.06], [0.075, -0.085], [0.035, -0.08], [0.008, -0.05]];
    const pos = [];
    for (const sg of [-1, 1]) for (const wing of [fore, hind]) for (let k = 0; k < wing.length - 1; k++) {
      pos.push(0, 0, wing === fore ? 0.01 : -0.01, sg * wing[k][0], 0, wing[k][1], sg * wing[k + 1][0], 0, wing[k + 1][1]);
    }
    // the body
    pos.push(-0.006, 0.004, 0.035, 0.006, 0.004, 0.035, 0, 0.002, -0.06);
    bfGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  }
  bfGeo.computeVertexNormals();
  const bfMat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.6 });
  bfMat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = U.time;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; attribute float aWing;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float f = abs(sin(uTime * 18.0 + float(gl_InstanceID) * 1.3));
        float a = f * 1.2;
        vBP = position;
        transformed = vec3(transformed.x * cos(a), abs(transformed.x) * sin(a), transformed.z);`);
    // patterned wings: a dark margin with pale spots, veins, an eyespot on the darker kinds
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBP;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBP;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          vec2 q = vec2(abs(vBP.x), vBP.z);
          float r = length(q) / 0.13;
          float ang = atan(q.y, q.x);
          vec3 c = diffuseColor.rgb;
          float lum = dot(c, vec3(0.3, 0.6, 0.1));
          float margin = smoothstep(0.72, 0.86, r);
          c = mix(c, vec3(0.08, 0.07, 0.06), margin * (lum > 0.5 ? 0.55 : 0.85));
          c = mix(c, vec3(0.95), margin * step(0.75, fract(ang * 5.0)) * step(0.88, r) * 0.8);
          c *= 1.0 - smoothstep(0.03, 0.0, abs(fract(ang * 2.6) - 0.5) - 0.47) * 0.35;   // veins
          float eye = length(q - vec2(0.085, 0.04));
          c = mix(c, vec3(0.1, 0.15, 0.6), smoothstep(0.016, 0.012, eye) * step(lum, 0.35));
          c = mix(c, vec3(0.95, 0.85, 0.3), smoothstep(0.009, 0.006, eye) * step(lum, 0.35));
          c *= mix(1.0, 0.4, smoothstep(0.012, 0.0, abs(vBP.x)));   // the dark body
          diffuseColor.rgb = c;
        }`);
  };
  const bfMesh = new THREE.InstancedMesh(bfGeo, bfMat, BF);
  bfMesh.frustumCulled = false; bfMesh.name = 'butterfly';
  // orange tips, cabbage whites, blues, brimstones, peacocks, red admirals
  const BF_COLS = [0xf2a33a, 0xf4f0e4, 0x5a8ee8, 0xe8d040, 0xb8323a, 0x30262a];
  for (let i = 0; i < BF; i++) bfMesh.setColorAt(i, new THREE.Color(BF_COLS[i % BF_COLS.length]));
  group.add(bfMesh);
  const flowerSpots = deps.veg?.flowerSpots || [];
  const butterflies = Array.from({ length: BF }, () => ({ pos: new THREE.Vector3(-10 + R() * 20, 3, -17 + R() * 10), target: new THREE.Vector3(), timer: 0 }));

  // ---------- fireflies ----------
  const FF = 180;
  const ffPos = new Float32Array(FF * 3), ffSeed = new Float32Array(FF);
  for (let i = 0; i < FF; i++) {
    let x = 0, z = 0;
    for (let k = 0; k < 30; k++) { x = MAP.X0 + 3 + R() * (MAP.W - 6); z = MAP.Z0 + 18 + R() * (MAP.D - 20); if (onLand(x, z, 2) || waterAt(x, z) === LAKE.y) break; }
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
  const crowns = ['broad', 'blossom', 'maple', 'birch', 'willow'].flatMap((k) => deps.veg?.trees?.[k] || []);
  // fallen leaves in the woods' autumn colours
  const FALL_COLS = [[0.93, 0.7, 0.12], [0.92, 0.43, 0.07], [0.8, 0.13, 0.05], [0.52, 0.06, 0.09], [0.45, 0.28, 0.1]].map((c) => new THREE.Color(...c));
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
      if (i < 2) { const c = new THREE.CapsuleGeometry(0.017, 0.12, 3, 8); const sp = new THREE.CylinderGeometry(0.002, 0.004, 0.09, 3); sp.translate(0, 0.12, 0); c.deleteAttribute('uv'); sp.deleteAttribute('uv'); const cc = mergeGeometries([c.toNonIndexed(), sp.toNonIndexed()]); c.copy(cc); c.translate((R() - 0.5) * 0.1, h * 0.92, (R() - 0.5) * 0.1); c.deleteAttribute('uv'); const n = c.attributes.position.count; c.setAttribute('aHead', new THREE.BufferAttribute(new Float32Array(n).fill(1), 1)); parts.push(c.toNonIndexed()); }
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
  for (let i = 0; i < 40000 && reedSpots.length < 1300; i++) {
    const x = MAP.X0 + R() * MAP.W, z = MAP.Z0 + R() * MAP.D;
    const h = heightAt(x, z), w = waterAt(x, z);
    const nearLake = Math.abs(h - LAKE.y) < 0.25 && Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz) < 1.25;
    const nearPond = Math.abs(h - POND.y) < 0.3 && Math.hypot(x - POND.x, z - POND.z) < POND.r * 1.5;
    // the marsh is thick with them; the outflow has them along its slow bends
    const nearMarsh = Math.abs(h - MARSH.y) < 0.32 && Math.hypot((x - MARSH.x) / MARSH.r, (z - MARSH.z) / (MARSH.r * 0.8)) < 1.6;
    const of = (nearLake || nearPond || nearMarsh) ? null : polyDist(OUTFLOW, x, z, 2.2);
    const nearOut = of && of.d > 1.0 && of.d < 2.0 && Math.abs(h - of.y) < 0.3 && R() < 0.4;
    if ((nearLake || nearPond || nearMarsh || nearOut) && (w === null || (w - h) < 0.35)) reedSpots.push([x, h, z]);
  }
  const reeds = new THREE.InstancedMesh(reedGeo, reedMat, reedSpots.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3();
  reedSpots.forEach(([x, h, z], i) => { const sc = 0.7 + R() * 0.6; reeds.setMatrixAt(i, m4.compose(v3.set(x, h - 0.05, z), q.setFromEuler(new THREE.Euler(0, R() * 6, 0)), s3.set(sc, sc, sc))); });
  reeds.castShadow = true; reeds.name = 'cattails';
  group.add(reeds);

  // ---------- behaviour ----------
  const dummy = new THREE.Object3D();
  const lerpAngle = (a, b, t) => { let d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; return a + d * t; };
  const scare = (x, z, r) => {
    critters.scare(x, z, r);
    for (const a of animals) if (Math.hypot(a.pos.x - x, a.pos.z - z) < r) { a.flee = 3 + R() * 1.5; a.fleeFrom.set(x, z); }
    for (const f of fish) if (Math.hypot(f.pos.x - x, f.pos.z - z) < r * 0.6) { f.dart = 1.2; f.heading = Math.atan2(f.pos.z - z, f.pos.x - x); }
    for (const b of birds) if (Math.hypot(b.pos.x - x, b.pos.z - z) < r * 1.4) { flock.mode = 'fly'; flock.timer = 15; b.vel.y += 4; }
    for (const bf of butterflies) if (bf.pos.distanceTo(v3.set(x, bf.pos.y, z)) < r) bf.timer = 0;
  };

  // the bears' den: lying-up spots at the back of the cave, one per bear
  const denSpot = (a) => {
    const k = animals.filter((b) => b.kind === 'bear').indexOf(a);
    const off = [-0.8, 0.7, 0.1][k % 3], back = CAVE.L - 1.1 - (k % 2) * 0.7;
    const fx = Math.sin(CAVE.dir), fz = Math.cos(CAVE.dir);
    return [CAVE.x - back * fx + off * fz, CAVE.z - back * fz - off * fx];
  };
  // winter: from the first hard frosts until the thaw
  const hibernating = (cs) => cs.season > 2.7 && cs.season < 3.9;

  let t = 0;
  return {
    group, animals, fish, ready, scare, dropLeaf, critters,
    credits: 'Deer, bears, wolves, goats, fox, hares, rabbits, frogs, ducks and owl: polyfork (polyfork.dev), CC BY 4.0',
    update(dt, cs, st) {
      t += dt;
      critters.update(dt, cs, st);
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
        // frogs: out from spring into summer, asleep in the mud the rest of the year
        if (sp.months) {
          const out = (cs.season > sp.months[0] || cs.season < sp.months[1]) && cs.seaTemp > 6;   // [from, to] round the turn of the year
          a.obj.visible = out;
          if (!out) continue;
        }
        // a wolf on the move sends the deer, hares and rabbits running
        if (a.kind === 'wolf' && a.speed > 0.5) {
          for (const b of animals) if ((b.kind === 'deer' || b.kind === 'hare' || b.kind === 'rabbit') && b.flee <= 0 && Math.hypot(b.pos.x - a.pos.x, b.pos.z - a.pos.z) < 6) { b.flee = 3 + R() * 2; b.fleeFrom.set(a.pos.x, a.pos.z); }
        }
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
              if (a.kind === 'bear') best = denSpot(a);
              a.target = best ? new THREE.Vector2(...best) : pickTarget(a);
              a.timer = 10;
            } else if (a.kind === 'bear' && (night > 0.6 || hibernating(cs))) {
              // the bears sleep in the cave, and lie up there the winter through
              a.target = new THREE.Vector2(...denSpot(a)); a.timer = 20;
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
        if (a.water ? inLake(nx, nz) || st.ice > 0.5 && waterAt(nx, nz) === LAKE.y : canGo(a, nx, nz)) { a.pos.x = nx; a.pos.z = nz; }
        else if (a.speed > 0 && !canGo(a, a.pos.x, a.pos.z)) { a.pos.x = nx; a.pos.z = nz; }   // stranded where it shouldn't be: walk on out
        else if (a.speed > 0) {
          // the way is blocked: stop, stand a moment, then pick somewhere else to go
          // (turning it on the spot every frame made it spin)
          a.target = null; a.speed = 0; mode = 'idle'; a.timer = 0.6 + R() * 1.4;
          if (a.flee > 0) a.heading = lerpAngle(a.heading, a.heading + Math.PI * 0.5 * (R() < 0.5 ? -1 : 1), 0.5);
        }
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
          const jx = f.pos.x + Math.cos(f.heading) * dt * 2.2, jz = f.pos.z + Math.sin(f.heading) * dt * 2.2;
          if (inLake(jx, jz)) { f.pos.x = jx; f.pos.z = jz; }   // a leap never carries it onto the bank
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
          // stranded somehow (the shore moved, the ice came): back to open water
          if (!inLake(f.pos.x, f.pos.z)) { f.pos.x = LAKE.x; f.pos.z = LAKE.z - LAKE.rz * 0.3; }
          const depth = LAKE.y - heightAt(f.pos.x, f.pos.z);
          f.pos.y = LAKE.y - Math.max(0.15, Math.min(depth - 0.15, 0.5 + 0.4 * Math.sin(t * 0.3 + i)));
          // leap only where open water lies ahead for the whole arc
          if (!iced && f.dart <= 0 && R() < dt * 0.012 && inLake(f.pos.x + Math.cos(f.heading) * 2, f.pos.z + Math.sin(f.heading) * 2)) { f.jump = 0; deps.water.ripple(f.pos.x, f.pos.z, 0.8); }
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
      flock.center.set(Math.sin(t * 0.07) * 30, 15 + Math.sin(t * 0.13) * 2, Math.cos(t * 0.05) * 18);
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
        dummy.scale.setScalar(1.25);
        dummy.updateMatrix();
        birdMesh.setMatrixAt(i, dummy.matrix);
      });
      birdMesh.geometry.attributes.aFlap.needsUpdate = true;
      birdMesh.instanceMatrix.needsUpdate = true;
      birdMesh.visible = night < 0.7 || flock.mode === 'perch';
      // ---- butterflies: the spring flowers' visitors — warm, bright, dry days ----
      const bfOn = sun > 0.5 && cs.seaTemp > 8 && !raining && (cs.season < 1.3 || cs.season > 3.92);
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
        dropLeaf(c[0] + (R() - 0.5) * c[2] * 0.6, heightAt(c[0], c[1]) + c[2] * (0.5 + R() * 0.35), c[1] + (R() - 0.5) * c[2] * 0.6, isBlossom && petalFall ? new THREE.Color(0.98, 0.74, 0.84) : U.autumn.value > 0.3 ? FALL_COLS[Math.floor(R() * FALL_COLS.length)] : U.leafCol.value);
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
