/**
 * The Wind Waker ocean: one big plane whose vertices are displaced by four
 * travelling sine waves, shaded with a custom shader that bands the height
 * into cel tones (the stepped water of the game), whites out the crests with
 * value-noise foam, draws a wake ring around the boat and fades into the fog.
 * `heightAt` is the same wave sum on the CPU, so the boat rides exactly what
 * the eye sees.
 */
import * as THREE from 'three';

export const WAVES = [
  { dx: 1.0, dz: 0.35, freq: 0.16, amp: 0.34, speed: 1.1 },
  { dx: -0.6, dz: 1.0, freq: 0.23, amp: 0.22, speed: 1.5 },
  { dx: 0.9, dz: -0.8, freq: 0.41, amp: 0.11, speed: 2.1 },
  { dx: -0.3, dz: -0.9, freq: 0.73, amp: 0.06, speed: 2.8 },
];

export function heightAt(x, z, t) {
  let h = 0;
  for (const w of WAVES) {
    h += Math.sin((x * w.dx + z * w.dz) * w.freq + t * w.speed) * w.amp;
  }
  return h;
}

const VERT = /* glsl */`
uniform float uTime;
varying float vHeight;
varying vec3 vWorld;
varying vec3 vView;
float waveH(vec2 p, float t) {
  float h = 0.0;
  h += sin(dot(p, vec2(1.0, 0.35)) * 0.16 + t * 1.1) * 0.34;
  h += sin(dot(p, vec2(-0.6, 1.0)) * 0.23 + t * 1.5) * 0.22;
  h += sin(dot(p, vec2(0.9, -0.8)) * 0.41 + t * 2.1) * 0.11;
  h += sin(dot(p, vec2(-0.3, -0.9)) * 0.73 + t * 2.8) * 0.06;
  return h;
}
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  float h = waveH(world.xz, uTime);
  world.y += h;
  vHeight = h;
  vWorld = world.xyz;
  vec4 mv = viewMatrix * world;
  vView = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = /* glsl */`
uniform float uTime;
uniform vec3 uBoat;
uniform vec3 uFogColor;
uniform float uFogNear;
uniform float uFogFar;
varying float vHeight;
varying vec3 vWorld;
varying vec3 vView;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  // the game's stepped water: quantise the wave height into cel bands, with
  // a slow noise shifting the bands so the surface breaks into the irregular
  // blue cells of the reference's patchwork sea
  float cells = noise(vWorld.xz * 0.085 + vec2(3.7, 9.1));
  float band = floor(clamp(vHeight * 1.5 + 0.5 + (cells - 0.5) * 0.55, 0.0, 0.999) * 4.0) / 4.0;
  vec3 deep = vec3(0.043, 0.235, 0.52);
  vec3 mid = vec3(0.086, 0.42, 0.68);
  vec3 light = vec3(0.24, 0.62, 0.82);
  vec3 col = mix(deep, mid, smoothstep(0.0, 0.5, band));
  col = mix(col, light, smoothstep(0.5, 1.0, band));
  // the foam web: ridged noise sharpened to thin white lines drifting with
  // the swell, denser near the crests — the reference's white net on blue
  float ridge = 1.0 - abs(noise(vWorld.xz * 0.18 + vec2(uTime * 0.05, -uTime * 0.04)) * 2.0 - 1.0);
  float web = pow(ridge, 14.0) * (0.2 + 0.8 * smoothstep(-0.1, 0.35, vHeight));
  col = mix(col, vec3(0.96, 0.99, 1.0), clamp(web, 0.0, 1.0) * 0.85);
  // a little sun sparkle on the crests
  float sparkle = pow(noise(vWorld.xz * 2.1 + uTime * 0.6), 6.0) * smoothstep(0.25, 0.5, vHeight);
  col += vec3(0.4, 0.5, 0.55) * sparkle * 0.6;
  // foam on the crests, broken up by noise
  float crest = smoothstep(0.42, 0.56, vHeight + noise(vWorld.xz * 1.7 + uTime * 0.3) * 0.14);
  col = mix(col, vec3(0.95, 0.98, 0.99), crest * 0.55);
  // the wake: a tight white ring trailing the boat
  float d = distance(vWorld.xz, uBoat.xz);
  float wake = smoothstep(2.5, 1.8, d) * smoothstep(0.6, 1.1, d);
  wake *= 0.6 + 0.4 * noise(vWorld.xz * 3.5 - uTime * 1.6);
  col = mix(col, vec3(0.96, 0.99, 1.0), wake * 0.7);
  // fog
  float dist = length(vView);
  float fog = smoothstep(uFogNear, uFogFar, dist);
  col = mix(col, uFogColor, fog);
  gl_FragColor = vec4(col, 1.0);
}`;

export function createSea(scene) {
  const geo = new THREE.PlaneGeometry(640, 640, 150, 150);
  geo.rotateX(-Math.PI / 2);
  const uniforms = {
    uTime: { value: 0 },
    uBoat: { value: new THREE.Vector3() },
    uFogColor: { value: new THREE.Color(0xd6e9f2) },
    uFogNear: { value: 90 },
    uFogFar: { value: 300 },
  };
  const material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms });
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  scene.add(mesh);
  return {
    mesh,
    uniforms,
    /** Keep the plane under the boat so the horizon never runs out. */
    update(t, boatPos) {
      uniforms.uTime.value = t;
      uniforms.uBoat.value.copy(boatPos);
      mesh.position.set(Math.round(boatPos.x / 8) * 8, 0, Math.round(boatPos.z / 8) * 8);
    },
  };
}