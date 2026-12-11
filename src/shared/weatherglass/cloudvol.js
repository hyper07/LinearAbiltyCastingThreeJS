// Volumetric clouds. Each cloud is a box that is ray-marched: its puffs are
// blended into one soft shape (a smooth union of spheres), a tileable 3-D
// noise eats that shape into billows — firm cauliflower crowns above, frayed
// wisps underneath — and light is marched toward the sun or moon through the
// density, so the cloud is bright where light gets in and blue-grey inside,
// with a silver edge when it is backlit and dark creases between billows when
// it is front-lit. Several scattering orders keep the thick core luminous.
// Wet clouds turn slate, storm clouds near-black at the base; lightning
// glows from inside. All shape maths runs in "cloud units" (world ÷ K) so a
// cloud reads the same at any size.

import * as THREE from 'three';

export const CLOUD_UNIT = 5.2;           // world units per cloud unit
export const MAX_PUFFS_GPU = 24;

// ---------------------------------------------------------------- 3-D noise
// RGBA8, N³, tiling in every axis:
//   R  perlin-worley (value fbm carved by cells) — the large billows
//   G  worley fbm, mid frequency — cauliflower detail
//   B  worley fbm, high frequency — fine wisps
//   A  smooth value fbm — slow warps and the ragged base
function makeNoise3D(N = 64) {
  const hash = (x, y, z, s) => {
    let h = (x * 374761393 + y * 668265263 + z * 2147483647 + s * 1442695041) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  // feature points for a periodic worley grid of `f` cells per side
  const grids = new Map();
  const grid = (f, seed) => {
    const key = f * 100 + seed;
    if (grids.has(key)) return grids.get(key);
    const pts = new Float32Array(f * f * f * 3);
    for (let z = 0; z < f; z++) for (let y = 0; y < f; y++) for (let x = 0; x < f; x++) {
      const i = ((z * f + y) * f + x) * 3;
      pts[i] = x + hash(x, y, z, seed); pts[i + 1] = y + hash(x, y, z, seed + 7); pts[i + 2] = z + hash(x, y, z, seed + 13);
    }
    grids.set(key, pts);
    return pts;
  };
  const worley = (u, v, w, f, seed) => {
    const pts = grid(f, seed);
    const px = u * f, py = v * f, pz = w * f;
    const cx = Math.floor(px), cy = Math.floor(py), cz = Math.floor(pz);
    let best = 9;
    for (let dz = -1; dz <= 1; dz++) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const gx = cx + dx, gy = cy + dy, gz = cz + dz;
      const ix = ((gx % f) + f) % f, iy = ((gy % f) + f) % f, iz = ((gz % f) + f) % f;
      const i = ((iz * f + iy) * f + ix) * 3;
      const qx = pts[i] + (gx - ix) - px, qy = pts[i + 1] + (gy - iy) - py, qz = pts[i + 2] + (gz - iz) - pz;
      const d = qx * qx + qy * qy + qz * qz;
      if (d < best) best = d;
    }
    return Math.min(1, Math.sqrt(best));
  };
  const value = (u, v, w, f, seed) => {
    const px = u * f, py = v * f, pz = w * f;
    const x0 = Math.floor(px), y0 = Math.floor(py), z0 = Math.floor(pz);
    const fx = px - x0, fy = py - y0, fz = pz - z0;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy), sz = fz * fz * (3 - 2 * fz);
    const h = (x, y, z) => hash(((x % f) + f) % f, ((y % f) + f) % f, ((z % f) + f) % f, seed);
    const l = (a, b, t) => a + (b - a) * t;
    return l(
      l(l(h(x0, y0, z0), h(x0 + 1, y0, z0), sx), l(h(x0, y0 + 1, z0), h(x0 + 1, y0 + 1, z0), sx), sy),
      l(l(h(x0, y0, z0 + 1), h(x0 + 1, y0, z0 + 1), sx), l(h(x0, y0 + 1, z0 + 1), h(x0 + 1, y0 + 1, z0 + 1), sx), sy),
      sz);
  };
  const data = new Uint8Array(N * N * N * 4);
  const clamp01 = (x) => Math.max(0, Math.min(1, x));
  for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = (x + 0.5) / N, v = (y + 0.5) / N, w = (z + 0.5) / N;
    const vf = value(u, v, w, 4, 1) * 0.55 + value(u, v, w, 8, 2) * 0.3 + value(u, v, w, 16, 3) * 0.15;
    const w1 = 1 - worley(u, v, w, 4, 11), w2 = 1 - worley(u, v, w, 8, 12), w3 = 1 - worley(u, v, w, 16, 13);
    const wf = w1 * 0.625 + w2 * 0.25 + w3 * 0.125;
    // value fbm remapped so the cells cut into it
    const pw = clamp01((vf - (1 - wf) * 0.55) / (1 - (1 - wf) * 0.55) * 1.1);
    const g = w2 * 0.625 + w3 * 0.25 + (1 - worley(u, v, w, 32, 14)) * 0.125;
    const b = w3 * 0.6 + (1 - worley(u, v, w, 32, 15)) * 0.4;
    const a = value(u, v, w, 2, 4) * 0.5 + value(u, v, w, 4, 5) * 0.3 + value(u, v, w, 8, 6) * 0.2;
    const i = ((z * N + y) * N + x) * 4;
    data[i] = clamp01(pw) * 255; data[i + 1] = clamp01(g) * 255; data[i + 2] = clamp01(b) * 255; data[i + 3] = clamp01(a) * 255;
  }
  const tex = new THREE.Data3DTexture(data, N, N, N);
  tex.format = THREE.RGBAFormat;
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.wrapS = tex.wrapT = tex.wrapR = THREE.RepeatWrapping;
  tex.unpackAlignment = 1;
  tex.needsUpdate = true;
  return tex;
}

