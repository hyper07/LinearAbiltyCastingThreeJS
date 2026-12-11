// The cabin and everything around it: log walls with notched corners and
// round log ends, plank gables, a cedar-shingle roof that holds snow, a stone
// chimney, a door, shuttered windows with a flower box, a porch with a
// lantern, a chopping stump with an axe and a woodpile, a rain barrel, a
// split-rail fence, and down at the lake a jetty with a rowboat on a rope.
// The windows and lantern glow at dusk, at night and in storms; smoke rises
// from the chimney and leans with the wind, thicker when it is cold.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { NOISE_GLSL, rng } from './noise.js';
import { CABIN, LAKE, heightAt } from './world.js';
import { VORONOI_GLSL } from './terrain.js';

// one material for the whole cabin; each vertex says what it is made of
const KIND = { log: 0, plank: 1, shingle: 2, stone: 3, door: 4, frame: 5, glass: 6, metal: 7, leaf: 8, flower: 9, soot: 10, rope: 11, hull: 12, end: 13, chink: 14, shutter: 15 };

function tag(g, kind) {
  g = g.index ? g.toNonIndexed() : g;
  // keep the part's own surface coordinates for the wood: around/along a
  // cylinder, polar on a round cut end; z is the part's size, to scale grain
  g.computeBoundingBox();
  const bb = g.boundingBox, size = Math.max(bb.max.x - bb.min.x, bb.max.y - bb.min.y, bb.max.z - bb.min.z);
  const n = g.attributes.position.count, uv = g.attributes.uv, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = uv ? uv.getX(i) : 0; a[i * 3 + 1] = uv ? uv.getY(i) : 0; a[i * 3 + 2] = size; }
  if (uv) g.deleteAttribute('uv');
  g.setAttribute('aUv', new THREE.BufferAttribute(a, 3));
  g.setAttribute('aKind', new THREE.BufferAttribute(new Float32Array(n).fill(kind), 1));
  return g;
}
function at(g, x, y, z, ry = 0, rx = 0, rz = 0) {
  g.rotateX(rx); g.rotateZ(rz); g.rotateY(ry); g.translate(x, y, z);
  return g;
}

