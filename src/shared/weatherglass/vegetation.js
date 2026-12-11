// Everything that grows: a carpet of grass tufts, wildflowers, pines on the
// mountain shoulders and the eastern hill, broadleaf trees and cherry
// blossoms on the meadow and the river banks, birches by the pond, and
// boulders. Trees are built from parts (trunk, branches, a crown of leaf
// cards drawn on a canvas) and drawn instanced; every plant leans with the
// wind in its vertex shader (a travelling gust wave plus flutter), carries
// snow on its upper faces in winter, and the broadleaf crowns follow the
// season — green, blossom pink, autumn copper, bare.

import * as THREE from 'three';
import { AIR_GLSL } from './air.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { NOISE_GLSL, rng, noise2 } from './noise.js';
import { MAP, CABIN, LAKE, ISLE, POND, MARSH, BRIDGE, CAVE, caveLocal, heightAt, heightAt as islandHeight, waterAt, rockiness, pathDist, polyDist, RIVER, OUTFLOW } from './world.js';
import { ROCK_GLSL, BUMP_GLSL } from './terrain.js';

// world-space wind displacement; k is how much this vertex bends (0 root → 1 tip)
export const WIND_GLSL = /* glsl */ `
uniform float uTime, uWindStr; uniform vec2 uWind;
${AIR_GLSL}
// how far a point bends: the ambient breeze with travelling gusts and flutter,
// plus the local air of the wind tool, plus a shiver where a plant was shaken
vec3 wgWind(vec3 wp, float k) {
  float gust = 0.5 + 0.5 * sin(dot(wp.xz, uWind) * 0.42 - uTime * 2.1);
  float fl = sin(uTime * 3.7 + wp.x * 1.3 + wp.z * 0.7) * 0.5 + sin(uTime * 5.9 + wp.z * 1.7) * 0.3;
  float s = uWindStr * (0.35 + gust * 0.95) + 0.05;
  vec3 d = vec3(uWind.x, 0.0, uWind.y) * s * k + vec3(fl, 0.0, fl * 0.6) * 0.05 * k * (0.35 + uWindStr);
  vec4 air = wgAir(wp.xz);
  float sp = min(air.w, 30.0);
  d += vec3(air.x, 0.0, air.y) * 0.05 * k;
  float fl2 = sin(uTime * 9.0 + wp.x * 2.1 + wp.y * 1.7) * 0.6 + sin(uTime * 13.0 + wp.z * 2.3) * 0.4;
  d += vec3(fl2, 0.0, fl2 * 0.7) * 0.012 * k * sp;
  float ph = uTime * 15.0 + wp.x * 0.7 + wp.z * 1.1;
  d += vec3(sin(ph), 0.0, cos(ph * 1.13)) * air.z * 0.24 * k;
  return d;
}`;

