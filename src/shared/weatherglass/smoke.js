// Chimney smoke as a real plume: puffs simulated one by one. Each leaves the
// flue as a small, dense wisp moving fast, slows as it cools, swells into a
// broad soft billow and thins away over several seconds; it takes up the wind
// more the older and higher it is, and is stirred by turbulence, so the
// column rises, leans, breaks and spreads. Every puff is drawn as a ragged
// ball of smoke — its edge eaten by drifting noise — lit as a soft sphere
// (wrapped sun or moon, sky from above, ground from below, light glowing
// through it when you look toward the sun), and warmed from beneath by the
// fire at night. The puffs are sorted far to near each frame.

import * as THREE from 'three';
import { NOISE_GLSL, noise2 } from './noise.js';

const N = 120;

const VERT = /* glsl */ `
attribute vec4 iPos;    // centre, radius
attribute vec4 iData;   // density, spin, seed, age 0..1
uniform vec3 uOrigin;
varying vec2 vUv; varying float vA, vSeed, vAge, vH; varying vec3 vW;
void main() {
  vec2 c = position.xy;
  float s = iData.y;
  vec2 r = mat2(cos(s), -sin(s), sin(s), cos(s)) * c;
  vec4 mv = modelViewMatrix * vec4(iPos.xyz, 1.0);   // follows its parent (a cabin you move)
  mv.xy += r * iPos.w * 0.75;
  gl_Position = projectionMatrix * mv;
  vUv = c; vA = iData.x; vSeed = iData.z; vAge = iData.w;
  vW = (modelMatrix * vec4(iPos.xyz, 1.0)).xyz; vH = iPos.y - uOrigin.y;
}`;

const FRAG = /* glsl */ `
uniform vec3 uSunDir, uSunCol, uSkyTop, uSkyHor;
uniform float uKey, uNight, uFire, uWet;
varying vec2 vUv; varying float vA, vSeed, vAge, vH; varying vec3 vW;
${NOISE_GLSL}
void main() {
  float r = length(vUv);
  if (r > 1.0) discard;
  // the puff's edge, eaten by noise that drifts as it ages; older puffs are raggeder
  vec2 drift = vec2(0.0, vAge * 1.3);
  float n = wgNoise2(vUv * 1.7 + vSeed * 17.0 + drift) * 0.55 + wgNoise2(vUv * 3.9 + vSeed * 5.0 - drift * 1.6) * 0.3 + wgNoise2(vUv * 8.0 + vSeed * 9.0) * 0.15;
  float d = smoothstep(1.0, 0.15, r + (n - 0.5) * (0.8 + vAge * 0.6));
  d *= d * (3.0 - 2.0 * d);
  float a = d * vA;
  if (a < 0.004) discard;
  // a soft-sphere normal, turned into the world
  vec3 nv = normalize(vec3(vUv * 0.9, sqrt(max(0.0, 1.0 - r * r)) + 0.35));
  vec3 nw = normalize((vec4(nv, 0.0) * viewMatrix).xyz);
  vec3 L = normalize(uSunDir);
  float wrap = clamp(dot(nw, L) * 0.55 + 0.45, 0.0, 1.0);
  wrap *= mix(0.6, 1.0, 1.0 - d * 0.6);                 // the dense core shades itself
  vec3 hemi = mix(vec3(0.16, 0.15, 0.13), mix(uSkyHor, uSkyTop, 0.5), nw.y * 0.5 + 0.5);
  vec3 tint = mix(vec3(0.8, 0.8, 0.82), vec3(0.6, 0.6, 0.62), uWet);
  vec3 col = tint * (uSunCol * uKey * wrap * 0.9 + hemi * 0.55) * 0.5;
  // light through the smoke toward the sun
  vec3 V = normalize(vW - cameraPosition);
  col += tint * uSunCol * uKey * pow(max(dot(V, L), 0.0), 8.0) * 0.3 * (1.2 - d);
  // the fire below lights the young smoke orange from underneath at night
  col += vec3(1.0, 0.45, 0.16) * uFire * exp(-max(vH, 0.0) * 0.9) * (0.5 - nw.y * 0.5) * 0.9;
  col *= 1.0 - uNight * 0.55;
  gl_FragColor = vec4(col, a);
}`;

