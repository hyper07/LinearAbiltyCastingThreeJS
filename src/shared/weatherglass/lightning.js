// Lightning, the way a strike really unfolds. A faint stepped leader feels its
// way down from the cloud base, forking as it goes; when it touches the ground
// the return stroke lights the whole channel white-hot; three or four more
// strokes re-light the same channel a few hundredths of a second apart (the
// flicker), the branches dimming faster than the trunk; then a violet afterglow
// fades. The channel is a ribbon turned to face the camera in the vertex
// shader, never thinner than a pixel, a hot core inside a wide soft glow. At
// the cloud a glow lights the cloud from inside; at the ground a flash, a
// scorch that smoulders with embers and cools, and a burst of sparks.

import * as THREE from 'three';
import { NOISE_GLSL } from './noise.js';
import { heightAt as islandHeight, waterAt as islandWater } from './world.js';

const MAX_V = 2400;

const BOLT_VERT = /* glsl */ `
attribute vec3 aDir;   // the channel's direction here
attribute vec4 aInfo;  // side (-1/1), width scale, level (0 trunk, 1 branch, 2 twig), depth 0 (cloud) → 1 (ground)
uniform vec4 uEnv;     // trunk, branches, afterglow, leader progress
uniform float uPixel, uWidth, uCore;
varying float vAcross, vCoreRatio, vI, vAfter;
void main() {
  vec3 p = position;
  vec3 toCam = normalize(cameraPosition - p);
  vec3 side = normalize(cross(aDir, toCam) + 1e-5);
  float px = length(cameraPosition - p) * uPixel;
  float ws = aInfo.y;
  float core = max(uCore * ws, px * 1.1);
  float glow = max(uWidth * ws, core * 5.0);
  p += side * aInfo.x * glow;
  vAcross = aInfo.x; vCoreRatio = core / glow;
  float lvl = aInfo.z;
  float lit = lvl < 0.5 ? uEnv.x : uEnv.y * (lvl < 1.5 ? 1.0 : 0.55);
  // before the return stroke only the leader shows: dim, down to where it has reached
  float leading = 1.0 - step(0.999, uEnv.w);
  vI = mix(lit, 0.28 * step(aInfo.w, uEnv.w) * (1.0 - lvl * 0.3), leading);
  vAfter = uEnv.z * (lvl < 0.5 ? 1.0 : 0.35);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const BOLT_FRAG = /* glsl */ `