/** Bend an instanced material with the wind: `bend` is a GLSL expression for k. */
function windy(mat, U, bend, amount = 1, extra = {}) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uTime: U.time, uWind: U.wind, uWindStr: U.windStr, uSnow: U.snow, uAir: U.air, uAirBox: U.airBox, ...extra.uniforms });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${WIND_GLSL}\nuniform float uSnow;\n${extra.vpars || ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        {
          mat4 wm = modelMatrix;
          #ifdef USE_INSTANCING
            wm = modelMatrix * instanceMatrix;
          #endif
          vec3 wpos = (wm * vec4(transformed, 1.0)).xyz;
          float k = ${bend};
          vec3 d = wgWind(wpos, k) * ${amount.toFixed(3)};
          transformed += inverse(mat3(wm)) * d;
          ${extra.vbody || ''}
        }`);
    if (extra.frag) sh.fragmentShader = extra.frag(sh.fragmentShader);
    prev?.(sh);
  };
  return mat;
}

// ---------- geometry builders ----------

function tuftGeometry(R) {
  const blades = [];
  const n = 9;
  for (let b = 0; b < n; b++) {
    const a = R() * Math.PI * 2, r = R() * 0.1;
    const h = 0.2 + R() * 0.24, w = 0.012 + R() * 0.009;
    const lean = 0.04 + R() * 0.1, la = R() * Math.PI * 2;
    const pos = [], hh = [], idx = [];
    const SEG = 3;
    for (let s = 0; s <= SEG; s++) {
      const t = s / SEG, ww = w * (1 - t * 0.92);
      const bx = Math.cos(a) * r + Math.cos(la) * lean * t * t, bz = Math.sin(a) * r + Math.sin(la) * lean * t * t;
      const px = -Math.sin(a + 0.7) * ww, pz = Math.cos(a + 0.7) * ww;
      pos.push(bx - px, t * h, bz - pz, bx + px, t * h, bz + pz);
      hh.push(t, t);
      if (s < SEG) { const i = s * 2; idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aH', new THREE.Float32BufferAttribute(hh, 1));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    g.setIndex(idx);
    blades.push(g);
  }
  return mergeGeometries(blades);
}

/** Colour a geometry: base → tip by height, and a `aLeaf` flag for the shader. */
function paint(g, base, leaf, tip = base) {
  const p = g.attributes.position;
  g.computeBoundingBox();
  const { min, max } = g.boundingBox;
  const col = new Float32Array(p.count * 3), lf = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const r = Math.hypot(p.getX(i), p.getZ(i));
    const t = leaf ? Math.min(1, r / 0.35) : (p.getY(i) - min.y) / Math.max(0.001, max.y - min.y);
    for (let c = 0; c < 3; c++) col[i * 3 + c] = base[c] + (tip[c] - base[c]) * t;
    lf[i] = leaf;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aLeaf', new THREE.BufferAttribute(lf, 1));
}

/** A tapered tube along a polyline: radius r0 at the start to r1 at the end. */
function taperedTube(pts, r0, r1, radial, col0, col1) {
  const pos = [], nor = [], colr = [], idx = [];
  const T = new THREE.Vector3(), Nn = new THREE.Vector3(), B = new THREE.Vector3(), ref = new THREE.Vector3();
  let prevN = null;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    T.copy(pts[Math.min(pts.length - 1, i + 1)]).sub(pts[Math.max(0, i - 1)]).normalize();
    // carry the frame along the curve so the tube does not twist
    if (!prevN) { ref.set(Math.abs(T.y) < 0.9 ? 0 : 1, Math.abs(T.y) < 0.9 ? 1 : 0, 0); Nn.crossVectors(T, ref).normalize(); }
    else Nn.copy(prevN).addScaledVector(T, -prevN.dot(T)).normalize();
    prevN = Nn.clone();
    B.crossVectors(T, Nn);
    const t = i / (pts.length - 1), r = r0 + (r1 - r0) * t;
    for (let k = 0; k < radial; k++) {
      const a = (k / radial) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      const nx = Nn.x * ca + B.x * sa, ny = Nn.y * ca + B.y * sa, nz = Nn.z * ca + B.z * sa;
      pos.push(p.x + nx * r, p.y + ny * r, p.z + nz * r);
      nor.push(nx, ny, nz);
      for (let c = 0; c < 3; c++) colr.push(col0[c] + (col1[c] - col0[c]) * t);
    }
    if (i < pts.length - 1) for (let k = 0; k < radial; k++) {
      const a0 = i * radial + k, a1 = i * radial + (k + 1) % radial, b0 = a0 + radial, b1 = a1 + radial;
      idx.push(a0, b0, a1, a1, b0, b1);
    }
  }
  // a cap at the tip so thin ends are not open
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3));
  g.setIndex(idx);
  return g.toNonIndexed();
}

function branchGeometry(R, kind) {
  // a tree that branches like one: a curved, tapering trunk splits into limbs,
  // limbs into branches, branches into a fine web of twigs (four orders). Unit
  // height; the crown sits around 0.62 (birch 0.78), so the twigs fill it.
  const birch = kind === 'birch', blossom = kind === 'blossom';
  const parts = [];
  const barkA = birch ? [0.82, 0.8, 0.74] : blossom ? [0.15, 0.1, 0.08] : [0.1, 0.075, 0.06];
  const barkB = birch ? [0.62, 0.58, 0.52] : blossom ? [0.2, 0.14, 0.11] : [0.15, 0.11, 0.085];
  const twig = birch ? [0.26, 0.19, 0.16] : [0.2, 0.15, 0.12];
  const up = new THREE.Vector3(0, 1, 0), tmp = new THREE.Vector3(), axis = new THREE.Vector3();
  const randomPerp = (d) => { tmp.set(R() - 0.5, R() - 0.5, R() - 0.5); tmp.addScaledVector(d, -tmp.dot(d)); return tmp.lengthSq() < 1e-6 ? tmp.set(1, 0, 0) : tmp.normalize(); };
  const maxDepth = 3;
  const grow = (start, dir, len, rad, depth) => {
    const segs = depth === 0 ? 7 : depth === 1 ? 5 : depth === 2 ? 4 : 3;
    const pts = [start.clone()];
    const d = dir.clone();
    for (let i = 1; i <= segs; i++) {
      // wander a little, and bend toward the light
      d.addScaledVector(randomPerp(d), (depth === 0 ? 0.12 : 0.3) * R()).addScaledVector(up, depth === 0 ? 0.05 : (birch ? 0.1 : 0.035) + depth * 0.025).normalize();
      pts.push(pts[i - 1].clone().addScaledVector(d, len / segs));
    }
    const tipR = depth === maxDepth ? rad * 0.25 : rad * 0.55;
    const c0 = depth >= 2 ? (birch ? barkB : barkB) : barkA, c1 = depth >= 2 ? twig : barkB;
    parts.push(taperedTube(pts, rad, tipR, depth === 0 ? 14 : depth === 1 ? 9 : depth === 2 ? 5 : 3, c0, depth === 0 ? barkA : c1));
    if (depth >= maxDepth) return;
    const kids = depth === 0 ? (birch ? 4 : 5) : depth === 1 ? 4 : 4;
    const from = depth === 0 ? (birch ? 0.45 : 0.5) : 0.3;
    for (let k = 0; k < kids; k++) {
      const t = from + (1 - from) * ((k + R() * 0.8) / kids);
      const fi = t * segs, i0 = Math.min(segs - 1, Math.floor(fi)), f = fi - i0;
      const at = pts[i0].clone().lerp(pts[i0 + 1], f);
      // swing away from the parent around it, spreading the azimuths evenly
      const spread = (depth === 0 ? (birch ? 0.55 : 1.0) : 0.75) + (R() - 0.5) * 0.35;
      axis.copy(randomPerp(d));
      const nd = d.clone().applyAxisAngle(axis, spread).applyAxisAngle(d, (k / kids) * Math.PI * 2 + R() * 0.8).normalize();
      if (depth === 0) nd.lerp(up, birch ? 0.3 : 0.04).normalize();
      const rAt = rad + (tipR - rad) * t;
      grow(at, nd, len * (depth === 0 ? (birch ? 0.62 : 0.85) : 0.62) * (0.75 + R() * 0.45) * (1.15 - t * 0.35), rAt * (depth === 0 ? 0.62 : 0.6), depth + 1);
    }
    // the leader carries on past the last fork
    if (depth < 2) grow(pts[segs], d.clone().lerp(up, 0.3).normalize(), len * 0.5, tipR, depth + 1);
  };
  grow(new THREE.Vector3(0, -0.05, 0), new THREE.Vector3((R() - 0.5) * 0.14, 1, (R() - 0.5) * 0.14).normalize(), birch ? 0.7 : 0.46, birch ? 0.03 : 0.062, 0);
  const g = mergeGeometries(parts);
  // aLeaf = 0 for the shader that shares paint()'s attributes
  g.setAttribute('aLeaf', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count), 1));
  return g;
}

function barkMaterial(U) {
  return windy(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), U, 'clamp(position.y, 0.0, 1.0) * clamp(position.y, 0.0, 1.0) * 0.25', 1, {
    vpars: 'varying vec3 vBW;', vbody: 'vBW = wpos;',
    frag: (f) => f.replace('#include <common>', `#include <common>\nvarying vec3 vBW; ${NOISE_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float furrow = wgNoise(vBW * vec3(34.0, 5.0, 34.0)) * 0.65 + wgNoise(vBW * vec3(90.0, 14.0, 90.0)) * 0.35;
        float pale = step(0.55, diffuseColor.r);
        diffuseColor.rgb *= mix(0.62 + furrow * 0.6, 0.85 + furrow * 0.2, pale);
        // lichen on the dark barks; black lenticels and scars on birch
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.46, 0.36), smoothstep(0.66, 0.8, wgNoise(vBW * 2.6)) * 0.4 * (1.0 - pale));
        float len = smoothstep(0.72, 0.8, wgNoise(vBW * vec3(9.0, 60.0, 9.0))) * pale;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.12, 0.1, 0.09), len * 0.85);`),
  });
}

/** A fir bough: a stem with needles both sides, tapering to the tip. */
function boughTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 160;
  const g = c.getContext('2d');
  const R = rng(9);
  g.lineCap = 'round';
  const stem = (x0, y0, x1, y1, w, needles, nl) => {
    g.strokeStyle = 'rgb(150,150,150)'; g.lineWidth = w;
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    for (let i = 0; i < needles; i++) {
      const t = i / needles, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
      const L = nl * (1 - t * 0.6) * (0.7 + R() * 0.5);
      const ang = Math.atan2(y1 - y0, x1 - x0);
      for (const sgn of [-1, 1]) {
        const a = ang + sgn * (0.75 + R() * 0.35);
        const v = 170 + R() * 85;
        g.strokeStyle = `rgb(${v},${v},${v})`; g.lineWidth = 1.1 + R() * 0.8;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); g.stroke();
      }
    }
  };
  stem(4, 80, 250, 80, 4, 120, 34);
  for (let i = 0; i < 10; i++) {
    const x = 22 + i * 22, side = i % 2 ? 1 : -1;
    stem(x, 80, x + 38, 80 + side * (36 - i * 2.6), 2, 26, 17 - i * 0.8);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function coreGeometry() {
  const g = new THREE.IcosahedronGeometry(1, 3);
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    v.multiplyScalar(0.82 + noise2(v.x * 2.2 + v.z, v.y * 2.2 - v.z) * 0.36);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

// autumn colours: gold → orange → scarlet → crimson along r, a little varied leaf to leaf
export const AUTUMN_GLSL = /* glsl */ `
vec3 wgAutumn(float r, float jitter) {
  r = clamp(r + (jitter - 0.5) * 0.18, 0.0, 1.0);
  vec3 c = mix(vec3(0.93, 0.7, 0.12), vec3(0.92, 0.43, 0.07), smoothstep(0.12, 0.42, r));
  c = mix(c, vec3(0.8, 0.13, 0.05), smoothstep(0.45, 0.72, r));
  c = mix(c, vec3(0.52, 0.06, 0.09), smoothstep(0.82, 1.0, r));
  // a few leaves still green-gold, a few already brown
  c = mix(c, vec3(0.55, 0.55, 0.12), smoothstep(0.86, 1.0, jitter) * 0.5);
  c = mix(c, vec3(0.38, 0.22, 0.1), smoothstep(0.1, 0.0, jitter) * 0.7);
  return c * (0.85 + jitter * 0.3);
}`;

function coreMaterial(U, blossom, birch, tint = '', leafTex = null) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uLeafCol: U.leafCol, uLeafAmt: U.leafAmount, uBlossom: U.blossom, uSnow: U.snow, uAutumn: U.autumn, uLeafTex: { value: leafTex } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uLeafAmt, uBlossom; attribute float aTree; varying vec3 vCW; varying vec3 vCN; varying float vTree;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vTree = aTree;
        transformed *= smoothstep(0.15, 0.6, ${blossom ? 'max(uLeafAmt, uBlossom)' : 'uLeafAmt'});
        vCW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
        vCN = mat3(modelMatrix * instanceMatrix) * objectNormal;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        uniform vec3 uLeafCol; uniform float uBlossom, uSnow, uAutumn; uniform sampler2D uLeafTex; varying vec3 vCW; varying vec3 vCN; varying float vTree; ${NOISE_GLSL} ${AUTUMN_GLSL}`)
      .replace('#include <map_fragment>', `
        float spk = wgNoise(vCW * 9.0) * 0.6 + wgNoise(vCW * 26.0) * 0.4;
        // never a smooth shell: it is cut by the leaf texture itself, laid on from
        // the side it faces most, so even up close it reads as overlapping leaves
        vec3 an = abs(normalize(vCN));
        vec2 tc = an.x > an.y && an.x > an.z ? vCW.zy : (an.y > an.z ? vCW.xz : vCW.xy);
        if (texture2D(uLeafTex, tc * 1.4).a < 0.5 || wgNoise(vCW * 2.2) < 0.3) discard;
        vec3 leaf = uLeafCol;
        ${tint}
        leaf = mix(leaf, wgAutumn(vTree, spk), uAutumn);
        vec3 c = leaf * 0.26 * (0.4 + spk * 0.9);
        ${blossom ? 'c = mix(c, vec3(0.75, 0.48, 0.58), uBlossom);' : ''}
        diffuseColor.rgb = c;`);
  };
  return m;
}

function leafTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const R = rng(5);
  g.clearRect(0, 0, 256, 256);
  g.scale(2, 2);
  // a spray of leaves on twigs: shades vary leaf to leaf so a card reads as a cluster
  g.strokeStyle = 'rgba(90,80,70,0.9)'; g.lineWidth = 1.4;
  // twigs fanning from the card's middle, small pointed leaves set along them
  const twigs = [];
  for (let k = 0; k < 9; k++) {
    const an = k * 0.7 + R() * 0.4, L = 36 + R() * 20;
    twigs.push([an, L]);
    g.lineWidth = 1.1; g.beginPath(); g.moveTo(64, 64); g.lineTo(64 + Math.cos(an) * L, 64 + Math.sin(an) * L); g.stroke();
  }
  for (let i = 0; i < 240; i++) {
    const [an, L] = twigs[i % twigs.length];
    const tt = 0.12 + R() * 0.88, side = R() < 0.5 ? -1 : 1;
    const x = 64 + Math.cos(an) * L * tt, y = 64 + Math.sin(an) * L * tt;
    const a = an + side * (0.5 + R() * 0.7), s = 4.0 + R() * 3.6;
    const v = 140 + R() * 115;
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.save(); g.translate(x + Math.cos(a) * s, y + Math.sin(a) * s); g.rotate(a);
    // a pointed leaf: two curves meeting at the tip
    g.beginPath(); g.moveTo(-s, 0); g.quadraticCurveTo(-s * 0.1, -s * 0.62, s, 0); g.quadraticCurveTo(-s * 0.1, s * 0.62, -s, 0); g.fill();
    g.strokeStyle = `rgba(${v * 0.7},${v * 0.7},${v * 0.7},0.7)`; g.lineWidth = 0.5; g.beginPath(); g.moveTo(-s, 0); g.lineTo(s * 0.8, 0); g.stroke();
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// ---------- placement ----------

function free(x, z, { path = 1.0, cabin = 4.2, water = 0.6 } = {}) {
  if (x < MAP.X0 + 0.6 || x > MAP.X1 - 0.6 || z < MAP.Z0 + 0.6 || z > MAP.Z1 - 0.6) return false;
  if (pathDist(x, z) < path) return false;
  if (Math.hypot(x - CABIN.x, z - CABIN.z) < cabin) return false;
  if (Math.hypot(x - BRIDGE.x, z - BRIDGE.z) < 2.2) return false;
  { const c = caveLocal(x, z); if (c.u > -7.5 && c.u < CAVE.L + 2 && Math.abs(c.v) < 5.5 - Math.max(0, -c.u) * 0.2) return false; }
  for (const [dx, dz] of [[0, 0], [water, 0], [-water, 0], [0, water], [0, -water]]) if (waterAt(x + dx, z + dz) !== null) return false;
  return true;
}

export function createVegetation(scene, shared) {
  const U = shared.uniforms;
  const group = new THREE.Group();
  scene.add(group);
  const R = rng(2024);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3();
  const color = new THREE.Color();
  const place = (mesh, i, x, y, z, sc, rotY = R() * 6.283, tilt = 0) => {
    e.set(tilt * (R() - 0.5), rotY, tilt * (R() - 0.5));
    q.setFromEuler(e);
    m4.compose(v.set(x, y, z), q, s.set(sc, sc, sc));
    mesh.setMatrixAt(i, m4);
  };

  // ----- grass -----
  const tuft = tuftGeometry(R);
  const spots = [];
  const G = 0.2;
  for (let gz = MAP.Z0 + 0.3; gz < MAP.Z1 - 0.3; gz += G) for (let gx = MAP.X0 + 0.3; gx < MAP.X1 - 0.3; gx += G) {
    const x = gx + (R() - 0.5) * G, z = gz + (R() - 0.5) * G;
    if (rockiness(x, z) > 0.42 + (noise2(x * 0.7, z * 0.7) - 0.5) * 0.2) continue;
    if (!free(x, z, { path: 0.55, cabin: 2.9, water: 0.25 })) continue;
    // thinner in patches so the ground breathes
    if (noise2(x * 0.35 + 9, z * 0.35) < 0.28 && R() < 0.6) continue;
    spots.push([x, z]);
  }
  const grassMat = windy(new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide, vertexColors: false }), U, 'aH * aH', 1.0, {
    uniforms: { uGrassA: U.grassA, uGrassB: U.grassB, uGrassDry: U.grassDry, uDry: U.dry, uWet: U.wet, uFrost: U.frost, uField: U.field, uFieldBox: U.fieldBox },
    vpars: 'attribute float aH; varying float vH; varying vec3 vGW; varying vec2 vFld; uniform sampler2D uField; uniform vec4 uFieldBox;',
    vbody: 'vH = aH; vGW = wpos; vec4 fl = texture2D(uField, (wpos.xz - uFieldBox.xy) / uFieldBox.zw); vFld = vec2(min(1.0, fl.r * 1.4), min(1.0, fl.g * 1.7)); transformed.y *= 1.0 - vFld.y * 0.6;',
    frag: (f) => f.replace('#include <common>', `#include <common>
        uniform vec3 uGrassA, uGrassB, uGrassDry; uniform float uDry, uWet, uFrost, uSnow; varying float vH; varying vec3 vGW; varying vec2 vFld;
        ${NOISE_GLSL}`)
      .replace('#include <map_fragment>', `
        float pn = wgNoise2(vGW.xz * 0.33);
        vec3 g = mix(uGrassA, uGrassB, smoothstep(0.3, 0.7, pn));
        g = mix(g, uGrassDry, uDry * smoothstep(0.42, 0.78, wgNoise2(vGW.xz * 0.45)));
        #ifdef USE_COLOR
          g *= vColor.rgb;
        #endif
        g *= mix(0.35, 1.45, vH * vH);
        g += vec3(0.06, 0.07, 0.02) * smoothstep(0.7, 1.0, vH);   // tips catch the light
        g = mix(g, vec3(0.86, 0.9, 0.95), vFld.y * smoothstep(0.2, 0.9, vH) * 0.9 + uFrost * vH * 0.4);
        g *= 1.0 - vFld.x * 0.3;
        diffuseColor.rgb = g;`)
      .replace('#include <color_fragment>', ''),
  });
  const grass = new THREE.InstancedMesh(tuft, grassMat, spots.length);
  spots.forEach(([x, z], i) => {
    // tussocks: tall in drifts, short where the ground is trodden or thin
    const tall = noise2(x * 0.28 + 5, z * 0.28 - 3);
    const sc = (0.7 + R() * 0.45) * (0.75 + tall * 0.9);
    place(grass, i, x, heightAt(x, z) - 0.02, z, Math.max(0.45, sc));
    const b = 0.85 + R() * 0.3;
    grass.setColorAt(i, color.setRGB(b * (0.95 + R() * 0.1), b, b * (0.9 + R() * 0.15)));
  });
  grass.receiveShadow = true; grass.name = 'grass-tuft';
  grass.castShadow = false;
  group.add(grass);

  // ----- wildflowers: little heads on stalks, in drifts -----
  const flowerGeo = (() => {
    const stalk = new THREE.CylinderGeometry(0.006, 0.009, 0.4, 3); stalk.translate(0, 0.2, 0);
    paint(stalk, [0.18, 0.35, 0.1], 0);
    const head = new THREE.CylinderGeometry(0.05, 0.02, 0.025, 7); head.translate(0, 0.41, 0);
    const hc = new Float32Array(head.attributes.position.count * 3).fill(1);
    head.setAttribute('color', new THREE.BufferAttribute(hc, 3));
    head.setAttribute('aLeaf', new THREE.BufferAttribute(new Float32Array(head.attributes.position.count).fill(1), 1));
    return mergeGeometries([stalk.toNonIndexed(), head.toNonIndexed()].map((g) => { g.deleteAttribute('uv'); return g; }));
  })();
  const flowerSpots = [];
  for (let i = 0; i < 12000 && flowerSpots.length < 4200; i++) {
    const x = MAP.X0 + R() * MAP.W, z = MAP.Z0 + R() * MAP.D;
    if (noise2(x * 0.22 + 4, z * 0.22) < 0.45) continue;
    if (rockiness(x, z) > 0.3 || !free(x, z, { path: 0.7, cabin: 3, water: 0.5 })) continue;
    flowerSpots.push([x, z]);
  }
  // buttercup, daisy, cornflower, poppy, violet, aster
  const FLOWER_COLS = [[0.98, 0.8, 0.12], [0.97, 0.97, 0.94], [0.25, 0.42, 0.98], [0.95, 0.12, 0.1], [0.55, 0.3, 0.85], [0.9, 0.5, 0.85]];
  const flowerMat = windy(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), U, 'clamp(position.y * 2.4, 0.0, 1.0)', 1.0, {
    uniforms: { uFlowers: U.flowers },
    vpars: 'uniform float uFlowers; attribute float aLeaf;',
    vbody: 'transformed *= mix(1.0, uFlowers, aLeaf); transformed.y *= mix(0.2, 1.0, uFlowers);',
  });
  const flowers = new THREE.InstancedMesh(flowerGeo, flowerMat, flowerSpots.length);
  flowerSpots.forEach(([x, z], i) => {
    place(flowers, i, x, heightAt(x, z), z, 0.8 + R() * 0.5);
    const c = FLOWER_COLS[Math.floor(noise2(x * 0.3, z * 0.3) * 5.99 + R() * 1.2) % FLOWER_COLS.length];
    flowers.setColorAt(i, color.setRGB(...c));
  });
  flowers.castShadow = false; flowers.name = 'wildflowers';
  group.add(flowers);

  // ----- trees: pick spots -----
  // pines and spruces on the mountain shoulders and the foothills; mixed woods of
  // oak, maple and birch in the lowland groves; willows on the river banks and the
  // marsh; shrubs on the wood edges; a few dead snags; cherries by the cabin
  const trees = { pine: [], broad: [], blossom: [], birch: [], maple: [], willow: [], shrub: [], snag: [] };
  const taken = [];
  const clear = (x, z, r) => taken.every(([tx, tz, tr]) => Math.hypot(x - tx, z - tz) > (r + tr) * 0.75);
  const add = (kind, x, z, size, extra) => { trees[kind].push(extra === undefined ? [x, z, size] : [x, z, size, extra]); taken.push([x, z, size * 0.5]); };
  const conifer = (x, z, spruceOdds) => {
    const spruce = R() < spruceOdds;
    const sz = spruce ? 2.4 + R() * 2.2 : 2.2 + R() * 1.8;
    if (clear(x, z, sz * (spruce ? 0.32 : 0.45))) add('pine', x, z, sz, spruce ? 0.7 : 1);
  };
  for (let i = 0; i < 40000; i++) {
    const x = MAP.X0 + R() * MAP.W, z = MAP.Z0 + R() * MAP.D;
    { const fx = x - CABIN.x, fz = z - CABIN.z; if (Math.hypot(fx, fz) < 9 && fx * Math.sin(CABIN.rot) + fz * Math.cos(CABIN.rot) > 0) continue; }
    if (!free(x, z, { path: 1.4, cabin: 4.4, water: 1.0 })) continue;
    const h = heightAt(x, z), rk = rockiness(x, z);
    const forest = noise2(x * 0.12 + 2, z * 0.12 - 5), grove = noise2(x * 0.06 - 8, z * 0.06 + 3);
    const onHill = Math.hypot(x - 25, z + 25) < 7.5, westHill = Math.hypot(x + 38, z - 22) < 11.5;
    const rd = Math.min(polyDist(RIVER, x, z, 5).d, polyDist(OUTFLOW, x, z, 5).d);
    const md = Math.hypot((x - MARSH.x) / MARSH.r, (z - MARSH.z) / (MARSH.r * 0.8));
    const r1 = R();
    if (h > 3.2 && rk < 0.55 && h < 15 && trees.pine.length < 480 && r1 < (h > 5 ? 0.5 : 0.22)) conifer(x, z, h > 6.5 || Math.abs(x) > 34 ? 0.55 : 0.15);
    else if (onHill && trees.pine.length < 520 && r1 < 0.5) conifer(x, z, 0.3);
    else if (h < 4.6 && rk < 0.3) {
      if (((rd > 2.2 && rd < 4.2) || (md > 1.3 && md < 2.1)) && trees.willow.length < 24 && r1 < 0.07) {
        const sz = 2.6 + R() * 1.2;
        if (clear(x, z, sz * 0.6)) add('willow', x, z, sz);
      } else if ((forest > 0.66 || grove > 0.7 || westHill) && r1 < 0.26) {
        const k = R();
        if (k < 0.36 && trees.broad.length < 170) { const sz = 2.4 + R() * 1.6; if (clear(x, z, sz * 0.55)) add('broad', x, z, sz); }
        else if (k < 0.66 && trees.maple.length < 120) { const sz = 2.2 + R() * 1.4; if (clear(x, z, sz * 0.5)) add('maple', x, z, sz); }
        else if (k < 0.84 && trees.birch.length < 110) { const sz = 2.6 + R() * 0.9; if (clear(x, z, sz * 0.4)) add('birch', x, z, sz); }
        else if (k < 0.97) conifer(x, z, 0.8);
        else if (trees.snag.length < 14) { const sz = 2.2 + R() * 1.4; if (clear(x, z, sz * 0.4)) add('snag', x, z, sz); }
      } else if (rd > 2.2 && rd < 4.5 && trees.broad.length < 170 && r1 < 0.05) {
        const sz = 2.2 + R() * 1.3;
        if (clear(x, z, sz * 0.55)) add('broad', x, z, sz);
      } else if (trees.shrub.length < 260 && r1 < (forest > 0.48 || grove > 0.55 ? 0.06 : 0.01)) {
        const sz = 0.9 + R() * 0.8;
        if (clear(x, z, sz * 0.5)) add('shrub', x, z, sz);
      }
    }
  }
  // a few placed with intent: blossoms by the cabin and the pond, birches by the pond, the island's two trees
  for (const [x, z, sz] of [[-11.2, -17.8, 2.6], [-22.6, -12.4, 2.3], [-6.5, -14.8, 2.5], [4.5, -25.4, 2.4], [-24.5, -17.8, 2.2], [8.5, -26.8, 2.2]]) if (free(x, z, { path: 1, cabin: 4, water: 0.8 })) add('blossom', x, z, sz);
  for (const [x, z, sz] of [[-26.2, -4.2, 2.9], [-24.8, -3.4, 3.2], [-19.4, -4.6, 2.7], [-27.6, -9.4, 3]]) if (free(x, z, { path: 1, cabin: 3, water: 0.6 })) add('birch', x, z, sz);
  add('broad', ISLE.x + 0.2, ISLE.z - 0.3, 2.3);
  // hero oaks: one behind the cabin, one over the meadow path; a great maple by the marsh
  add('broad', CABIN.x + 3.0, CABIN.z - 4.6, 4.8);
  add('broad', CABIN.x - 4.8, CABIN.z - 3.4, 4.2);
  add('broad', -4.5, -11.5, 4.4);
  if (free(MARSH.x + 7, MARSH.z - 5, { water: 1 })) add('maple', MARSH.x + 7, MARSH.z - 5, 4.0);
  add('pine', ISLE.x - 0.9, ISLE.z + 0.6, 2.2, 1);

  const conifers = buildConifers(trees, U, R);
  group.add(conifers.group);
  const { trunks, boughs } = conifers;
  const broadleaf = buildCrowns(trees, U, R);
  group.add(broadleaf.group);
  const { crowns } = broadleaf;

  // ----- boulders -----
  const { shapes: SHAPES, material: rockMat } = rockKit(U);
  const rockSpots = [[], [], []];   // per shape: [x, z, scale, sink]
  for (let i = 0; i < 60000; i++) {
    const x = MAP.X0 + R() * MAP.W, z = MAP.Z0 + R() * MAP.D;
    if (!free(x, z, { path: 0.9, cabin: 3.6, water: 0.0 })) continue;
    const rd = Math.min(polyDist(RIVER, x, z, 3).d, polyDist(OUTFLOW, x, z, 3).d);
    const rk = rockiness(x, z);
    const forest = noise2(x * 0.12 + 2, z * 0.12 - 5);
    const r1 = R();
    if (rd > 1.1 && rd < 2.4 && r1 < 0.12 && rockSpots[0].length < 260) rockSpots[0].push([x, z, 0.22 + R() * 0.35, 0.1]);          // river stones
    else if (rk > 0.42 && rk < 0.85 && r1 < 0.05 && rockSpots[1].length < 900) rockSpots[1].push([x, z, 0.12 + R() ** 2 * 0.45, 0.25]);   // scree under the cliffs
    else if (forest > 0.62 && rk < 0.4 && r1 < 0.004 && rockSpots[0].length < 260) rockSpots[0].push([x, z, 0.5 + R() * 0.7, 0.3]);  // mossy wood boulders
    else if (rk < 0.3 && r1 < 0.0012) rockSpots[R() < 0.5 ? 0 : 2].push([x, z, 0.5 + R() * 0.9, 0.3]);                     // erratics on the meadows
    else if (Math.hypot(x - 7, z - 30) < 5 && r1 < 0.05 && rockSpots[1].length < 900) rockSpots[1].push([x, z, 0.4 + R() * 1.0, 0.3]); // the tor's blocks
  }
  // stepping stones in the river below the pool, and slabs at the cave mouth
  for (const [x, z] of [[-2.6, -28.6], [-1.6, -27.4], [-0.9, -26.3]]) rockSpots[0].push([x, z, 0.3, 0.1]);
  for (const [u, vv, sc] of [[-4.5, 3.2, 0.9], [-5.2, -3.6, 0.7], [-2.2, 3.4, 0.5]]) {
    const fx = Math.sin(CAVE.dir), fz = Math.cos(CAVE.dir);
    rockSpots[1].push([CAVE.x - u * fx + vv * fz, CAVE.z - u * fz - vv * fx, sc, 0.3]);
  }
  const rocks = SHAPES.map((geo, k) => {
    const mesh = new THREE.InstancedMesh(geo, rockMat, Math.max(1, rockSpots[k].length));
    mesh.count = rockSpots[k].length;
    rockSpots[k].forEach(([x, z, sc, sink], i) => place(mesh, i, x, heightAt(x, z) - sc * sink * 0.5 + sc * 0.08, z, sc, R() * 6.28, k === 2 ? 0.25 : 0.5));
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  });

  // ----- weeds and the woodland floor -----
  const weeds = createWeeds(group, U, R, trees, free);

  return { group, grass, flowers, flowerSpots, boughs, trunks, crowns, rocks, trees, weeds };
}

