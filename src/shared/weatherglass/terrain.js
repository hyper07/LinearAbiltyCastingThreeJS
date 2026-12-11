// The land: a 0.2-unit heightfield of the map in world.js, with cut sides
// that show the soil strata, shaded by one procedural surface shader —
// layered rock with cracks on the steps, meadow grass in patches, moss on
// the slopes, dirt paths, sandy shores, a lake bed with moving caustics,
// snow that settles on the flats, and rain that darkens and glosses it all.
// No image textures: every pattern is noise evaluated per pixel, and the
// detail relief is a derivative bump on the same noise.

import * as THREE from 'three';
import { NOISE_GLSL } from './noise.js';
import { MAP, CAVE, heightAt, waterAt, rockiness, pathDist } from './world.js';

export const BUMP_GLSL = /* glsl */ `
vec3 wgBump(vec3 surfPos, vec3 surfNorm, float h, float scale) {
  vec3 sx = dFdx(surfPos), sy = dFdy(surfPos);
  vec3 r1 = cross(sy, surfNorm), r2 = cross(surfNorm, sx);
  float det = dot(sx, r1);
  vec2 dh = vec2(dFdx(h), dFdy(h)) * scale;
  vec3 grad = sign(det) * (dh.x * r1 + dh.y * r2);
  return normalize(abs(det) * surfNorm - grad);
}
`;

// GLSL: how dark the cave is at a world point (0 outside → 1 deep in)
export const CAVE_GLSL = /* glsl */ `
uniform vec4 uCave;   // x, z, facing angle, depth
float wgCaveDark(vec3 P) {
  vec2 f = vec2(sin(uCave.z), cos(uCave.z));
  vec2 d = P.xz - uCave.xy;
  float u = -dot(d, f), v = d.x * f.y - d.y * f.x;
  float inside = smoothstep(-0.9, uCave.w * 0.75, u) * smoothstep(${(CAVE.W + 0.7).toFixed(2)}, ${(CAVE.W - 0.3).toFixed(2)}, abs(v)) * step(u, uCave.w + 1.2);
  return inside;
}
`;


