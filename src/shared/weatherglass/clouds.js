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

export const CLOUD_Y = 30;
const K = 5.2;               // the original's units → ours
const MAX_CLOUDS = 10, MAX_PUFFS = 20, SLOTS = 8;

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
  puffs.count = 0;
  puffs.castShadow = true;
  puffs.frustumCulled = false;
  group.add(puffs);

  // ---- precipitation: one instanced streak/flake field per raining cloud ----
  const DROPS = 900;
  const precipGeo = new THREE.InstancedBufferGeometry();
  precipGeo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3));
  precipGeo.setIndex([0, 1, 2, 0, 2, 3]);
  const pSeeds = new Float32Array(DROPS * 4);
  for (let i = 0; i < DROPS; i++) pSeeds.set([R(), R(), R(), R()], i * 4);
  precipGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(pSeeds, 4));
  precipGeo.instanceCount = DROPS;
  const slots = [];
  for (let s = 0; s < SLOTS; s++) {
    const u = {
      uTime: U.time, uCenter: { value: new THREE.Vector3() }, uRadius: { value: 4 }, uRate: { value: 0 }, uSnow: { value: 0 },
      uWind: U.wind, uWindStr: U.windStr, uHeight: { value: shared.heightTex }, uBox: { value: new THREE.Vector4(MAP.X0, MAP.Z0, MAP.W, MAP.D) },
      uSun: U.sunAmount, uSunCol: U.sunCol, uNight: U.night,
    };
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: u,
      vertexShader: /* glsl */ `
        attribute vec4 aSeed; uniform float uTime, uRadius, uRate, uSnow, uWindStr; uniform vec3 uCenter; uniform vec2 uWind;
        uniform sampler2D uHeight; uniform vec4 uBox;
        varying vec2 vQ; varying float vA; varying float vSnowy; varying float vSplash;
        void main() {
          float on = step(aSeed.w, uRate * 0.55);
          float snowy = step(aSeed.z, uSnow);
          float speed = mix(26.0, 4.0, snowy);
          float ang = aSeed.x * 6.2831, rr = sqrt(aSeed.y) * uRadius;
          vec2 xz = uCenter.xz + vec2(cos(ang), sin(ang)) * rr;
          float top = uCenter.y - 1.0;
          vec2 g = (xz - uBox.xy) / uBox.zw;
          float ground = texture2D(uHeight, g).r;
          float fall = max(1.0, top - ground);
          float life = fract(uTime * speed / fall + aSeed.z * 13.0);
          float y = top - life * fall;
          vec2 drift = uWind * (1.0 + uWindStr * 3.0) * life * fall * mix(0.06, 0.3, snowy);
          xz += drift + snowy * vec2(sin(uTime * 2.0 + aSeed.x * 30.0), cos(uTime * 1.7 + aSeed.y * 30.0)) * 0.35;
          vec3 c = vec3(xz.x, y, xz.y);
          vec4 mv = viewMatrix * vec4(c, 1.0);
          // rain is a streak stretched along the fall, snow a soft flake
          vec3 vel = (viewMatrix * vec4(uWind.x * uWindStr * 3.0, -speed, uWind.y * uWindStr * 3.0, 0.0)).xyz;
          vec2 dir = normalize(vel.xy + 1e-4);
          vec2 side = vec2(-dir.y, dir.x);
          float len = mix(1.3, 0.16, snowy), wid = mix(max(0.035, -mv.z * 0.0016), max(0.14, -mv.z * 0.0025), snowy);
          vec2 q = position.xy;
          mv.xy += snowy > 0.5 ? (q - vec2(0.0, 0.5)) * wid * 1.6 : side * q.x * wid + dir * (q.y - 0.5) * len;
          // a splash at the very end of the fall
          vSplash = smoothstep(0.96, 1.0, life) * (1.0 - snowy);
          if (vSplash > 0.0) { mv = viewMatrix * vec4(xz.x, ground + 0.05, xz.y, 1.0); mv.xy += (q - vec2(0.0, 0.5)) * 0.35; }
          gl_Position = projectionMatrix * mv * on;
          vQ = q; vSnowy = snowy;
          vA = on * smoothstep(0.0, 0.04, life);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uSun, uNight; uniform vec3 uSunCol; varying vec2 vQ; varying float vA; varying float vSnowy; varying float vSplash;
        void main() {
          vec3 lightC = mix(vec3(0.55, 0.62, 0.7), uSunCol, 0.4) * (0.25 + 0.75 * uSun) + vec3(0.05) * uNight;
          float a;
          if (vSplash > 0.0) {
            float d = length(vQ - vec2(0.0, 0.5)) * 2.0;
            a = smoothstep(0.12, 0.0, abs(d - 0.7)) * 0.6;
          } else if (vSnowy > 0.5) {
            a = smoothstep(0.5, 0.1, length(vQ - vec2(0.0, 0.5)));
            lightC = vec3(0.92, 0.94, 0.97) * (0.35 + 0.65 * uSun) + 0.1;
          } else {
            a = (1.0 - abs(vQ.x) * 2.0) * smoothstep(0.0, 0.4, vQ.y) * 0.75;
          }
          gl_FragColor = vec4(lightC, a * vA);
        }`,
    });
    const mesh = new THREE.Mesh(precipGeo, m);
    mesh.frustumCulled = false;
    mesh.renderOrder = 8;
    mesh.visible = false;
    group.add(mesh);
    // a curtain: the soft grey shaft a shower makes when seen from afar
    const curtain = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.2, 1, 28, 1, true), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uTime: U.time, uRate: u.uRate, uSnow: u.uSnow, uSun: U.sunAmount, uWind: U.wind, uWindStr: U.windStr },
      vertexShader: `uniform vec2 uWind; uniform float uWindStr; varying vec2 vUv; varying vec3 vN; varying vec3 vW;
        void main() { vUv = uv; vec3 p = position; p.xz += uWind * uWindStr * (0.5 - p.y) * 0.25;
          vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform float uTime, uRate, uSnow, uSun; varying vec2 vUv; varying vec3 vN; varying vec3 vW;
        ${NOISE_GLSL}
        void main() {
          vec3 V = normalize(cameraPosition - vW);
          float side = 1.0 - abs(dot(normalize(vN), V));          // thicker where we look through more rain
          float streaks = wgNoise2(vec2(vUv.x * 90.0, vUv.y * 3.0 + uTime * mix(2.5, 0.4, uSnow)));
          float a = (0.25 + 0.75 * streaks) * side * smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.85, vUv.y);
          vec3 c = mix(vec3(0.55, 0.6, 0.66), vec3(0.9, 0.92, 0.95), uSnow) * (0.3 + 0.7 * uSun);
          gl_FragColor = vec4(c, a * min(1.0, uRate) * 0.22);
        }`,
    }));
    curtain.visible = false;
    curtain.renderOrder = 7;
    group.add(curtain);
    slots.push({ mesh, u, curtain });
  }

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
    };
    for (let i = 0; i < puffN; i++) {
      const a = (i / puffN) * Math.PI * 2 + R() * 0.6, d = i ? 0.55 + R() * 0.35 : 0;
      c.puffs.push({ x: Math.cos(a) * d * 1.3, y: (R() - 0.2) * 0.35 + (i ? 0 : 0.25), z: Math.sin(a) * d * 0.8, r: i ? 0.45 + R() * 0.3 : 0.8 });
    }
    clouds.push(c);
    return c;
  }
  addCloud(-12, CLOUD_Y, -4, 1.1, 0.35);
  addCloud(6, CLOUD_Y + 1.5, 2, 0.9, 0.3);
  addCloud(17, CLOUD_Y - 0.8, -7, 0.8, 0.25);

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
    clouds.splice(clouds.indexOf(gone), 1);
    hooks.onMerge?.(keep);
    return keep;
  }

  const tmpV = new THREE.Vector3();
  return {
    clouds, puffs, addCloud, radiusOf, strike, merge,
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
        if (c.dissolving && c.scale <= 0) { clouds.splice(clouds.indexOf(c), 1); continue; }
        // motion: a spring to the hand while held, else drift with the wind
        if (c.grabbed && c.target) {
          const ax = (c.target.x - c.pos.x) * 48 - c.vel.x * 10.5, az = (c.target.z - c.pos.z) * 48 - c.vel.z * 10.5;
          c.vel.x += ax * dt; c.vel.z += az * dt;
        } else {
          c.vel.x += (st.wind.x * st.windStr * 2.2 - c.vel.x) * dt * 0.25;
          c.vel.z += (st.wind.y * st.windStr * 2.2 - c.vel.z) * dt * 0.25;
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
          const sf = climate.snowFracAt(Math.max(heightAt(c.pos.x, c.pos.z), 1.25));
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
        for (const p of all) {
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
      }
      puffs.count = n;
      puffs.instanceMatrix.needsUpdate = true;
      aDark.needsUpdate = true;

      // ---- precipitation slots for the rainiest clouds ----
      const raining = clouds.filter((c) => c.rate > 0.03).sort((a, b) => b.rate - a.rate).slice(0, SLOTS);
      slots.forEach((s, i) => {
        const c = raining[i];
        s.mesh.visible = s.curtain.visible = !!c;
        if (!c) return;
        const groundY = Math.max(heightAt(c.pos.x, c.pos.z), 1.25), rr = radiusOf(c) * 0.72;
        s.curtain.position.set(c.pos.x, (c.base + groundY) / 2, c.pos.z);
        s.curtain.scale.set(rr, Math.max(1, c.base - groundY), rr);
        s.u.uCenter.value.set(c.pos.x, c.base, c.pos.z);
        s.u.uRadius.value = radiusOf(c) * 0.8;
        s.u.uRate.value = Math.min(1.8, c.rate);
        s.u.uSnow.value = c.snowFrac;
      });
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