// ---------- weeds and the woodland floor ----------
// Ferns in the shade of the woods (green, rusting in autumn, gone in winter);
// seed grasses in the meadow drifts; thistles on the rough ground (purple in
// summer, then seed); toadstools under the trees in autumn; heather on the
// foothills, flowering late summer. All instanced, all swaying with the wind.

function fernTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  const R = rng(21);
  g.strokeStyle = 'rgb(170,170,170)'; g.lineCap = 'round';
  g.lineWidth = 2.2; g.beginPath(); g.moveTo(2, 32); g.lineTo(254, 32); g.stroke();
  // pinnae: paired leaflets, longest a third of the way out, each finely lobed
  for (let i = 0; i < 34; i++) {
    const t = i / 34, x = 6 + t * 244;
    const L = 28 * Math.sin(Math.min(1, t * 1.25 + 0.12) * Math.PI) * (0.9 + R() * 0.15);
    for (const sg of [-1, 1]) {
      const v = 150 + R() * 100;
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.save(); g.translate(x, 32); g.rotate(sg * (1.0 - t * 0.3));
      g.beginPath(); g.moveTo(0, 0);
      for (let k = 0; k <= 6; k++) { const u = k / 6; g.lineTo(u * L, -(2.6 + Math.sin(u * 19) * 0.7) * (1 - u)); }
      for (let k = 6; k >= 0; k--) { const u = k / 6; g.lineTo(u * L, (2.6 + Math.sin(u * 19 + 1) * 0.7) * (1 - u)); }
      g.fill(); g.restore();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function createWeeds(group, U, R, trees, free) {
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3(), color = new THREE.Color();
  const put = (mesh, i, x, y, z, sc, sy = sc) => {
    e.set((R() - 0.5) * 0.15, R() * 6.28, (R() - 0.5) * 0.15); q.setFromEuler(e);
    mesh.setMatrixAt(i, m4.compose(v.set(x, y, z), q, s.set(sc, sy, sc)));
  };
  const woods = [...trees.broad, ...trees.maple, ...trees.birch, ...trees.pine.filter((p) => heightAt(p[0], p[1]) < 7)];
  const nearWood = (k) => { const t = woods[Math.floor(R() * woods.length)]; const a = R() * 6.28, d = t[2] * (0.25 + R() * 0.6); return [t[0] + Math.cos(a) * d, t[1] + Math.sin(a) * d]; };
  const out = {};

  // ---- ferns ----
  {
    const parts = [];
    for (let k = 0; k < 7; k++) {
      const g = new THREE.PlaneGeometry(1, 0.26, 8, 1);
      g.translate(0.5, 0, 0);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setXYZ(i, x, Math.sin(x * 2.2) * 0.42 - x * x * 0.3, y); }
      g.rotateY((k / 7) * 6.283 + (k % 2) * 0.3);
      g.scale(0.85 + (k % 3) * 0.12, 1, 0.85 + (k % 3) * 0.12);
      g.computeVertexNormals();
      parts.push(g);
    }
    const geo = mergeGeometries(parts);
    const tex = fernTexture();
    const mat = windy(new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.4, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.8 }), U, 'clamp(length(position.xz), 0.0, 1.0) * 0.6', 0.6, {
      uniforms: { uAutumn: U.autumn, uLeafAmt: U.leafAmount, uDry: U.dry },
      vpars: 'uniform float uLeafAmt; varying float vFr; varying vec3 vFW;',
      vbody: 'vFW = wpos; vFr = length(position.xz); transformed.y *= smoothstep(0.1, 0.6, uLeafAmt) * 0.85 + 0.15; transformed *= step(0.15, uLeafAmt);',
      frag: (f) => f.replace('#include <common>', `#include <common>
          uniform float uAutumn, uDry, uSnow; varying float vFr; varying vec3 vFW; ${NOISE_GLSL}`)
        .replace('#include <map_fragment>', `#include <map_fragment>
          vec3 fern = mix(vec3(0.16, 0.3, 0.07), vec3(0.3, 0.42, 0.1), vFr) * (0.8 + wgNoise(vFW * 3.0) * 0.4);
          fern = mix(fern, mix(vec3(0.62, 0.32, 0.1), vec3(0.45, 0.25, 0.1), wgNoise(vFW * 5.0)), max(uAutumn, uDry * 0.4));
          diffuseColor.rgb *= fern * 1.3;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.88, 0.9, 0.94), uSnow * 0.6);`),
    });
    const spots = [];
    for (let i = 0; i < 9000 && spots.length < 1500 && woods.length; i++) {
      const [x, z] = nearWood();
      if (rockiness(x, z) < 0.4 && free(x, z, { path: 0.8, cabin: 3.5, water: 0.4 })) spots.push([x, z]);
    }
    const mesh = new THREE.InstancedMesh(geo, mat, spots.length);
    spots.forEach(([x, z], i) => put(mesh, i, x, heightAt(x, z) - 0.03, z, 0.45 + R() * 0.4));
    mesh.receiveShadow = true;
    group.add(mesh);
    out.ferns = mesh; mesh.name = 'fern';
  }

  // ---- seed grasses and thistles: stalks with heads, coloured per instance ----
  const stalkMat = (heads) => windy(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }), U, 'clamp(position.y * 1.6, 0.0, 1.0)', 1.0, {
    uniforms: { uDry: U.dry, uAutumn: U.autumn, uFlowers: U.flowers },
    vpars: 'attribute float aLeaf; varying float vHead;', vbody: 'vHead = aLeaf;',
    frag: (f) => f.replace('#include <common>', '#include <common>\nuniform float uDry, uAutumn, uFlowers, uSnow; varying float vHead;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 stem = mix(vec3(0.24, 0.36, 0.1), vec3(0.55, 0.47, 0.26), max(uDry, uAutumn));
        // heads: ${heads} in bloom, then gone to seed
        vec3 head = mix(vColor.rgb, vec3(0.6, 0.52, 0.36), max(uAutumn, 1.0 - uFlowers) * 0.85);
        diffuseColor.rgb = mix(stem, head, vHead);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.88, 0.9, 0.94), uSnow * 0.5);`),
  });
  {
    // a clump of three timothy stalks, each with a long soft head
    const parts = [];
    for (let k = 0; k < 3; k++) {
      const hgt = 0.5 + k * 0.08, a = k * 2.1, lean = 0.05;
      const st = new THREE.CylinderGeometry(0.004, 0.006, hgt, 3); st.translate(0, hgt / 2, 0);
      paint(st, [1, 1, 1], 0);
      const hd = new THREE.CylinderGeometry(0.012, 0.01, 0.12, 5); hd.translate(0, hgt + 0.05, 0);
      paint(hd, [1, 1, 1], 1);
      for (const g of [st, hd]) { g.rotateZ(lean); g.rotateY(a); g.translate(Math.cos(a) * 0.03, 0, Math.sin(a) * 0.03); g.deleteAttribute('uv'); }
      parts.push(st.toNonIndexed(), hd.toNonIndexed());
    }
    const geo = mergeGeometries(parts);
    const spots = [];
    for (let i = 0; i < 60000 && spots.length < 3600; i++) {
      const x = MAP.X0 + R() * MAP.W, z = MAP.Z0 + R() * MAP.D;
      if (noise2(x * 0.18 - 3, z * 0.18 + 7) < 0.55) continue;
      if (rockiness(x, z) > 0.3 || !free(x, z, { path: 0.7, cabin: 3, water: 0.5 })) continue;
      spots.push([x, z]);
    }
    const mesh = new THREE.InstancedMesh(geo, stalkMat('pale green-gold'), spots.length);
    spots.forEach(([x, z], i) => { put(mesh, i, x, heightAt(x, z) - 0.02, z, 0.8 + R() * 0.6); mesh.setColorAt(i, color.setRGB(0.62, 0.66, 0.36)); });
    group.add(mesh);
    out.seedGrass = mesh; mesh.name = 'seed-grass';
  }
  {
    // a thistle: a stout stalk, spiny leaves, two or three purple heads
    const parts = [];
    const st = new THREE.CylinderGeometry(0.008, 0.014, 0.62, 4); st.translate(0, 0.31, 0); paint(st, [1, 1, 1], 0); parts.push(st);
    for (let k = 0; k < 4; k++) {
      const lf = new THREE.PlaneGeometry(0.2, 0.05, 3, 1); lf.translate(0.1, 0, 0);
      const p = lf.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) * (1 - p.getX(i) * 3.5) + Math.sin(p.getX(i) * 60) * 0.012);
      lf.rotateX(-1.2); lf.rotateZ(0.35); lf.rotateY(k * 1.6); lf.translate(0, 0.12 + k * 0.08, 0);
      paint(lf, [1, 1, 1], 0); parts.push(lf);
    }
    for (const [hx, hy, hz] of [[0, 0.66, 0], [0.06, 0.56, 0.02], [-0.05, 0.52, -0.03]]) {
      const hd = new THREE.SphereGeometry(0.03, 7, 5); hd.scale(1, 1.15, 1); hd.translate(hx, hy, hz);
      paint(hd, [1, 1, 1], 1); parts.push(hd);
    }
    const geo = mergeGeometries(parts.map((g) => { g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; }));
    const spots = [];
    for (let i = 0; i < 40000 && spots.length < 700; i++) {
      const x = MAP.X0 + R() * MAP.W, z = MAP.Z0 + R() * MAP.D;
      if (noise2(x * 0.3 + 11, z * 0.3) < 0.62) continue;
      if (rockiness(x, z) > 0.45 || !free(x, z, { path: 0.8, cabin: 3.5, water: 0.6 })) continue;
      spots.push([x, z]);
    }
    const mesh = new THREE.InstancedMesh(geo, stalkMat('purple'), spots.length);
    spots.forEach(([x, z], i) => { put(mesh, i, x, heightAt(x, z) - 0.02, z, 0.8 + R() * 0.5); mesh.setColorAt(i, color.setRGB(0.62 + R() * 0.1, 0.22, 0.6)); });
    mesh.castShadow = true;
    group.add(mesh);
    out.thistles = mesh; mesh.name = 'thistle';
  }

  // ---- toadstools under the trees, autumn only: fly agarics and brown boletes ----
  {
    const stem = new THREE.CylinderGeometry(0.018, 0.024, 0.11, 7); stem.translate(0, 0.055, 0);
    paint(stem, [0.92, 0.9, 0.82], 0);
    const cap = new THREE.SphereGeometry(0.06, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.5); cap.scale(1, 0.62, 1); cap.translate(0, 0.1, 0);
    paint(cap, [1, 1, 1], 1);
    const geo = mergeGeometries([stem, cap].map((g) => { g.deleteAttribute('uv'); return g.toNonIndexed(); }));
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 });
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uAutumn = U.autumn;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uAutumn; attribute float aLeaf; varying float vCap; varying vec3 vMP;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCap = aLeaf; vMP = position; transformed *= smoothstep(0.2, 0.6, uAutumn);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vCap; varying vec3 vMP; ${NOISE_GLSL}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          if (vCap > 0.5) {
            // white warts on the red caps
            float wart = step(0.78, wgNoise(vMP * 90.0)) * step(0.5, vColor.r - vColor.g);
            diffuseColor.rgb = mix(vColor.rgb, vec3(0.95, 0.93, 0.86), wart);
          }`);
    };
    const spots = [];
    for (let i = 0; i < 4000 && spots.length < 420 && woods.length; i++) {
      const [x, z] = nearWood();
      if (rockiness(x, z) < 0.35 && free(x, z, { path: 0.6, cabin: 3, water: 0.4 })) spots.push([x, z]);
    }
    const mesh = new THREE.InstancedMesh(geo, mat, spots.length);
    spots.forEach(([x, z], i) => {
      put(mesh, i, x, heightAt(x, z) - 0.01, z, 0.7 + R() * 0.8);
      mesh.setColorAt(i, R() < 0.45 ? color.setRGB(0.78, 0.1, 0.06) : color.setRGB(0.45 + R() * 0.15, 0.3, 0.16));
    });
    mesh.castShadow = true;
    group.add(mesh);
    out.mushrooms = mesh; mesh.name = 'toadstool';
  }

  // ---- heather on the foothills and the rough ground under the crags ----
  {
    const geo = new THREE.IcosahedronGeometry(1, 2);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); v.multiplyScalar(0.8 + noise2(v.x * 3 + v.z, v.y * 3) * 0.4); v.y = Math.max(-0.1, v.y) * 0.55; p.setXYZ(i, v.x, v.y, v.z); }
    geo.computeVertexNormals();
    const mat = windy(new THREE.MeshStandardMaterial({ roughness: 0.95 }), U, 'clamp(position.y, 0.0, 1.0) * 0.3', 0.4, {
      uniforms: { uAutumn: U.autumn },
      vpars: 'varying vec3 vHW;', vbody: 'vHW = wpos;',
      frag: (f) => f.replace('#include <common>', `#include <common>\nuniform float uAutumn, uSnow; varying vec3 vHW; ${NOISE_GLSL}`)
        .replace('#include <map_fragment>', `
          float n = wgNoise(vHW * 30.0) * 0.6 + wgNoise(vHW * 8.0) * 0.4;
          vec3 c = mix(vec3(0.16, 0.2, 0.1), vec3(0.24, 0.26, 0.14), n);
          // in flower from late summer: a haze of pink-purple bells
          float bloom = smoothstep(0.9, 1.4, 1.0 + uAutumn) * smoothstep(0.45, 0.75, n);
          c = mix(c, vec3(0.62, 0.3, 0.55) * (0.8 + n * 0.4), bloom * 0.85);
          c = mix(c, vec3(0.88, 0.9, 0.94), uSnow * 0.7);
          diffuseColor.rgb = c;`),
    });
    const spots = [];
    for (let i = 0; i < 60000 && spots.length < 900; i++) {
      const x = MAP.X0 + R() * MAP.W, z = MAP.Z0 + R() * MAP.D;
      const h = heightAt(x, z), rk = rockiness(x, z);
      if (h < 3.4 || h > 13 || rk > 0.62 || noise2(x * 0.25, z * 0.25 + 9) < 0.45) continue;
      if (!free(x, z, { path: 0.8, cabin: 3, water: 0.5 })) continue;
      spots.push([x, z]);
    }
    const mesh = new THREE.InstancedMesh(geo, mat, spots.length);
    spots.forEach(([x, z], i) => { const sc = 0.18 + R() * 0.22; put(mesh, i, x, heightAt(x, z) - 0.03, z, sc * 1.3, sc); });
    mesh.receiveShadow = true;
    group.add(mesh);
    out.heather = mesh; mesh.name = 'heather';
  }
  return out;
}

