// The water: lake, pond, plunge pool, river, plateau stream and the
// two-step waterfall, all on one hand-written shader. Still water reflects
// the sky by Fresnel and shows the bed through the shallows (a baked depth
// map says how deep it is everywhere); running water streams along its
// course, whitens at the banks and over the rapids; rain stipples rings, a
// thrown stone or a fish leaves ripples, and the cold turns it to ice. The
// fall is a streaked sheet with a churning foot and a spray of mist.

import * as THREE from 'three';
import { NOISE_GLSL, rng } from './noise.js';
import { VORONOI_GLSL } from './terrain.js';
import { MAP, LAKE, POND, POOL, MARSH, RIVER, OUTFLOW, STREAM, FALLS, FALL, heightAt, waterAt, polyDist } from './world.js';

const MAX_RIPPLES = 12;

function depthTexture() {
  const S = 4; // texels per unit
  const w = MAP.W * S, h = MAP.D * S;
  const data = new Uint8Array(w * h * 4);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = MAP.X0 + (i + 0.5) / S, z = MAP.Z0 + (j + 0.5) / S;
    const wy = waterAt(x, z);
    const d = wy === null ? 0 : Math.max(0, wy - heightAt(x, z));
    data[(j * w + i) * 4] = Math.min(255, d / 4 * 255);
    data[(j * w + i) * 4 + 3] = 255;
  }
  const t = new THREE.DataTexture(data, w, h);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

const VERT = /* glsl */ `
  attribute vec2 aFlow;      // x: along-course distance, y: across 0..1
  attribute float aSlope;    // how steep the course is here (rapids)
  attribute float aFade;     // 1 on its own course → 0 where a river runs out into the lake or pool
  varying vec3 vWPos; varying vec2 vFlow; varying float vSlope; varying vec2 vUv; varying float vFade;
  #include <common>
  #include <logdepthbuf_pars_vertex>
  void main() {
    vFlow = aFlow; vSlope = aSlope; vUv = uv; vFade = aFade;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
    #include <logdepthbuf_vertex>
  }`;

