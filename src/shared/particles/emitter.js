/**
 * GPU particle emitter: one InstancedMesh-style draw call for thousands of
 * particles, simulated entirely in the vertex shader from age (see maths.js
 * for the approach, after ShaderParticleEngine by squarefeet, MIT).
 *
 *   import { createGpuEmitter, PARTICLE_PRESETS } from '/src/shared/particles/emitter.js';
 *   const fx = createGpuEmitter({ capacity: 4000, ...PARTICLE_PRESETS.fire, map: glowTexture });
 *   scene.add(fx.object);
 *   fx.position.set(0, 0, 0);       // where new particles are born (world space)
 *   fx.rate = 300;                  // continuous emission per second (0 = only bursts)
 *   fx.burst(200);                  // a one-off burst at fx.position
 *   fx.burst(80, { at: [x, y, z], speed: [4, 8], color: ['#fff', '#8cf', '#36f', '#000'] });
 *   fx.update(dt);                  // each frame — time advances, new particles are written
 *
 * Options (all optional; values over life take a number, [start, end] or 4 keys):
 *   capacity, life [min, max] s, speed [min, max], shape { type: point|sphere|box|disc|cone, … },
 *   velocity [x, y, z] (added to shape direction × speed), accel [x, y, z], drag,
 *   size, opacity, color (4 colours), spin [min, max] rad/s, wiggle (m), sizeJitter 0–1,
 *   map (texture; a soft dot if none), frames { cols, rows, count, loops } for sprite sheets,
 *   blending 'additive' | 'normal', depthWrite, fog.
 *
 * Cost: only the slots written this frame are uploaded (addUpdateRange); the
 * GPU does the rest. Particles are camera-facing quads, so sizes are in world
 * units and there is no gl_PointSize cap.
 */
import * as THREE from 'three';
import { allocate, emitCount, keys4, rng, spawnShape } from './maths.js';

const VERT = /* glsl */ `
  attribute vec4 aSpawn;   // xyz birth position, w birth time
  attribute vec4 aVel;     // xyz launch velocity, w lifetime
  attribute vec4 aSeed;    // x size jitter, y start angle, z spin, w random
  attribute vec3 aTint;    // per-particle colour multiplier
  uniform float uTime, uDrag, uWiggle, uSizeJitter;
  uniform vec3 uAccel;
  uniform vec4 uSize, uOpacity, uFrames;
  uniform vec3 uColor0, uColor1, uColor2, uColor3;
  varying vec2 vUv;
  varying vec4 vColor;
  #include <fog_pars_vertex>

  float overLife(vec4 k, float t) {
    float x = clamp(t, 0.0, 1.0) * 3.0;
    float i = min(2.0, floor(x));
    float f = x - i;
    float a = i < 0.5 ? k.x : (i < 1.5 ? k.y : k.z);
    float b = i < 0.5 ? k.y : (i < 1.5 ? k.z : k.w);
    return mix(a, b, f);
  }
  vec3 colorOverLife(float t) {
    float x = clamp(t, 0.0, 1.0) * 3.0;
    if (x < 1.0) return mix(uColor0, uColor1, x);
    if (x < 2.0) return mix(uColor1, uColor2, x - 1.0);
    return mix(uColor2, uColor3, x - 2.0);
  }

  void main() {
    float age = uTime - aSpawn.w;
    float life = aVel.w;
    float t = age / life;
    float alive = step(0.0, age) * step(age, life);

    float g = uDrag > 1e-6 ? (1.0 - exp(-uDrag * age)) / uDrag : age;
    vec3 pos = aSpawn.xyz + aVel.xyz * g + 0.5 * uAccel * age * age;
    pos.x += sin(age * 3.0 + aSeed.w * 6.2831) * uWiggle * t;
    pos.z += cos(age * 2.3 + aSeed.w * 6.2831) * uWiggle * t;

    float size = overLife(uSize, t) * (1.0 + (aSeed.x - 0.5) * 2.0 * uSizeJitter) * alive;
    float ang = aSeed.y + aSeed.z * age;
    vec2 c = position.xy;
    c = vec2(c.x * cos(ang) - c.y * sin(ang), c.x * sin(ang) + c.y * cos(ang));

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    mvPosition.xy += c * size;
    gl_Position = projectionMatrix * mvPosition;

    // Sprite sheet: frame from life (uFrames = cols, rows, count, loops).
    vec2 suv = uv;
    if (uFrames.z > 1.0) {
      float f = floor(mod(clamp(t, 0.0, 0.9999) * uFrames.w, 1.0) * uFrames.z);
      float col = mod(f, uFrames.x);
      float row = floor(f / uFrames.x);
      suv = (suv + vec2(col, uFrames.y - 1.0 - row)) / uFrames.xy;
    }
    vUv = suv;
    vColor = vec4(colorOverLife(t) * aTint, overLife(uOpacity, t) * alive);
    #include <fog_vertex>
  }
`;

