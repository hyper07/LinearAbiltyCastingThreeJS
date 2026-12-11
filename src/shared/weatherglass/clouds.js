// The clouds and what falls out of them. Each cloud is a family of puffs
// (cauliflower billows displaced by noise, lit by the sun with a silver
// lining and a dark, wet underside) that carries water and charge. You can
// grab one and it follows the hand on a spring; let go and it keeps the
// throw; hold it still and it is squeezed into rain; shake it and the charge
// builds until it fires lightning. Clouds bounce off the glass, merge when
// pushed together, grow towers and an anvil when a storm takes them, refill
// in humid air and evaporate in dry sun. Rain and snow fall in streaks and
// flakes to the actual ground (a height texture), splash, wet or whiten it.

import * as THREE from 'three';
import { NOISE_GLSL, rng } from './noise.js';
import { MAP, heightAt, waterAt } from './world.js';
import { CASE } from './case.js';
import { createCloudVolumes, MAX_PUFFS_GPU } from './cloudvol.js';
import { createPrecip, SLOTS } from './precip.js';

export const CLOUD_Y = 30;
const K = 5.2;               // the original's units → ours
const MAX_CLOUDS = 16, MAX_PUFFS = 20;

function puffGeometry() {
  const g = new THREE.IcosahedronGeometry(1, 4);
  return g;
}