const FRAG = /* glsl */ `
  uniform float uTime, uRain, uIce, uWindStr, uNight, uFlowSpeed, uSunAmt, uMirrorOn;
  uniform sampler2D uMirror; uniform mat4 uMirrorMat;
  uniform vec2 uWind;
  uniform vec3 uSunDir, uSunCol, uSkyTop, uSkyHorizon, uDeep, uShallow;
  uniform sampler2D uDepthTex; uniform vec4 uBox;
  uniform vec4 uRipples[${MAX_RIPPLES}];
  uniform vec4 uShowers[4];
  varying vec3 vWPos; varying vec2 vFlow; varying float vSlope; varying vec2 vUv; varying float vFade;
  #include <common>
  #include <logdepthbuf_pars_fragment>
  ${NOISE_GLSL}
  ${VORONOI_GLSL}
  float waves(vec2 p) {
    #ifdef FLOW
      vec2 q = vec2(vFlow.y * 6.0, vFlow.x * 1.4 - uTime * uFlowSpeed);
      return wgNoise2(q * vec2(1.0, 1.6)) * 0.6 + wgNoise2(q * 3.1 + 4.0) * 0.3 + wgNoise2(p * 4.0 + uTime * 0.6) * 0.1;
    #else
      vec2 w = uWind * uTime * (0.25 + uWindStr * 0.8);
      return wgNoise2(p * 0.9 + w) * 0.5 + wgNoise2(p * 2.3 - w * 1.3 + 3.0) * 0.32 + wgNoise2(p * 6.0 + w * 2.0) * 0.18;
    #endif
  }
  // rain: one ring per cell, each cell on its own beat
  float rainRings(vec2 p) {
    vec2 cell = floor(p * 2.2), f = fract(p * 2.2) - 0.5;
    float r = fract(uTime * 1.4 + wgHash2(cell) * 7.0);
    vec2 o = (vec2(wgHash2(cell + 3.1), wgHash2(cell + 9.7)) - 0.5) * 0.5;
    float d = length(f - o);
    return sin(clamp((d - r * 0.45) * 40.0, -3.14, 3.14)) * smoothstep(0.08, 0.0, abs(d - r * 0.45)) * (1.0 - r);
  }
  float ripples(vec2 p) {
    float s = 0.0;
    for (int i = 0; i < ${MAX_RIPPLES}; i++) {
      vec4 r = uRipples[i];
      float age = uTime - r.z;
      if (r.w <= 0.0 || age < 0.0 || age > 4.0) continue;
      float d = distance(p, r.xy), rad = age * 1.3;
      s += sin((d - rad) * 14.0) * smoothstep(0.5, 0.0, abs(d - rad)) * (1.0 - age / 4.0) * r.w;
    }
    return s;
  }
  float surf(vec2 p) {
    float h = waves(p) * (0.06 + uWindStr * 0.08);
    float showered = 0.0;
    for (int i = 0; i < 4; i++) showered += uShowers[i].w * smoothstep(uShowers[i].z, uShowers[i].z * 0.7, distance(p, uShowers[i].xy));
    h += rainRings(p) * 0.03 * min(1.0, showered) + ripples(p) * 0.025;
    return h * (1.0 - uIce);
  }
  void main() {
    #include <logdepthbuf_fragment>
    vec2 p = vWPos.xz;
    if (p.x < uBox.x || p.y < uBox.y || p.x > uBox.x + uBox.z || p.y > uBox.y + uBox.w) discard;
    float e = 0.04;
    float h0 = surf(p);
    vec3 N = normalize(vec3(-(surf(p + vec2(e, 0.0)) - h0) / e, 1.0, -(surf(p + vec2(0.0, e)) - h0) / e));
    vec3 V = normalize(cameraPosition - vWPos);
    float depth = texture2D(uDepthTex, (p - uBox.xy) / uBox.zw).r * 4.0;
    #ifdef FLOW
      depth = max(depth, (1.0 - abs(vFlow.y * 2.0 - 1.0)) * 0.6);
    #endif
    float F = 0.03 + 0.97 * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 5.0);
    vec3 R = reflect(-V, N);
    vec3 sky = mix(uSkyHorizon, uSkyTop, smoothstep(0.0, 0.6, R.y));
    // the lake mirrors the land and the clouds: a planar reflection, rippled by the surface
    if (uMirrorOn > 0.5) {
      vec4 mp = uMirrorMat * vec4(vWPos, 1.0);
      vec2 muv = mp.xy / mp.w + N.xz * 0.06;
      vec3 refl = texture2D(uMirror, clamp(muv, 0.001, 0.999)).rgb;
      sky = mix(sky, refl, 0.92);
    }
    vec3 body = mix(uShallow, uDeep, smoothstep(0.05, 1.6, depth));
    float sunL = max(dot(vec3(0.0, 1.0, 0.0), uSunDir), 0.0) * uSunAmt;
    body *= 0.08 + 0.92 * sunL;
    // deep still water mirrors strongly; the shallows show their bed
    float refW = uMirrorOn > 0.5 ? clamp(0.3 + F * 0.8, 0.0, 0.92) * smoothstep(0.05, 0.8, depth) : F * 0.85;
    vec3 col = mix(body, sky, refW);
    float spec = pow(max(dot(R, uSunDir), 0.0), 260.0) * 6.0 + pow(max(dot(R, uSunDir), 0.0), 40.0) * 0.25;
    col += uSunCol * spec * uSunAmt * (1.0 - uIce * 0.7);
    // foam: shorelines, and on running water the banks and the rapids
    float fn = wgNoise2(p * 5.0 + vec2(0.0, uTime * 0.3)) * 0.6 + wgNoise2(p * 13.0 - uTime * 0.5) * 0.4;
    float foam = smoothstep(0.22, 0.02, depth) * smoothstep(0.35, 0.65, fn);
    #ifdef FLOW
      float edge = 1.0 - smoothstep(0.0, 0.18, min(vFlow.y, 1.0 - vFlow.y));
      float streak = wgNoise2(vec2(vFlow.y * 14.0, vFlow.x * 0.9 - uTime * uFlowSpeed * 1.3));
      foam = max(foam, edge * smoothstep(0.45, 0.75, fn));
      foam = max(foam, smoothstep(0.08, 0.3, vSlope) * smoothstep(0.4, 0.8, streak));
      foam = max(foam, smoothstep(0.82, 0.95, streak) * 0.35);
    #endif
    col = mix(col, vec3(0.92, 0.95, 0.96) * (0.08 + 0.92 * sunL), foam * 0.85 * (1.0 - uIce));
    float alpha = mix(0.68, 0.96, smoothstep(0.05, 1.0, depth));
    alpha = max(alpha, max(F, uMirrorOn > 0.5 ? refW : 0.0));
    alpha = max(alpha, foam * 0.9);
    // ice: plates of frosted blue-white ice split by a network of cracks (big
    // plates, finer cracks inside them), clear dark patches of black ice, snow
    // drifted across it by the wind, and a sheen that catches the sun and moon
    vec2 wq = p + vec2(wgNoise2(p * 0.7), wgNoise2(p * 0.7 + 9.0)) * 0.6;   // wobbly crack lines
    vec3 v1 = wgVoronoi(wq * 0.42);
    vec3 v2 = wgVoronoi(wq * 1.25 + 4.0);
    float crack = smoothstep(0.05, 0.0, v1.z - v1.x) + smoothstep(0.035, 0.0, v2.z - v2.x) * 0.45 * step(0.35, v1.y);
    float plate = v1.y;
    float frost = wgNoise2(p * 1.3 + plate * 7.0) * 0.6 + wgNoise2(p * 5.0) * 0.4;
    float black = smoothstep(0.62, 0.8, wgNoise2(p * 0.35 + 3.0)) * (1.0 - smoothstep(0.0, 0.5, depth < 0.2 ? 1.0 : 0.0));
    vec3 iceAlb = mix(vec3(0.64, 0.76, 0.84), vec3(0.85, 0.91, 0.95), frost) * (0.92 + plate * 0.12);
    iceAlb = mix(iceAlb, vec3(0.16, 0.24, 0.3), black * 0.75);
    float drift = smoothstep(0.5, 0.72, wgNoise2(p * vec2(0.5, 1.4) + 1.7) * 0.7 + wgNoise2(p * 2.6) * 0.3);
    iceAlb = mix(iceAlb, vec3(0.93, 0.95, 0.98), drift * (0.35 + 0.65 * min(1.0, uIce * 1.2)) * 0.85);
    iceAlb *= 1.0 - crack * 0.55 * (1.0 - drift * 0.7);
    float iceLit = 0.2 + 0.5 * sunL;
    vec3 ice = iceAlb * iceLit + sky * (0.1 + F * 0.3) * (1.0 - drift * 0.6);
    ice += uSunCol * (pow(max(dot(R, uSunDir), 0.0), 40.0) * 0.5 + pow(max(dot(R, uSunDir), 0.0), 400.0) * 2.0 * step(0.75, wgHash2(floor(p * 60.0)))) * (0.3 + 0.7 * uSunAmt) * (1.0 - drift);
    ice *= 1.0 + uNight * 0.9;    // the ice keeps a pale glow under the moon, unlike open water
    col = mix(col, ice, uIce);
    alpha = mix(alpha, 0.98, uIce);
    col *= 1.0 - uNight * 0.45;   // a dark mirror at night: only the moon and the sky's faint glow
    // a river fades into the still water it runs into, so there is no seam
    gl_FragColor = vec4(col, alpha * vFade);
  }`;