varying float vAcross, vCoreRatio, vI, vAfter;
void main() {
  float x = abs(vAcross);
  float core = smoothstep(vCoreRatio, vCoreRatio * 0.35, x);
  float glow = exp(-x * x * 7.0) * (1.0 - x);
  vec3 c = vec3(0.92, 0.95, 1.0) * core * 3.2 * vI
         + vec3(0.5, 0.58, 1.0) * glow * 0.7 * vI
         + vec3(0.62, 0.45, 1.0) * (glow * 0.4 + core * 0.8) * vAfter;
  gl_FragColor = vec4(c, 1.0);
}`;

// a soft round glow, camera-facing
const GLOW_VERT = /* glsl */ `
uniform vec3 uCenter; uniform float uSize; varying vec2 vQ;
void main() {
  vQ = position.xy;
  vec4 mv = viewMatrix * vec4(uCenter, 1.0);
  mv.xy += position.xy * uSize;
  gl_Position = projectionMatrix * mv;
}`;
const GLOW_FRAG = /* glsl */ `
uniform vec3 uColor; uniform float uI; varying vec2 vQ;
void main() {
  float r2 = dot(vQ, vQ);
  if (r2 > 1.0) discard;
  gl_FragColor = vec4(uColor * (exp(-r2 * 9.0) * 1.6 + exp(-r2 * 2.5) * 0.25) * uI * (1.0 - r2), 1.0);
}`;

// the scorch on the ground: a white flash, then embers that cool to dull orange
const SCORCH_VERT = /* glsl */ `
uniform vec3 uOrigin; uniform float uR; varying vec2 vL; varying vec2 vXZ;
void main() { vL = (position.xz - uOrigin.xz) / uR; vXZ = position.xz; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`;
const SCORCH_FRAG = /* glsl */ `
uniform vec2 uI; uniform float uSeed; varying vec2 vL; varying vec2 vXZ;
${NOISE_GLSL}
void main() {
  float r2 = dot(vL, vL);
  if (r2 > 1.0) discard;
  vec3 flash = vec3(0.8, 0.85, 1.0) * (exp(-r2 * 30.0) * 2.5 + exp(-r2 * 5.0) * 0.35) * uI.x;
  float n = wgNoise2(vXZ * 26.0 + uSeed * 17.0) * wgNoise2(vXZ * 61.0 - uSeed * 5.0);
  float emb = smoothstep(0.18, 0.4, n) * exp(-r2 * 4.0) + exp(-r2 * 40.0) * 1.2;
  // the burn itself: an orange heat that spreads out from the hit, cooling from the rim in
  float heat = exp(-r2 * 6.0) * smoothstep(0.25, 0.6, wgNoise2(vXZ * 7.0 + uSeed) + 0.35);
  vec3 ember = mix(vec3(1.0, 0.16, 0.03), vec3(1.0, 0.62, 0.25), uI.y) * (emb * 3.4 + heat * 1.3) * uI.y;
  gl_FragColor = vec4((flash + ember) * (1.0 - r2), 1.0);
}`;

// sparks: thrown out of the strike, falling, cooling
const SPARK_VERT = /* glsl */ `
attribute vec4 aSeed; uniform vec3 uOrigin; uniform float uAge, uPixel; varying float vHeat; varying vec2 vQ;
void main() {
  float a = aSeed.x * 6.2832, up = 0.35 + aSeed.y * 0.9, sp = 2.5 + aSeed.z * 5.5;
  vec3 v = vec3(cos(a) * sp * (1.0 - up * 0.5), up * sp * 1.2, sin(a) * sp * (1.0 - up * 0.5));
  float t = max(0.0, uAge - aSeed.w * 0.08);
  vec3 p = uOrigin + v * t + vec3(0.0, -9.0, 0.0) * t * t * 0.5;
  float life = 0.45 + aSeed.w * 0.6;
  vHeat = clamp(1.0 - t / life, 0.0, 1.0) * step(0.0001, t);
  vQ = position.xy;
  vec4 mv = viewMatrix * vec4(p, 1.0);
  mv.xy += position.xy * max(0.03, -mv.z * uPixel * 1.6) * (0.5 + vHeat);
  gl_Position = projectionMatrix * mv;
}`;
const SPARK_FRAG = /* glsl */ `
varying float vHeat; varying vec2 vQ;
void main() {
  float r2 = dot(vQ, vQ);
  if (r2 > 1.0 || vHeat <= 0.0) discard;
  // hot sparks are yellow-orange, cooling to deep orange-red; never white
  vec3 c = mix(vec3(0.9, 0.16, 0.02), vec3(1.0, 0.55, 0.12), vHeat);
  gl_FragColor = vec4(c * exp(-r2 * 3.0) * vHeat * 1.7, 1.0);
}`;

/** opts.heightAt / opts.waterAt: your own ground (defaults to Pocket Weather's island),
 * so the same lightning drops into any scene. */
export function createLightning(scene, shared, opts = {}) {
  const heightAt = opts.heightAt || islandHeight, waterAt = opts.waterAt || islandWater;
  const group = new THREE.Group();
  scene.add(group);
  const add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
  const px = { value: 0.001 };
  const quad = new THREE.PlaneGeometry(2, 2);

  function makeBolt() {
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(MAX_V * 3), dir = new Float32Array(MAX_V * 3), info = new Float32Array(MAX_V * 4);
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aDir', new THREE.BufferAttribute(dir, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aInfo', new THREE.BufferAttribute(info, 4).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(MAX_V * 3), 1).setUsage(THREE.DynamicDrawUsage));
    g.setDrawRange(0, 0);
    const mat = new THREE.ShaderMaterial({ ...add, side: THREE.DoubleSide, vertexShader: BOLT_VERT, fragmentShader: BOLT_FRAG,
      uniforms: { uEnv: { value: new THREE.Vector4() }, uPixel: px, uWidth: { value: 0.34 }, uCore: { value: 0.035 } } });
    const ribbon = new THREE.Mesh(g, mat);
    ribbon.frustumCulled = false; ribbon.renderOrder = 12;
    const glow = (color, size) => {
      const m = new THREE.Mesh(quad, new THREE.ShaderMaterial({ ...add, vertexShader: GLOW_VERT, fragmentShader: GLOW_FRAG,
        uniforms: { uCenter: { value: new THREE.Vector3() }, uSize: { value: size }, uColor: { value: new THREE.Color(color) }, uI: { value: 0 } } }));
      m.frustumCulled = false; m.renderOrder = 12;
      return m;
    };
    const flash = glow(0xe8eeff, 5), cloudGlow = glow(0xc8d0ff, 14), emberGlow = glow(0xff6a1a, 3.2);
    // the scorch: a small grid laid on the ground where it strikes
    const sg = new THREE.PlaneGeometry(1, 1, 22, 22); sg.rotateX(-Math.PI / 2);
    const scorch = new THREE.Mesh(sg, new THREE.ShaderMaterial({ ...add, vertexShader: SCORCH_VERT, fragmentShader: SCORCH_FRAG,
      uniforms: { uOrigin: { value: new THREE.Vector3() }, uR: { value: 2.4 }, uI: { value: new THREE.Vector2() }, uSeed: { value: 0 } } }));
    scorch.frustumCulled = false; scorch.renderOrder = 11;
    const SP = 90;
    const spg = new THREE.InstancedBufferGeometry();
    spg.setIndex([0, 1, 2, 0, 2, 3]);
    spg.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    const seeds = new Float32Array(SP * 4);
    spg.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
    spg.instanceCount = SP;
    const sparks = new THREE.Mesh(spg, new THREE.ShaderMaterial({ ...add, vertexShader: SPARK_VERT, fragmentShader: SPARK_FRAG,
      uniforms: { uOrigin: { value: new THREE.Vector3() }, uAge: { value: 0 }, uPixel: px } }));
    sparks.frustumCulled = false; sparks.renderOrder = 12;
    const light = new THREE.PointLight(0xcfdcff, 0, 60, 1.4);
    // the orange of the burn lights the ground and rock round it for a while
    const emberLight = new THREE.PointLight(0xff5a14, 0, 9, 1.6);
    const all = new THREE.Group();
    all.add(ribbon, flash, cloudGlow, emberGlow, scorch, sparks, light, emberLight);
    all.visible = false;
    group.add(all);
    return { all, g, mat, flash, cloudGlow, emberGlow, emberLight, scorch, sparks, seeds, light, age: 99, strokes: [0, 0, 0, 0], strength: 1, onGround: true, start: new THREE.Vector3(), end: new THREE.Vector3() };
  }
  const pool = [makeBolt(), makeBolt()];

  // the channel: midpoint displacement, then forks off the trunk and off the forks
  function buildChannel(b, a, e) {
    const lines = [];
    const walk = (p0, p1, level, rough) => {
      let seg = [p0, p1];
      const steps = level === 0 ? 7 : level === 1 ? 5 : 4;
      for (let it = 0; it < steps; it++) {
        const next = [seg[0]];
        for (let i = 1; i < seg.length; i++) {
          const m = seg[i - 1].clone().add(seg[i]).multiplyScalar(0.5);
          const len = seg[i - 1].distanceTo(seg[i]);
          m.x += (Math.random() - 0.5) * len * rough; m.z += (Math.random() - 0.5) * len * rough; m.y += (Math.random() - 0.5) * len * 0.12;
          next.push(m, seg[i]);
        }
        seg = next;
      }
      lines.push({ seg, level });
      if (level < 2) {
        const n = level === 0 ? 4 + Math.floor(Math.random() * 3) : 1 + Math.floor(Math.random() * 2);
        for (let k = 0; k < n; k++) {
          const i = Math.floor(seg.length * (0.08 + Math.random() * (level === 0 ? 0.6 : 0.5)));
          const from = seg[i];
          const len = from.distanceTo(seg[seg.length - 1]) * (level === 0 ? 0.35 + Math.random() * 0.3 : 0.3 + Math.random() * 0.3);
          const out = new THREE.Vector3(Math.random() - 0.5, 0, Math.random() - 0.5).normalize().multiplyScalar(len * 0.7);
          walk(from, from.clone().add(out).add(new THREE.Vector3(0, -len * 0.75, 0)), level + 1, 0.5);
        }
      }
    };
    walk(a, e, 0, 0.42);
    const pos = b.g.attributes.position.array, dir = b.g.attributes.aDir.array, info = b.g.attributes.aInfo.array, idx = b.g.index.array;
    const top = a.y, span = Math.max(0.1, a.y - e.y);
    let v = 0, n = 0;
    const t = new THREE.Vector3();
    for (const { seg, level } of lines) {
      if (v + seg.length * 2 > MAX_V) break;
      const base = v;
      for (let i = 0; i < seg.length; i++) {
        const p = seg[i];
        t.copy(seg[Math.min(seg.length - 1, i + 1)]).sub(seg[Math.max(0, i - 1)]).normalize();
        const f = i / (seg.length - 1);
        const ws = level === 0 ? 1 : (level === 1 ? 0.5 : 0.28) * (1 - f * 0.7);
        const depth = Math.min(1, Math.max(0, (top - p.y) / span));
        for (const s of [-1, 1]) {
          pos.set([p.x, p.y, p.z], v * 3); dir.set([t.x, t.y, t.z], v * 3); info.set([s, ws, level, depth], v * 4); v++;
        }
        if (i < seg.length - 1) { const q = base + i * 2; idx.set([q, q + 1, q + 2, q + 1, q + 3, q + 2], n); n += 6; }
      }
    }
    for (const k of ['position', 'aDir', 'aInfo']) b.g.attributes[k].needsUpdate = true;
    b.g.index.needsUpdate = true;
    b.g.setDrawRange(0, n);
  }

  // the scorch grid follows the ground it lies on
  function layScorch(b, p) {
    const sp = b.scorch.geometry.attributes.position, r = 2.4;
    const src = b.scorch.userData.src || (b.scorch.userData.src = Float32Array.from(sp.array));
    for (let i = 0; i < sp.count; i++) {
      const x = p.x + src[i * 3] * 2 * r, z = p.z + src[i * 3 + 2] * 2 * r;
      sp.setXYZ(i, x, Math.max(heightAt(x, z), waterAt(x, z) ?? -99) + 0.04, z);
    }
    sp.needsUpdate = true;
    b.scorch.material.uniforms.uOrigin.value.copy(p);
    b.scorch.material.uniforms.uSeed.value = Math.random() * 9;
  }

  const env = (age, b) => {
    // each stroke: a sharp rise and an exponential fall; branches only really light on the first
    let trunk = 0;
    for (const ts of b.strokes) if (age >= ts) trunk = Math.max(trunk, Math.exp(-(age - ts) * 22) * (ts === 0 ? 1 : 0.8));
    const branch = age >= 0 ? Math.exp(-age * 16) + Math.max(0, trunk - 0.5) * 0.3 : 0;
    const after = age >= 0 ? Math.exp(-age * 2.6) * 0.5 * Math.min(1, age * 30) : 0;
    return { trunk, branch, after };
  };

  return {
    group,
    fire(start, end, strength = 1) {
      const b = pool.find((x) => x.age > 1.2) || pool[0];
      b.start.copy(start); b.end.copy(end);
      b.strength = THREE.MathUtils.clamp(strength, 0.3, 1.5);
      b.age = -0.075;                     // the leader takes a beat to reach the ground
      const n = Math.random() < 0.45 ? 4 : 3;
      b.strokes = [0, 0.085 + Math.random() * 0.05, 0, 99];
      b.strokes[2] = b.strokes[1] + 0.08 + Math.random() * 0.07;
      if (n > 3) b.strokes[3] = b.strokes[2] + 0.09 + Math.random() * 0.08;
      buildChannel(b, start, end);
      b.onGround = waterAt(end.x, end.z) === null;
      layScorch(b, end);
      for (let i = 0; i < b.seeds.length; i++) b.seeds[i] = Math.random();
      b.sparks.geometry.attributes.aSeed.needsUpdate = true;
      b.sparks.material.uniforms.uOrigin.value.copy(end);
      b.flash.material.uniforms.uCenter.value.copy(end).add(new THREE.Vector3(0, 0.6, 0));
      b.cloudGlow.material.uniforms.uCenter.value.copy(start).add(new THREE.Vector3(0, 1.5, 0));
      b.light.position.copy(end).add(new THREE.Vector3(0, 2.5, 0));
      b.emberLight.position.copy(end).add(new THREE.Vector3(0, 0.7, 0));
      b.emberGlow.material.uniforms.uCenter.value.copy(end).add(new THREE.Vector3(0, 0.35, 0));
      b.all.visible = true;
    },
    /** The brightest flash among the live bolts, 0..1.5. */
    update(dt, camera) {
      px.value = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) / Math.max(1, innerHeight);
      let flash = 0;
      for (const b of pool) {
        if (b.age > 9) { b.all.visible = false; continue; }
        b.age += dt;
        const { trunk, branch, after } = env(b.age, b);
        const lead = b.age < 0 ? (b.age + 0.075) / 0.075 : 1;
        const s = b.strength;
        b.mat.uniforms.uEnv.value.set(trunk * s, branch * s, after * s, lead);
        b.g.drawRange.count = b.age < 1.4 ? b.g.drawRange.count || 0 : 0;
        b.flash.material.uniforms.uI.value = trunk * s * 1.4;
        b.cloudGlow.material.uniforms.uI.value = (trunk * 0.9 + after * 0.6 + (b.age < 0 ? 0.25 : 0)) * s;
        b.light.intensity = trunk * s * 110;
        // the scorch: the flash, then embers cooling over a few seconds (none on water)
        const ember = b.onGround && b.age > 0 ? Math.exp(-b.age * 0.38) * Math.min(1, b.age * 8) : 0;
        // a flicker in the glow, as a fire's
        const flick = 0.8 + 0.2 * Math.sin(b.age * 31) * Math.sin(b.age * 17.3);
        b.emberGlow.material.uniforms.uI.value = ember * 0.9 * flick;
        b.emberLight.intensity = ember * 14 * flick;
        b.scorch.material.uniforms.uI.value.set(trunk * s, ember);
        b.sparks.visible = b.onGround && b.age > 0 && b.age < 1.4;
        b.sparks.material.uniforms.uAge.value = Math.max(0, b.age);
        flash = Math.max(flash, trunk * s);
      }
      return flash;
    },
  };
}