// shared rock: used by the terrain and the boulders. Beds of rock that dip a
// little and vary in thickness, their partings broken (they fade in and out
// along a face), vertical joints, a rough surface; colour that drifts warm and
// cool over the mountain, water stains running down, crusts of lichen.
export const ROCK_GLSL = /* glsl */ `
vec3 wgBedDir() { return normalize(vec3(0.14, 1.0, 0.06)); }
float wgBedCoord(vec3 P) { return dot(P, wgBedDir()) * 0.62 + wgFbm(vec3(P.xz * 0.07, 2.3)) * 3.0 + wgNoise(P * 0.35) * 0.6; }
// the rock's relief (height along its normal), for world-space shading
float wgRockH(vec3 P) {
  float s = wgBedCoord(P);
  float band = fract(s);
  float body = smoothstep(0.0, 0.1, band) * (1.0 - smoothstep(0.86, 1.0, band));
  float lines = smoothstep(0.35, 0.6, wgNoise(vec3(P.xz * 0.25, s * 0.5)));
  float bed = mix(1.0, body, lines);
  float j = abs(wgNoise(vec3(P.x * 0.55 + P.z * 0.35, P.y * 0.08, P.z * 0.55 - P.x * 0.2)) - 0.5);
  float joint = smoothstep(0.035, 0.0, j) * smoothstep(0.4, 0.65, wgNoise(P * 0.4 + 5.0));
  return bed * 0.55 + wgFbm(P * 1.6) * 0.6 + wgNoise(P * 5.5) * 0.22 - joint * 0.8;
}
// the normal N tilted by the relief, sampled a little way along the surface;
// the step widens with distance so far rock stays smooth instead of sparkling
vec3 wgRockNormal(vec3 P, vec3 N, float k) {
  vec3 t1 = normalize(cross(N, abs(N.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
  vec3 t2 = cross(N, t1);
  float e = max(0.05, length(fwidth(P)) * 1.2);
  float h0 = wgRockH(P), h1 = wgRockH(P + t1 * e), h2 = wgRockH(P + t2 * e);
  return normalize(N - k * ((h1 - h0) / e * t1 + (h2 - h0) / e * t2));
}
vec3 wgRock(vec3 P, out float bump) {
  float s = wgBedCoord(P);
  float band = fract(s), layer = floor(s);
  float fw = length(fwidth(P));
  float big = wgFbm(vec3(P.xz * 0.045, 7.0));
  float n2 = wgNoise(P * 2.2);
  float fine = mix(0.5, wgNoise(P * 9.0), smoothstep(0.18, 0.06, fw));
  vec3 dark = vec3(0.13, 0.135, 0.14), grey = vec3(0.29, 0.29, 0.3), warm = vec3(0.37, 0.31, 0.25), cool = vec3(0.23, 0.25, 0.28);
  vec3 c = mix(dark, grey, 0.3 + 0.45 * n2 + 0.2 * band);
  c = mix(c, warm, smoothstep(0.45, 0.75, big) * 0.45 + step(0.72, wgHash2(vec2(layer, 3.0))) * 0.18);
  c = mix(c, cool, smoothstep(0.5, 0.25, big) * 0.3);
  c *= 0.84 + fine * 0.26;
  float body = smoothstep(0.0, 0.1, band) * (1.0 - smoothstep(0.86, 1.0, band));
  float lines = smoothstep(0.35, 0.6, wgNoise(vec3(P.xz * 0.25, s * 0.5)));
  c *= 1.0 - (1.0 - body) * lines * 0.38;
  float j = abs(wgNoise(vec3(P.x * 0.55 + P.z * 0.35, P.y * 0.08, P.z * 0.55 - P.x * 0.2)) - 0.5);
  float joint = smoothstep(0.035, 0.0, j) * smoothstep(0.4, 0.65, wgNoise(P * 0.4 + 5.0));
  c *= 1.0 - joint * 0.5;
  // water stains running down the faces
  c *= 1.0 - smoothstep(0.6, 0.78, wgNoise(vec3(P.x * 1.3, P.y * 0.12, P.z * 1.3))) * 0.22;
  // lichen in crusts, grey-green and ochre
  float lc = smoothstep(0.72, 0.8, wgFbm(P * 1.2 + 4.0));
  c = mix(c, mix(vec3(0.52, 0.54, 0.4), vec3(0.6, 0.48, 0.3), wgNoise(P * 0.8)), lc * 0.35 * (0.6 + 0.4 * fine));
  bump = wgRockH(P) * 0.5;
  return c;
}
`;

// cellular noise: distance to the nearest cell point, its id, the second distance
export const VORONOI_GLSL = /* glsl */ `
vec3 wgVoronoi(vec2 p) {
  vec2 n = floor(p), f = fract(p);
  float d1 = 8.0, d2 = 8.0, id = 0.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 g = vec2(float(i), float(j));
    vec2 o = vec2(wgHash2(n + g), wgHash2(n + g + 17.3)) * 0.8 + 0.1;
    float d = length(g + o - f);
    if (d < d1) { d2 = d1; d1 = d; id = wgHash2(n + g + 3.7); } else if (d < d2) d2 = d;
  }
  return vec3(d1, id, d2);
}`;

