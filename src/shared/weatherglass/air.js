// The air over the island: a small 2-D fluid. Each cell holds a wind velocity
// on top of the ambient breeze. A stroke of the wind tool pushes the air only
// where the hand goes; the push then drifts along its own flow, spreads a
// little and dies away over a few seconds. The cells also carry a "shake"
// value that rings out like a spring — touching a tree stamps it, and every
// plant shader reads both, so trees bend where the air moves and shiver where
// they were shaken. Rain, snow, clouds and falling leaves read the same air.
//
// Two things are drawn here:
//   wisps  — thin white streaks that ride the moving air, so you see where
//            the gust is going
//   bursts — what a shaken tree lets go: powder snow in winter, a few leaves
//            in autumn, petals from a blossom tree, otherwise dust and needles

import * as THREE from 'three';
import { MAP, heightAt, waterAt } from './world.js';

export const AIR = { W: 96, D: 68 };
const CX = MAP.W / AIR.W, CZ = MAP.D / AIR.D;     // world units per cell
const MAX_SPEED = 30;

export const AIR_GLSL = /* glsl */ `
uniform sampler2D uAir; uniform vec4 uAirBox;
vec4 wgAir(vec2 xz) { return texture2D(uAir, clamp((xz - uAirBox.xy) / uAirBox.zw, 0.0, 1.0)); }
`;

