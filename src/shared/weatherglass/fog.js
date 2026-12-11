// Mist on the land: a lattice of soft, drifting billboards laid over the
// ground, each fading in by the mist the climate field holds under it (the
// fog brush writes there; valleys fill at dawn and dusk on humid, calm
// nights; storms leave it behind). They hug the ground height, roll slowly
// with the wind and take the colour of the light.

import * as THREE from 'three';
import { NOISE_GLSL, rng } from './noise.js';
import { MAP } from './world.js';

export function createFog(scene, shared) {
  const U = shared.uniforms;
  const R = rng(17);
  const STEP = 2.2;
  const list = [];
  for (let z = MAP.Z0 + 1; z < MAP.Z1 - 1; z += STEP) for (let x = MAP.X0 + 1; x < MAP.X1 - 1; x += STEP) {
    for (let k = 0; k < 2; k++) list.push([x + (R() - 0.5) * STEP, z + (R() - 0.5) * STEP, R(), R()]);
  }
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  geo.setAttribute('aSpot', new THREE.InstancedBufferAttribute(new Float32Array(list.flat()), 4));
  geo.instanceCount = list.length;
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: {
      uTime: U.time, uField: U.field, uFieldBox: U.fieldBox, uHeight: { value: shared.heightTex }, uWind: U.wind, uWindStr: U.windStr,
      uSun: U.sunAmount, uSunCol: U.sunCol, uSkyHor: U.skyHorizon, uNight: U.night,
    },
    vertexShader: /* glsl */ `
      attribute vec4 aSpot; uniform float uTime, uWindStr; uniform vec2 uWind; uniform sampler2D uField, uHeight; uniform vec4 uFieldBox;
      varying vec2 vQ; varying float vA; varying float vSeed;
      void main() {
        vec2 drift = uWind * uTime * (0.15 + uWindStr * 0.6);
        vec2 xz = aSpot.xy + vec2(sin(uTime * 0.07 + aSpot.z * 20.0), cos(uTime * 0.05 + aSpot.w * 20.0)) * 0.8;
        xz = uFieldBox.xy + mod(xz + drift - uFieldBox.xy, uFieldBox.zw);
        vec2 g = (xz - uFieldBox.xy) / uFieldBox.zw;
        float dens = texture2D(uField, g).b * 1.2;
        float ground = texture2D(uHeight, g).r;
        float size = 3.2 + aSpot.z * 2.6;
        vec3 c = vec3(xz.x, ground + 0.5 + aSpot.w * 1.3 + dens * 0.8, xz.y);
        vec4 mv = viewMatrix * vec4(c, 1.0);
        mv.xy += position.xy * size * vec2(1.5, 0.75);
        gl_Position = projectionMatrix * mv * step(0.02, dens);
        vQ = position.xy; vA = dens; vSeed = aSpot.z;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uSun, uNight; uniform vec3 uSunCol, uSkyHor; varying vec2 vQ; varying float vA; varying float vSeed;
      ${NOISE_GLSL}
      void main() {
        float d = length(vQ * vec2(1.0, 1.4)) * 2.0;
        float n = wgNoise2(vQ * 3.0 + vSeed * 17.0 + uTime * 0.03) * 0.6 + 0.4;
        float a = smoothstep(1.0, 0.1, d) * n * vA * 0.42;
        vec3 c = mix(uSkyHor, vec3(0.9, 0.92, 0.94), 0.5) * (0.25 + 0.75 * uSun) + uSunCol * 0.1 * uSun + vec3(0.05, 0.06, 0.09) * uNight;
        gl_FragColor = vec4(c, a);
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 10;
  scene.add(mesh);
  return { mesh };
}