// the cut face: topsoil with hanging roots, a sandy band, a thick bed of
// rounded pebbles, clay, a darker gravel, and old brown bedrock at the floor
export const STRATA_GLSL = /* glsl */ `
// water-laid gravel: stones of mixed size, flattened, with irregular outlines,
// each its own colour, set in a sandy silt with fine grit between them
vec3 wgStone(float id) {
  vec3 a = vec3(0.46, 0.44, 0.41), b = vec3(0.52, 0.42, 0.31), c = vec3(0.27, 0.27, 0.28), d = vec3(0.6, 0.55, 0.46);
  vec3 col = id < 0.3 ? a : id < 0.55 ? b : id < 0.8 ? c : d;
  return col * (0.8 + fract(id * 13.7) * 0.35);
}
vec3 wgPebbles(vec2 q, float scale, vec3 tint, vec3 gap, out float bump) {
  vec2 w = q * scale * vec2(1.0, 1.55);
  w += vec2(wgNoise2(q * scale * 1.7), wgNoise2(q * scale * 1.7 + 5.0)) * 0.35;   // irregular outlines
  vec3 v = wgVoronoi(w);
  float r = 0.28 + v.y * 0.16;
  float sfw = length(fwidth(w));
  float inside = smoothstep(r + 0.04 + sfw, r - 0.04 - sfw, v.x);
  float dome = sqrt(max(0.0, 1.0 - (v.x / r) * (v.x / r)));
  vec3 stone = wgStone(v.y) * mix(vec3(1.0), tint / 0.4, 0.25) * (0.7 + 0.3 * dome);
  stone *= 0.88 + wgNoise2(q * scale * 7.0) * 0.24;
  // the matrix: sandy silt with fine grit
  vec3 g2 = wgVoronoi(q * scale * 3.4 + 9.0);
  float gfw = length(fwidth(q * scale * 3.4));
  float grit = smoothstep(0.3 + gfw, 0.18 - gfw, g2.x) * (1.0 - smoothstep(0.4, 1.2, gfw));
  vec3 silt = mix(vec3(0.3, 0.24, 0.17), gap * 2.2, 0.3) * (0.8 + wgNoise2(q * 40.0) * 0.35);
  silt = mix(silt, wgStone(g2.y) * 0.85, grit * 0.7);
  bump = inside * dome * 0.6 + grit * 0.15;
  return mix(silt, stone, inside);
}
vec3 wgStrata(vec3 P, float depth, float u, out float bump) {
  float wave = (wgNoise2(vec2(u * 0.08, 1.0)) - 0.5) * 1.6 + (wgNoise2(vec2(u * 0.35, 4.0)) - 0.5) * 0.35;
  float y = P.y + wave;
  vec2 q = vec2(u, P.y);
  float n = wgNoise2(q * 9.0);
  bump = n * 0.2;
  vec3 c;
  if (depth < 0.85 + wave * 0.15) {
    // topsoil, with dark root threads hanging from the turf
    c = vec3(0.13, 0.09, 0.06) * (0.75 + n * 0.45);
    float root = smoothstep(0.035, 0.0, abs(fract(u * 2.3 + wgNoise2(q * vec2(1.0, 3.0)) * 0.25) - 0.5)) * smoothstep(0.85, 0.1, depth) * step(0.55, wgHash2(vec2(floor(u * 2.3), 2.0)));
    c = mix(c, vec3(0.05, 0.035, 0.025), root * 0.8);
    c = mix(c, vec3(0.2, 0.3, 0.1), smoothstep(0.12, 0.0, depth));
  } else if (y > 0.2) {
    c = vec3(0.24, 0.17, 0.11) * (0.75 + n * 0.4);
  } else if (y > -0.35) {
    c = vec3(0.55, 0.38, 0.22) * (0.8 + n * 0.3);       // the sandy band
  } else if (y > -2.9) {
    float b; c = wgPebbles(q, 3.1, vec3(0.42, 0.4, 0.38), vec3(0.11, 0.09, 0.07), b); bump = b;
  } else if (y > -3.5) {
    c = vec3(0.33, 0.24, 0.16) * (0.8 + n * 0.35);       // clay
  } else if (y > -5.2) {
    float b; c = wgPebbles(q + 11.0, 4.6, vec3(0.3, 0.29, 0.28), vec3(0.08, 0.07, 0.06), b); bump = b * 0.7;
  } else {
    c = vec3(0.2, 0.15, 0.11) * (0.75 + n * 0.35);
    c *= 0.85 + smoothstep(0.4, 0.6, wgNoise2(vec2(u * 0.6, P.y * 6.0))) * 0.25;  // streaks
  }
  return c;
}`;

