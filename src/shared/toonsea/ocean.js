/**
 * createToonOcean — a cel-banded stylised sea for three.js (WebGL2, GLSL).
 *
 *  - GPU heightmap: each frame a full-screen pass writes the swell (height and
 *    analytic slope) into a half-float render target, one texel per sea vertex,
 *    centred on the camera. The sea grid samples it in its vertex shader; other
 *    shaders can ride the same waves with OCEAN_HEIGHT_GLSL.
 *  - CPU twin: heightAt / normalAt evaluate the same function (math.js) so
 *    floating things sit exactly on the surface the player sees.
 *  - Wake ping-pong: two render targets follow the boat; every frame the old
 *    foam is scrolled, spread a little, faded, and new foam is stamped along
 *    each emitter's path (emitWake) or as rings (splash).
 *  - Fragment: three cel bands from height + sun-facing slope, a drifting foam
 *    web (warped Voronoi edges), crest foam, sun/moon glints, shallow-water tint
 *    and animated shore foam lines from an island distance field, the wake,
 *    light pools (lighthouse beams), toon shadow receive, lightning flash, fog.
 *  - A flat horizon ring continues the sea to the sky with the same colours.
 *
 * Techniques after Robin Payot's Three.js ocean (MIT): heightmap render target
 * shared by the sea and the things riding it, a disc of animated sea plus an
 * extended horizon plane, sine-warped foam pattern, banded toon colour, a wake
 * trail behind the boat. Reimplemented from scratch; no textures are used.
 */
import * as THREE from 'three';
import { buildWaves, waveSample, waveHeight, waveMaxHeight, WAVE_COUNT, damp, angleDiff, headingVector } from './math.js';
import { QUALITY } from './quality.js';
import { PALETTES } from './palettes.js';

/** GLSL: the swell, with uniforms uWaveA/uWaveB/uWaveTime. Returns (h, dh/dx, dh/dz). */
export const SWELL_GLSL = /* glsl */ `
#define WAVE_N ${WAVE_COUNT}
uniform vec4 uWaveA[WAVE_N];
uniform vec4 uWaveB[WAVE_N];
uniform float uWaveTime;
vec3 seaSwell(vec2 p) {
  vec3 r = vec3(0.0);
  for (int i = 0; i < WAVE_N; i++) {
    vec4 A = uWaveA[i];
    vec4 B = uWaveB[i];
    float th = A.z * dot(A.xy, p) - B.x * uWaveTime + B.y;
    float s = max(0.5 + 0.5 * sin(th), 1e-4);   // pow(0, k) is undefined in GLSL: keep the base > 0
    float pw = pow(s, B.z);
    r.x += A.w * (pw - B.w);
    float g = A.w * B.z * (pw / s) * 0.5 * cos(th) * A.z;
    r.yz += g * A.xy;
  }
  return r;
}
`;

/** GLSL for other shaders: sample the ocean's heightmap. Needs uniforms from ocean.heightUniforms. */
export const OCEAN_HEIGHT_GLSL = /* glsl */ `
uniform sampler2D uOceanHeight;
uniform vec3 uOceanArea; // centre x, centre z, size
vec3 oceanSample(vec2 xz) {
  vec2 uv = (xz - uOceanArea.xy) / uOceanArea.z + 0.5;
  return texture2D(uOceanHeight, clamp(uv, 0.0, 1.0)).rgb;
}
float oceanHeight(vec2 xz) { return oceanSample(xz).r; }
`;

const NOISE_GLSL = /* glsl */ `
vec2 tsHash2(vec2 p) {
  p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
  return fract(sin(p) * 43758.5453);
}
float tsHash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 17351.37); }
// distance to the nearest Voronoi border (F2 - F1 style, cheap 3x3)
vec2 tsVoronoi(vec2 x, float t) {
  vec2 n = floor(x);
  vec2 f = fract(x);
  float d1 = 8.0;
  float d2 = 8.0;
  float id = 0.0;
  for (int j = -1; j <= 1; j++)
  for (int i = -1; i <= 1; i++) {
    vec2 g = vec2(float(i), float(j));
    vec2 o = tsHash2(n + g);
    o = 0.5 + 0.42 * sin(t + 6.2831 * o);
    vec2 r = g + o - f;
    float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; id = tsHash(n + g); }
    else if (d < d2) { d2 = d; }
  }
  return vec2(sqrt(d2) - sqrt(d1), id);
}
float tsValue(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(tsHash(i), tsHash(i + vec2(1, 0)), f.x), mix(tsHash(i + vec2(0, 1)), tsHash(i + vec2(1, 1)), f.x), f.y);
}
`;