// ---------- asset builders: the trees and rocks, for the island and for any scene ----------

/** Conifers. trees.pine: [[x, z, size, slim]] (slim 1 pine, < 1 spruce); ground(x, z) → y.
 * Returns { group, trunks, boughs, pineCore }. */
export function buildConifers(trees, U, R, ground = islandHeight) {
  const group = new THREE.Group();
  const heightAt = ground;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3();
  const color = new THREE.Color();
  const place = (mesh, i, x, y, z, sc, rotY = R() * 6.283, tilt = 0) => {
    e.set(tilt * (R() - 0.5), rotY, tilt * (R() - 0.5));
    q.setFromEuler(e);
    m4.compose(v.set(x, y, z), q, s.set(sc, sc, sc));
    mesh.setMatrixAt(i, m4);
  };
  // ----- pines: a trunk, and tiers of drooping bough cards drawn with needles -----
  const pineTrunkGeo = (() => { const g = new THREE.CylinderGeometry(0.018, 0.05, 1, 6); g.translate(0, 0.5, 0); g.deleteAttribute('uv'); paint(g, [0.2, 0.13, 0.08], 0, [0.26, 0.18, 0.11]); return g; })();
  const trunks = new THREE.InstancedMesh(pineTrunkGeo, barkMaterial(U), trees.pine.length);
  trunks.castShadow = true;
  const boughTex = boughTexture();
  const BOUGH = (() => {
    // a bough sags as it reaches out: a plane from the trunk (x = 0) to its tip (x = 1)
    const g = new THREE.PlaneGeometry(1, 0.62, 4, 1);
    g.translate(0.5, 0, 0);
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setY(i, -x * x * 0.45); }
    g.computeVertexNormals();
    return g;
  })();
  const perPine = 170;
  const boughs = new THREE.InstancedMesh(BOUGH, null, trees.pine.length * perPine);
  const bc = new Float32Array(trees.pine.length * perPine * 4);
  let bi = 0;
  // pines (slim 1) are open and rounded; spruces (slim < 1) tall, narrow, dark and droopy
  trees.pine.forEach(([x, z, sz, slim = 1], ti) => {
    const y0 = heightAt(x, z) - 0.05;
    const H = sz * 1.15 * (slim < 1 ? 1.28 : 1);
    const spruce = slim < 1, tint = spruce ? [0.74, 0.86, 0.86] : [1.0, 1.0, 0.94];
    place(trunks, ti, x, y0, z, 1, 0, 0);
    m4.compose(v.set(x, y0, z), q.identity(), s.set(sz * 0.9, H * 0.92, sz * 0.9));
    trunks.setMatrixAt(ti, m4);
    const tiers = spruce ? 17 : 13;
    let k = 0;
    for (let t = 0; t < tiers && k < perPine; t++) {
      const f = t / (tiers - 1);
      const y = y0 + H * (0.16 + f * 0.78);
      const len = sz * (0.36 * (1 - f) ** 0.85 + 0.07) * (0.85 + R() * 0.3) * slim;
      const n = Math.max(5, Math.round((11 - f * 5) * (spruce ? 0.95 : 1.1)));
      const off = R() * 6.28;
      for (let j = 0; j < n && k < perPine; j++, k++) {
        const a = off + (j / n) * 6.283 + (R() - 0.5) * 0.4;
        e.set(0, a, (spruce ? -0.42 : -0.25) - R() * 0.25 + f * 0.1, 'YZX');
        // tilt down a little, roll a little, so the tiers do not read as flat discs
        q.setFromEuler(e);
        const roll = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), (R() - 0.5) * 1.3);
        q.multiply(roll);
        m4.compose(v.set(x, y + (R() - 0.5) * 0.08 * sz, z), q, s.set(len, 1, len * (0.9 + R() * 0.3)));
        boughs.setMatrixAt(bi, m4);
        const shade = 0.75 + f * 0.25 + (R() - 0.5) * 0.12;
        boughs.setColorAt(bi, color.setRGB(shade * 0.95 * tint[0], shade * tint[1], shade * 0.95 * tint[2]));
        bc.set([x, y0 + H * 0.55, z, R()], bi * 4);
        bi++;
      }
    }
    // a spire at the top
    e.set(0, R() * 6.28, -1.25, 'YZX'); q.setFromEuler(e);
    m4.compose(v.set(x, y0 + H * 0.9, z), q, s.set(sz * 0.2, 1, sz * 0.12));
    boughs.setMatrixAt(bi, m4); boughs.setColorAt(bi, color.setRGB(1, 1, 1)); bc.set([x, y0 + H * 0.55, z, R()], bi * 4); bi++;
  });
  boughs.count = bi;
  boughs.geometry = BOUGH.clone();
  boughs.geometry.setAttribute('aCenter', new THREE.InstancedBufferAttribute(bc, 4));
  const boughMat = windy(new THREE.MeshStandardMaterial({ map: boughTex, alphaTest: 0.42, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.9 }), U, 'clamp(position.x, 0.0, 1.0) * 0.7 + 0.3', 0.5, {
    uniforms: { uPineCol: U.pineCol },
    vpars: 'attribute vec4 aCenter; varying vec3 vPW; varying float vPUp;',
    vbody: 'vPW = wpos; vPUp = 1.0;',
    frag: (f) => f.replace('#include <common>', `#include <common>
        uniform vec3 uPineCol; uniform float uSnow; varying vec3 vPW; varying float vPUp; ${NOISE_GLSL}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        diffuseColor.rgb *= uPineCol * (0.75 + wgNoise(vPW * 5.0) * 0.5);
        float topside = gl_FrontFacing ? 1.0 : 0.0;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.88, 0.91, 0.95), uSnow * topside * 0.85 * smoothstep(0.3, 0.6, texture2D(map, vMapUv).g));`),
  });
  const pPrev = boughMat.onBeforeCompile;
  boughMat.onBeforeCompile = (sh) => {
    pPrev(sh);
    // light the tree as a soft cone around its trunk
    sh.vertexShader = sh.vertexShader.replace('#include <defaultnormal_vertex>', `#include <defaultnormal_vertex>
      {
        vec3 wp = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;
        vec3 out_ = wp - aCenter.xyz; out_.y = out_.y * 0.25 + 0.9;
        transformedNormal = normalize((viewMatrix * vec4(normalize(out_), 0.0)).xyz);
      }`);
  };
  boughs.material = boughMat;
  boughs.castShadow = boughs.receiveShadow = true;
  boughs.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: boughTex, alphaTest: 0.42 });
  // a dense, dark needle core so a pine reads as a full cone from any side
  const pineCore = (() => {
    // tiered like a real fir: each whorl flares out at its foot and pulls in above,
    // so the silhouette is a stack of skirts, not a smooth cone; ragged all round
    const TIERS = 8, prof = [new THREE.Vector2(0.001, 0)];
    for (let t = 0; t < TIERS; t++) {
      const y0 = t / TIERS, y1 = (t + 1) / TIERS, taper = (r) => (1 - r) ** 0.9;
      prof.push(new THREE.Vector2(taper(y0) * 1.0 + 0.02, y0 + 0.012));
      prof.push(new THREE.Vector2(taper(y0) * 0.86 + 0.02, y0 + (y1 - y0) * 0.35));
      prof.push(new THREE.Vector2(taper(y1) * 0.5 + 0.015, y1 - 0.004));
    }
    prof.push(new THREE.Vector2(0.001, 1.04));
    const g = new THREE.LatheGeometry(prof, 14);
    g.deleteAttribute('uv');
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x);
      const k = 1 + (noise2(a * 2.5 + y * 11, y * 13) - 0.5) * 0.7;
      p.setXYZ(i, x * k, y + (noise2(a * 4, y * 7 + 3) - 0.5) * 0.03, z * k);
    }
    g.computeVertexNormals();
    const m = windy(new THREE.MeshStandardMaterial({ roughness: 0.95 }), U, 'position.y * position.y * 0.5', 1, {
      uniforms: { uPineCol: U.pineCol },
      vpars: 'varying vec3 vCW; varying float vCY;', vbody: 'vCW = wpos; vCY = position.y;',
      frag: (f) => f.replace('#include <common>', `#include <common>\nuniform vec3 uPineCol; uniform float uSnow; varying vec3 vCW; varying float vCY; ${NOISE_GLSL}`)
        .replace('#include <map_fragment>', `
          // the shadowed heart of the tree, seen between the boughs: dark, needled, never smooth
          float nd = wgNoise(vCW * vec3(46.0, 9.0, 46.0)) * 0.6 + wgNoise(vCW * 15.0) * 0.4;
          vec3 c = uPineCol * 0.3 * (0.35 + nd * 0.9);
          c = mix(c, vec3(0.85, 0.88, 0.92), uSnow * smoothstep(0.55, 0.9, wgNoise(vCW * 5.0)) * 0.7);
          diffuseColor.rgb = c;`),
    });
    const mesh = new THREE.InstancedMesh(g, m, trees.pine.length);
    trees.pine.forEach(([x, z, sz, slim = 1], i) => {
      const H = sz * 1.15 * (slim < 1 ? 1.28 : 1), y0 = heightAt(x, z) - 0.05;
      m4.compose(v.set(x, y0 + H * 0.16, z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), R() * 6.28), s.set(sz * 0.16 * slim, H * 0.84, sz * 0.16 * slim));
      mesh.setMatrixAt(i, m4);
    });
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  })();
  group.add(trunks, boughs, pineCore);

  return { group, trunks, boughs, pineCore };
}