/** The ground as a texture (heights packed in a float texture), for shaders
 * that need to know where the land is: rain that stops at it, fog that sits
 * on it. Also: heightTex.sample(x, z) on the CPU. */
export function heightTexture() {
  const S = 2;
  const w = MAP.W * S, h = MAP.D * S;
  const data = new Float32Array(w * h * 4);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = MAP.X0 + (i + 0.5) / S, z = MAP.Z0 + (j + 0.5) / S;
    const wy = waterAt(x, z);
    data[(j * w + i) * 4] = Math.max(heightAt(x, z), wy ?? -99);
    data[(j * w + i) * 4 + 1] = wy === null ? 0 : 1;
    data[(j * w + i) * 4 + 3] = 1;
  }
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.FloatType);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

export function createTerrain(scene, shared) {
  const group = new THREE.Group();
  scene.add(group);

  const STEP = 0.2;
  const NX = Math.round(MAP.W / STEP), NZ = Math.round(MAP.D / STEP);
  const geo = new THREE.PlaneGeometry(MAP.W, MAP.D, NX, NZ);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const mask = new Float32Array(pos.count * 4);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = heightAt(x, z);
    pos.setY(i, h);
    mask[i * 4] = 1 - THREE.MathUtils.smoothstep(pathDist(x, z), 0.35, 0.75);
    mask[i * 4 + 1] = nearWater(x, z, h);
    mask[i * 4 + 2] = waterAt(x, z) !== null ? 1 : 0;
    mask[i * 4 + 3] = rockiness(x, z);
  }
  geo.setAttribute('aMask', new THREE.BufferAttribute(mask, 4));
  geo.setAttribute('aSide', new THREE.BufferAttribute(new Float32Array(pos.count), 1));
  geo.setAttribute('aTop', new THREE.BufferAttribute(new Float32Array(pos.count), 1));
  geo.computeVertexNormals();

  const mat = makeGroundMaterial(shared.uniforms);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  group.add(mesh);

  const sideMesh = new THREE.Mesh(sideGeometry(STEP), mat);
  sideMesh.receiveShadow = true;
  group.add(sideMesh);

  return { group, mesh, material: mat };
}

function nearWater(x, z, h) {
  const r = 1.4;
  let wy = -1e9;
  for (const [dx, dz] of [[r, 0], [-r, 0], [0, r], [0, -r], [0, 0]]) { const w = waterAt(x + dx, z + dz); if (w !== null) wy = Math.max(wy, w); }
  if (wy < -1e8) return 0;
  return 1 - THREE.MathUtils.smoothstep(h - Math.min(wy, h), 0.15, 0.7);
}