function waterMaterial(U, flow, extra = {}) {
  return new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false,
    defines: flow ? { FLOW: 1 } : {},
    uniforms: { ...U, ...extra },
  });
}

/** A ribbon along a polyline (x, z, waterY), `width` across. */
// how much of a river's own sheet to draw here: none once it is out in the
// lake or the plunge pool (their flat sheets take over), easing in at the mouth
function riverFade(x, z) {
  const lr = Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz);
  const pr = Math.hypot(x - POOL.x, z - POOL.z) / POOL.r;
  return THREE.MathUtils.smoothstep(lr, 0.85, 1.25) * THREE.MathUtils.smoothstep(pr, 0.55, 1.15);
}

// `ends`: fade the sheet out over its first / last few units where that end of
// the course opens into still water, so it never stops on a hard edge
function ribbon(line, widthAt, lift = 0.0, ends = [false, false]) {
  const pos = [], flow = [], slope = [], uv = [], idx = [], fade = [];
  let total = 0;
  for (let i = 1; i < line.length; i++) total += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
  let along = 0;
  for (let i = 0; i < line.length; i++) {
    const [x, z, y] = line[i];
    const [px, pz] = line[Math.max(0, i - 1)], [nx, nz, ny] = line[Math.min(line.length - 1, i + 1)];
    const dx = nx - px, dz = nz - pz, l = Math.hypot(dx, dz) || 1;
    if (i > 0) along += Math.hypot(x - line[i - 1][0], z - line[i - 1][1]);
    const w = widthAt(i / (line.length - 1));
    const ox = -dz / l * w, oz = dx / l * w;
    const s = Math.abs((line[Math.min(line.length - 1, i + 1)][2] - line[Math.max(0, i - 1)][2])) / Math.max(0.2, l);
    for (const k of [0, 1]) {
      const sx = x + (k ? -ox : ox), sz = z + (k ? -oz : oz);
      pos.push(sx, y + lift, sz);
      const ss = THREE.MathUtils.smoothstep;
      fade.push(riverFade(sx, sz) * (ends[0] ? ss(along, 0, 3) : 1) * (ends[1] ? ss(total - along, 0, 3.5) : 1));
      flow.push(along, k);
      slope.push(s);
      uv.push(k, along);
    }
    if (i < line.length - 1) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 2));
  g.setAttribute('aSlope', new THREE.Float32BufferAttribute(slope, 1));
  g.setAttribute('aFade', new THREE.Float32BufferAttribute(fade, 1));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

