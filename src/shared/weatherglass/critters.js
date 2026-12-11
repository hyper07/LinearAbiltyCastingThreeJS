// Small seasonal life drawn in code: bumblebees working the flowers from spring
// into summer; common lizards basking on the warm rocks and darting off; dragonflies that hawk over the water from
// late summer through autumn — hover, dart, hover — on glassy beating wings;
// and snakes that come out in spring and summer to bask on warm ground and
// slither through the meadow (the body wave is pinned to the ground, so it
// travels back along the snake exactly as fast as the snake goes forward,
// which is how a snake really moves). Both hide at night, in the rain and in
// the cold, and scatter from a tap.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { NOISE_GLSL, rng } from './noise.js';
import { MAP, MARSH, CAVE, heightAt, waterAt, rockiness } from './world.js';

export function createCritters(scene, shared, deps = {}) {
  const U = shared.uniforms;
  const R = rng(77);
  const group = new THREE.Group();
  scene.add(group);
  const dummy = new THREE.Object3D();

  // ---------- dragonflies ----------
  const DF = 18;
  const dfGeo = (() => {
    const parts = [];
    const body = new THREE.CylinderGeometry(0.006, 0.0035, 0.12, 5); body.rotateX(Math.PI / 2); body.translate(0, 0, -0.025);
    const thorax = new THREE.SphereGeometry(0.011, 6, 5); thorax.scale(1, 0.9, 1.3); thorax.translate(0, 0, 0.035);
    const head = new THREE.SphereGeometry(0.01, 6, 5); head.scale(1.3, 1, 1); head.translate(0, 0.002, 0.052);
    for (const g of [body, thorax, head]) { g.setAttribute('aWing', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count), 1)); parts.push(g.toNonIndexed()); }
    // four wings, long and narrow, held out flat
    for (const [z, len] of [[0.04, 0.075], [0.022, 0.07]]) for (const s of [-1, 1]) {
      const w = new THREE.PlaneGeometry(len, 0.016, 4, 1);
      w.rotateX(-Math.PI / 2); w.translate(s * (len / 2 + 0.006), 0.006, z);
      const side = new Float32Array(w.attributes.position.count).fill(s * (z > 0.03 ? 1 : 1.1));
      w.setAttribute('aWing', new THREE.BufferAttribute(side, 1));
      parts.push(w.toNonIndexed());
    }
    parts.forEach((g) => { g.deleteAttribute('uv'); });
    return mergeGeometries(parts);
  })();
  const dfMat = new THREE.MeshStandardMaterial({ roughness: 0.25, metalness: 0.4, transparent: true, side: THREE.DoubleSide, depthWrite: false });
  dfMat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = U.time;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; attribute float aWing; varying float vWing;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vWing = aWing;
        if (abs(aWing) > 0.5) {
          // the wings beat fast and shallow, fore and hind out of step
          float ph = uTime * 70.0 + float(gl_InstanceID) * 2.1 + (abs(aWing) > 1.05 ? 1.6 : 0.0);
          float a = sin(ph) * 0.45;
          float r = abs(transformed.x);
          transformed.y += r * sin(a);
          transformed.x *= cos(a);
        }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vWing;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (abs(vWing) > 0.5) { diffuseColor.rgb = vec3(0.82, 0.88, 0.92); diffuseColor.a = 0.28; }`);
  };
  const dfMesh = new THREE.InstancedMesh(dfGeo, dfMat, DF);
  dfMesh.frustumCulled = false; dfMesh.name = 'dragonfly';
  const DF_COLS = [0x2a6fd8, 0xc0352a, 0x2f9a5a, 0x3a86c8, 0xd06a20];
  for (let i = 0; i < DF; i++) dfMesh.setColorAt(i, new THREE.Color(DF_COLS[i % DF_COLS.length]));
  dfMesh.renderOrder = 4;
  group.add(dfMesh);
  // patrol spots: open water close to a shore
  const waterSpots = [];
  for (let k = 0; k < 20000 && waterSpots.length < 160; k++) {
    const x = MAP.X0 + R() * MAP.W, z = MAP.Z0 + R() * MAP.D;
    const w = waterAt(x, z);
    if (w === null) continue;
    let shore = false;
    for (let a = 0; a < 6.28; a += 1.05) if (waterAt(x + Math.cos(a) * 2.5, z + Math.sin(a) * 2.5) === null) shore = true;
    if (shore) waterSpots.push([x, w, z]);
  }
  const flies = Array.from({ length: DF }, (_, i) => {
    const s = waterSpots[(i * 7) % Math.max(1, waterSpots.length)] || [0, 2, 0];
    return { pos: new THREE.Vector3(s[0], s[1] + 0.6, s[2]), home: s, to: new THREE.Vector3(s[0], s[1] + 0.6, s[2]), wait: R() * 2, heading: R() * 6.28, darting: false };
  });

  // ---------- snakes ----------
  const SN = 4, SEG = 56, LEN = 1.15;
  const snakeGeo = (() => {
    // a tube along +x (head at +x), tapering to a fine tail, with a wedge of a head
    const pts = [];
    for (let i = 0; i <= SEG; i++) pts.push(new THREE.Vector3(-LEN / 2 + LEN * i / SEG, 0, 0));
    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), SEG, 1, 8, false);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), t = (x + LEN / 2) / LEN;
      const r = 0.028 * Math.min(1, t * 3.2) ** 0.7 * (t > 0.93 ? 1 - (t - 0.93) * 6 : 1) * (t > 0.86 && t < 0.95 ? 1.18 : 1);
      p.setXYZ(i, x, p.getY(i) * r * 0.8 + 0.022, p.getZ(i) * r);
    }
    g.computeVertexNormals();
    return g;
  })();
  const snakeMat = new THREE.MeshStandardMaterial({ roughness: 0.45 });
  const travel = new Float32Array(SN), kind = new Float32Array(SN);
  snakeMat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
        attribute float aTravel, aKind; varying vec3 vSL; varying float vKind;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vSL = position; vKind = aKind;
        // serpentine: a wave fixed to the ground, so it runs back down the body
        float s = position.x - ${(LEN / 2).toFixed(3)};
        float env = smoothstep(0.0, 0.35, -s) * 0.9 + 0.1;
        transformed.z += sin((position.x + aTravel) * 9.0) * 0.07 * env;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vSL; varying float vKind; ${NOISE_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float t = (vSL.x + ${(LEN / 2).toFixed(3)}) / ${LEN.toFixed(3)};
        float belly = smoothstep(0.012, 0.0, vSL.y - 0.012);
        vec3 c;
        if (vKind < 0.5) {
          // a grass snake: olive, black bars on the flanks, a yellow collar behind the head
          c = vec3(0.24, 0.27, 0.13) * (0.85 + wgNoise(vSL * 140.0) * 0.3);
          c *= 1.0 - smoothstep(0.6, 0.8, sin(vSL.x * 160.0)) * smoothstep(0.005, 0.02, abs(vSL.z)) * 0.6;
          c = mix(c, vec3(0.92, 0.82, 0.3), smoothstep(0.86, 0.875, t) * smoothstep(0.91, 0.895, t));
          c = mix(c, vec3(0.06), smoothstep(0.905, 0.915, t) * smoothstep(0.94, 0.93, t) * 0.8);
        } else {
          // an adder: grey-brown with a dark zigzag down the back
          c = vec3(0.42, 0.37, 0.3) * (0.85 + wgNoise(vSL * 140.0) * 0.3);
          float zig = abs(vSL.z - (abs(fract(vSL.x * 22.0) - 0.5) - 0.25) * 0.025);
          c = mix(c, vec3(0.08, 0.06, 0.05), smoothstep(0.009, 0.005, zig) * step(0.012, vSL.y));
        }
        c = mix(c, vec3(0.75, 0.72, 0.6) * (vKind < 0.5 ? 0.8 : 0.5), belly * 0.8);
        // the eye
        c = mix(c, vec3(0.02), smoothstep(0.006, 0.003, length(vec2(t - 0.975, abs(vSL.z) - 0.011) * vec2(${LEN.toFixed(3)}, 1.0))) * step(0.02, vSL.y));
        diffuseColor.rgb = c;`);
  };
  snakeGeo.setAttribute('aTravel', new THREE.InstancedBufferAttribute(travel, 1));
  snakeGeo.setAttribute('aKind', new THREE.InstancedBufferAttribute(kind, 1));
  const snakeMesh = new THREE.InstancedMesh(snakeGeo, snakeMat, SN);
  snakeMesh.castShadow = true; snakeMesh.name = 'snake';
  snakeMesh.receiveShadow = true;
  snakeMesh.frustumCulled = false;
  group.add(snakeMesh);
  const dryLand = (x, z) => x > MAP.X0 + 2 && x < MAP.X1 - 2 && z > MAP.Z0 + 2 && z < MAP.Z1 - 2 && waterAt(x, z) === null && rockiness(x, z) < 0.6;
  // where they live: round the rocky tor, the marsh's dry margin, the western foothills, a sunny bank by the outflow
  const snakeHomes = [[9.5, 30.5], [MARSH.x + 5.5, MARSH.z - 2], [-40, 14], [27, 30]];
  const snakes = snakeHomes.map(([hx, hz], i) => {
    kind[i] = i % 2;
    return { pos: new THREE.Vector3(hx, heightAt(hx, hz), hz), home: [hx, hz], heading: R() * 6.28, speed: 0, bask: 2 + R() * 4, target: null, flee: 0, travel: R() * 10 };
  });

  // ---------- bumblebees ----------
  const BEE = 30;
  const beeGeo = (() => {
    const body = new THREE.SphereGeometry(0.014, 8, 6); body.scale(1, 0.9, 1.5);
    const head = new THREE.SphereGeometry(0.008, 6, 5); head.translate(0, 0, 0.022);
    const parts = [body, head].map((g) => { g.deleteAttribute('uv'); g.setAttribute('aWing', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count), 1)); return g.toNonIndexed(); });
    for (const sg of [-1, 1]) {
      const w = new THREE.PlaneGeometry(0.026, 0.012); w.rotateX(-Math.PI / 2); w.translate(sg * 0.016, 0.012, 0.002);
      w.deleteAttribute('uv'); w.setAttribute('aWing', new THREE.BufferAttribute(new Float32Array(w.attributes.position.count).fill(sg), 1));
      parts.push(w.toNonIndexed());
    }
    return mergeGeometries(parts);
  })();
  const beeMat = new THREE.MeshStandardMaterial({ roughness: 0.7, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  beeMat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = U.time;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; attribute float aWing; varying float vW; varying vec3 vBO;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vW = aWing; vBO = position;
        if (abs(aWing) > 0.5) { float a = sin(uTime * 90.0 + float(gl_InstanceID)) * 0.6; transformed.y += abs(transformed.x) * sin(a); }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vW; varying vec3 vBO;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        // fuzzy black-and-gold bands, a white tail
        float band = step(0.5, fract(vBO.z * 48.0 + 0.3));
        vec3 c = mix(vec3(0.06, 0.05, 0.04), vec3(0.95, 0.72, 0.15), band * step(-0.012, vBO.z));
        c = mix(c, vec3(0.92, 0.9, 0.85), step(vBO.z, -0.014));
        diffuseColor.rgb = c;
        if (abs(vW) > 0.5) { diffuseColor.rgb = vec3(0.85, 0.88, 0.9); diffuseColor.a = 0.3; }`);
  };
  const beeMesh = new THREE.InstancedMesh(beeGeo, beeMat, BEE);
  beeMesh.frustumCulled = false; beeMesh.name = 'bee';
  beeMesh.renderOrder = 4;
  group.add(beeMesh);
  const flowerSpots = deps.veg?.flowerSpots || [];
  const bees = Array.from({ length: BEE }, () => {
    const f = flowerSpots[Math.floor(R() * flowerSpots.length)] || [0, 0];
    return { pos: new THREE.Vector3(f[0], heightAt(f[0], f[1]) + 0.4, f[1]), patch: f, to: new THREE.Vector3(f[0], heightAt(f[0], f[1]) + 0.4, f[1]), sip: R() * 2, heading: 0 };
  });

  // ---------- lizards ----------
  const LZ = 7, LLEN = 0.26;
  const lizGeo = (() => {
    const parts = [];
    const tag = (g, leg) => { if (g.attributes.uv) g.deleteAttribute('uv'); g.setAttribute('aLeg', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(leg), 1)); parts.push(g.index ? g.toNonIndexed() : g); };
    const body = new THREE.SphereGeometry(0.03, 12, 8); body.scale(0.85, 0.55, 2.1); body.translate(0, 0.022, 0.0); tag(body, 0);
    const head = new THREE.SphereGeometry(0.019, 10, 7); head.scale(0.95, 0.66, 1.6); head.translate(0, 0.024, 0.066); tag(head, 0);
    const tail = new THREE.ConeGeometry(0.017, 0.17, 8); tail.rotateX(-Math.PI / 2); tail.translate(0, 0.02, -0.135); tag(tail, 0);
    // four splayed legs; aLeg carries which diagonal pair it belongs to
    for (const [x, z, pair] of [[1, 1, 1], [-1, 1, -1], [1, -1, -1], [-1, -1, 1]]) {
      const l = new THREE.CylinderGeometry(0.005, 0.004, 0.045, 4); l.rotateZ(Math.PI / 2 - 0.5 * x); l.translate(x * 0.03, 0.012, z * 0.035); tag(l, pair * x);
    }
    return mergeGeometries(parts);
  })();
  const lizMat = new THREE.MeshStandardMaterial({ roughness: 0.5 });
  const lizRun = new Float32Array(LZ);
  lizGeo.setAttribute('aRun', new THREE.InstancedBufferAttribute(lizRun, 1));
  lizMat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aLeg, aRun; varying vec3 vLO;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vLO = position;
        // the walk: the body bends side to side, the diagonal legs swing together
        transformed.x += sin(position.z * 22.0 + aRun) * 0.012 * smoothstep(0.08, -0.1, position.z) * step(abs(aLeg), 0.5);
        if (abs(aLeg) > 0.5) transformed.z += sign(aLeg) * sin(aRun) * 0.018 * abs(position.x) / 0.05;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vLO; ${NOISE_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        // a common lizard: brown with a dark flank stripe, pale speckles, a yellowish belly
        vec3 c = vec3(0.38, 0.3, 0.17) * (0.8 + wgNoise(vLO * 260.0) * 0.4);
        c = mix(c, vec3(0.13, 0.1, 0.07), smoothstep(0.012, 0.02, abs(vLO.x)) * smoothstep(0.03, 0.02, abs(vLO.x)) * 0.8);
        c = mix(c, vec3(0.75, 0.68, 0.45), step(0.86, wgNoise(vLO * 300.0)) * 0.6);
        c = mix(c, vec3(0.7, 0.62, 0.3), smoothstep(0.016, 0.006, vLO.y) * 0.6);
        diffuseColor.rgb = c;`);
  };
  const lizMesh = new THREE.InstancedMesh(lizGeo, lizMat, LZ);
  lizMesh.name = 'lizard'; lizMesh.castShadow = true; lizMesh.receiveShadow = true; lizMesh.frustumCulled = false;
  group.add(lizMesh);
  // they live where there is sun-warmed stone: the tor, the cave's apron, the western crags
  const cf = [Math.sin(CAVE.dir), Math.cos(CAVE.dir)];
  const lizHomes = [[7, 30], [8.5, 28.8], [5.6, 31.2], [CAVE.x + cf[0] * 5, CAVE.z + cf[1] * 5], [CAVE.x + cf[0] * 4 + 2.5, CAVE.z + cf[1] * 4], [-40, 14], [-3.6, -28.4]];
  const lizards = lizHomes.map(([hx, hz]) => ({ pos: new THREE.Vector3(hx, heightAt(hx, hz), hz), home: [hx, hz], heading: R() * 6.28, rest: R() * 4, to: null, run: 0, flee: 0 }));

  let t = 0;
  return {
    group, snakes, flies, bees, lizards,
    scare(x, z, r) {
      for (const f of flies) if (f.pos.distanceTo(new THREE.Vector3(x, f.pos.y, z)) < r * 1.2) { f.wait = 0; }
      for (const s of snakes) if (Math.hypot(s.pos.x - x, s.pos.z - z) < r) { s.flee = 2.5; s.heading = Math.atan2(s.pos.x - x, s.pos.z - z); }
      for (const l of lizards) if (Math.hypot(l.pos.x - x, l.pos.z - z) < r) { l.flee = 1.2; l.heading = Math.atan2(l.pos.x - x, l.pos.z - z); l.rest = 0; l.to = null; }
      for (const b of bees) if (b.pos.distanceTo(new THREE.Vector3(x, b.pos.y, z)) < r) { b.sip = 0; b.pos.y += 0.3; }
    },
    update(dt, cs, st) {
      t += dt;
      const night = U.night.value, sun = U.sunAmount.value;
      const raining = cs.rain > 0.4 || cs.storm > 0.3;
      // ---- dragonflies: late summer into autumn, by day, warm enough to fly ----
      const dfOn = cs.season > 1.55 && cs.season < 2.9 && night < 0.45 && sun > 0.3 && !raining && cs.seaTemp > 7 && st.ice < 0.3;
      dfMesh.visible = dfOn;
      if (dfOn) {
        flies.forEach((f, i) => {
          f.wait -= dt;
          if (f.wait <= 0 && !f.darting) {
            // dart to a new hover point: mostly near its patch, now and then to another
            if (R() < 0.12 && waterSpots.length) f.home = waterSpots[Math.floor(R() * waterSpots.length)];
            const [hx, hy, hz] = f.home;
            f.to.set(hx + (R() - 0.5) * 4, hy + 0.35 + R() * 0.9, hz + (R() - 0.5) * 4);
            f.darting = true;
          }
          if (f.darting) {
            const d = f.to.clone().sub(f.pos), len = d.length();
            const want = Math.atan2(d.x, d.z);
            f.heading = want;
            const step = Math.min(len, dt * (len > 1.5 ? 7 : 4));
            f.pos.addScaledVector(d.normalize(), step);
            if (len < 0.05) { f.darting = false; f.wait = 0.6 + R() * 2.4; }
          } else {
            // the hover: still, with the slightest drift and a turn of the head
            f.pos.y += Math.sin(t * 5 + i) * dt * 0.05;
            f.pos.x += Math.sin(t * 1.7 + i * 2) * dt * 0.04;
          }
          dummy.position.copy(f.pos);
          dummy.rotation.set(f.darting ? -0.12 : 0, f.heading, 0);
          dummy.scale.setScalar(2.2);
          dummy.updateMatrix();
          dfMesh.setMatrixAt(i, dummy.matrix);
        });
        dfMesh.instanceMatrix.needsUpdate = true;
      }
      // ---- bumblebees: spring into summer, bright and dry, flower to flower ----
      const beeOn = (cs.season < 1.75 || cs.season > 3.92) && sun > 0.4 && !raining && cs.seaTemp > 9 && flowerSpots.length;
      beeMesh.visible = !!beeOn;
      if (beeOn) {
        bees.forEach((b, i) => {
          b.sip -= dt;
          if (b.sip <= 0) {
            // the next flower: usually close by in the same patch, sometimes a new patch
            let f = b.patch;
            for (let k = 0; k < 8; k++) { const c = flowerSpots[Math.floor(R() * flowerSpots.length)]; if (Math.hypot(c[0] - b.patch[0], c[1] - b.patch[1]) < (R() < 0.1 ? 20 : 3)) { f = c; break; } }
            b.patch = f;
            b.to.set(f[0], heightAt(f[0], f[1]) + 0.42, f[1]);
            b.sip = 1.2 + R() * 2.5;
          }
          const d = b.to.clone().sub(b.pos), len = d.length();
          if (len > 0.02) { b.heading = Math.atan2(d.x, d.z); b.pos.addScaledVector(d.normalize(), Math.min(len, dt * 1.6)); }
          b.pos.y += Math.sin(t * 9 + i) * dt * 0.05;
          dummy.position.copy(b.pos); dummy.rotation.set(0, b.heading, 0); dummy.scale.setScalar(1.6); dummy.updateMatrix();
          beeMesh.setMatrixAt(i, dummy.matrix);
        });
        beeMesh.instanceMatrix.needsUpdate = true;
      }
      // ---- lizards: warm days from spring to early autumn; bask, dart, bask ----
      const lzOn = (cs.season > 3.95 || cs.season < 2.2) && night < 0.5 && !raining && cs.seaTemp > 10;
      lizMesh.visible = lzOn;
      if (lzOn) {
        lizards.forEach((l, i) => {
          let speed = 0;
          if (l.flee > 0) { l.flee -= dt; speed = 1.6; }
          else if (l.rest > 0) { l.rest -= dt; if (l.rest <= 0) { const a = R() * 6.28, d = 0.6 + R() * 1.6; l.to = [l.home[0] + Math.cos(a) * d * 1.5, l.home[1] + Math.sin(a) * d * 1.5]; } }
          else if (l.to) {
            const dx = l.to[0] - l.pos.x, dz = l.to[1] - l.pos.z, d = Math.hypot(dx, dz);
            l.heading = Math.atan2(dx, dz);
            speed = 0.9;
            if (d < 0.08) { l.to = null; l.rest = 2 + R() * 7; }
          } else l.rest = 1;
          const nx = l.pos.x + Math.sin(l.heading) * speed * dt, nz = l.pos.z + Math.cos(l.heading) * speed * dt;
          if (waterAt(nx, nz) === null && Math.hypot(nx - l.home[0], nz - l.home[1]) < 4.5) { l.pos.x = nx; l.pos.z = nz; } else { l.to = null; l.rest = 1; }
          l.run += speed * dt * 40;
          lizRun[i] = l.run;
          // on the ground, tilted with the slope it stands on
          const h = heightAt(l.pos.x, l.pos.z), e = 0.12;
          const sx = (heightAt(l.pos.x + e, l.pos.z) - heightAt(l.pos.x - e, l.pos.z)) / (2 * e), sz = (heightAt(l.pos.x, l.pos.z + e) - heightAt(l.pos.x, l.pos.z - e)) / (2 * e);
          dummy.position.set(l.pos.x, h + 0.003, l.pos.z);
          const fwd = Math.sin(l.heading) * sx + Math.cos(l.heading) * sz;
          dummy.rotation.set(-Math.atan(fwd), l.heading, 0, 'YXZ');
          dummy.scale.setScalar(1.5);
          dummy.updateMatrix();
          lizMesh.setMatrixAt(i, dummy.matrix);
        });
        lizMesh.instanceMatrix.needsUpdate = true;
        lizGeo.attributes.aRun.needsUpdate = true;
      }
      // ---- snakes: spring and summer days, out of the rain ----
      const snOn = (cs.season > 3.95 || cs.season < 1.9) && night < 0.5 && !raining && cs.seaTemp > 9;
      snakeMesh.visible = snOn;
      if (snOn) {
        snakes.forEach((s, i) => {
          if (s.flee > 0) { s.flee -= dt; s.speed = 1.3; }
          else if (s.bask > 0) { s.bask -= dt; s.speed = Math.max(0, s.speed - dt * 0.6); if (s.bask <= 0) s.target = null; }
          else {
            if (!s.target) {
              for (let k = 0; k < 12; k++) {
                const x = s.home[0] + (R() - 0.5) * 9, z = s.home[1] + (R() - 0.5) * 9;
                if (dryLand(x, z)) { s.target = [x, z]; break; }
              }
            }
            if (s.target) {
              const dx = s.target[0] - s.pos.x, dz = s.target[1] - s.pos.z, d = Math.hypot(dx, dz);
              let da = Math.atan2(dx, dz) - s.heading;
              da = Math.atan2(Math.sin(da), Math.cos(da));
              s.heading += Math.sign(da) * Math.min(Math.abs(da), dt * 0.9);
              s.speed = Math.min(0.32, s.speed + dt * 0.3);
              if (d < 0.4) { s.target = null; s.bask = 3 + R() * 7; }
            } else s.bask = 2;
          }
          const nx = s.pos.x + Math.sin(s.heading) * s.speed * dt, nz = s.pos.z + Math.cos(s.heading) * s.speed * dt;
          if (dryLand(nx, nz)) { s.pos.x = nx; s.pos.z = nz; s.travel += s.speed * dt; }
          else { s.heading += 1.2; s.target = null; }
          s.pos.y = heightAt(s.pos.x, s.pos.z) + 0.005;
          travel[i] = s.travel;
          // the body runs along +x: turn it to the heading
          dummy.position.copy(s.pos);
          dummy.rotation.set(0, s.heading - Math.PI / 2, 0);
          dummy.scale.setScalar(1);
          dummy.updateMatrix();
          snakeMesh.setMatrixAt(i, dummy.matrix);
        });
        snakeMesh.instanceMatrix.needsUpdate = true;
        snakeGeo.attributes.aTravel.needsUpdate = true;
      }
    },
  };
}