function cabinMaterial(U) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.85 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uGlow: U.windowGlow, uSnow: U.snow, uWet: U.wet, uTime: U.time, uFrost: U.frost });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aKind; attribute vec3 aUv; varying float vKind; varying vec3 vCW; varying vec3 vCN; varying vec3 vCL; varying vec3 vUv3;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vKind = aKind; vCL = position; vUv3 = aUv;
        vCW = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vCN = normalize(mat3(modelMatrix) * objectNormal);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        uniform float uGlow, uSnow, uWet, uTime, uFrost; varying float vKind; varying vec3 vCW; varying vec3 vCN; varying vec3 vCL; varying vec3 vUv3;
        float gRough; vec3 gEmit; float gShingle; float gH;
        ${NOISE_GLSL} ${VORONOI_GLSL}
        // weathered softwood: fine grain lines that wander, a tone per piece
        vec3 woodTone(float id) {
          return mix(vec3(0.43, 0.28, 0.16), vec3(0.33, 0.21, 0.12), id) * (0.9 + 0.2 * wgHash2(vec2(id * 7.1, 3.3)));
        }
        float grainLines(vec2 q, float freq) {
          float w = wgFbm2(q * vec2(0.6, 2.0)) * 5.0;
          float l = 0.5 + 0.5 * sin(q.y * freq + w);
          return l * l * l;
        }`)
      .replace('#include <map_fragment>', `
        vec3 P = vCL; vec3 N = normalize(vCN);
        float k = floor(vKind + 0.5);
        float n1 = wgNoise(vCW * 6.0), n2 = wgNoise(vCW * 22.0);
        vec3 c = vec3(0.5); gRough = 0.85; gEmit = vec3(0.0); gShingle = 0.0;
        gH = 0.0;
        if (k == 0.0) {        // a round log: grain along it, drying cracks, knots, dark seams underneath
          float along = vUv3.y * vUv3.z, around = vUv3.x;
          float id = wgHash2(vec2(floor(vCL.y * 4.47 + 0.3), floor(vCL.x * 0.3) + floor(vCL.z * 0.4) * 3.0 + vUv3.z));
          vec2 q = vec2(along * 1.6, around * 9.0);
          float lines = grainLines(q, 26.0);
          c = woodTone(id) * (0.82 + lines * 0.28 + (n2 - 0.5) * 0.12);
          // checks: long thin splits where the log dried
          float ck = abs(fract(around * 3.0 + wgNoise2(vec2(along * 0.5, id * 9.0)) * 0.25) - 0.5);
          float crack = smoothstep(0.018, 0.004, 0.5 - ck) * smoothstep(0.4, 0.62, wgNoise2(vec2(along * 0.9, around * 3.0 + id * 5.0)));
          // knots: dark eyes with a lighter ring
          vec3 kv = wgVoronoi(vec2(along * 1.8 + id * 3.0, around * 7.0));
          float knot = smoothstep(0.16, 0.05, kv.x) * step(0.72, kv.y);
          float kring = smoothstep(0.22, 0.16, kv.x) * (1.0 - smoothstep(0.16, 0.1, kv.x)) * step(0.72, kv.y);
          c = mix(c, vec3(0.16, 0.1, 0.06), knot * 0.85);
          c *= 1.0 + kring * 0.18;
          c *= 1.0 - crack * 0.7;
          // sun and rain bleach the upper faces silver-grey; the undersides sit in the seam's shadow
          c = mix(c, vec3(0.47, 0.44, 0.4) * (0.85 + n2 * 0.2), smoothstep(0.2, 0.9, N.y) * 0.4);
          c *= 0.55 + 0.45 * smoothstep(-0.85, 0.1, N.y);
          gH = lines * 0.25 - crack * 1.2 - knot * 0.4;
          gRough = 0.88;
        } else if (k == 14.0) { // chinking between the logs
          c = vec3(0.3, 0.27, 0.23) * (0.8 + n2 * 0.3 + n1 * 0.1);
          gRough = 0.95;
        } else if (k == 13.0) { // a sawn end: growth rings, a dark pith, the bark rim, radial splits
          vec2 e = vUv3.xy * 2.0 - 1.0;
          float r = length(e), ang = atan(e.y, e.x);
          float wob = wgNoise2(e * 3.0 + vUv3.z * 7.0) * 0.08;
          float rings = 0.5 + 0.5 * sin((r + wob) * (vUv3.z > 0.4 ? 42.0 : 26.0));
          c = mix(vec3(0.64, 0.49, 0.32), vec3(0.54, 0.39, 0.24), rings * 0.55) * (0.9 + n2 * 0.15);
          c = mix(c, vec3(0.62, 0.42, 0.24), 0.15);                       // a warm orange-brown cut
          c *= 1.0 - smoothstep(0.12, 0.0, r) * 0.45;                    // pith
          c = mix(c, vec3(0.24, 0.16, 0.1), smoothstep(0.82, 0.92, r));  // bark rim
          // one or two drying cracks from the heart outward, at a random angle per log
          float seed = wgHash2(floor(vCW.xz * 7.0) + floor(vCW.y * 9.0));
          float a0 = seed * 6.2831, a1 = a0 + 2.0 + seed * 2.0;
          float d0 = abs(atan(sin(ang - a0), cos(ang - a0))), d1 = abs(atan(sin(ang - a1), cos(ang - a1)));
          float wig = wgNoise2(vec2(r * 9.0, seed * 30.0)) * 0.12;
          float split = smoothstep(0.07, 0.0, d0 + wig - 0.02) * smoothstep(0.08, 0.3, r) * (1.0 - smoothstep(0.55 + seed * 0.3, 0.85, r));
          split = max(split, smoothstep(0.05, 0.0, d1 + wig) * step(0.55, seed) * smoothstep(0.3, 0.5, r) * (1.0 - smoothstep(0.75, 0.88, r)));
          c *= 1.0 - split * 0.75;
          gH = rings * 0.2 - split;
        } else if (k == 1.0 || k == 4.0 || k == 15.0) { // boards: gaps between them, grain along them; the door is painted and worn
          bool isFlat = abs(N.y) > 0.6;
          float b = (isFlat ? P.x : (abs(N.x) > 0.5 ? P.z : P.x)) / 0.16;
          float gq = isFlat ? P.z : P.y;
          float id = wgHash2(vec2(floor(b), vUv3.z * 3.0));
          float lines = grainLines(vec2(gq * 2.0, fract(b) * 2.2 + id * 4.0), 22.0);
          float gap = smoothstep(0.06, 0.0, 0.5 - abs(fract(b) - 0.5));
          c = woodTone(id) * (0.86 + lines * 0.26 + (n2 - 0.5) * 0.12);
          c = mix(c, vec3(0.46, 0.43, 0.39), 0.25 + smoothstep(0.3, 0.9, N.y) * 0.2);
          c *= 1.0 - gap * 0.65;
          gH = lines * 0.2 - gap;
          if (k == 4.0 || k == 15.0) {
            vec3 paint = (k == 4.0 ? vec3(0.5, 0.13, 0.09) : vec3(0.13, 0.25, 0.16)) * (0.88 + n2 * 0.18);
            float wear = smoothstep(0.55, 0.78, wgFbm2(vec2(P.x, P.y) * 7.0) + gap * 0.5 + smoothstep(0.7, 1.0, abs(P.y - 0.9)) * 0.3);
            c = mix(paint, c, wear * 0.85);
            gH *= wear;
          }
        } else if (k == 2.0) { // cedar shakes in overlapping rows; snow and frost settle along them
          vec2 q = vec2(vCL.x * 6.2, vCL.y * 6.8);   // rows run along the ridge, in the cabin's own frame
          float row = floor(q.y); q.x += row * 0.5 + wgHash2(vec2(row, 1.0)) * 0.3;
          float id = wgHash2(vec2(floor(q.x), row));
          float fy = fract(q.y), fx = fract(q.x);
          float grain = grainLines(vec2(fx * 0.4 + id * 3.0, fy * 3.0), 30.0);
          c = mix(vec3(0.3, 0.2, 0.13), vec3(0.5, 0.36, 0.23), id) * (0.82 + grain * 0.22 + n2 * 0.15);
          c = mix(c, vec3(0.42, 0.4, 0.37), smoothstep(0.4, 0.9, wgNoise(vCW * 0.8)) * 0.35);   // weathered grey
          float lip = smoothstep(0.16, 0.0, fy);                       // the butt of the row above throws a shadow
          float gap = smoothstep(0.05, 0.0, min(fx, 1.0 - fx));
          c *= 1.0 - lip * 0.5 - gap * 0.22;
          c = mix(c, vec3(0.2, 0.28, 0.12), smoothstep(0.72, 0.86, wgNoise(vCW * 1.5)) * 0.35 * (1.0 - uSnow));  // moss
          float up = smoothstep(0.3, 0.7, N.y);
          float cover = clamp(max(uSnow * 1.15, uFrost * 0.75), 0.0, 1.0) * up;
          float lying = cover * (0.8 + 0.2 * smoothstep(0.1, 0.6, fy)) * (1.0 - lip * 0.35) * (1.0 - gap * 0.3);
          c = mix(c, vec3(0.88, 0.91, 0.96) * (0.92 + n2 * 0.1), lying);
          gH = fy * 0.9 - gap * 0.6;
          gRough = mix(0.88, 0.7, cover);
        } else if (k == 3.0 || k == 10.0) { // stones in mortar
          vec3 v = wgVoronoi(vec2(vCW.x + vCW.z, vCW.y * 1.6) * 3.2);
          float stone = smoothstep(0.06, 0.12, v.z - v.x);
          c = mix(vec3(0.5, 0.48, 0.44), mix(vec3(0.33, 0.32, 0.31), vec3(0.5, 0.45, 0.4), v.y) * (0.8 + n2 * 0.3), stone);
          if (k == 10.0) c *= 0.25;
        } else if (k == 5.0) { c = vec3(0.36, 0.22, 0.12) * (0.85 + n2 * 0.25);   // window and door frames: oiled wood
        } else if (k == 6.0) { // window glass: dark by day; at night a warm room behind it
          c = vec3(0.05, 0.06, 0.07); gRough = 0.1;
          float flick = 0.92 + 0.08 * sin(uTime * 7.0 + vCW.x * 3.0) * sin(uTime * 3.1);
          vec2 g = vUv3.xy;
          float room = 0.55 + 0.6 * smoothstep(1.0, 0.15, g.y);                   // the fire's light low in the room
          float curtain = smoothstep(0.1, 0.24, g.x) * smoothstep(0.9, 0.76, g.x); // curtains drawn to the sides
          vec3 warm = mix(vec3(0.85, 0.32, 0.1), vec3(1.0, 0.62, 0.26), curtain);
          gEmit = warm * uGlow * 1.6 * flick * room * (0.55 + 0.45 * curtain);
        } else if (k == 7.0) { c = vec3(0.22, 0.22, 0.24); gRough = 0.4;
        } else if (k == 8.0) { c = vec3(0.15, 0.3, 0.08) * (0.7 + n2 * 0.6);
        } else if (k == 9.0) { c = mix(vec3(0.9, 0.3, 0.25), vec3(0.95, 0.85, 0.3), step(0.5, wgHash2(floor(vCW.xz * 12.0))));
        } else if (k == 11.0) { c = vec3(0.6, 0.52, 0.38);
        } else if (k == 12.0) { // the boat: painted hull, wooden thwarts
          c = mix(vec3(0.2, 0.32, 0.38), vec3(0.85, 0.82, 0.75), step(0.0, vCL.y - 0.02)) * (0.85 + n2 * 0.2);
        }
        if (k != 2.0 && k != 6.0) c = mix(c, vec3(0.88, 0.9, 0.95), uSnow * smoothstep(0.75, 0.95, N.y) * 0.9);
        c *= 1.0 - uWet * 0.3 * step(k, 5.0);
        diffuseColor.rgb = c;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(gRough, 0.35, uWet * 0.6);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += gEmit;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          // fine relief from the wood (grain, splits, board gaps), faded out with distance
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
          vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
          float det = dot(sx, r1);
          float fade = 1.0 - smoothstep(18.0, 45.0, length(vViewPosition));
          vec2 dh = vec2(dFdx(gH), dFdy(gH)) * 0.012 * fade;
          normal = normalize(abs(det) * normal - sign(det) * (dh.x * r1 + dh.y * r2));
        }
        if (gShingle > 99.0) { vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition); vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1); vec2 dh = vec2(dFdx(gShingle), dFdy(gShingle)) * 0.6; normal = normalize(abs(det) * normal - sign(det) * (dh.x * r1 + dh.y * r2)); }`);
  };
  return m;
}

export function createCabin(scene, shared) {
  const U = shared.uniforms;
  const R = rng(55);
  const parts = [];
  const W = 4.4, D = 3.2, LOG = 0.13, COURSES = 8, WALL = COURSES * LOG * 1.72;

  // ---- log walls: alternating courses so the corners interlock ----
  for (let i = 0; i < COURSES; i++) {
    const y = LOG + i * LOG * 1.72;
    // every course has a log on all four walls; the end walls sit half a course up, so the corners interlock
    for (const long of [true, false]) for (const s of [-1, 1]) {
      const len = (long ? W : D) + 0.55;
      const g = new THREE.CylinderGeometry(LOG, LOG, len, 16, 1, true);
      g.rotateZ(Math.PI / 2);
      if (!long) g.rotateY(Math.PI / 2);
      g.translate(long ? 0 : s * W / 2, y + (long ? 0 : LOG * 0.86), long ? s * D / 2 : 0);
      parts.push(tag(g, 0));
      // the round cut ends at the corners
      for (const e of [-1, 1]) {
        const cap = new THREE.CircleGeometry(LOG * 0.98, 16);
        if (long) at(cap, e * len / 2, y, s * D / 2, e * Math.PI / 2);
        else at(cap, s * W / 2, y + LOG * 0.86, e * len / 2, e > 0 ? 0 : Math.PI);
        parts.push(tag(cap, 13));
      }
    }
  }
  // chink between the logs and a floor plate
  const inner = new THREE.BoxGeometry(W - 0.05, WALL, D - 0.05); inner.translate(0, WALL / 2 + 0.05, 0);
  parts.push(tag(inner, 14));

  // ---- gables of vertical planks, and the roof ----
  const RISE = 1.35, OVER = 0.45;
  for (const s of [-1, 1]) {
    const tri = new THREE.Shape([new THREE.Vector2(-D / 2, 0), new THREE.Vector2(D / 2, 0), new THREE.Vector2(0, RISE)]);
    const g = new THREE.ExtrudeGeometry(tri, { depth: 0.08, bevelEnabled: false });
    at(g, s * (W / 2 - 0.04), WALL + 0.12, 0, Math.PI / 2);
    parts.push(tag(g, 1));
  }
  const slope = Math.atan2(RISE, D / 2), roofLen = Math.hypot(RISE, D / 2) + OVER;
  for (const s of [-1, 1]) {
    const g = new THREE.BoxGeometry(W + OVER * 2 + 0.2, 0.12, roofLen);
    g.translate(0, 0, s * roofLen / 2);
    g.rotateX(s * slope);
    g.translate(0, WALL + 0.15 + RISE + 0.06, 0);
    parts.push(tag(g, 2));
  }
  // fascia boards along the eaves, bargeboards up the gables: the roof's thick wooden edge
  const eaveY = WALL + 0.15 + RISE + 0.06 - Math.sin(slope) * roofLen, eaveZ = Math.cos(slope) * roofLen;
  for (const s of [-1, 1]) {
    const fas = new THREE.BoxGeometry(W + OVER * 2 + 0.24, 0.2, 0.06);
    at(fas, 0, eaveY - 0.03, s * (eaveZ + 0.03), 0, s * slope * 0.25);
    parts.push(tag(fas, 1));
    for (const e of [-1, 1]) {
      const barge = new THREE.BoxGeometry(0.07, 0.22, roofLen + 0.06);
      barge.translate(0, -0.02, s * roofLen / 2);
      barge.rotateX(s * slope);
      barge.translate(e * (W / 2 + OVER + 0.12), WALL + 0.15 + RISE + 0.06, 0);
      parts.push(tag(barge, 1));
    }
  }
  const ridge = new THREE.CylinderGeometry(0.09, 0.09, W + OVER * 2 + 0.25, 8); ridge.rotateZ(Math.PI / 2); ridge.translate(0, WALL + 0.24 + RISE, 0);
  parts.push(tag(ridge, 1));

  // ---- stone chimney at the west gable ----
  const chimH = WALL + RISE + 1.3;
  const chim = new THREE.BoxGeometry(0.75, chimH, 0.85); chim.translate(-W / 2 - 0.32, chimH / 2, 0);
  parts.push(tag(chim, 3));
  const cap = new THREE.BoxGeometry(0.9, 0.14, 1.0); cap.translate(-W / 2 - 0.32, chimH + 0.07, 0);
  parts.push(tag(cap, 3));
  const flue = new THREE.BoxGeometry(0.5, 0.02, 0.6); flue.translate(-W / 2 - 0.32, chimH + 0.15, 0);
  parts.push(tag(flue, 10));

  // ---- door, windows, shutters, flower box (the front faces +z) ----
  const F = D / 2 + LOG + 0.01;
  const door = new THREE.BoxGeometry(0.75, 1.45, 0.06); door.translate(0.4, 0.82, F);
  parts.push(tag(door, 4));
  const doorFrame = new THREE.BoxGeometry(0.9, 1.58, 0.04); doorFrame.translate(0.4, 0.84, F - 0.02);
  parts.push(tag(doorFrame, 5));
  const knob = new THREE.SphereGeometry(0.04, 6, 4); knob.translate(0.68, 0.82, F + 0.05);
  parts.push(tag(knob, 7));
  const windowAt = (x, y, z, ry, shutters) => {
    const fr = new THREE.BoxGeometry(0.78, 0.68, 0.05); at(fr, x, y, z, ry); parts.push(tag(fr, 5));
    const gl = new THREE.PlaneGeometry(0.64, 0.54); at(gl, x + Math.sin(ry) * 0.03, y, z + Math.cos(ry) * 0.03, ry); parts.push(tag(gl, 6));
    for (const bar of [[0.64, 0.035], [0.035, 0.54]]) {
      const b = new THREE.BoxGeometry(bar[0], bar[1], 0.03); at(b, x + Math.sin(ry) * 0.045, y, z + Math.cos(ry) * 0.045, ry); parts.push(tag(b, 5));
    }
    if (shutters) for (const s of [-1, 1]) {
      const sh = new THREE.BoxGeometry(0.32, 0.7, 0.04);
      at(sh, x + Math.cos(ry) * s * 0.56 + Math.sin(ry) * 0.02, y, z - Math.sin(ry) * s * 0.56 + Math.cos(ry) * 0.02, ry);
      parts.push(tag(sh, 15));
    }
  };
  windowAt(-1.2, 1.05, F, 0, true);
  windowAt(1.55, 1.05, F, 0, false);
  windowAt(W / 2 + LOG + 0.01, 1.05, 0, Math.PI / 2, true);
  windowAt(-0.6, 1.05, -F, Math.PI, false);
  const fbox = new THREE.BoxGeometry(0.8, 0.16, 0.18); fbox.translate(-1.2, 0.62, F + 0.1); parts.push(tag(fbox, 1));
  for (let i = 0; i < 7; i++) {
    const b = new THREE.IcosahedronGeometry(0.06 + R() * 0.03, 0); b.translate(-1.5 + i * 0.1, 0.74 + R() * 0.04, F + 0.12);
    parts.push(tag(b, i % 2 ? 8 : 9));
  }

  // ---- firewood stacked against the wall beside the door ----
  for (let r = 0; r < 6; r++) for (let i = 0; i < 3; i++) {
    const lx = -0.38 + i * 0.13 + (r % 2) * 0.03, ly = 0.2 + r * 0.12, lz = F + 0.2;
    const rr = 0.055 + R() * 0.012;
    const l = new THREE.CylinderGeometry(rr, rr, 0.34, 10); l.rotateX(Math.PI / 2); l.translate(lx, ly, lz); parts.push(tag(l, 0));
    const e1 = new THREE.CircleGeometry(rr * 0.97, 10); at(e1, lx, ly, lz + 0.171); parts.push(tag(e1, 13));
  }

  // ---- porch: a deck, two posts, a step, the lantern ----
  const deck = new THREE.BoxGeometry(W + 0.4, 0.1, 1.2); deck.translate(0, 0.08, F + 0.6); parts.push(tag(deck, 1));
  const step = new THREE.BoxGeometry(1.0, 0.08, 0.4); step.translate(0.4, -0.02, F + 1.35); parts.push(tag(step, 1));
  for (const x of [-W / 2, W / 2]) { const p = new THREE.CylinderGeometry(0.06, 0.07, WALL + 0.1, 10); p.translate(x, (WALL + 0.1) / 2, F + 1.1); parts.push(tag(p, 0)); }
  const lanternArm = new THREE.BoxGeometry(0.04, 0.04, 0.3); lanternArm.translate(1.0, 1.75, F + 0.15); parts.push(tag(lanternArm, 7));
  const lantern = new THREE.CylinderGeometry(0.08, 0.1, 0.2, 6); lantern.translate(1.0, 1.6, F + 0.28); parts.push(tag(lantern, 6));

  // ---- the yard: stump with an axe, woodpile, rain barrel, fence ----
  const stump = new THREE.CylinderGeometry(0.28, 0.33, 0.42, 18); stump.translate(3.6, 0.21, 2.6); parts.push(tag(stump, 0));
  const stumpTop = new THREE.CircleGeometry(0.28, 18); at(stumpTop, 3.6, 0.425, 2.6, 0, -Math.PI / 2); parts.push(tag(stumpTop, 13));
  const haft = new THREE.CylinderGeometry(0.025, 0.025, 0.7, 5); at(haft, 3.65, 0.7, 2.58, 0, 0, 0.35); parts.push(tag(haft, 1));
  const head = new THREE.BoxGeometry(0.2, 0.09, 0.04); at(head, 3.52, 1.0, 2.58, 0, 0, 0.35); parts.push(tag(head, 7));
  for (let r = 0; r < 3; r++) for (let i = 0; i < 6 - r; i++) {
    const l = new THREE.CylinderGeometry(0.09, 0.09, 0.9, 12); l.rotateX(Math.PI / 2);
    l.translate(-W / 2 - 0.9 + i * 0.19 + r * 0.095, 0.1 + r * 0.16, -D / 2 + 0.6); parts.push(tag(l, 0));
    const e1 = new THREE.CircleGeometry(0.088, 12); at(e1, -W / 2 - 0.9 + i * 0.19 + r * 0.095, 0.1 + r * 0.16, -D / 2 + 1.06); parts.push(tag(e1, 13));
  }
  const barrel = new THREE.CylinderGeometry(0.26, 0.24, 0.6, 12); barrel.translate(W / 2 + 0.45, 0.3, F - 0.3); parts.push(tag(barrel, 1));
  for (const y of [0.1, 0.5]) { const hoop = new THREE.TorusGeometry(0.265, 0.018, 4, 14); at(hoop, W / 2 + 0.45, y, F - 0.3, 0, Math.PI / 2); parts.push(tag(hoop, 7)); }
  // split-rail fence along the yard's front
  for (let i = 0; i < 7; i++) {
    const x = -3.4 + i * 1.3, z = D / 2 + 2.9 + Math.sin(i) * 0.1;
    const post = new THREE.CylinderGeometry(0.05, 0.06, 0.75, 9); post.translate(x, 0.37, z); parts.push(tag(post, 0));
    // (a gap at the gate where the path runs)
    if (i < 6 && i !== 3) for (const y of [0.3, 0.6]) { const rail = new THREE.CylinderGeometry(0.035, 0.035, 1.35, 8); rail.rotateZ(Math.PI / 2); rail.translate(x + 0.65, y, z); parts.push(tag(rail, 0)); }
  }

  const geo = mergeGeometries(parts);
  geo.computeVertexNormals();
  const mat = cabinMaterial(U);
  const cabin = new THREE.Mesh(geo, mat);
  const baseY = heightAt(CABIN.x, CABIN.z) + 0.05;
  cabin.position.set(CABIN.x, baseY, CABIN.z);
  cabin.rotation.y = CABIN.rot;
  cabin.castShadow = cabin.receiveShadow = true;
  scene.add(cabin);

  // the hearth's warm light spilling out of the windows, and the lantern
  const hearth = new THREE.PointLight(0xff9a50, 0, 9, 1.6);
  hearth.position.set(0, 1.0, 0.6);
  cabin.add(hearth);
  const lamp = new THREE.PointLight(0xff8a35, 0, 8, 1.4);
  lamp.position.set(1.0, 1.55, F + 0.4);
  cabin.add(lamp);

  // ---- jetty and rowboat at the lake's west shore ----
  const dock = new THREE.Group();
  const jParts = [];
  const JL = 4.2;
  for (let i = 0; i < 14; i++) { const p = new THREE.BoxGeometry(0.28, 0.06, 1.1); p.translate(i * 0.3, 0, 0); jParts.push(tag(p, 1)); }
  for (const x of [0.1, 1.9, 3.8]) for (const z of [-0.5, 0.5]) { const pile = new THREE.CylinderGeometry(0.06, 0.06, 1.8, 10); pile.translate(x, -0.75, z); jParts.push(tag(pile, 0)); }
  const jetty = new THREE.Mesh(mergeGeometries(jParts), mat);
  jetty.castShadow = jetty.receiveShadow = true;
  dock.add(jetty);
  // the boat: a lofted hull from stacked rings, two thwarts
  const hullPts = [];
  const hull = (() => {
    const ring = 14, len = 9;
    const pos = [], idx = [];
    for (let i = 0; i < len; i++) {
      const t = i / (len - 1) * 2 - 1;
      const w = 0.42 * (1 - t * t * 0.85), d = 0.26 * (1 - t * t * 0.4);
      for (let j = 0; j < ring; j++) {
        const a = Math.PI * (j / (ring - 1));
        pos.push(t * 1.3, -Math.sin(a) * d + (t * t) * 0.12, Math.cos(a) * w);
      }
    }
    for (let i = 0; i < len - 1; i++) for (let j = 0; j < ring - 1; j++) {
      const a = i * ring + j, b = a + ring;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  })();
  const boatParts = [tag(hull, 12)];
  for (const x of [-0.45, 0.4]) { const th = new THREE.BoxGeometry(0.12, 0.04, 0.7); th.translate(x, -0.04, 0); boatParts.push(tag(th, 1)); }
  // floorboards over the bilge, so the boat is dry inside
  for (const z of [-0.12, 0, 0.12]) { const fb = new THREE.BoxGeometry(1.7, 0.02, 0.11); fb.translate(0, -0.19, z); boatParts.push(tag(fb, 1)); }
  const oar = new THREE.BoxGeometry(1.6, 0.03, 0.06); oar.rotateY(0.15); oar.translate(0, 0.0, 0.12); boatParts.push(tag(oar, 1));
  const boat = new THREE.Mesh(mergeGeometries(boatParts), new THREE.MeshStandardMaterial());
  boat.material = (() => { const m = cabinMaterial(U); m.side = THREE.DoubleSide; return m; })();
  boat.castShadow = true;
  dock.add(boat);
  const ropeGeo = new THREE.BufferGeometry().setFromPoints(Array.from({ length: 12 }, () => new THREE.Vector3()));
  const rope = new THREE.Line(ropeGeo, new THREE.LineBasicMaterial({ color: 0x6a5a40 }));
  dock.add(rope);
  const shore = { x: LAKE.x - LAKE.rx * 0.82, z: LAKE.z - 2.6 };
  dock.position.set(shore.x - 0.6, LAKE.y + 0.32, shore.z);
  dock.rotation.y = -0.1;
  scene.add(dock);
  // it floats: the gunwales ride 20 cm above the water, the keel just under it
  const boatHome = new THREE.Vector3(JL - 0.3, -0.12, 1.25);
  boat.position.copy(boatHome);

  // ---- chimney smoke: soft billboards that rise, spread and drift ----
  const SM = 70;
  const smokeGeo = new THREE.InstancedBufferGeometry();
  smokeGeo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
  smokeGeo.setIndex([0, 1, 2, 0, 2, 3]);
  const seeds = new Float32Array(SM * 4);
  for (let i = 0; i < SM; i++) seeds.set([R(), R(), R(), i / SM], i * 4);
  smokeGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
  smokeGeo.instanceCount = SM;
  const top = new THREE.Vector3(-W / 2 - 0.32, chimH + 0.2, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), CABIN.rot).add(cabin.position);
  const smokeMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: U.time, uWind: U.wind, uWindStr: U.windStr, uOrigin: { value: top }, uAmt: U.smoke, uSun: U.sunAmount, uSunCol: U.sunCol },
    vertexShader: /* glsl */ `attribute vec4 aSeed; uniform float uTime, uWindStr, uAmt; uniform vec2 uWind; uniform vec3 uOrigin;
      varying vec2 vQ; varying float vA; varying float vLife;
      void main() {
        float life = fract(uTime * 0.09 + aSeed.w);
        float rise = life * 9.0;
        vec2 drift = uWind * (0.4 + uWindStr * 2.4) * life * life * 9.0;
        vec3 c = uOrigin + vec3(drift.x + sin(life * 6.0 + aSeed.x * 6.0) * 0.4 * life, rise, drift.y + cos(life * 5.0 + aSeed.y * 6.0) * 0.4 * life);
        float size = 0.5 + life * 3.2 * (0.8 + aSeed.z * 0.4);
        vec4 mv = viewMatrix * vec4(c, 1.0);
        float r = aSeed.x * 6.28 + life * 1.5;
        mv.xy += mat2(cos(r), -sin(r), sin(r), cos(r)) * position.xy * size;
        gl_Position = projectionMatrix * mv;
        vQ = position.xy; vLife = life;
        vA = smoothstep(0.0, 0.08, life) * (1.0 - life) * uAmt;
      }`,
    fragmentShader: /* glsl */ `uniform float uSun; uniform vec3 uSunCol; varying vec2 vQ; varying float vA; varying float vLife; ${NOISE_GLSL}
      void main() {
        float d = length(vQ) * 2.0;
        float puff = smoothstep(1.0, 0.2, d) * (0.6 + wgNoise2(vQ * 5.0 + vLife * 3.0) * 0.6);
        vec3 c = mix(vec3(0.42, 0.44, 0.5), vec3(0.85, 0.86, 0.9), 0.4 + 0.6 * uSun) * (0.25 + 0.75 * max(uSun, 0.25));
        gl_FragColor = vec4(c, puff * vA * 0.55);
      }`,
  });
  const smoke = new THREE.Mesh(smokeGeo, smokeMat);
  smoke.frustumCulled = false;
  smoke.renderOrder = 7;
  scene.add(smoke);

  let t = 0;
  return {
    cabin, dock, boat, smoke, hearth, lamp, chimneyTop: top,
    update(dt, state) {
      t += dt;
      // windows and lantern: lit from dusk, through the night, and in storms
      const want = Math.max(state.dusk, state.storm * 0.8);
      U.windowGlow.value += (want - U.windowGlow.value) * Math.min(1, dt * 0.8);
      hearth.intensity = U.windowGlow.value * 5.0 * (0.9 + 0.1 * Math.sin(t * 9) * Math.sin(t * 3.3));
      lamp.intensity = U.windowGlow.value * 4.6 * (0.95 + 0.05 * Math.sin(t * 11));
      U.smoke.value = 0.45 + state.cold * 0.4 + state.dusk * 0.25;
      // the boat rides the lake: bob, rock with the wind, swing on its rope; when
      // the lake freezes it is held fast in the ice, sitting a little low
      const w = U.windStr.value;
      const free = 1 - Math.min(1, Math.max(0, (state.ice - 0.3) / 0.4));
      const sway = (v) => v * free;
      boat.position.set(boatHome.x + sway(Math.sin(t * 0.3) * 0.15 * (0.5 + w)), boatHome.y + sway(Math.sin(t * 1.3) * 0.03 * (1 + w * 2)) + (1 - free) * 0.09, boatHome.z + sway(Math.sin(t * 0.21) * 0.25 * (0.3 + w)));
      boat.rotation.set(sway(Math.sin(t * 1.1) * 0.04 * (1 + w * 3)) + (1 - free) * 0.03, sway(Math.sin(t * 0.25) * 0.15 * (0.3 + w)) + (1 - free) * 0.12, sway(Math.sin(t * 1.7 + 1) * 0.03 * (1 + w * 3)) - (1 - free) * 0.04);
      const a = new THREE.Vector3(JL - 0.3, 0.05, 0.5), b = boat.position.clone().add(new THREE.Vector3(-1.2, 0.05, 0).applyEuler(boat.rotation));
      const p = rope.geometry.attributes.position;
      for (let i = 0; i < 12; i++) {
        const k = i / 11;
        p.setXYZ(i, a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k - Math.sin(k * Math.PI) * 0.18, a.z + (b.z - a.z) * k);
      }
      p.needsUpdate = true;
    },
  };
}
