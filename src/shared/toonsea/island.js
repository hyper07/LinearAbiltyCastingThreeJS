/**
 * Toon islands and rock — chalk cliffs, shingle beaches and grass crowns,
 * cel-shaded but with real crevices.
 *
 *  createIslandMesh(shape, { segments, cliffSteps }) — samples the heightfield
 *    in islandShape.js on a polar grid that is dense across the cliff face.
 *  chalkMaterial({ mode })  — one toon material for islands ('island'), loose
 *    rock and sea stacks ('rock'). It borrows Pocket Weather's shared GLSL
 *    (src/shared/weatherglass: NOISE_GLSL, ROCK_GLSL's dipping beds, joints and
 *    relief, VORONOI_GLSL / STRATA_GLSL's pebbles, BUMP_GLSL's derivative bump),
 *    re-coloured to chalk and passed through the toon gradient so the bump makes
 *    hard-edged crevice shadows: flint bands in the chalk, a wet weedy foot,
 *    shingle on the beaches, a rolled turf lip, mottled grass.
 *  toonRocks(U)  — Pocket Weather's rockKit shapes (rounded, joint-cut block,
 *    slab) with the chalk toon material, for instanced boulders and scree.
 */
import * as THREE from 'three';
import { NOISE_GLSL } from '../weatherglass/noise.js';
import { ROCK_GLSL, BUMP_GLSL, VORONOI_GLSL, STRATA_GLSL } from '../weatherglass/terrain.js';
import { rockKit } from '../weatherglass/vegetation.js';
import { toonMaterial } from './toon.js';
import { profileAt, islandHeight, sectionSamples, sampleRadius } from './islandShape.js';

/** Mesh one island heightfield (world coordinates). */
export function createIslandGeometry(shape, { segments = 160, cliffSteps = 12 } = {}) {
  const samples = sectionSamples(cliffSteps);
  const rows = samples.length;
  const pos = [];
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      const p = profileAt(shape, a);
      const d = sampleRadius(p, samples[j]);
      const x = shape.x + Math.sin(a) * d;
      const z = shape.z - Math.cos(a) * d;
      pos.push(x, islandHeight(shape, x, z), z);
    }
  const c0 = pos.length / 3;
  pos.push(shape.x, islandHeight(shape, shape.x, shape.z), shape.z);
  const idx = [];
  for (let j = 0; j < rows - 1; j++)
    for (let i = 0; i < segments; i++) {
      const a = j * segments + i;
      const b = j * segments + ((i + 1) % segments);
      const c = (j + 1) * segments + i;
      const d = (j + 1) * segments + ((i + 1) % segments);
      idx.push(a, c, b, b, c, d);
    }
  for (let i = 0; i < segments; i++) idx.push((rows - 1) * segments + i, c0, (rows - 1) * segments + ((i + 1) % segments));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

const CHALK_GLSL = /* glsl */ `
${NOISE_GLSL}
${BUMP_GLSL}
${ROCK_GLSL}
${VORONOI_GLSL}
${STRATA_GLSL}
uniform float uWet;
varying vec3 vTsW;
varying vec3 vTsN;
float gTsBump;
float gTsBumpK;
float gTsRock; // 1 where the cliff normal comes from the rock relief
vec3 tsChalk(vec3 P, float y, out float bump) {
  float rb;
  vec3 rock = wgRock(P * 0.55, rb);
  float lum = clamp((dot(rock, vec3(0.333)) - 0.12) * 3.2, 0.0, 1.0);
  vec3 c = mix(vec3(0.78, 0.76, 0.71), vec3(0.97, 0.95, 0.89), lum);
  // flint: thin dark beds of nodules every few metres
  float s = wgBedCoord(P * 0.55);
  float fb = fract(s * 0.34 + 0.1);
  float band = smoothstep(0.0, 0.025, fb) * (1.0 - smoothstep(0.05, 0.08, fb));
  if (band > 0.0) {
    float pb;
    vec3 nod = wgPebbles(vec2(P.x * 0.7 + P.z * 0.7, y), 2.6, vec3(0.2, 0.21, 0.24), vec3(0.6, 0.58, 0.54), pb);
    c = mix(c, nod * 0.85, band * 0.85);
    rb += pb * band * 0.6;
  }
  // green-brown weed and wet stain at the foot, streaks down the face
  c = mix(c, vec3(0.32, 0.38, 0.27) * (0.8 + wgNoise(P * 0.9) * 0.4), (1.0 - smoothstep(0.3, 2.2 + wgNoise(P * 0.3) * 1.2, y)) * 0.75);
  c *= 1.0 - smoothstep(0.62, 0.8, wgNoise(vec3(P.x * 0.6, y * 0.05, P.z * 0.6))) * 0.16;
  bump = rb;
  return c;
}
`;

