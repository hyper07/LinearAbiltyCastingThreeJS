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
import { MAP, CABIN, LAKE, ISLE, POND, BRIDGE, CAVE, heightAt, waterAt, rockiness, pathDist, polyDist, RIVER } from './world.js';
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
    parts.push(taperedTube(pts, rad, tipR, depth === 0 ? 9 : depth === 1 ? 7 : depth === 2 ? 5 : 3, c0, depth === 0 ? barkA : c1));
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
        g.strokeStyle = `rgb(${v},${v},${v})`; g.lineWidth = 1.6 + R();
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); g.stroke();
      }
    }
  };
  stem(4, 80, 250, 80, 4, 70, 34);
  for (let i = 0; i < 7; i++) {
    const x = 30 + i * 30, side = i % 2 ? 1 : -1;
    stem(x, 80, x + 40, 80 + side * (34 - i * 3), 2.2, 16, 18 - i);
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

function coreMaterial(U, blossom, birch) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uLeafCol: U.leafCol, uLeafAmt: U.leafAmount, uBlossom: U.blossom, uSnow: U.snow });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uLeafAmt, uBlossom; varying vec3 vCW;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        transformed *= smoothstep(0.15, 0.6, ${blossom ? 'max(uLeafAmt, uBlossom)' : 'uLeafAmt'});
        vCW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        uniform vec3 uLeafCol; uniform float uBlossom, uSnow; varying vec3 vCW; ${NOISE_GLSL}`)
      .replace('#include <map_fragment>', `
        float spk = wgNoise(vCW * 9.0) * 0.6 + wgNoise(vCW * 26.0) * 0.4;
        vec3 c = uLeafCol * 0.38 * (0.45 + spk * 0.9);
        ${blossom ? 'c = mix(c, vec3(0.75, 0.48, 0.58), uBlossom);' : ''}
        ${birch ? 'c *= vec3(1.05, 1.08, 0.82);' : ''}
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
  for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(64, 64); g.lineTo(64 + Math.cos(k * 1.7) * 46, 64 + Math.sin(k * 1.7) * 46); g.stroke(); }
  for (let i = 0; i < 34; i++) {
    const x = 14 + R() * 100, y = 14 + R() * 100, a = R() * Math.PI, s = 6 + R() * 8;
    const v = 150 + R() * 105;
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.save(); g.translate(x, y); g.rotate(a);
    g.beginPath(); g.ellipse(0, 0, s, s * 0.48, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(120,120,120,0.6)'; g.lineWidth = 1; g.beginPath(); g.moveTo(-s, 0); g.lineTo(s, 0); g.stroke();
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
  if (Math.hypot(x - CAVE.x, z - CAVE.z) < 2.6) return false;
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
  grass.receiveShadow = true;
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
  flowers.castShadow = false;
  group.add(flowers);

  // ----- trees: pick spots -----
  const trees = { pine: [], broad: [], blossom: [], birch: [] };
  const taken = [];
  const clear = (x, z, r) => taken.every(([tx, tz, tr]) => Math.hypot(x - tx, z - tz) > (r + tr) * 0.75);
  const add = (kind, x, z, size) => { trees[kind].push([x, z, size]); taken.push([x, z, size * 0.5]); };
  for (let i = 0; i < 6000; i++) {
    const x = MAP.X0 + R() * MAP.W, z = MAP.Z0 + R() * MAP.D;
    { const fx = x - CABIN.x, fz = z - CABIN.z; if (Math.hypot(fx, fz) < 9 && fx * Math.sin(CABIN.rot) + fz * Math.cos(CABIN.rot) > 0) continue; }
    const h = heightAt(x, z), rk = rockiness(x, z);
    if (!free(x, z, { path: 1.4, cabin: 4.4, water: 1.0 })) continue;
    const forest = noise2(x * 0.12 + 2, z * 0.12 - 5);
    const onHill = Math.hypot(x - 25, z + 3) < 7.5;
    const riverD = polyDist(RIVER, x, z).d;
    if (h > 3.2 && rk < 0.55 && h < 13.5 && trees.pine.length < 120 && R() < 0.55) {
      const sz = 2.2 + R() * 1.8;
      if (clear(x, z, sz * 0.45)) add('pine', x, z, sz);
    } else if (onHill && trees.pine.length < 150 && R() < 0.5) {
      const sz = 2.6 + R() * 1.6;
      if (clear(x, z, sz * 0.4)) add('pine', x, z, sz);
    } else if (h < 4 && rk < 0.3) {
      if (forest > 0.58 && trees.broad.length < 46 && R() < 0.3) {
        const sz = 2.4 + R() * 1.5;
        if (clear(x, z, sz * 0.55)) add('broad', x, z, sz);
      } else if (riverD > 2.2 && riverD < 4.5 && trees.broad.length < 46 && R() < 0.05) {
        const sz = 2.2 + R() * 1.3;
        if (clear(x, z, sz * 0.55)) add('broad', x, z, sz);
      }
    }
  }
  // a few placed with intent: blossoms by the cabin and the pond, birches by the pond, the island's two trees
  for (const [x, z, sz] of [[-11.2, 4.2, 2.6], [-22.6, 9.6, 2.3], [-6.5, 7.2, 2.5], [4.5, -3.4, 2.4], [-24.5, 4.2, 2.2], [8.5, -4.8, 2.2]]) if (free(x, z, { path: 1, cabin: 4, water: 0.8 })) add('blossom', x, z, sz);
  for (const [x, z, sz] of [[-26.2, 17.8, 2.9], [-24.8, 18.6, 3.2], [-19.4, 17.4, 2.7], [-27.6, 12.6, 3]]) if (free(x, z, { path: 1, cabin: 3, water: 0.6 })) add('birch', x, z, sz);
  add('broad', ISLE.x + 0.2, ISLE.z - 0.3, 2.3);
  // hero oaks: one behind the cabin, one over the meadow path
  add('broad', CABIN.x + 3.0, CABIN.z - 4.6, 4.8);
  add('broad', CABIN.x - 4.8, CABIN.z - 3.4, 4.2);
  add('broad', -4.5, 10.5, 4.4);
  add('pine', ISLE.x - 0.9, ISLE.z + 0.6, 2.2);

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
  const perPine = 120;
  const boughs = new THREE.InstancedMesh(BOUGH, null, trees.pine.length * perPine);
  const bc = new Float32Array(trees.pine.length * perPine * 4);
  let bi = 0;
  trees.pine.forEach(([x, z, sz], ti) => {
    const y0 = heightAt(x, z) - 0.05;
    const H = sz * 1.15;
    place(trunks, ti, x, y0, z, 1, 0, 0);
    m4.compose(v.set(x, y0, z), q.identity(), s.set(sz * 0.9, H * 0.92, sz * 0.9));
    trunks.setMatrixAt(ti, m4);
    const tiers = 12;
    let k = 0;
    for (let t = 0; t < tiers && k < perPine; t++) {
      const f = t / (tiers - 1);
      const y = y0 + H * (0.16 + f * 0.78);
      const len = sz * (0.36 * (1 - f) ** 0.85 + 0.07) * (0.85 + R() * 0.3);
      const n = Math.max(5, Math.round(11 - f * 5));
      const off = R() * 6.28;
      for (let j = 0; j < n && k < perPine; j++, k++) {
        const a = off + (j / n) * 6.283 + (R() - 0.5) * 0.4;
        e.set(0, a, -0.25 - R() * 0.25 + f * 0.1, 'YZX');
        // tilt down a little, roll a little, so the tiers do not read as flat discs
        q.setFromEuler(e);
        const roll = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), (R() - 0.5) * 1.3);
        q.multiply(roll);
        m4.compose(v.set(x, y + (R() - 0.5) * 0.08 * sz, z), q, s.set(len, 1, len * (0.9 + R() * 0.3)));
        boughs.setMatrixAt(bi, m4);
        const shade = 0.75 + f * 0.25 + (R() - 0.5) * 0.12;
        boughs.setColorAt(bi, color.setRGB(shade * 0.95, shade, shade * 0.95));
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
          vec3 c = uPineCol * 0.6 * (0.6 + wgNoise(vCW * 14.0) * 0.6);
          c = mix(c, vec3(0.85, 0.88, 0.92), uSnow * smoothstep(0.55, 0.9, wgNoise(vCW * 5.0)) * 0.7);
          diffuseColor.rgb = c;`),
    });
    const mesh = new THREE.InstancedMesh(g, m, trees.pine.length);
    trees.pine.forEach(([x, z, sz], i) => {
      const H = sz * 1.15, y0 = heightAt(x, z) - 0.05;
      m4.compose(v.set(x, y0 + H * 0.16, z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), R() * 6.28), s.set(sz * 0.22, H * 0.84, sz * 0.22));
      mesh.setMatrixAt(i, m4);
    });
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  })();
  group.add(trunks, boughs, pineCore);

  // ----- broadleaf / blossom / birch: limbs + crowns of leaf cards -----
  const leafTex = leafTexture();
  const barkMat = barkMaterial(U);

  const CARD = new THREE.PlaneGeometry(1, 1);
  const crowns = {};
  const SEASON = { leafCol: U.leafCol, leafAmt: U.leafAmount, blossom: U.blossom };
  for (const kind of ['broad', 'blossom', 'birch']) {
    const list = trees[kind];
    if (!list.length) continue;
    const branchGeos = [branchGeometry(rng(11), kind), branchGeometry(rng(12), kind)];
    const limbs = branchGeos.map((g) => new THREE.InstancedMesh(g, barkMat, list.length));
    limbs.forEach((m) => { m.count = 0; m.castShadow = true; group.add(m); });
    const perTree = kind === 'birch' ? 160 : 380;
    const cards = new THREE.InstancedMesh(CARD, null, list.length * perTree);
    const centers = new Float32Array(list.length * perTree * 4);
    const lobesAll = [];
    let ci = 0;
    list.forEach(([x, z, sz], ti) => {
      const y = heightAt(x, z) - 0.05;
      const lm = limbs[ti % 2];
      place(lm, lm.count, x, y, z, sz, R() * 6.28, 0.05);
      lm.count++;
      // the crown: a few lobes, cards scattered on their surfaces
      const lobes = kind === 'birch' ? 3 : 5;
      const crownY = y + sz * (kind === 'birch' ? 0.78 : 0.66);
      const lobeList = [];
      for (let l = 0; l < lobes; l++) {
        const a = R() * 6.28, d = l ? sz * (0.2 + R() * 0.14) : 0;
        lobeList.push([x + Math.cos(a) * d, crownY + (l ? (R() - 0.3) * sz * 0.22 : sz * 0.08), z + Math.sin(a) * d, sz * (kind === 'birch' ? 0.27 : 0.4) * (0.8 + R() * 0.35)]);
      }
      lobesAll.push(...lobeList);
      for (let k = 0; k < perTree; k++) {
        const [lx, ly, lz, lr] = lobeList[k % lobes];
        const u = R() * 2 - 1, th = R() * 6.28, rr = lr * (0.6 + 0.45 * Math.cbrt(R()));
        const sx = Math.sqrt(1 - u * u) * Math.cos(th), sy = u * 0.8, sz2 = Math.sqrt(1 - u * u) * Math.sin(th);
        e.set(R() * 6.28, R() * 6.28, R() * 6.28); q.setFromEuler(e);
        const cs = sz * (kind === 'birch' ? 0.2 : 0.26) * (0.75 + R() * 0.5);
        m4.compose(v.set(lx + sx * rr, ly + sy * rr, lz + sz2 * rr), q, s.set(cs, cs, cs));
        cards.setMatrixAt(ci, m4);
        const inner = (rr / lr - 0.6) / 0.45; // 0 deep inside the lobe → 1 on its skin
        const shade = (0.45 + 0.4 * Math.max(0, Math.min(1, inner)) + 0.2 * (sy * 0.5 + 0.5)) * (0.9 + (R() - 0.5) * 0.2);
        cards.setColorAt(ci, color.setRGB(shade * (0.92 + R() * 0.16), shade, shade * (0.9 + R() * 0.15)));
        centers.set([lx, ly - lr * 0.4, lz, R()], ci * 4);
        ci++;
      }
    });
    cards.count = ci;
    cards.geometry = CARD.clone();
    cards.geometry.setAttribute('aCenter', new THREE.InstancedBufferAttribute(centers, 4));
    const isBlossom = kind === 'blossom', isBirch = kind === 'birch';
    const leafMat = windy(new THREE.MeshStandardMaterial({ map: leafTex, alphaTest: 0.45, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.85 }), U, '1.0', 0.55, {
      uniforms: { uLeafCol: SEASON.leafCol, uLeafAmt: SEASON.leafAmt, uBlossom: SEASON.blossom },
      vpars: `attribute vec4 aCenter; uniform float uLeafAmt, uBlossom; varying float vRand; varying vec3 vLW; varying float vUp;`,
      vbody: `vRand = aCenter.w; vLW = wpos;
        float keep = step(aCenter.w, ${isBlossom ? 'max(uLeafAmt, uBlossom)' : 'uLeafAmt'});
        transformed *= keep;
        vUp = clamp((wpos.y - aCenter.y) * 0.9, 0.0, 1.0);`,
      frag: (f) => f.replace('#include <common>', `#include <common>
          uniform vec3 uLeafCol; uniform float uBlossom, uSnow; varying float vRand; varying vec3 vLW; varying float vUp; ${NOISE_GLSL}`)
        .replace('#include <map_fragment>', `#include <map_fragment>
          vec3 leaf = uLeafCol * (0.8 + vRand * 0.4);
          ${isBlossom ? 'leaf = mix(leaf, mix(vec3(0.98, 0.72, 0.82), vec3(1.0, 0.9, 0.94), vRand), uBlossom);' : ''}
          ${isBirch ? 'leaf *= vec3(1.05, 1.08, 0.82);' : ''}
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
    const core = new THREE.InstancedMesh(coreGeometry(), coreMaterial(U, isBlossom, isBirch), lobesAll.length);
    lobesAll.forEach(([lx, ly, lz, lr], i) => {
      e.set(R() * 6, R() * 6, R() * 6); q.setFromEuler(e);
      m4.compose(v.set(lx, ly, lz), q, s.set(lr * 0.62, lr * 0.56, lr * 0.62));
      core.setMatrixAt(i, m4);
    });
    core.castShadow = true; core.receiveShadow = true;
    group.add(core);
    crowns[kind] = { cards, limbs, core };
  }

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
  const rockSpots = [];
  for (let i = 0; i < 9000 && rockSpots.length < 140; i++) {
    const x = MAP.X0 + R() * MAP.W, z = MAP.Z0 + R() * MAP.D;
    const rd = polyDist(RIVER, x, z).d, rk = rockiness(x, z);
    const near = (rd > 1.1 && rd < 2.4 && R() < 0.5) || (rk > 0.45 && R() < 0.06) || (R() < 0.006);
    if (!near || !free(x, z, { path: 0.9, cabin: 3.6, water: 0.0 })) continue;
    rockSpots.push([x, z, rd < 2.4 ? 0.25 + R() * 0.35 : 0.35 + R() * 0.7]);
  }
  // stepping stones in the river below the pool
  for (const [x, z] of [[-2.6, -6.6], [-1.6, -5.4], [-0.9, -4.3]]) rockSpots.push([x, z, 0.3]);
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockSpots.length);
  rockSpots.forEach(([x, z, sc], i) => place(rocks, i, x, heightAt(x, z) + sc * 0.1, z, sc, R() * 6.28, 0.5));
  rocks.castShadow = rocks.receiveShadow = true;
  group.add(rocks);

  return { group, grass, flowers, flowerSpots, boughs, trunks, crowns, rocks, trees };
}
