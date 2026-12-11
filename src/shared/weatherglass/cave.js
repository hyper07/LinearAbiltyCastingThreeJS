// The bears' cave in the cliff of the eastern massif. The heightfield cuts the
// mouth back into the rock (world.js); this is its roof: a rugged slab of rock
// whose underside is an arch and whose top runs back into the slope it was cut
// from, so from above the cliff is whole and from the front there is a dark
// mouth. Inside, the light dies with depth, and at the back a throat of black
// suggests the cave runs on into the mountain.

import * as THREE from 'three';
import { NOISE_GLSL, noise2 } from './noise.js';
import { ROCK_GLSL, BUMP_GLSL, CAVE_GLSL } from './terrain.js';
import { CAVE, caveFloor, heightUncut } from './world.js';

export function caveUniform() { return { value: new THREE.Vector4(CAVE.x, CAVE.z, CAVE.dir, CAVE.L) }; }

export function createCave(scene, shared) {
  const U = shared.uniforms;
  const group = new THREE.Group();
  scene.add(group);
  const floor = caveFloor();
  const fx = Math.sin(CAVE.dir), fz = Math.cos(CAVE.dir);
  const toWorld = (u, v) => [CAVE.x - u * fx + v * fz, CAVE.z - u * fz - v * fx];
  const VMAX = CAVE.W + 1.1, U0 = -1.15, U1 = CAVE.L + 0.5;
  const arch = (v, u) => {
    const w = CAVE.W - Math.max(0, u) * 0.12;
    const a = Math.abs(v) / w;
    // an arch that is a little flat-topped and ragged, higher at the mouth
    return a < 1 ? CAVE.H * (1 - Math.max(0, u) * 0.06) * Math.pow(1 - a * a, 0.42) : -0.35;
  };

  // ---- the roof: a subdivided box, its underside bent into the arch ----
  const g = new THREE.BoxGeometry(1, 1, 1, 26, 12, 16);
  const p = g.attributes.position;
  const tmp = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    tmp.fromBufferAttribute(p, i);
    const v = tmp.x * 2 * VMAX;
    const u = THREE.MathUtils.lerp(U1, U0, tmp.z + 0.5);
    const t = tmp.y + 0.5;
    const [wx, wz] = toWorld(u, v);
    const yb = floor + arch(v, u);
    const yt = Math.max(yb + 0.6, heightUncut(wx, wz) + 0.2);
    let y = THREE.MathUtils.lerp(yb, yt, t);
    // rugged: the rock bulges and breaks, gently on the arch, more on the face
    const amp = t < 0.01 ? 0.1 : 0.32;
    const n1 = noise2(wx * 0.9 + y * 0.7, wz * 0.9 - y * 0.4) - 0.5, n2 = noise2(wx * 2.3 - y, wz * 2.3 + y * 1.3) - 0.5;
    const du = (n1 * 1.0 + n2 * 0.45) * amp * 1.6;
    const dv = (noise2(wz * 1.1 + 3, y * 1.1) - 0.5) * amp;
    y += (n2 * 0.6 + n1 * 0.4) * amp * (t < 0.01 ? 0.6 : 1);
    const uu = u + (tmp.z > 0.49 ? du - 0.15 : du * 0.3), vv = v + dv;
    const [ox, oz] = toWorld(uu, vv);
    p.setXYZ(i, ox, y, oz);
  }
  g.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.92 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uSnow: U.snow, uWet: U.wet, uFrost: U.frost, uCave: U.cave });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCW; varying vec3 vCN;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vCW = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vCN = normalize(mat3(modelMatrix) * objectNormal);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        uniform float uSnow, uWet, uFrost; varying vec3 vCW; varying vec3 vCN; float gB;
        ${NOISE_GLSL} ${BUMP_GLSL} ${ROCK_GLSL} ${CAVE_GLSL}`)
      .replace('#include <map_fragment>', `
        float rb; vec3 c = wgRock(vCW, rb);
        vec3 nW = normalize(vCN);
        float up = nW.y;
        // moss and grass tufts on the ledges, snow and rime on top in winter
        c = mix(c, vec3(0.2, 0.27, 0.11) * (0.7 + wgNoise(vCW * 7.0) * 0.5), smoothstep(0.55, 0.9, up + (wgNoise(vCW * 2.0) - 0.5) * 0.6) * 0.6);
        c = mix(c, vec3(0.9, 0.93, 0.97), max(uSnow, uFrost * 0.5) * smoothstep(0.35, 0.75, up + (wgNoise(vCW * 3.0) - 0.5) * 0.3));
        // soot-dark and damp under the arch, darker the deeper in
        float dk = wgCaveDark(vCW);
        c *= mix(1.0, 0.18, dk) * mix(1.0, 0.65, smoothstep(-0.2, -0.8, up));
        c *= 1.0 - uWet * 0.3;
        gB = rb;
        diffuseColor.rgb = c;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.92, 0.4, uWet);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = wgBump(-vViewPosition, normal, gB, 0.35);');
  };
  const roof = new THREE.Mesh(g, mat);
  roof.castShadow = roof.receiveShadow = true;
  group.add(roof);

  // ---- the throat: black at the back, as if the cave ran on into the dark ----
  const tg = new THREE.CircleGeometry(1, 32);
  tg.scale(CAVE.W * 0.98, CAVE.H * 0.92, 1);
  tg.translate(0, 0, 0);
  const throat = new THREE.Mesh(tg, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 vP;
      void main() {
        float r = length(vP / vec2(${(CAVE.W * 0.98).toFixed(2)}, ${(CAVE.H * 0.92).toFixed(2)}));
        gl_FragColor = vec4(vec3(0.012, 0.01, 0.009), smoothstep(1.0, 0.55, r) * step(0.0, vP.y + 0.2));
      }`,
  }));
  const [tx, tz] = toWorld(CAVE.L - 0.35, 0);
  throat.position.set(tx, floor - 0.05, tz);
  throat.rotation.y = CAVE.dir;
  throat.renderOrder = 1;
  group.add(throat);

  // the floor of the cave, as the bears walk it: the deep end, and the mouth
  const deep = new THREE.Vector3(...(() => { const [x, z] = toWorld(CAVE.L - 1.0, 0); return [x, floor, z]; })());
  const mouth = new THREE.Vector3(...(() => { const [x, z] = toWorld(-2.6, 0); return [x, floor, z]; })());
  return { group, roof, throat, deep, mouth, toWorld };
}