/** Broadleaf crowns and snags. trees: { broad, blossom, birch, maple, willow, shrub, snag: [[x, z, size]] }.
 * Returns { group, crowns, leafTex, barkMat }. */
export function buildCrowns(trees, U, R, ground = islandHeight) {
  const group = new THREE.Group();
  const heightAt = ground;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3();
  const color = new THREE.Color();
  const place = (mesh, i, x, y, z, sc, rotY = R() * 6.283, tilt = 0) => {
    e.set(tilt * (R() - 0.5), rotY, tilt * (R() - 0.5));
    q.setFromEuler(e);
    m4.compose(v.set(x, y, z), q, s.set(sc, sc, sc));
    mesh.setMatrixAt(i, m4);
  };
  // ----- broadleaf / blossom / birch: limbs + crowns of leaf cards -----
  const leafTex = leafTexture();
  const barkMat = barkMaterial(U);

  const CARD = new THREE.PlaneGeometry(1, 1);
  const crowns = {};
  const SEASON = { leafCol: U.leafCol, leafAmt: U.leafAmount, blossom: U.blossom };
  // per kind: leaf cards per tree, crown lobes, crown height, lobe radius, card size, limb form,
  // and the autumn range each turns through (0 gold → 0.4 orange → 0.65 scarlet → 1 crimson)
  const KIND = {
    broad: { per: 1050, lobes: 5, crownY: 0.66, lobeR: 0.42, card: 0.215, branch: 'broad', fall: [0.05, 0.5] },
    blossom: { per: 950, lobes: 5, crownY: 0.66, lobeR: 0.42, card: 0.215, branch: 'blossom', fall: [0.35, 0.7] },
    birch: { per: 900, lobes: 4, crownY: 0.74, lobeR: 0.33, card: 0.21, branch: 'birch', fall: [0.0, 0.14] },
    maple: { per: 1000, lobes: 6, crownY: 0.6, lobeR: 0.38, card: 0.2, branch: 'broad', fall: [0.45, 1.0] },
    willow: { per: 1150, lobes: 5, crownY: 0.74, lobeR: 0.42, card: 0.16, branch: 'broad', fall: [0.0, 0.1], hang: true },
    shrub: { per: 220, lobes: 3, crownY: 0.34, lobeR: 0.32, card: 0.22, branch: 'broad', fall: [0.2, 0.9] },
  };
  // the dead snags: limbs only, grey and bare all year
  if (trees.snag.length) {
    const sg = branchGeometry(rng(13), 'broad');
    const snags = new THREE.InstancedMesh(sg, barkMat, trees.snag.length);
    trees.snag.forEach(([x, z, sz], i) => { place(snags, i, x, heightAt(x, z) - 0.05, z, sz, R() * 6.28, 0.12); snags.setColorAt(i, color.setRGB(1.35, 1.3, 1.25)); });
    snags.castShadow = true;
    group.add(snags);
  }
  for (const kind of Object.keys(KIND)) {
    const list = trees[kind];
    if (!list.length) continue;
    const K = KIND[kind];
    const branchGeos = [branchGeometry(rng(11), K.branch), branchGeometry(rng(12), K.branch)];
    const limbs = branchGeos.map((g) => new THREE.InstancedMesh(g, barkMat, list.length));
    limbs.forEach((m) => { m.count = 0; m.castShadow = true; group.add(m); });
    const perTree = K.per;
    const cards = new THREE.InstancedMesh(CARD, null, list.length * perTree);
    const centers = new Float32Array(list.length * perTree * 4), treeRnd = new Float32Array(list.length * perTree);
    const lobesAll = [], lobeTree = [];
    let ci = 0;
    list.forEach(([x, z, sz], ti) => {
      const y = heightAt(x, z) - 0.05;
      const lm = limbs[ti % 2];
      place(lm, lm.count, x, y, z, sz, R() * 6.28, 0.05);
      lm.count++;
      // this tree's own autumn colour, from its kind's range
      const tr = K.fall[0] + R() * (K.fall[1] - K.fall[0]);
      // the crown: a few lobes, cards scattered on their surfaces
      const lobes = K.lobes;
      const crownY = y + sz * K.crownY;
      const lobeList = [];
      for (let l = 0; l < lobes; l++) {
        const a = R() * 6.28, d = l ? sz * (0.2 + R() * 0.14) : 0;
        lobeList.push([x + Math.cos(a) * d, crownY + (l ? (R() - 0.3) * sz * 0.22 : sz * 0.08), z + Math.sin(a) * d, sz * K.lobeR * (0.8 + R() * 0.35)]);
      }
      lobesAll.push(...lobeList);
      for (let l = 0; l < lobes; l++) lobeTree.push(tr);
      for (let k = 0; k < perTree; k++) {
        const [lx, ly, lz, lr] = lobeList[k % lobes];
        const u = R() * 2 - 1, th = R() * 6.28, rr = lr * (0.3 + 0.75 * Math.pow(R(), 0.45));
        let sx = Math.sqrt(1 - u * u) * Math.cos(th), sy = u * 0.8, sz2 = Math.sqrt(1 - u * u) * Math.sin(th);
        let cs = sz * K.card * (0.75 + R() * 0.5);
        if (K.hang) {
          // a willow's leaves hang in curtains from the top of the crown
          const drop = Math.pow(R(), 0.6) * sz * 0.62;
          sy = Math.abs(sy) * 0.6;
          e.set((R() - 0.5) * 0.5, R() * 6.28, (R() - 0.5) * 0.3); q.setFromEuler(e);
          m4.compose(v.set(lx + sx * rr * (1 + drop * 0.25), ly + sy * rr - drop, lz + sz2 * rr * (1 + drop * 0.25)), q, s.set(cs * 0.55, cs * 1.6, cs));
        } else {
          e.set(R() * 6.28, R() * 6.28, R() * 6.28); q.setFromEuler(e);
          m4.compose(v.set(lx + sx * rr, ly + sy * rr, lz + sz2 * rr), q, s.set(cs, cs, cs));
        }
        cards.setMatrixAt(ci, m4);
        const inner = (rr / lr - 0.3) / 0.75; // 0 deep inside the lobe → 1 on its skin
        const shade = (0.45 + 0.4 * Math.max(0, Math.min(1, inner)) + 0.2 * (sy * 0.5 + 0.5)) * (0.9 + (R() - 0.5) * 0.2);
        cards.setColorAt(ci, color.setRGB(shade * (0.92 + R() * 0.16), shade, shade * (0.9 + R() * 0.15)));
        centers.set([lx, ly - lr * 0.4, lz, R()], ci * 4);
        treeRnd[ci] = tr;
        ci++;
      }
    });
    cards.count = ci;
    cards.geometry = CARD.clone();
    cards.geometry.setAttribute('aCenter', new THREE.InstancedBufferAttribute(centers, 4));
    cards.geometry.setAttribute('aTree', new THREE.InstancedBufferAttribute(treeRnd, 1));
    const isBlossom = kind === 'blossom', isBirch = kind === 'birch';
    const tintGLSL = kind === 'birch' ? 'leaf *= vec3(1.05, 1.08, 0.82);' : kind === 'willow' ? 'leaf *= vec3(1.12, 1.15, 0.7);' : kind === 'maple' ? 'leaf *= vec3(0.95, 1.05, 0.85);' : '';
    const leafMat = windy(new THREE.MeshStandardMaterial({ map: leafTex, alphaTest: 0.45, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.85 }), U, K.hang ? '1.4' : '1.0', 0.55, {
      uniforms: { uLeafCol: SEASON.leafCol, uLeafAmt: SEASON.leafAmt, uBlossom: SEASON.blossom, uAutumn: U.autumn },
      vpars: `attribute vec4 aCenter; attribute float aTree; uniform float uLeafAmt, uBlossom; varying float vRand, vTree; varying vec3 vLW; varying float vUp;`,
      vbody: `vRand = aCenter.w; vTree = aTree; vLW = wpos;
        float keep = step(aCenter.w, ${isBlossom ? 'max(uLeafAmt, uBlossom)' : 'uLeafAmt'});
        transformed *= keep;
        vUp = clamp((wpos.y - aCenter.y) * 0.9, 0.0, 1.0);`,
      frag: (f) => f.replace('#include <common>', `#include <common>
          uniform vec3 uLeafCol; uniform float uBlossom, uSnow, uAutumn; varying float vRand, vTree; varying vec3 vLW; varying float vUp; ${NOISE_GLSL} ${AUTUMN_GLSL}`)
        .replace('#include <map_fragment>', `#include <map_fragment>
          vec3 leaf = uLeafCol * (0.8 + vRand * 0.4);
          ${tintGLSL}
          // autumn: each tree turns its own colour, leaf by leaf, the crown's skin first
          leaf = mix(leaf, wgAutumn(vTree, vRand), uAutumn * smoothstep(0.0, 0.35, uAutumn * 1.3 - vRand * 0.3 + vUp * 0.2));
          ${isBlossom ? 'leaf = mix(leaf, mix(vec3(0.98, 0.72, 0.82), vec3(1.0, 0.9, 0.94), vRand), uBlossom);' : ''}
          diffuseColor.rgb *= leaf * 1.1;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.92, 0.95), uSnow * vUp * 0.6);`),
    });
    // light the crown as a soft ball, not as flat cards
    const prev = leafMat.onBeforeCompile;
    leafMat.onBeforeCompile = (sh) => {
      prev(sh);
      sh.vertexShader = sh.vertexShader.replace('#include <defaultnormal_vertex>', `#include <defaultnormal_vertex>
        {
          vec3 wp = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;
          transformedNormal = normalize((viewMatrix * vec4(normalize(wp - aCenter.xyz), 0.0)).xyz);
        }`);
    };
    cards.material = leafMat;
    cards.castShadow = true;
    cards.receiveShadow = true;
    cards.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: leafTex, alphaTest: 0.45 });
    group.add(cards);
    // a dense leafy core in every lobe, so the crown reads as a mass, not a lattice
    // (a willow has none: its crown is curtains of hanging leaves you see through)
    if (K.hang) { crowns[kind] = { cards, limbs, core: null }; continue; }
    const cg = coreGeometry();
    cg.setAttribute('aTree', new THREE.InstancedBufferAttribute(new Float32Array(lobeTree), 1));
    const core = new THREE.InstancedMesh(cg, coreMaterial(U, isBlossom, isBirch, tintGLSL, leafTex), lobesAll.length);
    lobesAll.forEach(([lx, ly, lz, lr], i) => {
      e.set(R() * 6, R() * 6, R() * 6); q.setFromEuler(e);
      m4.compose(v.set(lx, ly, lz), q, s.set(lr * 0.5, lr * 0.46, lr * 0.5));
      core.setMatrixAt(i, m4);
    });
    core.castShadow = true; core.receiveShadow = true;
    group.add(core);
    crowns[kind] = { cards, limbs, core };
  }

  return { group, crowns, leafTex, barkMat };
}