export function createAir(scene, shared) {
  const U = shared.uniforms;
  const N = AIR.W * AIR.D;
  let vx = new Float32Array(N), vz = new Float32Array(N), nx = new Float32Array(N), nz = new Float32Array(N);
  const shake = new Float32Array(N), data = new Float32Array(N * 4);
  const tex = new THREE.DataTexture(data, AIR.W, AIR.D, THREE.RGBAFormat, THREE.FloatType);
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  U.air.value = tex;
  U.airBox.value.set(MAP.X0, MAP.Z0, MAP.W, MAP.D);

  const cellOf = (x, z) => [(x - MAP.X0) / CX - 0.5, (z - MAP.Z0) / CZ - 0.5];
  function bilerp(a, fx, fz) {
    fx = Math.min(AIR.W - 1.001, Math.max(0, fx)); fz = Math.min(AIR.D - 1.001, Math.max(0, fz));
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * AIR.W + i;
    return (a[k] * (1 - u) + a[k + 1] * u) * (1 - v) + (a[k + AIR.W] * (1 - u) + a[k + AIR.W + 1] * u) * v;
  }
  const out = { x: 0, z: 0, shake: 0 };
  /** Local wind (world units / s) over the ambient breeze at x, z. */
  function sample(x, z, o = out) {
    const [fx, fz] = cellOf(x, z);
    o.x = bilerp(vx, fx, fz); o.z = bilerp(vz, fx, fz); o.shake = bilerp(shake, fx, fz);
    return o;
  }
  /** Push the air: a soft disc of velocity (vX, vZ) at x, z. */
  function splat(x, z, vX, vZ, r = 4.5, strength = 1) {
    const [fx, fz] = cellOf(x, z);
    const rx = r / CX, rz = r / CZ;
    for (let j = Math.max(0, Math.floor(fz - rz)); j <= Math.min(AIR.D - 1, Math.ceil(fz + rz)); j++)
      for (let i = Math.max(0, Math.floor(fx - rx)); i <= Math.min(AIR.W - 1, Math.ceil(fx + rx)); i++) {
        const d = ((i - fx) / rx) ** 2 + ((j - fz) / rz) ** 2;
        if (d > 1) continue;
        const w = Math.exp(-d * 2.8) * strength, k = j * AIR.W + i;
        vx[k] += (vX - vx[k]) * w; vz[k] += (vZ - vz[k]) * w;
      }
    recent.push({ x, z, vx: vX, vz: vZ, t: 0.6, r });
    if (recent.length > 24) recent.shift();
  }
  /** Shake the plants in a disc (a tree being touched). */
  function addShake(x, z, amount, r = 2.5) {
    const [fx, fz] = cellOf(x, z);
    const rx = r / CX, rz = r / CZ;
    for (let j = Math.max(0, Math.floor(fz - rz)); j <= Math.min(AIR.D - 1, Math.ceil(fz + rz)); j++)
      for (let i = Math.max(0, Math.floor(fx - rx)); i <= Math.min(AIR.W - 1, Math.ceil(fx + rx)); i++) {
        const d = ((i - fx) / rx) ** 2 + ((j - fz) / rz) ** 2;
        if (d > 1) continue;
        const k = j * AIR.W + i;
        shake[k] = Math.min(1.5, Math.max(shake[k], amount * Math.exp(-d * 2)));
      }
  }

  let energy = 0;
  function step(dt) {
    // advect the velocity along itself (semi-Lagrangian), spread it a little, let it die away
    const decay = Math.exp(-dt * 0.75), blur = Math.min(0.5, dt * 6);
    energy = 0;
    for (let j = 0; j < AIR.D; j++) for (let i = 0; i < AIR.W; i++) {
      const k = j * AIR.W + i;
      const bx = i - vx[k] * dt / CX, bz = j - vz[k] * dt / CZ;
      let ax = bilerp(vx, bx, bz), az = bilerp(vz, bx, bz);
      const l = i > 0 ? k - 1 : k, r = i < AIR.W - 1 ? k + 1 : k, d = j > 0 ? k - AIR.W : k, u = j < AIR.D - 1 ? k + AIR.W : k;
      ax += ((vx[l] + vx[r] + vx[d] + vx[u]) * 0.25 - ax) * blur;
      az += ((vz[l] + vz[r] + vz[d] + vz[u]) * 0.25 - az) * blur;
      // the walls of the case stop the flow across them
      if (i === 0 || i === AIR.W - 1) ax *= 0.3;
      if (j === 0 || j === AIR.D - 1) az *= 0.3;
      ax *= decay; az *= decay;
      const sp = Math.hypot(ax, az);
      if (sp > MAX_SPEED) { ax *= MAX_SPEED / sp; az *= MAX_SPEED / sp; }
      nx[k] = ax; nz[k] = az;
      energy = Math.max(energy, Math.min(sp, MAX_SPEED));
    }
    [vx, nx] = [nx, vx]; [vz, nz] = [nz, vz];
    const sd = Math.exp(-dt * 1.6);
    for (let k = 0; k < N; k++) {
      shake[k] *= sd;
      data[k * 4] = vx[k]; data[k * 4 + 1] = vz[k]; data[k * 4 + 2] = shake[k]; data[k * 4 + 3] = Math.hypot(vx[k], vz[k]);
    }
    tex.needsUpdate = true;
    for (const s of recent) s.t -= dt;
    while (recent.length && recent[0].t <= 0) recent.shift();
  }
  const recent = [];

  // ---------------------------------------------------------------- wisps
  const WISPS = 56, TRAIL = 30;
  const wisps = Array.from({ length: WISPS }, () => ({ live: false, age: 0, life: 1, pts: Array.from({ length: TRAIL }, () => new THREE.Vector3()), n: 0, lift: 1, seed: Math.random() * 10 }));
  const wPos = new Float32Array(WISPS * TRAIL * 2 * 3), wSide = new Float32Array(WISPS * TRAIL * 2), wA = new Float32Array(WISPS * TRAIL * 2);
  const wIdx = [];
  for (let w = 0; w < WISPS; w++) for (let i = 0; i < TRAIL - 1; i++) { const a = (w * TRAIL + i) * 2; wIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  for (let v = 0; v < WISPS * TRAIL * 2; v++) wSide[v] = v % 2 ? 1 : -1;
  const wGeo = new THREE.BufferGeometry();
  wGeo.setAttribute('position', new THREE.BufferAttribute(wPos, 3).setUsage(THREE.DynamicDrawUsage));
  wGeo.setAttribute('aSide', new THREE.BufferAttribute(wSide, 1));
  wGeo.setAttribute('aA', new THREE.BufferAttribute(wA, 1).setUsage(THREE.DynamicDrawUsage));
  wGeo.setIndex(wIdx);
  const wMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uSky: U.skyTop, uNight: U.night, uSun: U.sunAmount },
    vertexShader: /* glsl */ `attribute float aSide, aA; varying float vA, vS;
      void main() { vA = aA; vS = aSide; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `uniform vec3 uSky; uniform float uNight, uSun; varying float vA, vS;
      void main() {
        float a = vA * exp(-vS * vS * 2.2);
        if (a < 0.004) discard;
        vec3 c = mix(vec3(0.92, 0.95, 1.0) * (0.5 + 0.5 * uSun), uSky * 1.6 + vec3(0.08, 0.1, 0.16), uNight * 0.6);
        gl_FragColor = vec4(c, a);
      }`,
  });
  const wMesh = new THREE.Mesh(wGeo, wMat);
  wMesh.frustumCulled = false; wMesh.renderOrder = 9;
  scene.add(wMesh);
  let spawnAcc = 0;
  const tmpA = { x: 0, z: 0, shake: 0 };
  function spawnWisp(x, z) {
    const w = wisps.find((q) => !q.live);
    if (!w) return;
    const g = Math.max(heightAt(x, z), waterAt(x, z) ?? -99);
    w.live = true; w.age = 0; w.life = 1.1 + Math.random() * 1.1; w.n = 0;
    w.lift = 0.6 + Math.random() * 2.6;
    w.seed = Math.random() * 10;
    w.pts[0].set(x, g + w.lift, z); w.n = 1;
  }
  function updateWisps(dt, camera, ambient) {
    // spawn along recent strokes and wherever the air is fast
    spawnAcc += dt * Math.min(40, energy * 2.2);
    while (spawnAcc > 1) {
      spawnAcc -= 1;
      const s = recent.length ? recent[Math.floor(Math.random() * recent.length)] : null;
      if (s) spawnWisp(s.x + (Math.random() - 0.5) * s.r * 1.6, s.z + (Math.random() - 0.5) * s.r * 1.6);
    }
    const cam = camera.position;
    const side = new THREE.Vector3(), dir = new THREE.Vector3(), toCam = new THREE.Vector3();
    let v = 0;
    for (const w of wisps) {
      if (w.live) {
        w.age += dt;
        const head = w.pts[0];
        sample(head.x, head.z, tmpA);
        const sp = Math.hypot(tmpA.x, tmpA.z);
        if (w.age > w.life || (sp < 0.6 && w.age > 0.3)) w.live = false;
        // ride the air, with a slow curl
        const curl = Math.sin(w.age * 3 + w.seed) * 0.35;
        const mx = tmpA.x + ambient.x - tmpA.z * curl, mz = tmpA.z + ambient.y + tmpA.x * curl;
        for (let i = Math.min(w.n, TRAIL - 1); i > 0; i--) w.pts[i].copy(w.pts[i - 1]);
        w.n = Math.min(TRAIL, w.n + 1);
        const g = Math.max(heightAt(head.x, head.z), waterAt(head.x, head.z) ?? -99);
        head.x += mx * dt * 0.85; head.z += mz * dt * 0.85;
        head.y += ((g + w.lift) - head.y) * Math.min(1, dt * 3) + Math.sin(w.age * 5 + w.seed) * dt * 0.4;
      }
      const life = w.live ? Math.sin(Math.min(1, w.age / w.life) * Math.PI) : 0;
      for (let i = 0; i < TRAIL; i++) {
        const p = w.pts[Math.min(i, Math.max(0, w.n - 1))];
        const q = w.pts[Math.min(i + 1, Math.max(0, w.n - 1))];
        dir.copy(p).sub(q); if (dir.lengthSq() < 1e-6) dir.set(1, 0, 0);
        toCam.copy(cam).sub(p);
        side.crossVectors(dir, toCam).normalize().multiplyScalar(0.075);
        const a = w.live && i < w.n ? life * (1 - i / TRAIL) * Math.min(1, i / 2 + 0.3) * 0.5 : 0;
        wPos.set([p.x - side.x, p.y - side.y, p.z - side.z, p.x + side.x, p.y + side.y, p.z + side.z], v * 3);
        wA[v] = a; wA[v + 1] = a;
        v += 2;
      }
    }
    wGeo.attributes.position.needsUpdate = true;
    wGeo.attributes.aA.needsUpdate = true;
  }

  // ---------------------------------------------------------------- bursts from shaken trees
  const BURST = 600;
  const bGeo = new THREE.InstancedBufferGeometry();
  bGeo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  bGeo.setIndex([0, 1, 2, 0, 2, 3]);
  const bPos = new Float32Array(BURST * 4), bCol = new Float32Array(BURST * 4);
  bGeo.setAttribute('iPos', new THREE.InstancedBufferAttribute(bPos, 4).setUsage(THREE.DynamicDrawUsage));
  bGeo.setAttribute('iCol', new THREE.InstancedBufferAttribute(bCol, 4).setUsage(THREE.DynamicDrawUsage));
  bGeo.instanceCount = 0;
  const bMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uSky: U.skyTop, uSunCol: U.sunCol, uKey: U.keyI, uNight: U.night },
    vertexShader: /* glsl */ `attribute vec4 iPos, iCol; varying vec2 vUv; varying vec4 vCol;
      void main() {
        vUv = position.xy; vCol = iCol;
        vec4 mv = viewMatrix * vec4(iPos.xyz, 1.0);
        mv.xy += position.xy * iPos.w;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `uniform vec3 uSky, uSunCol; uniform float uKey, uNight; varying vec2 vUv; varying vec4 vCol;
      void main() {
        float r = length(vUv);
        float a = vCol.a * smoothstep(1.0, 0.25, r);
        if (a < 0.004) discard;
        vec3 light = uSky * 0.9 + uSunCol * min(uKey, 3.5) * 0.3 + vec3(0.04, 0.05, 0.07) * uNight;
        gl_FragColor = vec4(vCol.rgb * light, a);
      }`,
  });
  const bMesh = new THREE.Mesh(bGeo, bMat);
  bMesh.frustumCulled = false; bMesh.renderOrder = 8;
  scene.add(bMesh);
  const bits = [];
  /** A cloud of powder snow (kind 'snow') or dust and needles ('dust') from a crown. */
  function burst(x, y, z, radius, kind, n) {
    const snow = kind === 'snow';
    for (let i = 0; i < n && bits.length < BURST; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * radius;
      const px = x + Math.cos(a) * r, py = y + (Math.random() - 0.45) * radius * 1.3, pz = z + Math.sin(a) * r;
      if (snow) {
        // mostly fine flakes, a few wet clumps that drop straight, and a thin
        // veil of powder that drifts and thins out — no big glowing puffs
        const k = Math.random(), clump = k > 0.9, veil = k < 0.12;
        const out = clump ? 0.15 : 0.25 + Math.random() * 0.55;
        bits.push({
          x: px, y: py, z: pz,
          vx: Math.cos(a) * out, vy: clump ? -1.2 - Math.random() * 1.0 : -0.15 - Math.random() * 0.45, vz: Math.sin(a) * out,
          size: clump ? 0.035 + Math.random() * 0.03 : veil ? 0.07 + Math.random() * 0.06 : 0.012 + Math.random() * 0.02,
          grow: veil ? 0.35 : 0, age: 0, life: clump ? 1.4 + Math.random() * 0.6 : veil ? 1.2 + Math.random() * 0.8 : 2.4 + Math.random() * 1.8,
          c: [0.92, 0.94, 0.98], alpha: clump ? 0.85 : veil ? 0.1 + Math.random() * 0.06 : 0.75 + Math.random() * 0.2,
          snow: true, clump, veil,
        });
      } else {
        bits.push({
          x: px, y: py, z: pz,
          vx: Math.cos(a) * (0.6 + Math.random() * 1.6), vy: -0.6 - Math.random() * 1.2, vz: Math.sin(a) * (0.6 + Math.random() * 1.6),
          size: 0.018 + Math.random() * 0.026, grow: 0, age: 0, life: 1.6 + Math.random() * 1.2,
          c: Math.random() < 0.5 ? [0.36, 0.3, 0.2] : [0.22, 0.3, 0.16], alpha: 0.9, snow: false,
        });
      }
    }
  }
  function updateBursts(dt, ambient) {
    let n = 0;
    for (let i = bits.length - 1; i >= 0; i--) {
      const b = bits[i];
      b.age += dt;
      if (b.age > b.life) { bits.splice(i, 1); continue; }
      sample(b.x, b.z, tmpA);
      const drag = b.clump ? 0.4 : b.snow ? 1.6 : 0.8;
      b.vx += (tmpA.x + ambient.x - b.vx) * drag * dt;
      b.vz += (tmpA.z + ambient.y - b.vz) * drag * dt;
      if (b.clump) b.vy -= dt * 4.0;                                                     // wet clumps fall like stones
      else if (b.snow) b.vy = Math.max(b.vy - dt * 0.5, -0.75) + Math.sin(b.age * 3 + i) * dt * 0.6;   // flakes flutter down
      else b.vy -= dt * 2.5;
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      const g = Math.max(heightAt(b.x, b.z), waterAt(b.x, b.z) ?? -99);
      if (b.y < g + 0.02) { b.y = g + 0.02; b.vy = 0; b.vx *= 0.5; b.vz *= 0.5; b.age = Math.max(b.age, b.life - 0.5); }
    }
    for (const b of bits) {
      const t = b.age / b.life;
      bPos.set([b.x, b.y, b.z, b.size * (1 + b.grow * t * 3)], n * 4);
      bCol.set([b.c[0], b.c[1], b.c[2], b.alpha * Math.min(1, b.age * 8) * (1 - t) ** 0.8], n * 4);
      n++;
    }
    bGeo.instanceCount = n;
    bGeo.attributes.iPos.needsUpdate = true;
    bGeo.attributes.iCol.needsUpdate = true;
  }

  const ambient = new THREE.Vector2();
  return {
    texture: tex, sample, splat, addShake, burst,
    get energy() { return energy; },
    get stats() { return { wisps: wisps.filter((w) => w.live).length, bits: bits.length }; },
    update(dt, camera, climateState) {
      ambient.set(climateState.wind.x, climateState.wind.y).multiplyScalar(climateState.windStr * 2.2);
      step(dt);
      updateWisps(dt, camera, ambient);
      updateBursts(dt, ambient);
    },
  };
}