const HEIGHT_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;
const HEIGHT_FRAG = /* glsl */ `
precision highp float;
${SWELL_GLSL}
uniform vec3 uArea; // centre x, z, size
varying vec2 vUv;
void main() {
  vec2 p = uArea.xy + (vUv - 0.5) * uArea.z;
  gl_FragColor = vec4(seaSwell(p), 1.0);
}
`;

const WAKE_FRAG = /* glsl */ `
precision highp float;
#define MAX_STAMPS 12
uniform sampler2D uPrev;
uniform vec2 uShift;
uniform vec2 uTexel;
uniform float uDecay;
uniform float uSpread;
uniform vec4 uStampA[MAX_STAMPS]; // segment a.xy, b.xy in uv
uniform vec4 uStampB[MAX_STAMPS]; // radius (uv), strength, ring (0/1), _
uniform int uStamps;
varying vec2 vUv;
float segDist(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-8), 0.0, 1.0);
  return length(pa - ba * h);
}
void main() {
  vec2 uv = vUv + uShift;
  float inside = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
  float c = texture2D(uPrev, uv).r;
  float n = texture2D(uPrev, uv + vec2(uTexel.x, 0.0)).r + texture2D(uPrev, uv - vec2(uTexel.x, 0.0)).r
          + texture2D(uPrev, uv + vec2(0.0, uTexel.y)).r + texture2D(uPrev, uv - vec2(0.0, uTexel.y)).r;
  float foam = mix(c, n * 0.25, uSpread) * uDecay * inside;
  for (int i = 0; i < MAX_STAMPS; i++) {
    if (i >= uStamps) break;
    vec4 A = uStampA[i];
    vec4 B = uStampB[i];
    float d = segDist(vUv, A.xy, A.zw);
    float s = B.z > 0.5 ? (1.0 - smoothstep(0.0, B.x * 0.25, abs(d - B.x))) : (1.0 - smoothstep(B.x * 0.35, B.x, d));
    foam = max(foam, s * B.y);
  }
  gl_FragColor = vec4(min(foam, 1.6), 0.0, 0.0, 1.0);
}
`;

const SEA_VERT = /* glsl */ `
#include <common>
#include <shadowmap_pars_vertex>
uniform sampler2D uHeight;
uniform vec3 uHmArea;
uniform vec3 uSeaArea; // centre x, z, radius
varying vec3 vWorld;
varying float vFade;
void main() {
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  float fade = 1.0;
#ifndef SEA_FLAT
  float r = distance(worldPosition.xz, uSeaArea.xy);
  fade = 1.0 - smoothstep(uSeaArea.z * 0.6, uSeaArea.z * 0.94, r);
  vec3 hm = texture2D(uHeight, (worldPosition.xz - uHmArea.xy) / uHmArea.z + 0.5).rgb;
  worldPosition.y += hm.r * fade;
  vec3 transformedNormal = normalize((viewMatrix * vec4(-hm.g * fade, 1.0, -hm.b * fade, 0.0)).xyz);
#else
  vec3 transformedNormal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
#endif
  vWorld = worldPosition.xyz;
  vFade = fade;
  #include <shadowmap_vertex>
  gl_Position = projectionMatrix * viewMatrix * worldPosition;
}
`;