// ---------------------------------------------------------------- shaders
const VERT = /* glsl */ `
  varying vec3 vWorld;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorld = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;

const FRAG = /* glsl */ `
  precision highp sampler3D;
  #define MAX_PUFFS ${MAX_PUFFS_GPU}
  #define MAX_STEPS 72
  #define LIGHT_STEPS 5
  uniform sampler3D uNoise;
  uniform float uTime, uUnit, uNight, uGold, uKey, uFlash, uSteps;
  uniform vec3 uLightDir, uLightCol, uSkyTop, uSkyHor;
  uniform vec4 uPuffs[MAX_PUFFS];   // cloud units: centre, radius
  uniform int uCount;
  uniform vec3 uBoxMin, uBoxMax, uCenter, uSeed;
  uniform vec4 uShape;   // base y, lid y, edge softness, blend k   (cloud units)
  uniform vec4 uLook;    // grey, storm, density, hover
  uniform vec4 uLook2;   // fade, rain, size, top y
  uniform vec4 uGlow;    // lightning inside: position (cloud units), strength
  varying vec3 vWorld;

  float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
  float shape(vec3 p) {
    float d = 1e3;
    for (int i = 0; i < MAX_PUFFS; i++) {
      if (i >= uCount) break;
      d = smin(d, length(p - uPuffs[i].xyz) - uPuffs[i].w, uShape.w);
    }
    return d;
  }
  float lin01(float v, float a, float b) { return clamp((v - a) / max(b - a, 1e-4), 0.0, 1.0); }
  float heightIn(float y) { return clamp((y - uShape.x) / max(uLook2.w - uShape.x, 0.2), 0.0, 1.0); }
  vec3 nq(vec3 p) { return (p - uCenter) + uSeed; }

  // the body: the blended puffs, eaten at the edge by the big billow noise,
  // a rounded, lumpy base (ragged and lowered in rain) and a lumpy lid
  float body(vec3 p, float sd, vec3 q, out vec4 n1) {
    float e = uShape.z;
    float cov = smoothstep(e, -e * 1.6, sd);
    n1 = texture(uNoise, q * 0.34 + vec3(0.0, -uTime * 0.012, 0.0));
    float hf = heightIn(p.y);
    float d = lin01(cov, (1.0 - n1.r) * mix(0.6, 0.78, hf), 1.0);
    // the underside is not a cut: a shallow, lumpy bowl that rounds up toward the
    // cloud's edges (a cumulus base is level only in the middle), torn and lowered in rain
    vec3 halfB = (uBoxMax - uBoxMin) * 0.5;
    vec2 rq = (p.xz - uCenter.xz) / max(halfB.xz * 0.8, vec2(0.3));
    float rim = clamp(dot(rq, rq), 0.0, 1.0);
    float span = max(uLook2.w - uShape.x, 0.2);
    float soft = uLook2.z * mix(0.16, 0.3, uLook2.y);
    float baseY = uShape.x + rim * rim * span * 0.4 + (n1.a - 0.5) * soft * (1.6 + uLook2.y * 0.8);
    d *= smoothstep(baseY - soft * 0.7, baseY + soft * 1.3, p.y);
    float lid = uShape.y - n1.g * 0.2;
    d *= smoothstep(lid, lid - 0.24, p.y);
    return d;
  }
  // and the detail: cauliflower above, wisps below, boiling slowly upward
  float density(vec3 p, float sd) {
    vec3 q = nq(p);
    vec4 n1;
    float d = body(p, sd, q, n1);
    if (d <= 0.0) return 0.0;
    float hf = heightIn(p.y);
    vec4 n2 = texture(uNoise, q * 0.72 + (n1.aga - 0.5) * 0.3 + vec3(0.0, -uTime * 0.03, uTime * 0.006));
    float det = mix(n2.g, n2.b, 0.2);
    float crown = smoothstep(0.06, 0.4, hf);
    d = lin01(d, mix(1.0 - det, det, crown) * mix(0.5, 0.42, crown), 1.0);
    return pow(d, mix(1.05, 0.55, hf));
  }
  float densityCheap(vec3 p) {
    float sd = shape(p);
    if (sd > uShape.z) return 0.0;
    vec4 n1;
    return body(p, sd, nq(p), n1);
  }
  float phaseHG(float c, float g) { float g2 = g * g; return (1.0 - g2) / pow(1.0 + g2 - 2.0 * g * c, 1.5); }
  float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }

  void main() {
    vec3 ro = cameraPosition / uUnit;
    vec3 rd = normalize(vWorld - cameraPosition);
    // keep each component away from zero with its own sign (adding 1e-6 can land exactly on 0)
    vec3 inv = 1.0 / (sign(rd) * max(abs(rd), vec3(1e-6)) + vec3(step(abs(rd), vec3(0.0))) * 1e-6);
    vec3 a = (uBoxMin - ro) * inv, b = (uBoxMax - ro) * inv;
    vec3 mn = min(a, b), mx = max(a, b);
    float tN = max(max(max(mn.x, mn.y), mn.z), 0.0);
    float tF = min(min(mx.x, mx.y), mx.z);
    if (tF <= tN) discard;

    float size = uLook2.z, grey = uLook.x, storm = uLook.y, e = uShape.z;
    float sigma = 20.0 * uLook.z / max(0.6, pow(size, 0.35));
    float chord = tF - tN;
    float coarse = max(chord / (uSteps * 0.8), 0.02);
    float fineS = max(min(coarse * 0.38, 1.2 / sigma), 0.012);
    float ds = coarse;
    float t = tN + ds * ign(gl_FragCoord.xy);
    bool fine = false;
    int thin = 0, tick = 0;
    float od = 0.0;

    vec3 L = normalize(uLightDir);
    float cosT = dot(rd, L);
    float ph0 = mix(phaseHG(cosT, -0.3), phaseHG(cosT, 0.8), 0.5);
    float ph1 = mix(phaseHG(cosT, -0.15), phaseHG(cosT, 0.4), 0.5);
    float ph2 = mix(phaseHG(cosT, -0.07), phaseHG(cosT, 0.2), 0.5);
    float backlit = smoothstep(0.1, 0.95, cosT);

    vec3 albedo = mix(vec3(1.0), vec3(0.37, 0.4, 0.47), grey);
    albedo = mix(albedo, vec3(0.2, 0.215, 0.26), storm * 0.85);
    vec3 albedoTop = mix(vec3(0.96, 0.97, 1.0), albedo, 0.4 + 0.25 * grey * (1.0 - storm));
    vec3 sunC = uLightCol * uKey * 0.22 * (1.0 + uNight * 1.2);
    float skyLum = dot(uSkyTop, vec3(0.3, 0.5, 0.2));
    vec3 skyC = mix(uSkyTop, vec3(0.62, 0.68, 1.0) * skyLum * 1.05, 0.45 * uGold);
    skyC = mix(skyC, uSkyHor, 0.25) * (0.6 + uNight * 0.9) * (1.0 - storm * 0.35);
    vec3 bounce = vec3(0.16, 0.17, 0.13) * (0.3 + 0.7 * (1.0 - uNight)) + uLightCol * uGold * vec3(0.32, 0.16, 0.14);
    vec3 flashC = vec3(0.8, 0.85, 1.0) * uFlash * 1.1;
    vec3 glowC = vec3(0.72, 0.8, 1.0) * uGlow.w;

    float lStep0 = size * 0.09 + 0.03;
    float T = 1.0;
    vec3 col = vec3(0.0);
    float fade = uLook2.x;

    for (int i = 0; i < MAX_STEPS; i++) {
      if (t >= tF || T < 0.02) break;
      vec3 p = ro + rd * t;
      float sd = shape(p);
      if (sd > e) { t += ds * max(1.0, floor((sd - e) / ds)); continue; }
      float dens = density(p, sd) * fade;
      if (dens > 0.003) {
        if (!fine) { fine = true; ds = fineS; t = max(tN, t - coarse * 0.8); continue; }
        thin = 0;
        // light: optical depth toward the key light, reused on every other sample
        if ((++tick & 1) == 1 || T > 0.7) {
          int nL = T > 0.3 ? LIGHT_STEPS : LIGHT_STEPS - 2;
          od = 0.0;
          float sl = lStep0;
          vec3 lp = p;
          for (int j = 0; j < LIGHT_STEPS; j++) {
            if (j >= nL) break;
            lp += L * sl;
            od += densityCheap(lp) * sl;
            sl *= 1.65;
          }
          od *= sigma * fade * (nL < LIGHT_STEPS ? 1.25 : 1.0);
        }
        float powder = mix(1.0, 1.0 - exp(-od * 2.0 - dens * 0.6), 0.75 * (1.0 - backlit));
        float lum = exp(-od) * ph0 * powder + 0.45 * exp(-od * 0.3) * ph1 + 0.22 * exp(-od * 0.1) * ph2;
        float hf = heightIn(p.y);
        float deep = clamp(-sd / (size * 0.7), 0.0, 1.0);
        float ao = mix(1.0, 0.3, deep) * (0.55 + 0.45 * exp(-od * 0.35));
        vec3 amb = mix(bounce, skyC, smoothstep(0.0, 0.85, hf)) * ao;
        vec3 Lin = sunC * lum + amb;
        float low = 1.0 - smoothstep(0.02, 0.7, hf);
        Lin *= 1.0 - low * (grey * 0.45 + storm * 0.58);
        Lin += flashC * (0.35 + 0.65 * low) * ao;
        Lin += glowC * 2.6 * exp(-length(p - uGlow.xyz) / size * 3.4);
        float cov = smoothstep(e, -e * 1.6, sd);
        Lin += uLook.w * smoothstep(0.7, 0.3, cov) * (sunC * 0.4 + skyC * 0.3);
        float Tr = exp(-dens * sigma * ds);
        vec3 alb = mix(albedo, albedoTop, smoothstep(0.4, 1.0, hf) * (0.35 + 0.65 * storm));
        col += T * alb * Lin * (1.0 - Tr);
        T *= Tr;
      } else if (fine && ++thin > 4) { fine = false; ds = coarse; }
      t += ds;
    }
    float alpha = 1.0 - T;
    if (alpha < 0.002) discard;
    gl_FragColor = vec4(col, alpha);   // premultiplied
  }`;

/** The shared noise and a factory for one cloud's volume mesh. */
export function createCloudVolumes(U) {
  const noise = makeNoise3D(64);
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const make = () => {
    const puffs = Array.from({ length: MAX_PUFFS_GPU }, () => new THREE.Vector4(0, -100, 0, 0));
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG,
      transparent: true, depthWrite: false, premultipliedAlpha: true, side: THREE.BackSide,
      uniforms: {
        uNoise: { value: noise }, uTime: U.time, uUnit: { value: CLOUD_UNIT }, uNight: U.night, uGold: U.gold, uKey: U.keyI, uFlash: U.flash,
        uSteps: { value: 40 }, uLightDir: U.sunDir, uLightCol: U.sunCol, uSkyTop: U.skyTop, uSkyHor: U.skyHorizon,
        uPuffs: { value: puffs }, uCount: { value: 0 },
        uBoxMin: { value: new THREE.Vector3() }, uBoxMax: { value: new THREE.Vector3() }, uCenter: { value: new THREE.Vector3() }, uSeed: { value: new THREE.Vector3(Math.random() * 9, Math.random() * 9, Math.random() * 9) },
        uShape: { value: new THREE.Vector4(5, 7.2, 0.3, 0.3) }, uLook: { value: new THREE.Vector4(0, 0, 1, 0) },
        uLook2: { value: new THREE.Vector4(1, 0, 1, 0) }, uGlow: { value: new THREE.Vector4(0, 0, 0, 0) },
      },
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 6;
    mesh.visible = false;
    return mesh;
  };
  return { noise, make };
}