/** Stone: the three rock shapes (rounded, joint-cut block, slab) and their shared material. */
export function rockKit(U) {
  const v = new THREE.Vector3();
  // ----- boulders -----
  const rockGeo = (() => {
    const g = new THREE.IcosahedronGeometry(1, 3);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const n = noise2(v.x * 1.7 + v.z, v.y * 1.7 - v.z) * 0.45 + noise2(v.x * 4 + 3, v.z * 4 + v.y) * 0.15;
      v.multiplyScalar(0.75 + n);
      v.y *= 0.62;
      p.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    return g;
  })();
  const rockMat = new THREE.MeshStandardMaterial({ roughness: 0.9 });
  rockMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uSnow: U.snow, uWet: U.wet });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRW; varying vec3 vRN;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vRW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
        vRN = normalize(mat3(modelMatrix * instanceMatrix) * objectNormal);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        uniform float uSnow, uWet; varying vec3 vRW; varying vec3 vRN; float gB;
        ${NOISE_GLSL} ${BUMP_GLSL} ${ROCK_GLSL}`)
      .replace('#include <map_fragment>', `
        float rb; vec3 c = wgRock(vRW * 2.2, rb);
        float up = normalize(vRN).y;
        c = mix(c, vec3(0.18, 0.28, 0.1) * (0.7 + wgNoise(vRW * 9.0) * 0.5), smoothstep(0.45, 0.85, up + (wgNoise(vRW * 3.0) - 0.5) * 0.5) * 0.7);
        c = mix(c, vec3(0.9, 0.93, 0.97), uSnow * smoothstep(0.3, 0.7, up));
        c *= 1.0 - uWet * 0.35;
        gB = rb;
        diffuseColor.rgb = c;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.9, 0.35, uWet);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = wgBump(-vViewPosition, normal, gB, 0.4);');
  };
  // three shapes of stone: rounded boulders, angular blocks split along joints, flat slabs
  const blockGeo = (() => {
    const g = new THREE.IcosahedronGeometry(1, 2);
    const p = g.attributes.position, n = new THREE.Vector3(), RR = rng(31);
    const cuts = Array.from({ length: 7 }, () => [n.set(RR() * 2 - 1, RR() * 1.4 - 0.5, RR() * 2 - 1).normalize().clone(), 0.5 + RR() * 0.3]);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      for (const [cn, d] of cuts) { const k = v.dot(cn); if (k > d) v.addScaledVector(cn, d - k); }
      v.multiplyScalar(0.95 + noise2(v.x * 3 + v.z, v.y * 3) * 0.1);
      v.y *= 0.78;
      p.setXYZ(i, v.x, v.y, v.z);
    }
    const out = g.toNonIndexed();
    out.computeVertexNormals();
    // the plane cuts leave a few zero-area slivers: their normals come out NaN and
    // shade black — give them the stone's outward direction instead
    const nn = out.attributes.normal, pp = out.attributes.position;
    for (let i = 0; i < nn.count; i++) {
      if (!(Math.hypot(nn.getX(i), nn.getY(i), nn.getZ(i)) > 0.5)) { v.fromBufferAttribute(pp, i).normalize(); nn.setXYZ(i, v.x || 0, v.y || 1, v.z || 0); }
    }
    return out;
  })();
  const slabGeo = rockGeo.clone();
  slabGeo.scale(1.5, 0.42, 1.1);
  slabGeo.computeVertexNormals();
  const SHAPES = [rockGeo, blockGeo, slabGeo];
  return { shapes: [rockGeo, blockGeo, slabGeo], material: rockMat };
}