const SEA_FRAG = /* glsl */ `
#include <common>
#include <bsdfs>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
${SWELL_GLSL}
${NOISE_GLSL}
#define MAX_POOLS 8
uniform vec3 uDeep, uMid, uLit, uShallow, uFoam, uFog, uSun, uShadowTint, uPoolColor;
uniform vec3 uSunDir;
uniform vec3 uSeaArea;
uniform vec3 uWakeArea;
uniform sampler2D uWake;
uniform sampler2D uShore;
uniform vec4 uShoreArea; // min x, min z, size x, size z
uniform vec2 uShoreRange; // distance at byte 0 and at byte 255
uniform float uHasShore;
uniform float uTime, uAmpMax, uFlash, uFogDensity, uFoamAmount, uGlint, uWebScale, uDetailFar;
uniform vec2 uDrift;
uniform vec4 uPools[MAX_POOLS]; // x, z, angle (compass), range
uniform int uPoolCount;
varying vec3 vWorld;
varying float vFade;

float aaStep(float edge, float x) {
  float w = max(fwidth(x), 1e-4) * 0.75;
  return smoothstep(edge - w, edge + w, x);
}

void main() {
  vec2 p = vWorld.xz;
  float dist = distance(cameraPosition.xz, p);
#ifdef SEA_FLAT
  if (distance(p, uSeaArea.xy) < uSeaArea.z - 2.0) discard;
  vec3 sw = vec3(0.0);
#else
  if (distance(p, uSeaArea.xy) > uSeaArea.z) discard;
  vec3 sw = seaSwell(p) * vFade;
#endif
  vec3 n = normalize(vec3(-sw.y, 1.0, -sw.z));
  float detail = 1.0 - smoothstep(uDetailFar * 0.45, uDetailFar, dist);

  // shore distance field
  float shoreD = 1e3;
  if (uHasShore > 0.5) {
    vec2 suv = (p - uShoreArea.xy) / uShoreArea.zw;
    if (suv.x > 0.0 && suv.y > 0.0 && suv.x < 1.0 && suv.y < 1.0)
      shoreD = mix(uShoreRange.x, uShoreRange.y, texture2D(uShore, suv).r);
  }

  // --- cel bands: height + slope toward the sun
  float hN = sw.x / max(uAmpMax, 1e-3);
  vec3 sunFlat = normalize(vec3(uSunDir.x, 0.0, uSunDir.z) + 1e-4);
  float slope = dot(n.xz, sunFlat.xz) * 2.4;
  float shade = hN * 0.75 + slope;
  vec3 col = mix(uDeep, uMid, aaStep(-0.32, shade));
  col = mix(col, uLit, aaStep(0.5, shade) * 0.7);
  // far water settles to one even tone (the horizon ring uses the same)
  col = mix(mix(uDeep, uMid, 0.6), col, detail);

  // --- drifting foam web: sine-warped Voronoi borders (two scales on high)
  float web = 0.0;
  float cellDark = 0.0;
#ifndef SEA_FLAT
  if (detail > 0.0) {
    vec2 q = p * uWebScale + uDrift;
    q.y += 0.06 * (sin(q.x * 3.1 + uTime * 0.35) + sin(q.x * 4.7 + uTime * 0.9)) ;
    q.x += 0.11 * (sin(q.y * 3.9 + uTime * 0.5) + sin(q.y * 6.6 + uTime * 0.7));
    vec2 v = tsVoronoi(q, uTime * 0.25);
    float wobble = tsValue(q * 1.7 + uTime * 0.05);
    float thick = 0.012 + 0.03 * wobble;
    web = (1.0 - aaStep(thick, v.x)) * smoothstep(0.3, 0.58, wobble) * smoothstep(0.36, 0.6, tsValue(q * 0.8 + 3.7));
    cellDark = step(0.8, v.y);
  #if FOAM_LAYERS > 1
    vec2 v2 = tsVoronoi(q * 2.3 + 7.1, uTime * 0.4);
    web = max(web, (1.0 - aaStep(0.015 + 0.02 * wobble, v2.x)) * 0.5 * smoothstep(0.45, 0.8, wobble));
  #endif
    web *= detail * uFoamAmount;
    // crest foam on the highest crests
    float crest = aaStep(0.6, hN) * aaStep(0.58, tsValue(p * 0.7 + uDrift * 4.0));
    web = max(web, crest * detail * 0.9);
  }
#endif
  col = mix(col, uDeep * 0.94, cellDark * 0.2 * detail);

  // --- shore: shallow tint, contact foam and lines running to the beach
  if (shoreD < 40.0) {
    float sh = 1.0 - smoothstep(0.0, 16.0, shoreD);
    col = mix(col, uShallow, sh * 0.8);
    float wob = tsValue(p * 0.35 + uTime * 0.2);
    float contact = 1.0 - aaStep(1.3 + 1.2 * wob + 0.5 * sin(uTime * 1.3 + p.x * 0.2), shoreD);
    float ph = fract(shoreD * 0.16 + uTime * 0.22 + wob * 0.25);
    float lines = aaStep(0.86, ph) * (1.0 - aaStep(0.95, ph)) * (1.0 - smoothstep(3.0, 13.0, shoreD));
    lines *= step(0.35, tsValue(p * 0.25 + vec2(uTime * 0.05, 0.0)));
    web = max(web, max(contact, lines * 0.9));
  }

#ifndef SEA_FLAT
  // --- wake (ping-pong foam buffer)
  vec2 wuv = (p - uWakeArea.xy) / uWakeArea.z + 0.5;
  if (wuv.x > 0.0 && wuv.y > 0.0 && wuv.x < 1.0 && wuv.y < 1.0) {
    float w = texture2D(uWake, wuv).r;
    float br = tsValue(p * 1.3 + uTime * 0.5) * 0.65 + tsValue(p * 3.7 - uTime * 0.3) * 0.35;
    // lighter churned water inside, foam lines along the spreading edges, broken foam where it is fresh
    col = mix(col, uLit, smoothstep(0.04, 0.3, w) * 0.2);
    float edge = aaStep(0.14, w) * (1.0 - aaStep(0.21, w)) * step(0.45, br);
    float fresh = aaStep(0.58, w * (0.3 + 0.9 * br));
    web = max(web, max(edge * 0.9, fresh));
  }
#endif

  col = mix(col, uFoam, clamp(web, 0.0, 1.0));

  // --- sun or moon glint: small twinkling sparkles in the reflection path
#ifndef SEA_FLAT
  if (uGlint > 0.0 && detail > 0.0) {
    vec3 vdir = normalize(cameraPosition - vWorld);
    float sp = dot(reflect(-vdir, n), uSunDir);
    float path = smoothstep(0.92, 0.995, sp);
    if (path > 0.0) {
      vec2 gp = p * 1.4 + uDrift * 12.0;
      vec2 gc = floor(gp);
      vec2 o = tsHash2(gc) - 0.5;
      float tw = 0.5 + 0.5 * sin(uTime * 3.5 + tsHash(gc) * 30.0);
      float dm = (1.0 - aaStep(0.025 + 0.07 * path * tw, length(fract(gp) - 0.5 - o * 0.6))) * step(0.45, tsHash(gc + 1.7));
      col = mix(col, uSun, dm * path * uGlint * detail * (1.0 - clamp(web, 0.0, 1.0)));
    }
  }
#endif

  // --- light pools: lighthouse beams sweeping the water
  for (int i = 0; i < MAX_POOLS; i++) {
    if (i >= uPoolCount) break;
    vec4 L = uPools[i];
    vec2 d = p - L.xy;
    float r = length(d);
    float a = atan(d.x, -d.y);
    float da = abs(mod(a - L.z + 3.14159265, 6.2831853) - 3.14159265);
    da = min(da, abs(da - 3.14159265));
    float halfW = 0.045 + 1.2 / max(r, 1.0);
    float wedge = 1.0 - smoothstep(halfW * 0.35, halfW, da);
    float fall = (1.0 - smoothstep(L.w * 0.2, L.w, r)) * smoothstep(4.0, 16.0, r);
    float lit = wedge * fall;
    // a soft pool on the water, and the foam inside it catching the light
    col += uPoolColor * lit * (0.22 + 0.4 * clamp(web, 0.0, 1.0));
  }

  // --- toon shadow receive
  float sm = getShadowMask();
  col = mix(col * (uShadowTint * 0.7 + 0.25), col, sm);

  col += uFlash * vec3(0.55, 0.6, 0.78);

  float f = 1.0 - exp(-pow(uFogDensity * dist, 2.0));
  col = mix(col, uFog, clamp(f, 0.0, 1.0));
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

function makeRT(size, type) {
  return new THREE.WebGLRenderTarget(size, size, {
    type, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, stencilBuffer: false, generateMipmaps: false, wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping
  });
}

/**
 * Bake an island distance function to an R8 texture (signed metres, clamped).
 * @param {(x:number, z:number) => number} distance  >0 in water, <0 on land
 * @param {[number, number, number, number]} bounds  minX, minZ, maxX, maxZ
 */
export function bakeShoreTexture(distance, bounds, resolution = 768, range = [-12, 52]) {
  const [x0, z0, x1, z1] = bounds;
  const n = resolution;
  const data = new Uint8Array(n * n);
  for (let j = 0; j < n; j++) {
    const z = z0 + ((j + 0.5) / n) * (z1 - z0);
    for (let i = 0; i < n; i++) {
      const x = x0 + ((i + 0.5) / n) * (x1 - x0);
      const d = distance(x, z);
      data[j * n + i] = Math.round(Math.min(1, Math.max(0, (d - range[0]) / (range[1] - range[0]))) * 255);
    }
  }
  const tex = new THREE.DataTexture(data, n, n, THREE.RedFormat, THREE.UnsignedByteType);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return { texture: tex, area: new THREE.Vector4(x0, z0, x1 - x0, z1 - z0), range: new THREE.Vector2(range[0], range[1]) };
}

/**
 * @param {object} o
 * @param {THREE.WebGLRenderer} o.renderer
 * @param {THREE.Scene} [o.scene]       added to it when given
 * @param {object} [o.quality]          a QUALITY tier (quality.js)
 * @param {object} [o.palette]          a palette (palettes.js)
 * @param {number} [o.amplitude=0.55]   swell scale in metres
 * @param {{ windFrom?: number, strength?: number }} [o.wind]
 * @param {{ distance: Function, bounds: number[], resolution?: number }} [o.shore]
 * @param {number} [o.fogDensity=0.0016]
 */
export function createToonOcean({ renderer, scene, quality = QUALITY.high, palette = PALETTES.day, amplitude = 0.55, wind = {}, shore = null, fogDensity = 0.0016 } = {}) {
  const q = quality;
  const seg = q.seaSegments;
  const size = q.seaSize;
  const cell = size / seg;
  const radius = size * 0.5;
  const hmN = seg + 1;
  const hmSize = size * (hmN / seg);
  const floatType = THREE.HalfFloatType;

  // ---- sea state
  const state = {
    time: 0,
    windFrom: wind.windFrom ?? 0,
    windTarget: wind.windFrom ?? 0,
    strength: wind.strength ?? 0.6,
    strengthTarget: wind.strength ?? 0.6,
    baseAmplitude: amplitude,
    waves: null,
    ampMax: 1
  };
  const waveA = Array.from({ length: WAVE_COUNT }, () => new THREE.Vector4());
  const waveB = Array.from({ length: WAVE_COUNT }, () => new THREE.Vector4());
  const waveUniforms = { uWaveA: { value: waveA }, uWaveB: { value: waveB }, uWaveTime: { value: 0 } };
  function rebuildWaves() {
    const amp = state.baseAmplitude * (0.45 + 0.8 * state.strength);
    state.waves = buildWaves({ windAngle: state.windFrom + Math.PI, amplitude: amp, choppiness: 0.7 + 0.5 * state.strength });
    state.ampMax = waveMaxHeight(state.waves);
    state.waves.forEach((w, i) => {
      waveA[i].set(w.dx, w.dz, w.k, w.amp);
      waveB[i].set(w.omega, w.phase, w.sharp, w.mean);
    });
  }
  rebuildWaves();

  // ---- GPU heightmap pass
  const quad = new THREE.PlaneGeometry(2, 2);
  const fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const hmRT = makeRT(hmN, floatType);
  hmRT.texture.minFilter = hmRT.texture.magFilter = THREE.LinearFilter;
  const hmArea = new THREE.Vector3(0, 0, hmSize);
  const hmMat = new THREE.ShaderMaterial({ vertexShader: HEIGHT_VERT, fragmentShader: HEIGHT_FRAG, uniforms: { ...waveUniforms, uArea: { value: hmArea } }, depthTest: false, depthWrite: false });
  const hmScene = new THREE.Scene();
  hmScene.add(new THREE.Mesh(quad, hmMat));

  // ---- wake ping-pong
  const wN = q.wake;
  const wakeSize = q.wakeSize;
  let wakeA = makeRT(wN, floatType);
  let wakeB = makeRT(wN, floatType);
  const MAX_STAMPS = 12;
  const stampA = Array.from({ length: MAX_STAMPS }, () => new THREE.Vector4());
  const stampB = Array.from({ length: MAX_STAMPS }, () => new THREE.Vector4());
  const wakeArea = new THREE.Vector3(0, 0, wakeSize);
  const wakeMat = new THREE.ShaderMaterial({
    vertexShader: HEIGHT_VERT, fragmentShader: WAKE_FRAG, depthTest: false, depthWrite: false,
    uniforms: { uPrev: { value: wakeA.texture }, uShift: { value: new THREE.Vector2() }, uTexel: { value: new THREE.Vector2(1 / wN, 1 / wN) }, uDecay: { value: 0.99 }, uSpread: { value: 0.2 }, uStampA: { value: stampA }, uStampB: { value: stampB }, uStamps: { value: 0 } }
  });
  const wakeScene = new THREE.Scene();
  wakeScene.add(new THREE.Mesh(quad, wakeMat));
  const emitters = new Map();
  const pending = [];
  for (const rt of [wakeA, wakeB]) {
    renderer.setRenderTarget(rt);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
  }
  renderer.setRenderTarget(null);

  // ---- shore field
  let shoreTex = new THREE.DataTexture(new Uint8Array([255]), 1, 1, THREE.RedFormat, THREE.UnsignedByteType);
  shoreTex.needsUpdate = true;
  let shoreArea = new THREE.Vector4(0, 0, 1, 1);
  let shoreRange = new THREE.Vector2(0, 1);
  let hasShore = 0;
  let shoreFn = null;
  let seaMat = null;
  let flatMat = null;
  function setShore({ distance, bounds, resolution = 768, range }) {
    const baked = bakeShoreTexture(distance, bounds, resolution, range);
    shoreTex = baked.texture;
    shoreArea = baked.area;
    shoreRange = baked.range;
    hasShore = 1;
    shoreFn = distance;
    for (const m of [seaMat, flatMat]) {
      if (!m) continue;
      m.uniforms.uShore.value = shoreTex;
      m.uniforms.uShoreArea.value = shoreArea;
      m.uniforms.uShoreRange.value = shoreRange;
      m.uniforms.uHasShore.value = 1;
    }
  }

  // ---- sea material
  const pools = Array.from({ length: 8 }, () => new THREE.Vector4());
  const seaArea = new THREE.Vector3(0, 0, radius);
  const col = (k) => new THREE.Color(palette[k]);
  function seaUniforms() {
    return THREE.UniformsUtils.merge([THREE.UniformsLib.lights, {
      uDeep: { value: col('seaDeep') }, uMid: { value: col('seaMid') }, uLit: { value: col('seaLit') }, uShallow: { value: col('seaShallow') },
      uFoam: { value: col('foam') }, uFog: { value: col('fog') }, uSun: { value: col('sun') }, uShadowTint: { value: col('shadowTint') }, uPoolColor: { value: new THREE.Color('#ffe7a8') },
      uSunDir: { value: new THREE.Vector3(0.3, 0.6, -0.4).normalize() },
      uSeaArea: { value: seaArea }, uWakeArea: { value: wakeArea }, uWake: { value: null }, uHeight: { value: null }, uHmArea: { value: hmArea },
      uShore: { value: shoreTex }, uShoreArea: { value: shoreArea }, uShoreRange: { value: shoreRange }, uHasShore: { value: hasShore },
      uTime: { value: 0 }, uAmpMax: { value: 1 }, uFlash: { value: 0 }, uFogDensity: { value: fogDensity }, uFoamAmount: { value: 1 }, uGlint: { value: 1 }, uWebScale: { value: 0.068 }, uDetailFar: { value: 230 },
      uDrift: { value: new THREE.Vector2() }, uPools: { value: pools }, uPoolCount: { value: 0 }
    }]);
  }
  function makeSeaMaterial(flat) {
    const u = seaUniforms();
    // keep shared objects shared (merge clones them)
    Object.assign(u, waveUniforms);
    u.uSeaArea.value = seaArea;
    u.uWakeArea.value = wakeArea;
    u.uHmArea.value = hmArea;
    u.uPools.value = pools;
    return new THREE.ShaderMaterial({
      vertexShader: SEA_VERT, fragmentShader: SEA_FRAG, uniforms: u, lights: true,
      defines: { FOAM_LAYERS: q.foamLayers ?? 1, ...(flat ? { SEA_FLAT: 1 } : {}) }
    });
  }
  seaMat = makeSeaMaterial(false);
  flatMat = makeSeaMaterial(true);
  if (shore) setShore(shore);

  const seaGeo = new THREE.PlaneGeometry(size, size, seg, seg);
  seaGeo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(seaGeo, seaMat);
  mesh.frustumCulled = false;
  mesh.receiveShadow = q.shadows;
  mesh.name = 'toonOcean';
  mesh.renderOrder = 2; // after any sea mask (renderOrder 1), so hulls stay dry inside
  const flatGeo = new THREE.PlaneGeometry(24000, 24000, 1, 1);
  flatGeo.rotateX(-Math.PI / 2);
  const horizon = new THREE.Mesh(flatGeo, flatMat);
  horizon.position.y = -0.03;
  horizon.frustumCulled = false;
  horizon.receiveShadow = false;
  horizon.name = 'toonOceanHorizon';
  horizon.renderOrder = 2;
  const group = new THREE.Group();
  group.add(mesh, horizon);
  scene?.add(group);

  // ---- palette
  function setPalette(pal) {
    for (const m of [seaMat, flatMat]) {
      const u = m.uniforms;
      u.uDeep.value.set(pal.seaDeep);
      u.uMid.value.set(pal.seaMid);
      u.uLit.value.set(pal.seaLit);
      u.uShallow.value.set(pal.seaShallow);
      u.uFoam.value.set(pal.foam);
      u.uFog.value.set(pal.fog);
      u.uSun.value.set(pal.sun);
      u.uShadowTint.value.set(pal.shadowTint);
      const el = (pal.sunElevation * Math.PI) / 180;
      const az = (pal.sunAzimuth * Math.PI) / 180;
      u.uSunDir.value.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).normalize();
      u.uGlint.value = 1 - 0.65 * pal.moon;
    }
  }
  setPalette(palette);

  // ---- per-frame
  const drift = new THREE.Vector2();
  let lastWakeCenter = null;
  function update(dt, camera, focus) {
    dt = Math.min(dt, 0.1);
    state.time += dt;
    // wind eases: direction slowly (a fast swing would race the far waves), strength faster
    const dA = angleDiff(state.windFrom, state.windTarget);
    const changed = Math.abs(dA) > 1e-4 || Math.abs(state.strength - state.strengthTarget) > 1e-4;
    if (changed) {
      state.windFrom += Math.sign(dA) * Math.min(Math.abs(dA), 0.06 * dt);
      state.strength = damp(state.strength, state.strengthTarget, 0.35, dt);
      rebuildWaves();
    }
    waveUniforms.uWaveTime.value = state.time;
    const down = headingVector(state.windFrom + Math.PI);
    drift.x += down.x * dt * 0.02 * (0.5 + state.strength);
    drift.y += down.z * dt * 0.02 * (0.5 + state.strength);

    // follow the camera, snapped to the grid so the vertices never swim
    const cx = Math.round(camera.position.x / cell) * cell;
    const cz = Math.round(camera.position.z / cell) * cell;
    mesh.position.set(cx, 0, cz);
    horizon.position.set(cx, -0.03, cz);
    seaArea.set(cx, cz, radius);
    hmArea.set(cx, cz, hmSize);

    const prevRT = renderer.getRenderTarget();
    const prevAuto = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(hmRT);
    renderer.render(hmScene, fsCam);

    // wake: recentre on the focus (snapped to texels), scroll, fade, stamp
    const f = focus ?? camera.position;
    const wt = wakeSize / wN;
    const wx = Math.round(f.x / wt) * wt;
    const wz = Math.round(f.z / wt) * wt;
    const u = wakeMat.uniforms;
    if (lastWakeCenter) u.uShift.value.set((wx - lastWakeCenter.x) / wakeSize, (wz - lastWakeCenter.z) / wakeSize);
    else u.uShift.value.set(0, 0);
    lastWakeCenter = { x: wx, z: wz };
    wakeArea.set(wx, wz, wakeSize);
    u.uDecay.value = Math.exp(-dt / 6.5);
    // spread is per texel: keep it the same in metres whatever the buffer resolution
    u.uSpread.value = Math.min(0.45, 0.16 * dt * 60 * Math.min(1, (0.7 / wt) ** 2));
    const toUv = (x, z) => [(x - wx) / wakeSize + 0.5, (z - wz) / wakeSize + 0.5];
    let n = 0;
    for (const s of pending.splice(0)) {
      if (n >= MAX_STAMPS) break;
      const [ax, az] = toUv(s.ax, s.az);
      const [bx, bz] = toUv(s.bx, s.bz);
      stampA[n].set(ax, az, bx, bz);
      stampB[n].set(s.radius / wakeSize, s.strength, s.ring ? 1 : 0, 0);
      n++;
    }
    u.uStamps.value = n;
    u.uPrev.value = wakeA.texture;
    renderer.setRenderTarget(wakeB);
    renderer.render(wakeScene, fsCam);
    [wakeA, wakeB] = [wakeB, wakeA];
    renderer.setRenderTarget(prevRT);
    renderer.autoClear = prevAuto;

    for (const m of [seaMat, flatMat]) {
      m.uniforms.uTime.value = state.time;
      m.uniforms.uAmpMax.value = state.ampMax;
      m.uniforms.uDrift.value.copy(drift);
      m.uniforms.uWake.value = wakeA.texture;
      m.uniforms.uHeight.value = hmRT.texture;
    }
  }

  /**
   * Leave foam along an emitter's path this frame (call once per frame per emitter).
   * @param {string} id  any key (e.g. 'stern')
   */
  function emitWake(id, x, z, strength = 1, radius = 1.2) {
    const last = emitters.get(id);
    const ax = last && Math.hypot(last.x - x, last.z - z) < 12 ? last.x : x;
    const az = last && Math.hypot(last.x - x, last.z - z) < 12 ? last.z : z;
    emitters.set(id, { x, z });
    if (strength <= 0.01) return;
    pending.push({ ax, az, bx: x, bz: z, radius, strength, ring: false });
  }
  /** A foam disc (ring = false) or ring (ring = true) at a point — splashes, strikes, pickups. */
  function splash(x, z, radius = 3, strength = 1, ring = true) {
    pending.push({ ax: x, az: z, bx: x, bz: z, radius, strength, ring });
  }

  /** Light pools: [{ x, z, angle (compass rad), range (m) }] — up to 8 beams on the water. */
  function setLightPools(list, color) {
    const k = Math.min(list.length, 8);
    for (let i = 0; i < k; i++) pools[i].set(list[i].x, list[i].z, list[i].angle, list[i].range ?? 200);
    for (const m of [seaMat, flatMat]) {
      m.uniforms.uPoolCount.value = k;
      if (color) m.uniforms.uPoolColor.value.set(color);
    }
  }
  function setFlash(v) {
    seaMat.uniforms.uFlash.value = flatMat.uniforms.uFlash.value = v;
  }
  function setWind(windFrom, strength) {
    state.windTarget = windFrom;
    if (strength != null) state.strengthTarget = strength;
  }
  function setFog(density) {
    seaMat.uniforms.uFogDensity.value = flatMat.uniforms.uFogDensity.value = density;
  }

  const heightAt = (x, z) => waveHeight(state.waves, x, z, state.time) * edgeFade(x, z);
  function edgeFade(x, z) {
    const r = Math.hypot(x - seaArea.x, z - seaArea.y);
    const a = radius * 0.6;
    const b = radius * 0.94;
    const t = Math.min(1, Math.max(0, (r - a) / (b - a)));
    return 1 - t * t * (3 - 2 * t);
  }
  function normalAt(x, z, out = new THREE.Vector3()) {
    const s = waveSample(state.waves, x, z, state.time);
    const k = edgeFade(x, z);
    return out.set(-s.dx * k, 1, -s.dz * k).normalize();
  }
  const sample = (x, z) => {
    const s = waveSample(state.waves, x, z, state.time);
    const k = edgeFade(x, z);
    return { h: s.h * k, dx: s.dx * k, dz: s.dz * k };
  };

  return {
    mesh, horizon, group, state, update, heightAt, normalAt, sample, setWind, setPalette, setFlash, setFog, setLightPools, setShore, emitWake, splash,
    shoreDistance: (x, z) => (shoreFn ? shoreFn(x, z) : Infinity),
    get heightTexture() { return hmRT.texture; },
    get wakeTexture() { return wakeA.texture; },
    /** Uniforms to merge into a ShaderMaterial that includes OCEAN_HEIGHT_GLSL. */
    heightUniforms: { uOceanHeight: { get value() { return hmRT.texture; } }, uOceanArea: { value: hmArea } },
    materials: { sea: seaMat, horizon: flatMat },
    get windFrom() { return state.windFrom; },
    get strength() { return state.strength; },
    get amplitude() { return state.ampMax; },
    dispose() {
      hmRT.dispose(); wakeA.dispose(); wakeB.dispose(); seaGeo.dispose(); flatGeo.dispose(); seaMat.dispose(); flatMat.dispose(); hmMat.dispose(); wakeMat.dispose(); quad.dispose(); shoreTex.dispose();
      group.removeFromParent();
    }
  };
}