export function createClouds(scene, shared, climate, hooks) {
  const U = shared.uniforms;
  const R = rng(91);
  const group = new THREE.Group();
  scene.add(group);

  // ---- puffs: one instanced mesh for every puff of every cloud ----
  const maxInst = MAX_CLOUDS * MAX_PUFFS;
  const puffs = new THREE.InstancedMesh(puffGeometry(), null, maxInst);
  const aDark = new THREE.InstancedBufferAttribute(new Float32Array(maxInst * 2), 2); // x: darkness, y: inner glow
  puffs.geometry.setAttribute('aDark', aDark);
  puffs.material = new THREE.ShaderMaterial({
    transparent: false, alphaToCoverage: true,
    uniforms: { uTime: U.time, uSunDir: U.sunDir, uSunCol: U.sunCol, uSun: U.sunAmount, uSkyTop: U.skyTop, uSkyHor: U.skyHorizon, uNight: U.night, uFlash: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute vec2 aDark; uniform float uTime; varying vec3 vN; varying vec3 vW; varying vec2 vDark; varying float vBill;
      ${NOISE_GLSL}
      void main() {
        vec3 p = position;
        vec3 wp0 = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        float n = wgNoise(p * 2.2 + wp0 * 0.13 + uTime * 0.05) * 0.5 + wgNoise(p * 5.0 + wp0 * 0.2 - uTime * 0.08) * 0.25;
        float bill = n - 0.35;
        p *= 1.0 + bill * 0.42;
        p.y *= p.y < 0.0 ? 0.55 : 1.0;   // flatter bellies
        vBill = bill;
        vec4 w = modelMatrix * instanceMatrix * vec4(p, 1.0);
        vW = w.xyz; vN = normalize(mat3(modelMatrix * instanceMatrix) * normal); vDark = aDark;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir, uSunCol, uSkyTop, uSkyHor; uniform float uSun, uNight, uFlash;
      varying vec3 vN; varying vec3 vW; varying vec2 vDark; varying float vBill;
      void main() {
        vec3 N = normalize(vN), V = normalize(cameraPosition - vW), L = normalize(uSunDir);
        float wrap = clamp((dot(N, L) + 0.55) / 1.55, 0.0, 1.0);
        float under = smoothstep(0.2, -0.6, N.y);
        vec3 lit = uSunCol * (0.12 + 0.68 * wrap * wrap) * (0.2 + 0.8 * uSun);
        vec3 amb = mix(uSkyHor, uSkyTop, N.y * 0.5 + 0.5) * 0.28 + vec3(0.02, 0.025, 0.035);
        vec3 c = mix(vec3(0.95), vec3(0.5, 0.53, 0.58), under * 0.7) * (lit + amb);
        // silver lining where the light comes through the thin edges
        float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0);
        c += uSunCol * rim * pow(max(dot(-V, L), 0.0), 3.0) * 0.7 * uSun;
        c += vec3(1.0) * rim * 0.05 * uSun;
        // water makes it slate, storm makes it near black
        c *= mix(1.0, 0.22, vDark.x);
        c += vec3(0.8, 0.85, 1.0) * vDark.y * (0.5 + 0.5 * under) * 3.0;     // lightning inside
        c += vec3(0.08, 0.09, 0.13) * uNight * 0.6;
        c *= 1.0 + vBill * 0.35;
        float a = smoothstep(0.02, 0.45, dot(N, V) + vBill * 0.6);
        gl_FragColor = vec4(c, a);
      }`,
  });
  // the puffs are only the clouds' shadow now; what you see is the volume below
  puffs.material.colorWrite = false;
  puffs.material.depthWrite = false;
  puffs.count = 0;
  puffs.castShadow = true;
  puffs.frustumCulled = false;
  group.add(puffs);

  // ---- rain, snow and hail: see precip.js ----
  const precip = createPrecip(scene, shared, climate);

  // ---- lightning: branched bolts as glowing ribbons ----
  const boltMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uA: { value: 0 } },
    vertexShader: 'attribute float aW; varying float vW; void main() { vW = aW; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float uA; varying float vW; void main() { float core = smoothstep(0.35, 0.0, abs(vW)); float glow = smoothstep(1.0, 0.0, abs(vW)); gl_FragColor = vec4(vec3(0.8, 0.86, 1.0) * (core * 2.2 + glow * 0.35), (core + glow * 0.3) * uA); }',
  });
  const bolts = [0, 1, 2].map(() => {
    const m = new THREE.Mesh(new THREE.BufferGeometry(), boltMat.clone());
    m.frustumCulled = false; m.visible = false; m.renderOrder = 9;
    group.add(m);
    return { mesh: m, life: 0, strokes: 0, next: 0, start: new THREE.Vector3(), end: new THREE.Vector3() };
  });
  const flashLight = new THREE.PointLight(0xcfdcff, 0, 70, 1.4);
  group.add(flashLight);

  function boltGeometry(a, b, camera) {
    const pts = [];
    const build = (p0, p1, depth, width, branch) => {
      // recursive midpoint displacement
      const seg = [p0, p1];
      for (let it = 0; it < 6; it++) {
        const next = [seg[0]];
        for (let i = 1; i < seg.length; i++) {
          const m = seg[i - 1].clone().add(seg[i]).multiplyScalar(0.5);
          const len = seg[i - 1].distanceTo(seg[i]);
          m.x += (R() - 0.5) * len * 0.45; m.z += (R() - 0.5) * len * 0.45; m.y += (R() - 0.5) * len * 0.1;
          next.push(m, seg[i]);
        }
        seg.splice(0, seg.length, ...next);
      }
      pts.push({ seg, width });
      if (depth < 2) for (let k = 0; k < 3 - depth; k++) {
        const i = 4 + Math.floor(R() * (seg.length * 0.6));
        const from = seg[Math.min(seg.length - 1, i)];
        const to = from.clone().add(new THREE.Vector3((R() - 0.5) * 9, -(4 + R() * 8), (R() - 0.5) * 9));
        build(from, to, depth + 1, width * 0.5, true);
      }
    };
    build(a, b, 0, 0.32, false);
    const pos = [], w = [], idx = [];
    const camDir = new THREE.Vector3();
    for (const { seg, width } of pts) {
      const base = pos.length / 3;
      for (let i = 0; i < seg.length; i++) {
        const p = seg[i], q = seg[Math.min(seg.length - 1, i + 1)], o = seg[Math.max(0, i - 1)];
        const t = q.clone().sub(o).normalize();
        camDir.copy(camera.position).sub(p).normalize();
        const side = t.clone().cross(camDir).normalize().multiplyScalar(width * 1.2);
        pos.push(p.x + side.x, p.y + side.y, p.z + side.z, p.x - side.x, p.y - side.y, p.z - side.z);
        w.push(1, -1);
        if (i < seg.length - 1) { const a2 = base + i * 2; idx.push(a2, a2 + 1, a2 + 2, a2 + 1, a2 + 3, a2 + 2); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aW', new THREE.Float32BufferAttribute(w, 1));
    g.setIndex(idx);
    return g;
  }

  // ---- the visible clouds: one ray-marched volume per cloud ----
  const vols = createCloudVolumes(U);
  const volPool = [];
  for (let i = 0; i < MAX_CLOUDS + 2; i++) { const m = vols.make(); group.add(m); volPool.push(m); }
  const lid = (CASE.TOP - 0.6) / K;

  // ---- the clouds themselves ----
  const clouds = [];
  function addCloud(x, y, z, size, water = 0.3, puffN = 7) {
    if (clouds.length >= MAX_CLOUDS) {
      const oldest = clouds.find((c) => !c.grabbed);
      if (oldest) oldest.dissolving = true;
    }
    const c = {
      pos: new THREE.Vector3(x, y, z), vel: new THREE.Vector3(), target: null,
      size, water, charge: 0, squeeze: 0, storm: 0, glow: 0, age: 0,
      grabbed: false, dissolving: false, scale: size < 0.3 ? 0 : 1,
      puffs: [],
      vol: volPool.pop() || null,
    };
    if (c.vol) c.vol.material.uniforms.uSeed.value.set(R() * 9, R() * 9, R() * 9);
    for (let i = 0; i < puffN; i++) {
      const a = (i / puffN) * Math.PI * 2 + R() * 0.6, d = i ? 0.55 + R() * 0.35 : 0;
      c.puffs.push({ x: Math.cos(a) * d * 1.3, y: (R() - 0.2) * 0.35 + (i ? 0 : 0.25), z: Math.sin(a) * d * 0.8, r: i ? 0.45 + R() * 0.3 : 0.8 });
    }
    clouds.push(c);
    return c;
  }
  addCloud(-12, CLOUD_Y, -24, 1.1, 0.35);
  addCloud(6, CLOUD_Y + 1.5, -18, 0.9, 0.3);
  addCloud(17, CLOUD_Y - 0.8, -27, 0.8, 0.25);
  addCloud(-38, CLOUD_Y + 0.6, 8, 1.0, 0.3);
  addCloud(30, CLOUD_Y - 0.4, 16, 0.9, 0.25);
  addCloud(-6, CLOUD_Y + 1.0, 26, 0.8, 0.25);

  function dropCloud(c) {
    const i = clouds.indexOf(c);
    if (i >= 0) clouds.splice(i, 1);
    if (c.vol) { c.vol.visible = false; volPool.push(c.vol); c.vol = null; }
  }

  const radiusOf = (c) => c.size * K * 0.95 * c.scale;
  const dummy = new THREE.Object3D();

  function strike(c, camera) {
    // the tallest thing near the cloud: a peak, a tall tree, or the water
    const target = hooks.strikeTarget(c.pos.x, c.pos.z);
    const b = bolts.find((x) => x.life <= 0) || bolts[0];
    b.start.set(c.pos.x + (R() - 0.5) * radiusOf(c) * 0.5, c.pos.y - radiusOf(c) * 0.3, c.pos.z);
    b.end.copy(target);
    b.mesh.geometry.dispose();
    b.mesh.geometry = boltGeometry(b.start, b.end, camera);
    b.mesh.visible = true;
    b.life = 0.85; b.strokes = 3 + Math.floor(R() * 2); b.next = 0;
    c.glow = 1;
    shared.state.flash = 1;
    flashLight.position.copy(b.end).add(new THREE.Vector3(0, 3, 0));
    hooks.onStrike?.(b.end, c);
  }

  function merge(a, b) {
    const vol = a.size ** 3 + b.size ** 3;
    const keep = a.size >= b.size ? a : b, gone = keep === a ? b : a;
    const off = gone.pos.clone().sub(keep.pos).divideScalar(K * Math.cbrt(vol));
    for (const p of gone.puffs.slice(0, 6)) keep.puffs.push({ x: p.x * gone.size / keep.size * 0.7 + off.x, y: p.y, z: p.z * 0.7 + off.z, r: p.r * 0.85 });
    keep.puffs = keep.puffs.slice(0, 13);
    keep.size = Math.min(2.4, Math.cbrt(vol));
    keep.water = Math.min(1.6, keep.water + gone.water);
    keep.charge = Math.max(keep.charge, gone.charge);
    keep.vel.add(gone.vel).multiplyScalar(0.5);
    dropCloud(gone);
    hooks.onMerge?.(keep);
    return keep;
  }

  const tmpV = new THREE.Vector3();
  return {
    clouds, puffs, precip, addCloud, radiusOf, strike, merge,
    /** The cloud under a screen ray, if any. */
    pick(ray) {
      let best = null, bestT = Infinity;
      for (const c of clouds) {
        if (c.dissolving) continue;
        const r = radiusOf(c) * 1.05;
        const sphere = new THREE.Sphere(c.pos.clone().add(new THREE.Vector3(0, r * 0.15, 0)), r);
        const hit = ray.intersectSphere(sphere, tmpV);
        if (hit) { const t = hit.distanceTo(ray.origin); if (t < bestT) { bestT = t; best = c; } }
      }
      return best;
    },
    update(dt, camera) {
      const st = climate.state;
      let cover = 0, stormSum = 0, rainSum = 0, snowSum = 0;
      for (const c of [...clouds]) {
        c.age += dt;
        const r = radiusOf(c);
        // grow in from nothing, shrink out when dissolving
        c.scale = c.dissolving ? Math.max(0, c.scale - dt * 0.6) : Math.min(1, c.scale + dt * 0.8);
        if (c.dissolving && c.scale <= 0) { dropCloud(c); continue; }
        // motion: a spring to the hand while held, else drift with the wind
        if (c.grabbed && c.target) {
          const ax = (c.target.x - c.pos.x) * 48 - c.vel.x * 10.5, az = (c.target.z - c.pos.z) * 48 - c.vel.z * 10.5;
          c.vel.x += ax * dt; c.vel.z += az * dt;
        } else {
          const a = hooks.airAt ? hooks.airAt(c.pos.x, c.pos.z) : { x: 0, z: 0 };
          c.vel.x += (st.wind.x * st.windStr * 2.2 + a.x * 0.7 - c.vel.x) * dt * (0.25 + Math.min(1.2, Math.hypot(a.x, a.z) * 0.08));
          c.vel.z += (st.wind.y * st.windStr * 2.2 + a.z * 0.7 - c.vel.z) * dt * (0.25 + Math.min(1.2, Math.hypot(a.x, a.z) * 0.08));
        }
        c.vel.y += (CLOUD_Y + (c.size - 1) * 1.5 - c.pos.y) * dt * 0.8 - c.vel.y * dt;
        c.pos.addScaledVector(c.vel, dt);
        // the glass walls
        const mx = CASE.X - r * 0.9, mz = CASE.Z - r * 0.7;
        if (Math.abs(c.pos.x) > mx) { c.pos.x = Math.sign(c.pos.x) * mx; c.vel.x *= -0.5; hooks.onBump?.(c); }
        if (Math.abs(c.pos.z) > mz) { c.pos.z = Math.sign(c.pos.z) * mz; c.vel.z *= -0.5; hooks.onBump?.(c); }
        c.pos.y = Math.min(c.pos.y, CASE.TOP - r * 0.55);
        // water cycle: humid air feeds it, dry sun evaporates it
        if (!c.grabbed) {
          if (st.humidity > 0.58) c.water = Math.min(1.6, c.water + (st.humidity - 0.58) * 0.05 * dt);
          else c.water -= (0.58 - st.humidity) * 0.012 * dt * (0.5 + U.sunAmount.value);
          if (c.water < 0.03 && c.age > 4) c.dissolving = true;
        }
        c.squeeze = Math.max(0, c.squeeze - (c.grabbed ? 0 : dt * 0.25));
        // storms: heavy and big clouds turn stormy, build towers and fire on their own
        const stormy = c.water >= 1 && c.size >= 1.4 ? 1 : 0;
        c.storm += (stormy - c.storm) * Math.min(1, dt * 0.3);
        if (c.storm > 0.6) { c.charge += dt * 0.12 * c.storm; }
        if (c.charge >= 1) { c.charge = 0.15; strike(c, camera); }
        c.glow = Math.max(0, c.glow - dt * 2.5);
        // rain rate from the squeeze, the water and the storm; it drains the cloud
        const rate = Math.min(2, c.squeeze * 1.6 + Math.max(0, c.water - 0.85) * 0.8 + c.storm * c.water * 0.8);
        c.rate = rate * c.scale;
        c.water = Math.max(0, c.water - c.rate * 0.035 * dt);
        cover += Math.min(1, (r / 20) ** 2 * (0.6 + c.water * 0.4));
        stormSum = Math.max(stormSum, c.storm);
        if (c.rate > 0.03) {
          const base = c.pos.y - r * 0.3;
          const sf = climate.precipSnow();
          if (sf > 0.5) snowSum += c.rate; else rainSum += c.rate;
          climate.deposit(c.pos.x, c.pos.z, r * 0.75, c.rate * dt * 0.25);
          c.base = base;
          c.snowFrac = sf;
        }
      }
      // pairwise merges: pushed together or hit fast
      for (let i = 0; i < clouds.length; i++) for (let j = i + 1; j < clouds.length; j++) {
        const a = clouds[i], b = clouds[j];
        if (!a || !b || a.dissolving || b.dissolving) continue;
        const d = Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z);
        const rsum = radiusOf(a) + radiusOf(b);
        const rel = Math.hypot(a.vel.x - b.vel.x, a.vel.z - b.vel.z);
        if (d < rsum * 0.6 && (a.grabbed || b.grabbed || rel > 2.4 * K * 0.5)) merge(a, b);
        else if (d < rsum * 0.75 && !a.grabbed && !b.grabbed) {
          // nudge apart, softly
          const push = (rsum * 0.75 - d) * dt * 1.5;
          const nx = (a.pos.x - b.pos.x) / (d || 1), nz = (a.pos.z - b.pos.z) / (d || 1);
          a.pos.x += nx * push; a.pos.z += nz * push; b.pos.x -= nx * push; b.pos.z -= nz * push;
        }
      }
      st.cloudCover = Math.min(1, cover);
      st.storm = stormSum;
      st.rain = rainSum; st.snowfall = snowSum;
      U.cloudCover.value = st.cloudCover;

      // ---- write the puffs ----
      let n = 0;
      for (const c of clouds) {
        const r = c.size * K * c.scale;
        const all = [...c.puffs];
        // storm towers and the anvil under the lid
        if (c.storm > 0.05) {
          for (let k = 0; k < 4; k++) all.push({ x: (k - 1.5) * 0.35, y: 0.6 + k % 2 * 0.3 + c.storm * 0.8, z: (k % 2 - 0.5) * 0.3, r: 0.55 * c.storm });
          for (let k = 0; k < 3; k++) all.push({ x: (k - 1) * 0.9, y: 1.5 * c.storm + 0.6, z: 0, r: 0.6 * c.storm, flat: 1 });
        }
        const vol = c.vol;
        let vn = 0;
        const lo = new THREE.Vector3(Infinity, Infinity, Infinity), hi = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
        for (const p of all) {
          if (vol && vn < MAX_PUFFS_GPU) {
            const pr = p.r * r * (p.flat ? 0.85 : 1) / K;
            const v4 = vol.material.uniforms.uPuffs.value[vn++];
            v4.set((c.pos.x + p.x * r) / K, (c.pos.y + p.y * r) / K, (c.pos.z + p.z * r) / K, pr);
            lo.min(tmpV.set(v4.x - pr, v4.y - pr, v4.z - pr)); hi.max(tmpV.set(v4.x + pr, v4.y + pr, v4.z + pr));
            if (p.flat) {   // the anvil: a wide, thin spread
              for (const sx of [-1, 1]) {
                if (vn >= MAX_PUFFS_GPU) break;
                const w4 = vol.material.uniforms.uPuffs.value[vn++];
                w4.set(v4.x + sx * pr * 0.9, v4.y - pr * 0.1, v4.z + (sx * 0.3) * pr, pr * 0.8);
                lo.min(tmpV.set(w4.x - pr, w4.y - pr, w4.z - pr)); hi.max(tmpV.set(w4.x + pr, w4.y + pr, w4.z + pr));
              }
            }
          }
          if (n >= maxInst) break;
          const wob = Math.sin(c.age * 0.6 + p.x * 3) * 0.03;
          dummy.position.set(c.pos.x + p.x * r, c.pos.y + p.y * r, c.pos.z + p.z * r);
          const pr = p.r * r * (1 + wob + c.squeeze * 0.06 * Math.sin(c.age * 20));
          dummy.scale.set(pr * (p.flat ? 1.8 : 1), pr * (p.flat ? 0.35 : 0.85), pr * (p.flat ? 1.4 : 1));
          dummy.rotation.set(0, p.x * 3, 0);
          dummy.updateMatrix();
          puffs.setMatrixAt(n, dummy.matrix);
          aDark.setXY(n, Math.min(1, Math.max(0, c.water - 0.35) * 0.55 + c.storm * 0.55), c.glow);
          n++;
        }
        if (vol) {
          const u = vol.material.uniforms;
          const sizeU = Math.max(0.25, c.size * c.scale);
          const edge = 0.22 + 0.1 * sizeU;
          u.uCount.value = vn;
          const baseY = lo.y + (hi.y - lo.y) * 0.2;
          u.uShape.value.set(baseY, Math.min(lid, hi.y + 0.4), edge, 0.3 + 0.12 * sizeU);
          u.uLook.value.set(Math.min(1, Math.max(0, c.water - 0.35) * 0.9 + c.squeeze * 0.25), c.storm, 1, c.hover || 0);
          u.uLook2.value.set(Math.min(1, c.scale * 1.2), Math.min(1, (c.rate || 0) * 0.8), sizeU, hi.y);
          u.uCenter.value.set(c.pos.x / K, c.pos.y / K, c.pos.z / K);
          u.uGlow.value.set(c.pos.x / K, c.pos.y / K, c.pos.z / K, c.glow);
          lo.subScalar(edge * 1.5); hi.addScalar(edge * 1.5);
          hi.y = Math.min(hi.y, lid + 0.05);
          u.uBoxMin.value.copy(lo); u.uBoxMax.value.copy(hi);
          vol.position.copy(lo).add(hi).multiplyScalar(K / 2);
          vol.scale.copy(hi).sub(lo).multiplyScalar(K);
          vol.visible = vn > 0 && c.scale > 0.01;
        }
      }
      for (const m of volPool) m.visible = false;
      puffs.count = n;
      puffs.instanceMatrix.needsUpdate = true;
      aDark.needsUpdate = true;

      // ---- precipitation: the rainiest clouds feed the slots ----
      const raining = clouds.filter((c) => c.rate > 0.03).sort((a, b) => b.rate - a.rate).slice(0, SLOTS);
      precip.update(dt, raining.map((c) => ({ cloud: c, x: c.pos.x, y: c.base, z: c.pos.z, radius: radiusOf(c) * 0.62, rate: Math.min(1.8, c.rate), storm: c.storm })),
        camera, innerHeight * Math.min(2, devicePixelRatio || 1));
      U.rainLocal.value = Math.min(1, st.rain);
      hooks.onShowers?.(raining.filter((c) => c.snowFrac < 0.5).map((c) => [c.pos.x, c.pos.z, radiusOf(c) * 0.85, c.rate]));

      // ---- bolts: return strokes flicker, then fade ----
      for (const b of bolts) {
        if (b.life <= 0) continue;
        b.life -= dt;
        b.next -= dt;
        if (b.next <= 0 && b.strokes > 0) { b.strokes--; b.next = 0.085 + R() * 0.12; shared.state.flash = Math.max(shared.state.flash, 0.8); }
        const flick = b.next > 0.05 ? 1 : 0.35;
        b.mesh.material.uniforms.uA.value = Math.max(0, Math.min(1, b.life * 2)) * flick;
        if (b.life <= 0) b.mesh.visible = false;
      }
      flashLight.intensity = shared.state.flash * 90;
      shared.state.flash = Math.max(0, shared.state.flash - dt * 3.5);
      U.flash = U.flash || { value: 0 };
      U.flash.value = shared.state.flash;
      puffs.material.uniforms.uFlash.value = shared.state.flash;
    },
  };
}