export function createSmoke(scene, shared, origin) {
  const U = shared.uniforms;
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  const iPos = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const iData = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('iPos', iPos);
  geo.setAttribute('iData', iData);
  geo.instanceCount = 0;
  const fire = { value: 0 };
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uOrigin: { value: origin }, uSunDir: U.sunDir, uSunCol: U.sunCol, uSkyTop: U.skyTop, uSkyHor: U.skyHorizon, uKey: U.keyI, uNight: U.night, uFire: fire, uWet: U.wet },
    vertexShader: VERT, fragmentShader: FRAG,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 7;
  scene.add(mesh);

  // one record per puff
  const alive = new Uint8Array(N), px = new Float32Array(N), py = new Float32Array(N), pz = new Float32Array(N);
  const vx = new Float32Array(N), vy = new Float32Array(N), vz = new Float32Array(N);
  const age = new Float32Array(N), life = new Float32Array(N), s0 = new Float32Array(N), s1 = new Float32Array(N);
  const rot = new Float32Array(N), rotV = new Float32Array(N), seed = new Float32Array(N), dens = new Float32Array(N);
  const order = new Int32Array(N), depth = new Float32Array(N);
  const K = 5.2;               // the artifact's units → ours
  let acc = 0, time = 0;

  function spawn(f) {
    let i = -1;
    for (let k = 0; k < N; k++) if (!alive[k]) { i = k; break; }
    if (i < 0) return;
    alive[i] = 1;
    px[i] = origin.x + (Math.random() - 0.5) * 0.15; py[i] = origin.y + Math.random() * 0.05; pz[i] = origin.z + (Math.random() - 0.5) * 0.15;
    vx[i] = (Math.random() - 0.5) * 0.2; vz[i] = (Math.random() - 0.5) * 0.2;
    vy[i] = (0.28 + f * 0.14 + Math.random() * 0.06) * K;
    age[i] = 0; life[i] = (3.6 + Math.random() * 2.2 + f * 1.4) * 1.35;   // a tall column
    s0[i] = (0.07 + Math.random() * 0.03) * K; s1[i] = (0.32 + Math.random() * 0.2) * (0.7 + f * 0.65) * K * 1.15;
    rot[i] = Math.random() * 6.28; rotV[i] = (Math.random() - 0.5) * 0.5;
    seed[i] = Math.random() * 10; dens[i] = (0.5 + Math.random() * 0.25) * (0.55 + f * 0.65);
  }

  function sim(dt, f, rain, windX, windZ, airAt, amount = 1) {
    time += dt;
    acc += dt * (2.2 + f * 9) * (1 - rain * 0.35) * amount;
    while (acc >= 1) { acc -= 1; spawn(f); }
    for (let u = 0; u < N; u++) {
      if (!alive[u]) continue;
      age[u] += dt;
      const d = age[u] / life[u];
      if (d >= 1) { alive[u] = 0; continue; }
      // the wind takes it more as it ages and climbs out of the lee of the roof
      const lift = Math.min(0.6, Math.max(0, (py[u] - origin.y) * 0.3 / K));
      let wx = windX * (0.4 + lift), wz = windZ * (0.4 + lift);
      const air = airAt?.(px[u], pz[u]);
      if (air) { wx += air.x * 0.06; wz += air.z * 0.06; }
      const take = 0.55 + 0.45 * Math.min(1, d * 3), g = (1.1 + d * 1.5) * dt;
      vx[u] += (wx * take - vx[u]) * g; vz[u] += (wz * take - vz[u]) * g;
      // buoyancy fades as the smoke cools; rain beats it down
      const up = ((0.36 * (1 - d) + 0.07) * (0.7 + f * 0.5) - rain * 0.12) * K;
      vy[u] += (up - vy[u]) * 1.4 * dt;
      // turbulence: it wanders more the older it gets
      const tx = noise2(px[u] * 0.42 + seed[u], py[u] * 0.42 + time * 0.35) - 0.5;
      const tz = noise2(px[u] * 0.42 - 5.1, py[u] * 0.42 + seed[u] + time * 0.35 + 3.3) - 0.5;
      const turb = (0.12 + d * 0.25) * K * 2 * dt;
      vx[u] += tx * turb; vz[u] += tz * turb;
      px[u] += vx[u] * dt; py[u] += vy[u] * dt; pz[u] += vz[u] * dt;
      if (py[u] > 44) { py[u] = 44; vy[u] *= -0.1; age[u] += dt * 2; }
      rot[u] += rotV[u] * dt;
    }
  }

  // prime the plume so it stands there when the page opens
  for (let k = 0; k < 90; k++) sim(1 / 15, 0.6, 0, 0.6, 0.2, null);

  const look = new THREE.Vector3();
  function write(camera) {
    camera.getWorldDirection(look);
    const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;
    let n = 0;
    for (let f = 0; f < N; f++) {
      if (!alive[f]) continue;
      depth[f] = (px[f] - cx) * look.x + (py[f] - cy) * look.y + (pz[f] - cz) * look.z;
      let u = n++;
      while (u > 0 && depth[order[u - 1]] < depth[f]) { order[u] = order[u - 1]; u--; }
      order[u] = f;
    }
    const P = iPos.array, D = iData.array;
    for (let k = 0; k < n; k++) {
      const u = order[k], d = age[u] / life[u];
      const size = s0[u] + (s1[u] - s0[u]) * Math.sqrt(d);
      const a = Math.min(1, d / 0.05) * Math.pow(1 - d, 1.6) * dens[u];
      P.set([px[u], py[u], pz[u], size], k * 4);
      D.set([a, rot[u], seed[u], d], k * 4);
    }
    geo.instanceCount = n;
    iPos.needsUpdate = iData.needsUpdate = true;
  }

  return {
    mesh,
    /** f: how hard the fire burns (0..1.2); rain 0..1; air(x, z) → local wind (optional) */
    /** amount: 0 the stove is out (no new smoke) → 1 burning */
    update(dt, camera, { f = 0.6, amount = 1, rain = 0, fireGlow = 0, airAt = null } = {}) {
      const w = U.wind.value, ws = U.windStr.value;
      const speed = 0.4 + ws * 3.2;
      sim(Math.min(dt, 0.05), f, rain, w.x * speed, w.y * speed, airAt, amount);
      fire.value = fireGlow;
      write(camera);
    },
  };
}