function sideGeometry(step) {
  const { X0, X1, Z0, Z1 } = MAP;
  const pos = [], nrm = [], msk = [], sid = [], idx = [];
  const top = [];
  const strip = (ax, az, bx, bz, nx, nz) => {
    const n = Math.round(Math.hypot(bx - ax, bz - az) / step);
    const base = pos.length / 3;
    for (let i = 0; i <= n; i++) {
      const x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n;
      const h = heightAt(x, z);
      pos.push(x, h, z, x, MAP.BOTTOM, z);
      top.push(h, h);
      nrm.push(nx, 0, nz, nx, 0, nz);
      msk.push(0, 0, 0, 0, 0, 0, 0, 0);
      sid.push(1, 1);
    }
    for (let i = 0; i < n; i++) {
      const a = base + i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  };
  strip(X0, Z1, X1, Z1, 0, 1);
  strip(X1, Z1, X1, Z0, 1, 0);
  strip(X1, Z0, X0, Z0, 0, -1);
  strip(X0, Z0, X0, Z1, -1, 0);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('aMask', new THREE.Float32BufferAttribute(msk, 4));
  g.setAttribute('aSide', new THREE.Float32BufferAttribute(sid, 1));
  g.setAttribute('aTop', new THREE.Float32BufferAttribute(top, 1));
  g.setIndex(idx);
  return g;
}

function makeGroundMaterial(U) {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, {
      uTime: U.time, uSnow: U.snow, uWet: U.wet, uGrassA: U.grassA, uGrassB: U.grassB, uGrassDry: U.grassDry,
      uDry: U.dry, uLakeY: U.lakeY, uPeakSnow: U.peakSnow, uSun: U.sunAmount, uFrost: U.frost,
      uField: U.field, uFieldBox: U.fieldBox, uRain: U.rainLocal, uCave: U.cave,
    });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 aMask; attribute float aSide, aTop;
        varying vec4 vMask; varying float vSide, vTop; varying vec3 vWPos; varying vec3 vWNrm;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vMask = aMask; vSide = aSide; vTop = aTop;
        vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vWNrm = normalize(mat3(modelMatrix) * objectNormal);`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uTime, uSnow, uWet, uDry, uLakeY, uPeakSnow, uSun, uFrost, uRain;
        uniform sampler2D uField; uniform vec4 uFieldBox;
        uniform vec3 uGrassA, uGrassB, uGrassDry;
        varying vec4 vMask; varying float vSide, vTop; varying vec3 vWPos; varying vec3 vWNrm;
        float gBump; float gRough; float gRockW;
        ${NOISE_GLSL}
        ${BUMP_GLSL}
        ${ROCK_GLSL}
        ${VORONOI_GLSL}
        ${STRATA_GLSL}
        ${CAVE_GLSL}`)
      .replace('#include <map_fragment>', `
        vec3 P = vWPos; vec3 Nw = normalize(vWNrm);
        float slope = 1.0 - Nw.y;
        float fw = length(fwidth(P));
        float n1 = wgFbm(P * 0.33), n2 = wgNoise(P * 2.5);
        float n3 = mix(0.5, wgNoise(P * 9.0), smoothstep(0.16, 0.05, fw));
        float n4 = mix(0.5, wgNoise(P * 31.0), smoothstep(0.05, 0.015, fw));
        float rb; vec3 rock = wgRock(P, rb);
        vec3 grass = mix(uGrassA, uGrassB, smoothstep(0.32, 0.68, n1));
        grass *= 0.8 + n3 * 0.26 + n4 * 0.1;
        grass = mix(grass, uGrassDry, uDry * smoothstep(0.42, 0.78, wgNoise(P * 0.45)));
        vec3 moss = vec3(0.2, 0.3, 0.11) * (0.8 + n3 * 0.4);
        vec3 dirt = vec3(0.37, 0.29, 0.2) * (0.78 + n3 * 0.3 + n4 * 0.12);
        vec3 sand = vec3(0.47, 0.41, 0.31) * (0.82 + n3 * 0.22);
        float rockM = clamp(max(smoothstep(0.34, 0.6, slope + (n1 - 0.5) * 0.36), vMask.a * 0.9), 0.0, 1.0);
        vec3 col = mix(grass, moss, smoothstep(0.16, 0.36, slope + (n2 - 0.5) * 0.25) * 0.75);
        col = mix(col, rock, rockM);
        float mossM = rockM * smoothstep(0.55, 0.72, wgFbm(P * 0.45 + 3.0)) * smoothstep(0.85, 0.35, slope);
        col = mix(col, vec3(0.16, 0.25, 0.08) * (0.7 + n3 * 0.5), mossM * 0.85);
        float pathM = vMask.r * smoothstep(0.25, 0.55, vMask.r + (n3 - 0.5) * 0.4);
        col = mix(col, dirt, pathM);
        col = mix(col, sand, vMask.g * (1.0 - rockM * 0.6));
        float depth = max(0.0, uLakeY - P.y);
        float under = vMask.b;
        vec3 bed = mix(sand * 0.55, vec3(0.11, 0.12, 0.08), smoothstep(0.05, 0.7, depth));
        bed *= 0.85 + step(0.72, wgNoise(P * 6.0)) * 0.25;
        col = mix(col, bed, under);
        float c1 = wgNoise(vec3(P.xz * 1.6, uTime * 0.55)), c2 = wgNoise(vec3(P.xz * 1.6 + 7.3, uTime * 0.55 + 3.0));
        float caus = pow(max(1.0 - abs(c1 - c2) * 2.0, 0.0), 10.0);
        col += vec3(0.9, 1.0, 0.95) * caus * 0.32 * under * uSun * smoothstep(1.6, 0.1, depth);
        float bumpH = mix(n3 * 0.25 + n4 * 0.1, 0.0, rockM) + pathM * n4 * 0.2;
        if (vSide > 0.5) {
          float sb; col = wgStrata(P, vTop - P.y, abs(Nw.x) > 0.5 ? P.z : P.x, sb);
          bumpH = sb * 0.22 * (1.0 - smoothstep(0.03, 0.12, fw));   // gentle, and gone where a pixel spans a stone
          rockM = 1.0;
        }
        vec4 fld = texture2D(uField, (P.xz - uFieldBox.xy) / uFieldBox.zw);
        float flat_ = smoothstep(0.55, 0.22, slope + (n2 - 0.5) * 0.3);
        float snowM = clamp(min(1.0, fld.g * 1.7) * flat_ * (1.0 - under) + smoothstep(12.5, 15.5, P.y + n1 * 2.5) * uPeakSnow * flat_, 0.0, 1.0);
        snowM *= 1.0 - vSide;
        snowM = smoothstep(0.15, 0.6, snowM + (n3 - 0.5) * 0.25 * snowM);
        vec3 snowC = vec3(0.9, 0.93, 0.97) * (0.93 + n4 * 0.07);
        col = mix(col, snowC, snowM);
        col = mix(col, vec3(0.8, 0.85, 0.9), uFrost * (1.0 - snowM) * (1.0 - rockM) * smoothstep(0.45, 0.7, n3) * 0.5);
        float wet = clamp(fld.r * 1.4, 0.0, 1.0) * (1.0 - snowM) * (1.0 - under);
        col *= 1.0 - wet * 0.38;
        // puddles gather in flat hollows once the ground is soaked
        float pud = smoothstep(0.55, 0.85, wet) * smoothstep(0.12, 0.03, slope) * smoothstep(0.55, 0.7, wgFbm(P * 0.7 + 9.0)) * (1.0 - rockM) * (1.0 - vSide);
        if (pud > 0.0) {
          vec2 cellp = floor(P.xz * 3.0), f = fract(P.xz * 3.0) - 0.5;
          float rr = fract(uTime * 1.3 + wgHash2(cellp) * 7.0);
          float ring = smoothstep(0.05, 0.0, abs(length(f) - rr * 0.45)) * (1.0 - rr) * uRain;
          col = mix(col, vec3(0.05, 0.06, 0.07) + ring * 0.25, pud * 0.85);
        }
        wet = max(wet, pud);
        gBump = bumpH * (1.0 - snowM * 0.8);
        gRockW = rockM * (1.0 - vSide) * (1.0 - snowM * 0.85);
        gRough = mix(mix(0.95, 0.88, rockM), 0.32, wet * (0.6 + 0.4 * smoothstep(0.5, 0.8, n2)));
        gRough = mix(gRough, 0.6, snowM);
        col *= mix(1.0, 0.16, wgCaveDark(P));   // the light dies inside the bears' cave
        diffuseColor.rgb = col;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = wgBump(-vViewPosition, normal, gBump, 0.55);
        // the rock's relief, shaded in world space (smooth at any distance)
        float rockW = gRockW;
        if (rockW > 0.01) {
          vec3 nWorld = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
          vec3 rn = wgRockNormal(vWPos, nWorld, 0.55);
          normal = normalize(mix(normal, normalize((viewMatrix * vec4(rn, 0.0)).xyz), rockW));
        }`);
  };
  return mat;
}