function flatPatch(cx, cz, rx, rz, y, seg = 64) {
  const g = new THREE.CircleGeometry(1, seg, 0, Math.PI * 2);
  g.rotateX(-Math.PI / 2);
  g.scale(rx, 1, rz);
  g.translate(cx, y, cz);
  const n = g.attributes.position.count;
  g.setAttribute('aFlow', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
  g.setAttribute('aSlope', new THREE.Float32BufferAttribute(new Float32Array(n), 1));
  g.setAttribute('aFade', new THREE.Float32BufferAttribute(new Float32Array(n).fill(1), 1));
  return g;
}

export function createWater(scene, shared) {
  const group = new THREE.Group();
  scene.add(group);
  const S = shared.uniforms;
  const ripples = Array.from({ length: MAX_RIPPLES }, () => new THREE.Vector4(0, 0, -99, 0));
  const U = {
    uTime: S.time, uRain: S.rainLocal, uIce: S.ice, uWind: S.wind, uWindStr: S.windStr, uNight: S.night,
    uSunDir: S.sunDir, uSunCol: S.sunCol, uSkyTop: S.skyTop, uSkyHorizon: S.skyHorizon, uSunAmt: S.sunAmount,
    uDeep: { value: new THREE.Color(0.02, 0.1, 0.13) }, uShallow: { value: new THREE.Color(0.12, 0.34, 0.33) },
    uDepthTex: { value: depthTexture() }, uBox: { value: new THREE.Vector4(MAP.X0, MAP.Z0, MAP.W, MAP.D) },
    uRipples: { value: ripples }, uFlowSpeed: { value: 0.9 },
    uShowers: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) },
    uMirror: { value: null }, uMirrorMat: { value: new THREE.Matrix4() }, uMirrorOn: { value: 0 },
  };
  const still = waterMaterial(U, false);
  const running = waterMaterial(U, true);
  const brook = waterMaterial(U, true, { uFlowSpeed: { value: 1.6 } });

  // the lake, the pond and the plunge pool: flat sheets, the shore clips them
  // the lake mirrors the scene: a camera reflected in its plane renders it each frame
  const mirrorRT = new THREE.WebGLRenderTarget(256, 256, { type: THREE.HalfFloatType });
  const lakeMat = waterMaterial(U, false, { uMirror: { value: mirrorRT.texture }, uMirrorOn: { value: 1 } });
  const lake = new THREE.Mesh(flatPatch(LAKE.x, LAKE.z, LAKE.rx * 1.25, LAKE.rz * 1.3, LAKE.y, 96), lakeMat);
  const pond = new THREE.Mesh(flatPatch(POND.x, POND.z, POND.r * 1.3, POND.r * 1.3, POND.y), still);
  const pool = new THREE.Mesh(flatPatch(POOL.x, POOL.z, POOL.r + 0.9, POOL.r + 0.9, POOL.y), still);
  const marsh = new THREE.Mesh(flatPatch(MARSH.x, MARSH.z, MARSH.r * 1.45, MARSH.r * 1.2, MARSH.y), still);
  lake.renderOrder = pond.renderOrder = pool.renderOrder = marsh.renderOrder = 2;
  group.add(lake, pond, pool, marsh);

  // the river and the plateau stream
  const river = new THREE.Mesh(ribbon(RIVER, (t) => 1.05 + t * 0.55, 0.02, [true, true]), running);
  const stream = new THREE.Mesh(ribbon(STREAM, () => 0.5, 0.02), brook);
  // the lake's outflow, a slower, broader river to the front edge
  const outflow = new THREE.Mesh(ribbon(OUTFLOW, (t) => 1.3 + t * 0.2, 0.02, [true, false]), running);
  river.renderOrder = stream.renderOrder = outflow.renderOrder = 3;
  group.add(river, stream, outflow);

  // ---- the waterfall: one sheet off the lip, a churning foam ring where it lands, spray ----
  const fallU = {
    uTime: S.time, uFrozen: S.fallsFrozen, uSunAmt: S.sunAmount, uSunCol: S.sunCol, uSunDir: S.sunDir,
    uSkyTop: S.skyTop, uSkyHor: S.skyHorizon, uKey: S.keyI, uNight: S.night, uWind: S.wind, uWindStr: S.windStr,
  };
  const FALL_LIGHT = /* glsl */ `
    uniform float uSunAmt, uKey, uNight; uniform vec3 uSunCol, uSunDir, uSkyTop, uSkyHor;
    vec3 fallLight(vec3 N) {
      float up = max(uSunDir.y, 0.0);
      return uSunCol * min(uKey, 3.5) * (max(dot(N, normalize(uSunDir)), 0.0) * 0.2 + 0.09 * up) + mix(uSkyHor, uSkyTop, 0.5) * 0.55 + vec3(0.02, 0.025, 0.03);
    }
    vec3 fallSky(vec3 r) { return mix(uSkyHor, uSkyTop, clamp(r.y * 0.5 + 0.5, 0.0, 1.0)) * 0.9; }`;
  const fallMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: fallU,
    vertexShader: /* glsl */ `
      uniform float uTime, uFrozen, uWindStr; uniform vec2 uWind;
      varying vec2 vUv; varying vec3 vW; varying vec3 vN;
      void main() {
        vec3 p = position;
        // the sheet sways a little in the wind, more toward the foot
        p.xz += uWind * uWindStr * uv.x * uv.x * 0.25 * (1.0 - uFrozen) * (1.0 + 0.3 * sin(uTime * 2.3 + uv.y * 3.0));
        vUv = uv; vW = p; vN = normal;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uFrozen;
      varying vec2 vUv; varying vec3 vW; varying vec3 vN;
      ${NOISE_GLSL}
      ${FALL_LIGHT}
      void main() {
        float u = vUv.x, w = vUv.y;             // u: 0 at the lip → 1 at the pool; w: -1..1 across
        float t = uTime * (1.0 - uFrozen);
        float along = u * 1.7 - t * 2.1;          // the pattern runs down with the water
        float n1 = wgNoise2(vec2(w * 7.0, along * 2.6));
        float n2 = wgNoise2(vec2(w * 21.0 + 5.0, along * 6.0));
        float n3 = wgNoise2(vec2(w * 48.0 - 3.0, along * 11.0));
        float streak = n1 * 0.55 + n2 * 0.3 + n3 * 0.15;
        // the edges fray and the sheet opens into strands as it falls
        float fray = abs(w) + (n2 - 0.5) * 0.45 * u;
        float edge = 1.0 - smoothstep(0.6 - 0.15 * u, 1.0, fray);
        float strands = smoothstep(0.18, 0.45, streak + 0.3 - u * 0.28);
        float aer = smoothstep(0.02, 0.6, u);           // white water builds as it falls
        float tongue = 1.0 - smoothstep(0.0, 0.2, u);   // a smooth glassy tongue over the lip
        float foam = smoothstep(0.32, 0.82, streak * 0.95 + aer * 0.42 - 0.08) * (1.0 - tongue * 0.85);
        float a = edge * (0.34 + 0.6 * foam) * mix(1.0, 0.4 + 0.6 * strands, aer) * smoothstep(0.0, 0.03, u);
        a = mix(a, edge * 0.8, tongue * 0.6);

        vec3 V = normalize(cameraPosition - vW);
        vec3 N = normalize(vN);
        N = dot(N, V) < 0.0 ? -N : N;
        vec3 lit = fallLight(N);
        vec3 L = normalize(uSunDir);
        vec3 through = uSunCol * min(uKey, 3.5) * pow(max(dot(-V, L), 0.0), 4.0) * 0.12;   // sun shining through
        float fres = 0.04 + 0.96 * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 5.0);
        vec3 water = vec3(0.05, 0.19, 0.2) * lit * 2.2 + fallSky(reflect(-V, N)) * mix(fres, 1.0, 0.12);
        water += uSunCol * pow(n3, 6.0) * tongue * 0.5 * uSunAmt;
        vec3 foamC = vec3(0.8, 0.87, 0.93) * lit * (0.6 + 0.6 * n3 * n2 + 0.25 * n1);
        vec3 c = mix(water, foamC, foam) + through * (0.35 + 0.4 * (1.0 - foam));

        // frozen: fluted ice columns ending in icicle tips
        float flute = wgNoise2(vec2(w * 26.0, u * 1.6)) * 0.65 + wgNoise2(vec2(w * 70.0, u * 4.0)) * 0.35;
        vec3 ice = mix(vec3(0.55, 0.7, 0.8), vec3(0.88, 0.94, 0.98), flute) * (lit * 0.9 + 0.1);
        float tips = 0.72 + 0.26 * wgNoise2(vec2(w * 30.0, 1.7)) - 0.12 * wgNoise2(vec2(w * 90.0, 2.9));
        float iceA = (1.0 - smoothstep(tips - 0.02, tips, u)) * (1.0 - smoothstep(0.75, 1.02, abs(w) + (flute - 0.5) * 0.3)) * 0.9;
        c = mix(c, ice, uFrozen);
        a = mix(a, iceA, uFrozen);
        if (a < 0.01) discard;
        gl_FragColor = vec4(c, a);
      }`,
  });
  // the sheet: N rows down the arc × M across, bulging a little in the middle
  const fallGeo = (() => {
    const N = 40, M = 12, pos = [], uv = [], nor = [], idx = [];
    const h = FALL.y0 - FALL.y1, dz = FALL.z1 - FALL.z0;
    for (let i = 0; i <= N; i++) {
      const u = i / N;
      const y = FALL.y0 - h * u * u, z = FALL.z0 + dz * u;
      const half = (FALL.w0 + (FALL.w1 - FALL.w0) * u) * 0.5;
      // the sheet's normal: across × the path's tangent, turned to face out of the cliff
      const ny = dz, nz = 2 * h * u, nl = Math.hypot(ny, nz) || 1;
      for (let j = 0; j <= M; j++) {
        const w = j / M * 2 - 1;
        const bulge = 0.09 * (1 - w * w) * Math.sin(Math.PI * Math.min(1, u * 1.3));
        pos.push(FALL.x + w * half, y + ny / nl * bulge, z + nz / nl * bulge);
        uv.push(u, w);
        nor.push(0, ny / nl, nz / nl);
      }
    }
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) {
      const a = i * (M + 1) + j, b = a + 1, c = a + M + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setIndex(idx);
    return g;
  })();
  const fall = new THREE.Mesh(fallGeo, fallMat);
  fall.renderOrder = 4;
  fall.frustumCulled = false;
  group.add(fall);

  // where it lands: a disc of churning white water spreading in rings, with bubbles
  const plunge = new THREE.Mesh(new THREE.CircleGeometry(1.75, 48), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: fallU,
    vertexShader: 'varying vec2 vUv; varying vec3 vW; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */ `
      uniform float uTime, uFrozen; varying vec2 vUv; varying vec3 vW;
      ${NOISE_GLSL}
      ${FALL_LIGHT}
      void main() {
        vec2 d = (vUv - 0.5) * 2.0;
        d.y *= 1.25;                      // a little longer downstream
        float r = length(d), ang = atan(d.y, d.x);
        float t = uTime * (1.0 - uFrozen);
        float ring = wgNoise2(vec2(ang * 3.0 + r * 2.0, r * 9.0 - t * 2.6)) * 0.6 + wgNoise2(vec2(ang * 7.0, r * 22.0 - t * 4.5)) * 0.4;
        float core = smoothstep(0.7, 0.0, r);
        float foam = clamp(core * 0.8 + smoothstep(0.45, 0.8, ring) * (1.0 - r) * 1.3, 0.0, 1.0);
        float bubbles = step(0.72, wgHash2(floor(vW.xz * 14.0 + floor(t * 6.0)))) * core;
        foam = clamp(foam + bubbles * 0.4, 0.0, 1.0);
        float a = foam * smoothstep(1.0, 0.55, r);
        vec3 c = vec3(0.85, 0.9, 0.94) * fallLight(vec3(0.0, 1.0, 0.0));
        // frozen: a snowy ice mound under the curtain
        float iceA = smoothstep(1.0, 0.6, r + (wgNoise2(vW.xz * 2.4) - 0.5) * 0.3) * 0.95;
        c = mix(c, vec3(0.7, 0.8, 0.88) * fallLight(vec3(0.0, 1.0, 0.0)) * 0.8, uFrozen);
        a = mix(a, iceA, uFrozen);
        if (a < 0.01) discard;
        gl_FragColor = vec4(c, a);
      }`,
  }));
  plunge.rotation.x = -Math.PI / 2;
  plunge.position.set(FALL.x, POOL.y + 0.03, FALL.z1 + 0.35);
  plunge.renderOrder = 4;
  group.add(plunge);

  // icicles: along the lip and down both sides of the slot; each grows in its turn
  // as the falls freeze, and shrinks back when they thaw
  const icicles = (() => {
    const g = new THREE.ConeGeometry(1, 1, 8, 3, false);
    g.rotateX(Math.PI);            // point down
    g.translate(0, -0.5, 0);       // the base at the origin
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {   // a little lumpy, like dripped ice
      const y = pos.getY(i), k = 1 + Math.sin(y * 23.0) * 0.12;
      pos.setX(i, pos.getX(i) * k); pos.setZ(i, pos.getZ(i) * k);
    }
    g.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ color: 0xdcecf6, roughness: 0.12, metalness: 0, transparent: true, opacity: 0.86, emissive: 0x16283a });
    const RI = rng(99), list = [];
    const h = FALL.y0 - FALL.y1, dz = FALL.z1 - FALL.z0;
    for (let i = 0; i < 22; i++) {   // the lip, out onto the rocks either side of the sheet
      const w = (i / 21) * 2 - 1, half = FALL.w0 * 0.5 + 1.3;
      list.push({ x: FALL.x + w * half, y: FALL.y0 + 0.02, z: FALL.z0 + 0.12, len: 0.5 + RI() * 1.6 * (1 - Math.abs(w) * 0.4), r: 0.07 + RI() * 0.07, delay: RI() * 0.35 });
    }
    for (let i = 0; i < 14; i++) {   // the slot's sides, at random heights
      const u = 0.08 + RI() * 0.55, side = i % 2 ? 1 : -1;
      const half = (FALL.w0 + (FALL.w1 - FALL.w0) * u) * 0.5 + 0.35 + RI() * 0.5;
      list.push({ x: FALL.x + side * half, y: FALL.y0 - h * u * u + 0.1, z: FALL.z0 + dz * u - 0.1, len: 0.35 + RI() * 0.9, r: 0.05 + RI() * 0.06, delay: 0.1 + RI() * 0.5 });
    }
    const mesh = new THREE.InstancedMesh(g, mat, list.length);
    mesh.castShadow = false; mesh.renderOrder = 4; mesh.visible = false;
    mesh.userData.list = list;
    return mesh;
  })();
  group.add(icicles);
  let frost = 0;
  const im = new THREE.Matrix4(), iq = new THREE.Quaternion(), ip = new THREE.Vector3(), isc = new THREE.Vector3();
  function updateIcicles(dt) {
    const target = S.fallsFrozen.value;
    frost += (target - frost) * Math.min(1, dt * (target > frost ? 0.25 : 0.4));
    icicles.visible = frost > 0.02;
    if (!icicles.visible) return;
    icicles.userData.list.forEach((c, i) => {
      const a = Math.max(0, Math.min(1, (frost - c.delay) / (1 - c.delay)));
      ip.set(c.x, c.y, c.z);
      iq.setFromAxisAngle(isc.set(Math.sin(i * 7.1), 0, Math.cos(i * 3.3)).normalize(), Math.sin(i * 2.7) * 0.08);
      isc.set(c.r * (0.4 + 0.6 * a), Math.max(1e-4, c.len * a * a), c.r * (0.4 + 0.6 * a));
      im.compose(ip, iq, isc);
      icicles.setMatrixAt(i, im);
    });
    icicles.instanceMatrix.needsUpdate = true;
  }

  // spray at the foot: small soft puffs that rise, drift and fade
  const R = rng(77);
  const MIST = 70;
  const mistGeo = new THREE.InstancedBufferGeometry();
  mistGeo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
  mistGeo.setIndex([0, 1, 2, 0, 2, 3]);
  const seeds = new Float32Array(MIST * 4), origin = new Float32Array(MIST * 3);
  for (let i = 0; i < MIST; i++) {
    seeds.set([R(), R(), R(), R()], i * 4);
    origin.set([FALL.x + (R() - 0.5) * FALL.w1 * 0.9, POOL.y + 0.1, FALL.z1 + (R() - 0.3) * 0.9], i * 3);
  }
  mistGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
  mistGeo.setAttribute('aOrigin', new THREE.InstancedBufferAttribute(origin, 3));
  mistGeo.instanceCount = MIST;
  const mistMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: fallU,
    vertexShader: /* glsl */ `
      attribute vec4 aSeed; attribute vec3 aOrigin; uniform float uTime, uFrozen, uWindStr; uniform vec2 uWind;
      varying vec2 vQ; varying float vA;
      void main() {
        float life = fract(uTime * (0.3 + aSeed.x * 0.3) + aSeed.y);
        vec3 c = aOrigin + vec3((aSeed.z - 0.5) * 1.4 * life + uWind.x * uWindStr * life * 1.2, life * (0.5 + aSeed.w * 1.3), 0.5 * life + uWind.y * uWindStr * life * 1.2);
        float size = 0.25 + life * 0.75;
        vec4 mv = viewMatrix * vec4(c, 1.0);
        mv.xy += position.xy * size;
        gl_Position = projectionMatrix * mv;
        vQ = position.xy; vA = sin(life * 3.14159) * 0.12 * (1.0 - uFrozen);
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vQ; varying float vA;
      ${FALL_LIGHT}
      void main() { float d = length(vQ) * 2.0; float a = smoothstep(1.0, 0.0, d); a *= a * vA;
        gl_FragColor = vec4(vec3(0.9, 0.93, 0.96) * fallLight(vec3(0.0, 1.0, 0.0)), a); }`,
  });
  const mist = new THREE.Mesh(mistGeo, mistMat);
  mist.frustumCulled = false;
  mist.renderOrder = 5;
  group.add(mist);

  // the lake seen in section through the front glass: the water body from the
  // bed up to the surface, darkening with depth, lit by slanting shafts and motes
  const front = (() => {
    const pos = [], uv = [], idx = [], tops = [];
    const STEP = 0.15;
    const zf = MAP.Z1 - 0.01;
    let run = [];
    const flush = () => {
      if (run.length > 1) {
        const base = pos.length / 3;
        run.forEach(([x, bed, top]) => { pos.push(x, bed, zf, x, top, zf); uv.push(x, bed, x, top); tops.push(top, top); });
        for (let i = 0; i < run.length - 1; i++) { const a = base + i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
      }
      run = [];
    };
    for (let x = MAP.X0; x <= MAP.X1; x += STEP) {
      const bed = heightAt(x, zf), top = waterAt(x, zf);
      if (top !== null && bed < top - 0.02) run.push([x, bed, top]); else flush();
    }
    flush();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('aTop', new THREE.Float32BufferAttribute(tops, 1));
    g.setIndex(idx);
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uTime: S.time, uSunAmt: S.sunAmount, uIce: S.ice, uLakeY: { value: LAKE.y }, uDeep: U.uDeep, uShallow: U.uShallow },
      vertexShader: 'attribute float aTop; varying float vTop; varying vec3 vW; void main() { vTop = aTop; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform float uTime, uSunAmt, uIce, uLakeY; uniform vec3 uDeep, uShallow; varying vec3 vW; varying float vTop;
        ${NOISE_GLSL}
        void main() {
          float d = vTop - vW.y;
          vec3 c = mix(uShallow * 0.8, uDeep * 0.55, smoothstep(0.0, 2.2, d));
          float shaft = smoothstep(0.55, 0.9, wgNoise2(vec2(vW.x * 0.7 + vW.y * 0.45 + uTime * 0.05, 0.5))) * smoothstep(2.5, 0.0, d);
          c += vec3(0.25, 0.35, 0.3) * shaft * 0.35 * uSunAmt;
          float mote = step(0.985, wgHash2(floor(vec2(vW.x, vW.y + uTime * 0.03) * 18.0))) * 0.5;
          c += vec3(0.6, 0.7, 0.6) * mote * uSunAmt;
          float men = smoothstep(0.06, 0.0, d);   // the bright meniscus line at the surface
          c = mix(c, vec3(0.8, 0.9, 0.92), men * 0.7);
          c = mix(c, vec3(0.75, 0.85, 0.92), uIce * smoothstep(0.35, 0.0, d));
          gl_FragColor = vec4(c * (0.1 + 0.9 * uSunAmt), 0.82 + men * 0.15);
        }`,
    });
    const mesh = new THREE.Mesh(g, m);
    mesh.renderOrder = 6;
    return mesh;
  })();
  group.add(front);

  let rippleIdx = 0;
  const mirrorCam = new THREE.PerspectiveCamera();
  const mPlane = new THREE.Plane(), mClip = new THREE.Vector4(), mq = new THREE.Vector4();
  const mPos = new THREE.Vector3(), mDir = new THREE.Vector3(), mTarget = new THREE.Vector3(), mUp = new THREE.Vector3();
  const bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  let mirrorHide = [], mirrorFrames = 0;
  /** Render the lake's reflection: the camera mirrored in the water plane, clipped at it. */
  function renderMirror(renderer, scene, camera) {
    const L = LAKE.y;
    if (camera.position.y < L + 0.05) return;
    mPos.copy(camera.position); mPos.y = 2 * L - mPos.y;
    camera.getWorldDirection(mDir);
    mTarget.copy(camera.position).add(mDir); mTarget.y = 2 * L - mTarget.y;
    mUp.set(0, 1, 0).applyQuaternion(camera.quaternion); mUp.y = -mUp.y;
    mirrorCam.position.copy(mPos); mirrorCam.up.copy(mUp); mirrorCam.lookAt(mTarget);
    mirrorCam.far = camera.far; mirrorCam.near = camera.near;
    mirrorCam.updateMatrixWorld();
    mirrorCam.projectionMatrix.copy(camera.projectionMatrix);
    // an oblique near plane on the water, so nothing below it shows in the mirror
    mPlane.setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, L, 0));
    mPlane.applyMatrix4(mirrorCam.matrixWorldInverse);
    mClip.set(mPlane.normal.x, mPlane.normal.y, mPlane.normal.z, mPlane.constant);
    const pm = mirrorCam.projectionMatrix.elements;
    mq.set((Math.sign(mClip.x) + pm[8]) / pm[0], (Math.sign(mClip.y) + pm[9]) / pm[5], -1, (1 + pm[10]) / pm[14]);
    mClip.multiplyScalar(2 / mClip.dot(mq));
    pm[2] = mClip.x; pm[6] = mClip.y; pm[10] = mClip.z + 1 - 0.003; pm[14] = mClip.w;
    mirrorCam.projectionMatrixInverse.copy(mirrorCam.projectionMatrix).invert();
    U.uMirrorMat.value.copy(bias).multiply(mirrorCam.projectionMatrix).multiply(mirrorCam.matrixWorldInverse);
    // draw it without the water itself and the costliest small things
    const was = [];
    for (const o of [group, ...mirrorHide]) { if (o) { was.push([o, o.visible]); o.visible = false; } }
    const prevT = renderer.getRenderTarget(), prevShadow = renderer.shadowMap.needsUpdate;
    renderer.shadowMap.needsUpdate = mirrorFrames++ < 2;   // the first frames make the shadow maps exist
    renderer.setRenderTarget(mirrorRT);
    renderer.clear();
    renderer.render(scene, mirrorCam);
    renderer.setRenderTarget(prevT);
    renderer.shadowMap.needsUpdate = prevShadow;
    for (const [o, v] of was) o.visible = v;
  }

  return {
    group, uniforms: U, ripples, icicles,
    renderMirror, lakeMat, mirrorRT,
    /** Things left out of the reflection (grass, flowers…). */
    setMirrorHide(list) { mirrorHide = list; },
    setMirrorSize(w, h) { mirrorRT.setSize(Math.max(64, Math.round(w / 2)), Math.max(64, Math.round(h / 2))); },
    /** Per frame: the icicles grow and melt with the falls' frost. */
    update(dt) { updateIcicles(dt); },
    /** Where it is raining (x, z, radius, rate), so rings fall only there. */
    setShowers(list) { U.uShowers.value.forEach((v, i) => { const s = list[i]; if (s) v.set(s[0], s[1], s[2], Math.min(1, s[3])); else v.set(0, 0, 1, 0); }); },
    /** Drop a ripple at x, z (a fish, a stone, a raindrop on the pool). */
    ripple(x, z, strength = 1) {
      ripples[rippleIdx].set(x, z, S.time.value, strength);
      rippleIdx = (rippleIdx + 1) % MAX_RIPPLES;
    },
    isWater: (x, z) => waterAt(x, z) !== null,
    riverDistance: (x, z) => polyDist(RIVER, x, z).d,
  };
}