const ISLAND_COLOR = /* glsl */ `
{
  vec3 P = vTsW;
  float y = P.y;
  float up = normalize(vTsN).y;
  vec3 c;
  float b = 0.0;
  float k = 0.55;
  gTsRock = 0.0;
#ifdef TS_ROCK_ONLY
  c = tsChalk(P, y, b);
  gTsRock = 1.0;
  if (up > 0.8 && y > uTurfAbove) {
    c = mix(vec3(0.42, 0.58, 0.26), vec3(0.55, 0.68, 0.3), step(0.5, wgNoise(P * 0.6)));
    b = wgNoise(P * 3.0) * 0.2;
  }
#else
  if (y < 1.35 && up > 0.45) {
    // shingle beach: flints and chalk pebbles in grit
    vec3 peb = wgPebbles(P.xz * 0.9, 2.4, vec3(0.62, 0.6, 0.56), vec3(0.28, 0.25, 0.2), b);
    c = mix(peb * 1.25, vec3(0.86, 0.82, 0.72), 0.25);
    c = mix(c, c * 0.62, 1.0 - smoothstep(0.05, 0.4, y));   // wet at the tide line
    k = 0.35;
  } else if (up > 0.7) {
    // the crown: mottled turf, darker tussocks, a rolled lip
    float m = wgFbm2(P.xz * 0.06);
    float t = wgNoise2(P.xz * 0.9);
    c = mix(vec3(0.38, 0.56, 0.24), vec3(0.55, 0.69, 0.3), smoothstep(0.42, 0.58, m));
    c = mix(c, vec3(0.3, 0.45, 0.2), smoothstep(0.62, 0.7, t) * 0.7);
    c = mix(c, vec3(0.66, 0.64, 0.42), smoothstep(0.7, 0.78, wgNoise2(P.xz * 0.12 + 7.0)) * 0.5);
    c = mix(c, vec3(0.27, 0.4, 0.18), smoothstep(0.86, 0.74, up) * 0.8);
    b = t * 0.25;
    k = 0.4;
  } else {
    c = tsChalk(P, y, b);
    gTsRock = 1.0;
  }
#endif
  c *= 1.0 - uWet * 0.22;
  gTsBump = b;
  gTsBumpK = k;
  diffuseColor.rgb *= c;
}
`;

/**
 * The chalk toon material.
 * @param {object} [o]
 * @param {'island'|'rock'} [o.mode='island']
 * @param {number} [o.turfAbove=6]  rock mode: flat tops above this height grow turf
 * @param {{ value: number }} [o.wet]  shared uniform: rain darkens the rock
 */
export function chalkMaterial({ mode = 'island', turfAbove = 6, wet = { value: 0 }, bands = 3, shadeLift = 1.9 } = {}) {
  // no rim: bumped normals would streak it white
  const m = toonMaterial({ color: '#ffffff', bands, rim: 0 });
  const base = m.onBeforeCompile;
  const turf = { value: turfAbove };
  m.onBeforeCompile = (sh, r) => {
    base(sh, r);
    sh.uniforms.uWet = wet;
    sh.uniforms.uTurfAbove = turf;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTsW;\nvarying vec3 vTsN;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
  {
    vec4 tsW = vec4(transformed, 1.0);
    vec3 tsN = objectNormal;
  #ifdef USE_INSTANCING
    tsW = instanceMatrix * tsW;
    tsN = mat3(instanceMatrix) * tsN;
  #endif
    vTsW = (modelMatrix * tsW).xyz;
    vTsN = normalize(mat3(modelMatrix) * tsN);
  }`
      );
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uTurfAbove;\n${CHALK_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${ISLAND_COLOR}`)
      // chalk stays pale in shade: lift the palette's shadow side (it still follows the palette at night)
      .replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse *= mix(1.0, ${shadeLift.toFixed(3)}, gTsRock);\n#include <aomap_fragment>`)
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
  if (gTsRock > 0.5) {
    // the chalk's relief, sampled along the face with a step that widens with distance (no sparkle far off)
    vec3 nW = wgRockNormal(vTsW * 0.55, normalize(vTsN), 0.2);
    normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);
  } else normal = wgBump(-vViewPosition, normal, gTsBump, gTsBumpK);`
      );
  };
  if (mode === 'rock') m.defines = { ...(m.defines ?? {}), TS_ROCK_ONLY: '' };
  m.customProgramCacheKey = () => `toonsea-chalk-${mode}`;
  m.userData.turf = turf;
  return m;
}

/**
 * Pocket Weather's three stone shapes (rockKit) with the chalk toon material.
 * Returns { shapes: [rounded, block, slab], material }.
 */
export function toonRocks({ wet = { value: 0 }, turfAbove = 6 } = {}) {
  const kit = rockKit({ snow: { value: 0 }, wet });
  kit.material.dispose();
  return { shapes: kit.shapes, material: chalkMaterial({ mode: 'rock', wet, turfAbove }) };
}
