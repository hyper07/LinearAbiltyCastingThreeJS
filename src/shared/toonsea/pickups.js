/**
 * Light columns and light rings — markers for goals and pickups at sea.
 *
 *  createLightColumn: a tall additive shaft, brightest at the base, with
 *    rising bands and a rim glow; visible from far off ("go here").
 *  createLightRing:   a glowing band standing on the water that rides each
 *    wave vertex by vertex (it samples the ocean's GPU heightmap), with a light
 *    running round it; sail into it to trigger. burst() plays the pickup.
 *
 * After the light column / light ring of Robin Payot's Three.js ocean (MIT):
 * open additive cylinders with animated alpha, riding the heightmap.
 * Reimplemented with our own patterns.
 */
import * as THREE from 'three';
import { OCEAN_HEIGHT_GLSL } from './ocean.js';

const NOISE = /* glsl */ `
float pkHash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 17351.37); }
float pkNoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(pkHash(i), pkHash(i + vec2(1, 0)), f.x), mix(pkHash(i + vec2(0, 1)), pkHash(i + vec2(1, 1)), f.x), f.y);
}
`;

const RIDE_VERT = /* glsl */ `
${OCEAN_HEIGHT_GLSL}
uniform float uRide;
varying vec2 vUv;
varying float vFres;
void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  if (uRide > 0.0) wp.y += oceanHeight(wp.xz) * uRide * (1.0 - uv.y * 0.6);
  vec3 n = normalize(mat3(modelMatrix) * normal);
  vec3 v = normalize(cameraPosition - wp.xyz);
  vFres = 1.0 - abs(dot(n, v));
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const COLUMN_FRAG = /* glsl */ `
${NOISE}
uniform vec3 uColor;
uniform float uTime, uOpacity;
varying vec2 vUv;
varying float vFres;
void main() {
  float a = vUv.x * 6.2831853;
  vec2 ring = vec2(cos(a), sin(a)) * 1.6;
  float n = pkNoise(ring + vec2(0.0, vUv.y * 9.0 - uTime * 1.2));
  float bands = smoothstep(0.86, 0.9, fract(vUv.y * 10.0 - uTime * 0.45 + pkNoise(ring * 0.7) * 0.6));
  float up = pow(1.0 - vUv.y, 1.6);
  float base = smoothstep(0.0, 0.02, vUv.y);
  float alpha = up * base * (0.16 + 0.34 * n + 0.4 * bands * (1.0 - vUv.y)) * (0.3 + 0.8 * vFres);
  gl_FragColor = vec4(uColor * (1.0 + bands * 0.4), alpha * uOpacity);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const RING_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uTime, uOpacity, uBurst;
varying vec2 vUv;
varying float vFres;
void main() {
  float h = vUv.y;
  float glow = pow(1.0 - h, 2.2);
  float lip = smoothstep(0.86, 0.9, 1.0 - h) * 0.6;
  float run = fract(vUv.x - uTime * 0.18);
  float sweep = smoothstep(0.75, 1.0, run) * (1.0 - smoothstep(0.995, 1.0, run));
  float pulse = 0.82 + 0.18 * sin(uTime * 3.0);
  float a = (glow * 0.75 + lip + sweep * glow * 0.9) * pulse * (0.6 + 0.6 * vFres);
  a *= smoothstep(1.0, 0.7, h);
  gl_FragColor = vec4(uColor * (1.0 + sweep * 0.6 + uBurst), a * uOpacity);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

function rideUniforms(ocean) {
  if (ocean) return { ...ocean.heightUniforms, uRide: { value: 1 } };
  const t = new THREE.DataTexture(new Float32Array(4), 1, 1, THREE.RGBAFormat, THREE.FloatType);
  t.needsUpdate = true;
  return { uOceanHeight: { value: t }, uOceanArea: { value: new THREE.Vector3(0, 0, 1) }, uRide: { value: 0 } };
}

/**
 * @param {object} [o]
 * @param {THREE.ColorRepresentation} [o.color='#ffe7a0']
 * @param {number} [o.height=170]
 * @param {number} [o.radius=4]
 */
export function createLightColumn({ color = '#ffe7a0', height = 170, radius = 4 } = {}) {
  const geo = new THREE.CylinderGeometry(radius, radius * 1.15, height, 28, 1, true);
  geo.translate(0, height / 2, 0);
  const mat = new THREE.ShaderMaterial({
    vertexShader: RIDE_VERT, fragmentShader: COLUMN_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { ...rideUniforms(null), uColor: { value: new THREE.Color(color) }, uTime: { value: 0 }, uOpacity: { value: 1 } }
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'lightColumn';
  mesh.renderOrder = 5;
  return {
    mesh,
    update(dt) { mat.uniforms.uTime.value += dt; },
    setOpacity(v) { mat.uniforms.uOpacity.value = v; mesh.visible = v > 0.01; },
    setColor(c) { mat.uniforms.uColor.value.set(c); }
  };
}

/**
 * @param {object} [o]
 * @param {THREE.ColorRepresentation} [o.color='#ffe7a0']
 * @param {number} [o.radius=10]
 * @param {number} [o.height=4]
 * @param {object} [o.ocean]  ride the waves per vertex via the ocean's heightmap
 */
export function createLightRing({ color = '#ffe7a0', radius = 10, height = 4, ocean = null } = {}) {
  const geo = new THREE.CylinderGeometry(radius * 1.04, radius, height, 64, 4, true);
  geo.translate(0, height / 2 - 0.4, 0);
  const mat = new THREE.ShaderMaterial({
    vertexShader: RIDE_VERT, fragmentShader: RING_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { ...rideUniforms(ocean), uColor: { value: new THREE.Color(color) }, uTime: { value: 0 }, uOpacity: { value: 1 }, uBurst: { value: 0 } }
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'lightRing';
  mesh.renderOrder = 6;
  mesh.frustumCulled = false;
  let burst = -1;
  return {
    mesh, radius,
    update(dt) {
      mat.uniforms.uTime.value += dt;
      if (burst >= 0) {
        burst += dt;
        const k = Math.min(1, burst / 1.1);
        mesh.scale.set(1 + k * 1.6, 1 + k * 2.5, 1 + k * 1.6);
        mat.uniforms.uOpacity.value = 1 - k;
        mat.uniforms.uBurst.value = (1 - k) * 1.5;
        if (k >= 1) { burst = -1; mesh.visible = false; }
      }
    },
    /** Play the trigger: the ring flares, grows and fades. */
    burst() { burst = 0; },
    reset() { burst = -1; mesh.visible = true; mesh.scale.set(1, 1, 1); mat.uniforms.uOpacity.value = 1; mat.uniforms.uBurst.value = 0; },
    setOpacity(v) { mat.uniforms.uOpacity.value = v; },
    /** Is (x, z) inside the ring (in the water plane)? */
    contains(x, z) { return mesh.visible && burst < 0 && Math.hypot(x - mesh.position.x, z - mesh.position.z) < radius; }
  };
}