const FRAG = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uHasMap;
  varying vec2 vUv;
  varying vec4 vColor;
  #include <fog_pars_fragment>
  void main() {
    vec4 tex = uHasMap > 0.5 ? texture2D(uMap, vUv) : vec4(1.0, 1.0, 1.0, smoothstep(0.5, 0.0, length(vUv - 0.5)));
    vec4 col = vColor * tex;
    if (col.a < 0.003) discard;
    gl_FragColor = col;
    #include <fog_fragment>
    #include <colorspace_fragment>
  }
`;

export const PARTICLE_PRESETS = {
  fire: { life: [0.6, 1.2], speed: [0.4, 1.2], shape: { type: 'disc', radius: 0.35, lift: 3 }, accel: [0, 2.2, 0], drag: 1.2, size: [0.9, 0.7, 0.4, 0.1], opacity: [0, 1, 0.6, 0], color: ['#fff2b0', '#ffb030', '#ff4a10', '#401008'], spin: [-1.5, 1.5], sizeJitter: 0.35, blending: 'additive' },
  smoke: { life: [2.5, 4], speed: [0.3, 0.8], shape: { type: 'disc', radius: 0.3, lift: 4 }, accel: [0.3, 0.9, 0], drag: 0.6, size: [0.35, 0.8, 1.3, 1.8], opacity: [0, 0.4, 0.22, 0], color: ['#bdb8b0', '#8f8a84', '#6c6863', '#55524e'], spin: [-0.4, 0.4], wiggle: 0.4, sizeJitter: 0.3, blending: 'normal' },
  sparks: { life: [0.4, 1], speed: [4, 9], shape: { type: 'sphere', radius: 0.05 }, accel: [0, -9.8, 0], drag: 0.8, size: [0.12, 0.1, 0.06, 0], opacity: [1, 1, 0.8, 0], color: ['#ffffff', '#ffe08a', '#ff8a20', '#802000'], blending: 'additive' },
  magic: { life: [0.8, 1.6], speed: [0.5, 1.5], shape: { type: 'sphere', radius: 0.6, surface: true }, accel: [0, 0.8, 0], drag: 1.5, size: [0, 0.35, 0.25, 0], opacity: [0, 1, 0.8, 0], color: ['#ffffff', '#b9a0ff', '#6a8cff', '#2040a0'], spin: [-3, 3], wiggle: 0.3, blending: 'additive' },
  snow: { life: [6, 9], speed: [0, 0.2], shape: { type: 'box', size: [16, 0.5, 16] }, accel: [0, -0.15, 0], drag: 0.5, size: 0.08, opacity: [0, 0.9, 0.9, 0], color: '#ffffff', wiggle: 0.8, sizeJitter: 0.5, blending: 'normal' },
  fountain: { life: [1.4, 2], speed: [5, 6.5], shape: { type: 'cone', angle: 12, radius: 0.05 }, accel: [0, -9.8, 0], drag: 0, size: [0.12, 0.16, 0.16, 0.1], opacity: [0.9, 0.9, 0.7, 0], color: ['#e8fbff', '#9fdcff', '#5ab0ff', '#2a70d0'], blending: 'additive' }
};

const toColor = (c) => new THREE.Color(c);
const range = (v) => (Array.isArray(v) ? v : [v, v]);

export function createGpuEmitter(options = {}) {
  const o = { capacity: 2000, life: [1, 2], speed: [1, 2], shape: { type: 'point' }, velocity: [0, 0, 0], accel: [0, 0, 0], drag: 0, size: 0.3, opacity: [1, 1, 1, 0], color: '#ffffff', spin: [0, 0], wiggle: 0, sizeJitter: 0, map: null, frames: null, blending: 'additive', depthWrite: false, fog: false, seed: 7, ...options };
  const N = o.capacity;
  const quad = new THREE.PlaneGeometry(1, 1);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = quad.index;
  geo.setAttribute('position', quad.getAttribute('position'));
  geo.setAttribute('uv', quad.getAttribute('uv'));
  const attr = (name, size) => {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(N * size), size);
    a.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute(name, a);
    return a;
  };
  const aSpawn = attr('aSpawn', 4);
  const aVel = attr('aVel', 4);
  const aSeed = attr('aSeed', 4);
  const aTint = attr('aTint', 3);
  // Everything starts dead: born at -∞ with a tiny life.
  for (let i = 0; i < N; i++) { aSpawn.array[i * 4 + 3] = -1e9; aVel.array[i * 4 + 3] = 1e-3; aTint.array.fill(1, i * 3, i * 3 + 3); }
  geo.instanceCount = N;

  const colors = Array.isArray(o.color) ? (o.color.length === 4 ? o.color : o.color.length === 2 ? [o.color[0], o.color[0], o.color[1], o.color[1]] : [o.color[0], o.color[1], o.color[1], o.color[2] ?? o.color[1]]) : [o.color, o.color, o.color, o.color];
  const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
    uTime: { value: 0 },
    uDrag: { value: o.drag },
    uWiggle: { value: o.wiggle },
    uSizeJitter: { value: o.sizeJitter },
    uAccel: { value: new THREE.Vector3(...o.accel) },
    uSize: { value: new THREE.Vector4(...keys4(o.size)) },
    uOpacity: { value: new THREE.Vector4(...keys4(o.opacity)) },
    uFrames: { value: new THREE.Vector4(o.frames?.cols ?? 1, o.frames?.rows ?? 1, o.frames ? o.frames.count ?? o.frames.cols * o.frames.rows : 1, o.frames?.loops ?? 1) },
    uColor0: { value: toColor(colors[0]) }, uColor1: { value: toColor(colors[1]) }, uColor2: { value: toColor(colors[2]) }, uColor3: { value: toColor(colors[3]) },
    uMap: { value: o.map },
    uHasMap: { value: o.map ? 1 : 0 }
  }]);
  uniforms.uMap.value = o.map; // merge() clones textures; keep the caller's
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent: true,
    depthWrite: o.depthWrite,
    fog: o.fog,
    blending: o.blending === 'additive' ? THREE.AdditiveBlending : THREE.NormalBlending
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  mesh.name = 'gpu-emitter';

  const rand = rng(o.seed);
  const between = ([a, b]) => a + (b - a) * rand();
  let cursor = 0;
  let carry = 0;
  let time = 0;
  const position = new THREE.Vector3();
  const tint = new THREE.Color();
  const pending = [];

  function write(count, opts = {}) {
    const at = opts.at ?? position.toArray();
    const shape = opts.shape ?? o.shape;
    const speed = range(opts.speed ?? o.speed);
    const life = range(opts.life ?? o.life);
    const vel = opts.velocity ?? o.velocity;
    const spin = range(opts.spin ?? o.spin);
    if (opts.tint) tint.set(opts.tint); else tint.setRGB(1, 1, 1);
    const { slots, cursor: next } = allocate(cursor, count, N);
    for (const [start, len] of slots) {
      for (let i = start; i < start + len; i++) {
        const { offset, dir } = spawnShape(shape, rand);
        const s = between(speed);
        aSpawn.array.set([at[0] + offset[0], at[1] + offset[1], at[2] + offset[2], time + (opts.delay ?? 0) + rand() * (opts.stagger ?? 0)], i * 4);
        aVel.array.set([dir[0] * s + vel[0], dir[1] * s + vel[1], dir[2] * s + vel[2], between(life)], i * 4);
        aSeed.array.set([rand(), rand() * Math.PI * 2, between(spin), rand()], i * 4);
        aTint.array.set([tint.r, tint.g, tint.b], i * 3);
      }
      pending.push([start, len]);
    }
    cursor = next;
  }

  function flush() {
    if (!pending.length) return;
    for (const a of [aSpawn, aVel, aSeed, aTint]) {
      a.clearUpdateRanges();
      for (const [start, len] of pending) a.addUpdateRange(start * a.itemSize, len * a.itemSize);
      a.needsUpdate = true;
    }
    pending.length = 0;
  }

  const api = {
    object: mesh,
    material,
    position,
    rate: o.rate ?? 0,
    /** Emit `count` now (at api.position unless opts.at). opts: at, speed, life, velocity, shape, spin, tint, delay, stagger. */
    burst(count, opts) { write(count, opts); return api; },
    update(dt) {
      time += dt;
      uniforms.uTime.value = time;
      if (api.rate > 0) {
        const e = emitCount(api.rate, dt, carry);
        carry = e.carry;
        if (e.count) write(e.count);
      }
      flush();
    },
    /** Change values over life or physics at runtime. */
    set(patch) {
      if (patch.size != null) uniforms.uSize.value.set(...keys4(patch.size));
      if (patch.opacity != null) uniforms.uOpacity.value.set(...keys4(patch.opacity));
      if (patch.accel) uniforms.uAccel.value.set(...patch.accel);
      if (patch.drag != null) uniforms.uDrag.value = patch.drag;
      if (patch.wiggle != null) uniforms.uWiggle.value = patch.wiggle;
      if (patch.color) {
        const c = Array.isArray(patch.color) ? patch.color : [patch.color, patch.color, patch.color, patch.color];
        [0, 1, 2, 3].forEach((i) => uniforms[`uColor${i}`].value.set(c[Math.min(i, c.length - 1)]));
      }
      if (patch.map !== undefined) { uniforms.uMap.value = patch.map; uniforms.uHasMap.value = patch.map ? 1 : 0; }
      if (patch.frames !== undefined) {
        const f = patch.frames;
        uniforms.uFrames.value.set(f?.cols ?? 1, f?.rows ?? 1, f ? f.count ?? f.cols * f.rows : 1, f?.loops ?? 1);
      }
      if (patch.blending) material.blending = patch.blending === 'additive' ? THREE.AdditiveBlending : THREE.NormalBlending;
      Object.assign(o, patch);
      return api;
    },
    get time() { return time; },
    get capacity() { return N; },
    dispose() { geo.dispose(); quad.dispose(); material.dispose(); }
  };
  return api;
}
