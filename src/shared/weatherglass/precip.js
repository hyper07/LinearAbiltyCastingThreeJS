// Rain, snow and hail. Every raining cloud owns a "slot": a column of air
// from its base to the ground with a temperature profile, so what leaves the
// cloud as snow can melt on the way down — flakes drift slowly above the
// melting layer, speed up through it and land as rain below. A shower has a
// front: when the cloud starts, the first drops are seen falling from its
// base and reach the ground a moment later; when it stops, the last ones
// fall out of the sky. Four layers draw a slot:
//   falls   — thin motion-blurred streaks (never thinner than a pixel; fainter
//             instead) that glint when the light is behind them, and soft
//             six-lobed flakes that tumble, flutter and drift with the wind
//   sheets  — veils hung under the cloud, facing the camera, with streaks
//             racing down and gusty clumps — the grey shaft of a far shower
//   splashes— crowns on land (a rim that rises and breaks into droplets) and
//             rings with a little jump of water on the lake and the river
//   hail    — in strong warm storms, pellets that bounce twice and melt
// Everything is computed in "cloud units" (world ÷ K) on the GPU; the CPU only
// moves the slots.

import * as THREE from 'three';
import { NOISE_GLSL } from './noise.js';
import { MAP, LAKE, heightAt, waterAt } from './world.js';
import { CASE } from './case.js';

const K = 5.2;
export const SLOTS = 8;
const V_RAIN = 6.4, V_SNOW = 0.95, V_SLEET = 3.4;   // fall speeds, cloud units / s
const MELT = 1.2;                                     // ±°C around 0 where flakes melt
const DRIFT = 3.0;                                    // wind drift saturation time, s
const LAPSE = 5;                                      // °C per cloud unit of height
const WRAP = 64;
const HAIL_V = 7.5, HAIL_CYCLE = 2.6;

const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const ease = (v, to, rate, dt) => v + (to - v) * (1 - Math.exp(-rate * dt));

// ---------------------------------------------------------------- GLSL shared by every layer
const COMMON = /* glsl */ `
  uniform float uTime, uSeaT, uLakeY, uK, uNight, uKey, uFlash;
  uniform sampler2D uHeight, uField;
  uniform vec4 uMapBox;          // x0, z0, w, d (cloud units)
  uniform vec2 uCaseXZ;          // inner half extents of the glass (cloud units)
  uniform vec2 uWindV;           // ambient wind velocity (cloud units / s)
  uniform sampler2D uAir; uniform vec4 uAirBox;  // the local air (world units)
  uniform vec3 uLightDir, uLightCol, uSkyTop, uSkyHor;
  ${NOISE_GLSL}
  vec2 mapUv(vec2 xz) { return clamp((xz - uMapBox.xy) / uMapBox.zw, 0.0, 1.0); }
  // height of the ground or the water (cloud units), and whether it is water
  vec2 floorInfo(vec2 xz) { vec4 h = texture2D(uHeight, mapUv(xz)); return vec2(h.r / uK, h.g); }
  float groundSnow(vec2 xz) { return texture2D(uField, mapUv(xz)).g; }
  float tempAt(float y) { return uSeaT - ${LAPSE.toFixed(1)} * (y - uLakeY); }
  float snowAt(float y) { return 1.0 - smoothstep(-${MELT.toFixed(2)}, ${MELT.toFixed(2)}, tempAt(y)); }
  // a frozen layer only a few tenths thick under the base reads as rain all the way
  float snowVis(vec4 col) { return smoothstep(0.6, 2.0, col.x - col.z); }
  // the wind a particle feels at xz: the breeze plus the local air of the wind tool
  vec2 windAt(vec2 xz) { vec4 a = texture2D(uAir, clamp((xz * uK - uAirBox.xy) / uAirBox.zw, 0.0, 1.0)); return uWindV + a.xy / uK * 0.7; }
  float drift(float t) { return ${DRIFT.toFixed(1)} * (1.0 - exp(-t / ${DRIFT.toFixed(1)})); }
  // col = (top, y1, y2, bottom), prof = (v snow, v rain, t to y1, t through the melt)
  float fallDist(float tau, vec4 col, vec4 prof, out float v) {
    float dA = col.x - col.y, h = col.y - col.z;
    if (tau < prof.z) { v = prof.x; return prof.x * tau; }
    float t2 = tau - prof.z;
    if (t2 < prof.w) { float k = (prof.y - prof.x) / max(h, 1e-4); float e = exp(k * t2); v = prof.x * e; return dA + prof.x / k * (e - 1.0); }
    v = prof.y;
    return dA + h + prof.y * (t2 - prof.w);
  }
  float fallTime(float d, vec4 col, vec4 prof) {
    float dA = col.x - col.y, h = col.y - col.z;
    if (d < dA) return d / prof.x;
    float s = d - dA;
    if (s < h) { float k = (prof.y - prof.x) / max(h, 1e-4); return prof.z + log(1.0 + k * s / prof.x) / k; }
    return prof.z + prof.w + (s - h) / prof.y;
  }
  // a soft gaussian-ish spread inside the source disk
  vec2 disk(vec2 r, float rad) {
    float rr = rad * min(1.2, 0.47 * sqrt(-2.0 * log(1.0 - 0.985 * r.x)));
    float a = r.y * 6.2831853;
    return vec2(cos(a), sin(a)) * rr;
  }
  float inCase(vec2 xz, float soft) {
    return (1.0 - smoothstep(uCaseXZ.x - soft, uCaseXZ.x, abs(xz.x))) * (1.0 - smoothstep(uCaseXZ.y - soft, uCaseXZ.y, abs(xz.y)));
  }
  vec3 ambientC() { return uSkyTop * 0.55 + uSkyHor * 0.25 + vec3(0.03, 0.035, 0.045); }
  vec3 keyC() { return uLightCol * min(uKey, 3.5) * 0.35; }
`;

// ---------------------------------------------------------------- falls
const FALL_VERT = /* glsl */ `
  attribute vec4 aSeed; attribute float aRank;
  uniform vec4 uSrc, uCol, uProf, uRun, uMisc;  // see Slot.write
  uniform float uPixel;
  varying vec2 vUv; varying float vSnow, vA, vFloor, vY, vGlint, vSeed; varying vec3 vC;
  ${COMMON}
  void cull() { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); vA = 0.0; }
  void main() {
    float rf = 1.0 - smoothstep(uMisc.x * 0.88, uMisc.x, aRank);
    if (rf <= 0.0) { cull(); return; }
    vec4 sd = fract(aSeed + uSrc.w * vec4(1.0, 0.7548, 0.5698, 0.3141));
    float spd = (54.0 + floor(sd.w * 21.0)) / 64.0;       // k/64, so the phase can wrap at 64
    float tau = fract(uRun.x * spd + sd.z) * uRun.y;
    float tP = tau / spd;
    if (tP < uRun.z || tP > uRun.w) { cull(); return; }
    float v;
    float d = fallDist(tau, uCol, uProf, v);
    v *= spd;
    float y = uCol.x - d;
    float snow = snowAt(y) * snowVis(uCol);

    vec2 xz = uSrc.xy + disk(sd.xy, uSrc.z);
    float dr = drift(tP);
    vec2 wv = windAt(xz + uWindV * dr);
    xz += wv * dr - uMisc.zw * min(tP, 1.2);
    float fl = snow * (0.045 + 0.075 * sd.x);
    float f1 = 1.1 + 0.9 * sd.z, f2 = 0.9 + 1.1 * sd.w, ph = sd.y * 40.0;
    xz += fl * vec2(sin(tP * f1 + ph), cos(tP * f2 + ph * 1.3));
    vec3 vel = vec3(wv.x, 0.0, wv.y) * exp(-tP / ${DRIFT.toFixed(1)});
    vel.y = -v;
    vel.xz += fl * vec2(f1 * cos(tP * f1 + ph), -f2 * sin(tP * f2 + ph * 1.3));

    float floorY = floorInfo(xz).x;
    if (y < floorY - mix(0.4, 0.06, snow)) { cull(); return; }
    float box = inCase(xz, 0.16);
    float top = smoothstep(0.0, 0.5, d);

    vec3 head = vec3(xz.x, y, xz.y);
    vec3 cam = cameraPosition / uK;
    vec3 toCam = cam - head;
    float dist = length(toCam);
    toCam /= dist;
    float px = dist * uPixel;

    // rain: a thin streak along the velocity, head at the drop
    float speed = length(vel);
    vec3 axis = vel / max(speed, 1e-3);
    float len = clamp(speed * 0.034, 0.05, 0.42) * (0.8 + 0.4 * sd.x);
    float wid = mix(0.004, 0.0075, sd.y);
    float widPx = max(wid, px * 0.85);
    vec3 side = normalize(cross(axis, toCam) + 1e-5);
    vec3 rainOff = side * widPx * position.x - axis * len * (position.y * 0.5 + 0.5);
    float rainA = 0.62 * sqrt(wid / widPx);

    // snow: a soft flake facing the camera that turns and foreshortens as it tumbles
    vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), toCam) + vec3(1e-5, 0.0, 0.0));
    vec3 up = cross(toCam, right);
    float size = mix(0.02, 0.05, sd.w * sd.w) * (0.85 + 0.3 * sd.x);
    float sizePx = max(size, px * 0.9);
    float ang = tP * (0.6 + 1.8 * sd.x) + sd.y * 6.2831;
    float squash = 0.55 + 0.45 * abs(cos(tP * (1.2 + 1.6 * sd.z) + sd.w * 9.0));
    vec2 c = vec2(position.x, position.y * squash);
    c = mat2(cos(ang), sin(ang), -sin(ang), cos(ang)) * c;
    vec3 snowOff = (right * c.x + up * c.y) * sizePx;
    float snowA = 0.95 * min(1.0, size / sizePx * 1.3);

    vec3 wp = head + mix(rainOff, snowOff, snow);
    gl_Position = projectionMatrix * viewMatrix * vec4(wp * uK, 1.0);

    // drops are clear: they catch the light mostly from behind; flakes are diffuse white
    vec3 L = normalize(uLightDir);
    float lit = smoothstep(-0.04, 0.12, L.y);
    float fwd = max(dot(-toCam, L), 0.0);
    float back = (pow(fwd, 5.0) * 1.6 + pow(fwd, 40.0) * 3.0) * lit;
    vec3 amb = ambientC();
    vec3 flash = vec3(0.8, 0.86, 1.0) * uFlash * 1.2;
    vec3 rainC = (amb * 0.75 + keyC() * (0.2 + back)) * (0.7 + 0.6 * sd.x) + flash;
    vec3 snowC = amb * 0.62 + keyC() * (0.2 + pow(fwd, 4.0) * 0.1 * lit) + flash * 0.7 + vec3(0.05, 0.055, 0.07) * uNight;
    vC = mix(rainC, snowC, snow);
    vGlint = pow(max(sin(tP * (4.0 + 6.0 * sd.z) + sd.x * 60.0), 0.0), 40.0) * lit * snow;
    vUv = position.xy;
    vSeed = sd.y;
    vSnow = snow;
    vA = mix(rainA, snowA, snow) * rf * box * top * uMisc.y;
    vFloor = floorY;
    vY = wp.y;
  }`;
const FALL_FRAG = /* glsl */ `
  uniform vec3 uLightCol; uniform float uKey;
  varying vec2 vUv; varying float vSnow, vA, vFloor, vY, vGlint, vSeed; varying vec3 vC;
  void main() {
    if (vA <= 0.002 || vY < vFloor) discard;
    float along = vUv.y * 0.5 + 0.5;                       // 0 head … 1 tail
    float rain = exp(-vUv.x * vUv.x * 2.6) * smoothstep(0.0, 0.14, along) * (1.0 - along) * 1.35;
    float r = length(vUv);
    float ang = atan(vUv.y, vUv.x + 1e-5);
    float fluff = 1.0 + 0.1 * sin(ang * 6.0 + vSeed * 6.28) + 0.07 * sin(ang * 3.0 + vSeed * 17.0);
    float disc = 1.0 - smoothstep(0.3, 1.0, r * fluff);
    float core = exp(-r * r * 6.0);
    float a = mix(rain, disc, vSnow) * vA;
    if (a < 0.003) discard;
    vec3 col = vC * (1.0 + mix(0.35 * rain, 0.25 * core, vSnow)) + uLightCol * min(uKey, 3.5) * 0.35 * vGlint * core * 1.2;
    gl_FragColor = vec4(col, a);
  }`;

// ---------------------------------------------------------------- sheets
const SHEET_SEGS = 14;
const SHEET_VERT = /* glsl */ `
  attribute vec4 aSheet;           // slot, lateral, depth, width
  uniform vec4 uCuSrc[${SLOTS}], uCuCol[${SLOTS}], uCuProf[${SLOTS}], uCuRun[${SLOTS}];
  varying vec3 vW; varying vec2 vLocal; varying float vAmt, vSeed, vHalfW, vSnowV; varying vec2 vBand;
  ${COMMON}
  void main() {
    int si = int(aSheet.x + 0.5);
    vec4 src = uCuSrc[si];
    if (src.w < 0.004) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); vAmt = 0.0; return; }
    vec4 col = uCuCol[si], prof = uCuProf[si], run = uCuRun[si];
    vec3 cam = cameraPosition / uK;
    vec3 fwd = normalize(vec3(cam.x - src.x, 0.0, cam.z - src.y) + vec3(1e-4, 0.0, 0.0));
    vec3 right = vec3(fwd.z, 0.0, -fwd.x);
    float halfW = src.z * (0.5 + 0.3 * aSheet.w);
    vec2 base = src.xy + right.xz * (aSheet.y - 0.5) * 0.9 * src.z - fwd.xz * (aSheet.z - 0.5) * 1.1 * src.z;
    float y = mix(col.x, col.w, position.y);
    float d = col.x - y;
    float tf = fallTime(d, col, prof);
    vec2 xz = base + right.xz * position.x * halfW + windAt(base) * drift(tf) - run.xy * min(tf, 1.2);
    vW = vec3(xz.x, y, xz.y);
    gl_Position = projectionMatrix * viewMatrix * vec4(vW * uK, 1.0);
    vLocal = vec2(position.x, d);
    vAmt = src.w; vBand = run.zw; vHalfW = halfW;
    vSeed = aSheet.y * 17.0 + aSheet.z * 5.0 + float(si) * 3.1;
    vSnowV = snowVis(col);
  }`;
const SHEET_FRAG = /* glsl */ `
  varying vec3 vW; varying vec2 vLocal; varying float vAmt, vSeed, vHalfW, vSnowV; varying vec2 vBand;
  ${COMMON}
  void main() {
    if (vAmt <= 0.0) discard;
    float above = vW.y - floorInfo(vW.xz).x;
    if (above < 0.0) discard;
    float d = vLocal.y;
    float band = smoothstep(vBand.x - 0.2, vBand.x + 0.4, d) * (1.0 - smoothstep(vBand.y - 0.5, vBand.y, d));
    float u = vLocal.x;
    float fades = smoothstep(0.0, 0.55, above) * smoothstep(0.1, 0.9, d) * exp(-u * u * 2.8) * band * inCase(vW.xz, 0.35);
    if (fades < 0.003) discard;
    float snow = snowAt(vW.y) * vSnowV;
    float x = u * vHalfW;
    float r1 = wgNoise2(vec2(x * 13.0 + vSeed, (vW.y + uTime * 3.4) * 0.8));
    float r2 = wgNoise2(vec2(x * 29.0 - vSeed, (vW.y + uTime * 4.6) * 1.6));
    float s1 = wgNoise2(vec2(x * 4.0 + vSeed, (vW.y + uTime * 0.55) * 3.0));
    float s2 = wgNoise2(vec2(x * 9.0 - vSeed, (vW.y + uTime * 0.8) * 6.0));
    float streak = smoothstep(0.32, 0.85, mix(r1 * 0.6 + r2 * 0.4, s1 * 0.65 + s2 * 0.35, snow));
    float clump = wgNoise2(vec2(x * 1.3 + vSeed * 0.3 + uTime * 0.25, vW.y * 0.4 + uTime * 0.7));
    float a = vAmt * fades * (0.3 + 0.7 * streak) * (0.55 + 0.9 * clump) * mix(0.17, 0.06, snow);
    vec3 V = normalize(vW - cameraPosition / uK);
    vec3 L = normalize(uLightDir);
    float back = pow(max(dot(V, L), 0.0), 4.0) * smoothstep(-0.04, 0.12, L.y);
    vec3 amb = ambientC() * 0.9;
    vec3 flash = vec3(0.8, 0.86, 1.0) * uFlash * 0.7;
    vec3 c = mix(amb * 0.8 + keyC() * (0.1 + back * 0.55), amb * 0.85 + keyC() * (0.16 + back * 0.08), snow) + flash;
    gl_FragColor = vec4(c, a);
  }`;

// ---------------------------------------------------------------- splashes
const SPLASH_VERT = /* glsl */ `
  attribute vec4 aSeed; attribute vec2 aSlot;
  uniform vec4 uSpSrc[${SLOTS}], uSpCol[${SLOTS}];
  uniform float uPixel, uIce;
  varying vec2 vUv; varying float vT, vKind, vPx, vA; varying vec3 vC, vRight, vUp; varying vec4 vRnd;
  ${COMMON}
  void cull() { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); vA = 0.0; }
  void main() {
    int si = int(aSlot.x + 0.5);
    vec4 src = uSpSrc[si];
    if (aSlot.y >= src.w) { cull(); return; }
    vec4 col = uSpCol[si];
    float period = mix(0.32, 0.6, aSeed.x);
    float cyc = uTime / period + aSeed.y * 17.0;
    float ci = floor(cyc);
    float t = fract(cyc) * period;
    vec4 rnd = vec4(wgHash2(vec2(ci, aSeed.z * 91.7)), wgHash2(vec2(aSeed.w * 53.3, ci * 1.31)),
                    wgHash2(vec2(ci * 0.71, aSeed.x * 37.1)), wgHash2(vec2(aSeed.y * 13.9, ci * 2.17)));
    vec2 xz = src.xy + disk(rnd.xy, src.z);
    float tf = max(0.0, col.x - floorInfo(xz).x) / ${V_RAIN.toFixed(2)};
    xz += windAt(xz) * drift(tf) - col.zw * min(tf, 1.2);
    if (inCase(xz, 0.02) < 0.5) { cull(); return; }
    vec2 fi = floorInfo(xz);
    float water = fi.y > 0.5 ? 1.0 - uIce : 0.0;
    float y = fi.x;
    if (snowAt(y + 0.15) > 0.45 || (water < 0.5 && groundSnow(xz) > 0.22)) { cull(); return; }
    vec3 c = vec3(xz.x, y, xz.y);
    vec3 cam = cameraPosition / uK;
    vec3 dv = cam - c;
    float dist = length(dv);
    vec3 toCam = dv / dist;
    vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), toCam) + vec3(1e-5, 0.0, 0.0));
    vec3 up = cross(toCam, right);
    float px = dist * uPixel;
    float hs = max((water > 0.5 ? 0.075 : 0.1) * (0.8 + 0.35 * col.y), px * 6.0);
    float lift = hs * 0.55;
    vec3 wp = c + vec3(0.0, lift, 0.0) + (right * position.x + up * position.y) * hs;
    gl_Position = projectionMatrix * viewMatrix * vec4(wp * uK, 1.0);
    vUv = vec2(position.x * hs, position.y * hs + lift * up.y);
    vT = t; vKind = water; vPx = px; vRnd = rnd; vRight = right; vUp = up;
    vec3 L = normalize(uLightDir);
    float back = pow(max(dot(-toCam, L), 0.0), 5.0) * 1.5 * smoothstep(-0.04, 0.12, L.y);
    vC = ambientC() * 0.85 + keyC() * (0.32 + back) + vec3(0.8, 0.86, 1.0) * uFlash * 1.2;
    vA = (0.55 + 0.45 * col.y) * min(1.0, 0.006 / px + 0.4);
  }`;
const SPLASH_FRAG = /* glsl */ `
  varying vec2 vUv; varying float vT, vKind, vPx, vA; varying vec3 vC, vRight, vUp; varying vec4 vRnd;
  float dotAt(vec2 uv, vec2 p, float r) { vec2 q = uv - p; return exp(-dot(q, q) / (r * r)); }
  float line(float x, float w) { float k = x / w; return exp(-k * k); }
  vec2 proj(vec3 o) { return vec2(dot(o, vRight), dot(o, vUp)); }
  void main() {
    if (vA <= 0.0) discard;
    float t = vT;
    float r = max(0.0035, vPx * 0.75), thick = max(0.003, vPx * 0.7);
    float e = max(0.12, length(vUp.xz));
    float a = 0.0;
    if (vKind < 0.5) {
      // a crown: the rim spreads, rises and breaks into fingers; droplets fly out and fall
      float R = 0.07 * (1.0 - exp(-t * 16.0)) + 0.008;
      float H = 0.035 * sin(clamp(t / 0.16, 0.0, 1.0) * 3.14159) * (0.7 + 0.6 * vRnd.z);
      float fade = 1.0 - smoothstep(0.05, 0.16, t);
      vec2 q0 = vUv / vec2(R, R * e);
      vec2 q1 = (vUv - vec2(0.0, H)) / vec2(R * 0.85, R * 0.85 * e);
      float ring = line((length(q0) - 1.0) * R, thick * 1.4);
      float ang = atan(q1.y, q1.x + 1e-5);
      float fingers = pow(0.5 + 0.5 * sin(ang * 9.0 + vRnd.z * 40.0), 3.0);
      float rim = line((length(q1) - 1.0) * R * 0.85, thick * 1.3) * (0.25 + 0.75 * fingers);
      float side = smoothstep(0.6, 1.0, abs(vUv.x) / R) * (1.0 - smoothstep(1.0, 1.08, abs(vUv.x) / R));
      float wall = side * smoothstep(-R * e * 0.4, 0.0, vUv.y) * (1.0 - smoothstep(H * 0.7, H + R * e * 0.2, vUv.y));
      a += (ring * 0.18 * (1.0 - smoothstep(0.02, 0.07, t)) + rim * 0.45 + wall * 0.18) * fade;
      for (int k = 0; k < 6; k++) {
        float fk = float(k);
        float th = vRnd.w * 6.2831 + fk * 1.0472 + sin(fk * 7.3 + vRnd.z * 20.0) * 0.4;
        float h = 0.12 + 0.14 * fract(vRnd.z * 7.0 + fk * 0.37);
        float v0 = 0.45 + 0.45 * fract(vRnd.w * 5.0 + fk * 0.61);
        float tt = t - 0.02;
        float yv = v0 * tt - 2.8 * tt * tt;
        if (tt > 0.0 && yv > -0.004) a += dotAt(vUv, proj(vec3(cos(th) * h * tt, yv, sin(th) * h * tt)), r) * 0.9;
      }
    } else {
      // water: a quick ring, a glint, then a small jet and one drop thrown up
      float R = 0.045 * (1.0 - exp(-t * 12.0)) + 0.005;
      a += line((length(vUv / vec2(R, R * e)) - 1.0) * R, thick) * 0.16 * (1.0 - smoothstep(0.04, 0.14, t));
      a += dotAt(vUv, vec2(0.0, 0.004), r * 1.4) * (1.0 - smoothstep(0.0, 0.04, t)) * 0.8;
      float jet = smoothstep(0.03, 0.06, t) * (1.0 - smoothstep(0.1, 0.15, t));
      a += jet * exp(-vUv.x * vUv.x / (r * r * 0.6)) * step(0.0, vUv.y) * step(vUv.y, 0.028 * jet) * 0.8;
      float tt = t - 0.09;
      float yv = (0.55 + 0.25 * vRnd.z) * tt - 3.0 * tt * tt + 0.02;
      if (tt > 0.0 && yv > 0.0) a += dotAt(vUv, vec2(0.0, yv), r * 1.1);
    }
    a = clamp(a, 0.0, 1.0) * vA;
    if (a < 0.004) discard;
    gl_FragColor = vec4(vC * (1.0 + a * 0.4), a);
  }`;

// ---------------------------------------------------------------- hail
const HAIL_VERT = /* glsl */ `
  attribute vec4 aSeed; attribute vec2 aSlot;
  uniform vec4 uHaSrc[${SLOTS}], uHaCol[${SLOTS}];
  varying vec3 vN, vW;
  ${COMMON}
  vec4 pellet() {
    int si = int(aSlot.x + 0.5);
    vec4 src = uHaSrc[si];
    if (aSlot.y >= src.w) return vec4(0.0);
    vec4 col = uHaCol[si];
    float cyc = uTime / ${HAIL_CYCLE.toFixed(2)} + aSeed.x * 13.0;
    float ci = floor(cyc);
    float t = fract(cyc) * ${HAIL_CYCLE.toFixed(2)};
    vec2 rnd = vec2(wgHash2(vec2(ci, aSeed.y * 71.3)), wgHash2(vec2(aSeed.z * 43.1, ci * 1.7)));
    float a = rnd.y * 6.2831853;
    vec2 xz = src.xy + vec2(cos(a), sin(a)) * src.z * 0.8 * sqrt(rnd.x);
    vec2 f0 = floorInfo(xz);
    float tLand = max(0.05, (col.x - f0.x) / ${HAIL_V.toFixed(2)});
    xz += windAt(xz) * min(t, tLand) * 0.35 - col.yz * min(t, tLand) * 0.5;
    if (inCase(xz, 0.02) < 0.5) return vec4(0.0);
    float size = mix(0.02, 0.038, aSeed.w * aSeed.w), scale = size, y;
    if (t < tLand) {
      y = col.x - ${HAIL_V.toFixed(2)} * t;
      scale *= smoothstep(0.0, 0.08, t);
    } else {
      vec2 fi = floorInfo(xz);
      if (fi.y > 0.5 && col.w < 0.5) return vec4(0.0);     // plop, into the water
      float tb = t - tLand;
      float soft = groundSnow(xz) > 0.25 ? 0.35 : 1.0;
      float v1 = (1.0 + 0.6 * aSeed.z) * soft, v2 = v1 * 0.38;
      float d1 = v1 / 4.9, d2 = v2 / 4.9, h = 0.0, slide = 1.4;
      if (tb < d1) { h = v1 * tb - 4.9 * tb * tb; slide = tb / d1; }
      else if (tb < d1 + d2) { float u = tb - d1; h = v2 * u - 4.9 * u * u; slide = 1.0 + 0.4 * u / d2; }
      float sa = aSeed.y * 6.2831853 + ci;
      xz += vec2(cos(sa), sin(sa)) * slide * 0.09 * soft;
      y = floorInfo(xz).x + size * 0.7 + h;
      scale *= smoothstep(0.0, 0.7, ${HAIL_CYCLE.toFixed(2)} - t);   // melts away
    }
    return vec4(xz.x, y, xz.y, scale);
  }
  void main() {
    vec4 hp = pellet();
    if (hp.w <= 0.0) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
    vec3 p = (position * hp.w + hp.xyz) * uK;
    vN = normal; vW = p;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }`;
const HAIL_FRAG = /* glsl */ `
  uniform vec3 uLightDir, uLightCol, uSkyTop, uSkyHor; uniform float uKey, uFlash;
  varying vec3 vN, vW;
  void main() {
    vec3 N = normalize(vN), V = normalize(cameraPosition - vW), L = normalize(uLightDir);
    float dif = max(dot(N, L), 0.0);
    float spec = pow(max(dot(reflect(-L, N), V), 0.0), 40.0);
    vec3 amb = mix(uSkyHor, uSkyTop, N.y * 0.5 + 0.5) * 0.9 + 0.06;
    vec3 c = vec3(0.86, 0.9, 0.95) * (amb + uLightCol * min(uKey, 3.5) * 0.35 * dif) + uLightCol * spec * 0.6 + vec3(0.8, 0.86, 1.0) * uFlash;
    float rim = pow(1.0 - max(dot(N, V), 0.0), 2.0);
    gl_FragColor = vec4(c + rim * 0.12, 1.0);
  }`;

// ---------------------------------------------------------------- one slot: a column of falling weather
class Slot {
  constructor(i) {
    this.i = i;
    this.cloud = null; this.live = false; this.visible = false;
    this.x = 0; this.y = 6; this.z = 0; this.radius = 1;
    this.rate = 0; this.srcRate = 0; this.vx = 0; this.vz = 0; this.storm = 0;
    this.clock = 0; this.tStart = 0; this.tStop = Infinity;
    this.phase = Math.random() * WRAP; this.seed = (i * 0.618034) % 1;
    this.yBot = 0; this.y1 = 0; this.y2 = 0; this.vs = V_SNOW; this.vr = V_RAIN; this.tA = 0; this.tB = 0; this.total = 1;
    this.lo = 0; this.hi = 0; this.groundY = 0; this.snowTop = 0; this.snowGround = 0; this.snowVis = 1; this.arrival = 0;
    this.count = 0; this.fresh = true;
  }
  begin(c, src) {
    Object.assign(this, { cloud: c, live: true, visible: true, x: src.x, y: src.y, z: src.z, radius: src.radius, rate: src.rate * 0.5, srcRate: src.rate });
    this.vx = 0; this.vz = 0; this.clock = 0; this.tStart = 0; this.tStop = Infinity; this.count = 0; this.fresh = true;
  }
  feed(src, dt) {
    if (dt > 0) {
      const vx = (src.x - this.x) / dt, vz = (src.z - this.z) / dt, ok = Math.abs(vx) < 25 && Math.abs(vz) < 25;
      this.vx = ease(this.vx, ok ? vx : 0, 5, dt); this.vz = ease(this.vz, ok ? vz : 0, 5, dt);
    }
    Object.assign(this, { x: src.x, y: src.y, z: src.z, radius: src.radius, srcRate: src.rate, storm: src.storm });
  }
  stop() { if (this.live) { this.live = false; this.tStop = this.clock; this.srcRate = 0; } }
  update(dt, ctx) {
    this.clock += dt;
    if (this.live) this.rate = ease(this.rate, this.srcRate, 2.5, dt);
    else { this.vx = ease(this.vx, 0, 1.5, dt); this.vz = ease(this.vz, 0, 1.5, dt); }
    const top = this.y;
    // where the column ends: the lowest ground under the (wind-slanted) shower
    const vMean = V_RAIN + (V_SNOW * 2.5 - V_RAIN) * this.snowTop;
    const tFall = Math.max(0.2, (top - this.groundY) / vMean);
    const dr = DRIFT * (1 - Math.exp(-tFall / DRIFT));
    const cx = this.x + ctx.windV.x * dr * 0.6 - this.vx * Math.min(tFall, 1.2) * 0.5;
    const cz = this.z + ctx.windV.y * dr * 0.6 - this.vz * Math.min(tFall, 1.2) * 0.5;
    let g = ctx.floor(cx, cz);
    this.groundY = g;
    const reach = this.radius * 1.05 + Math.hypot(ctx.windV.x, ctx.windV.y) * dr * 0.5;
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + this.i;
      g = Math.min(g, ctx.floor(cx + Math.cos(a) * reach, cz + Math.sin(a) * reach), ctx.floor(this.x + Math.cos(a) * this.radius * 0.6, this.z + Math.sin(a) * this.radius * 0.6));
    }
    const bot = Math.max(ctx.bottom, Math.min(g - 0.3, top - 0.6));
    this.yBot = this.fresh ? bot : Math.min(bot, ease(this.yBot, bot, 1.5, dt));
    this.fresh = false;
    // the melting layer from the temperature: pure snow above y1, pure rain below y2
    const yAt = (temp) => ctx.lakeY + (ctx.seaT - temp) / LAPSE;
    this.y1 = Math.min(top, Math.max(this.yBot, yAt(-MELT)));
    this.y2 = Math.min(this.y1, Math.max(this.yBot, yAt(MELT)));
    this.snowVis = ss(0.6, 2.0, top - this.y2);
    this.vs = V_SLEET + (V_SNOW - V_SLEET) * this.snowVis;
    this.tA = (top - this.y1) / this.vs;
    const h = this.y1 - this.y2;
    this.tB = h > 1e-4 ? h * Math.log(this.vr / this.vs) / (this.vr - this.vs) : 0;
    this.total = Math.max(0.05, this.tA + this.tB + (this.y2 - this.yBot) / this.vr);
    if (dt > 0) this.phase = (this.phase + dt / this.total) % WRAP;
    const tempAt = (y) => ctx.seaT - LAPSE * (y - ctx.lakeY);
    this.snowTop = ss(MELT, -MELT, tempAt(top - 0.3)) * this.snowVis;
    this.snowGround = ss(MELT, -MELT, tempAt(this.groundY));
    this.lo = this.live ? 0 : this.clock - this.tStop;
    this.hi = Math.min(1e4, this.clock - this.tStart);
    const A = this.fallTime(Math.max(0, top - this.groundY));
    this.arrival = ss(A * 0.85, A * 1.05, this.hi) * (1 - ss(A * 0.9, A * 1.1, this.lo));
    if (!this.live && this.lo > this.total / 0.8 + 0.3) { this.visible = false; this.cloud = null; this.rate = 0; this.count = 0; }
  }
  fallDist(t) {
    const dA = this.y - this.y1, h = this.y1 - this.y2;
    if (t < this.tA) return this.vs * t;
    const s = t - this.tA;
    if (s < this.tB) { const k = (this.vr - this.vs) / Math.max(h, 1e-4); return dA + this.vs / k * (Math.exp(k * s) - 1); }
    return Math.min(1e4, dA + h + this.vr * (s - this.tB));
  }
  fallTime(d) {
    const dA = this.y - this.y1, h = this.y1 - this.y2;
    if (d < dA) return d / this.vs;
    const s = d - dA;
    if (s < h) { const k = (this.vr - this.vs) / Math.max(h, 1e-4); return this.tA + Math.log(1 + k * s / this.vs) / k; }
    return this.tA + this.tB + (s - h) / this.vr;
  }
  col(v) { return v.set(this.y, this.y1, this.y2, this.yBot); }
  prof(v) { return v.set(this.vs, this.vr, this.tA, this.tB); }
}

// ---------------------------------------------------------------- the whole system
export function createPrecip(scene, shared, climate) {
  const U = shared.uniforms;
  const group = new THREE.Group();
  scene.add(group);
  const base = {
    uTime: U.time, uK: { value: K }, uSeaT: { value: 15 }, uLakeY: { value: LAKE.y / K }, uNight: U.night, uKey: U.keyI, uFlash: U.flash,
    uHeight: { value: shared.heightTex }, uField: U.field, uMapBox: { value: new THREE.Vector4(MAP.X0 / K, MAP.Z0 / K, MAP.W / K, MAP.D / K) },
    uCaseXZ: { value: new THREE.Vector2((CASE.X - 0.4) / K, (CASE.Z - 0.4) / K) }, uWindV: { value: new THREE.Vector2() },
    uLightDir: U.sunDir, uLightCol: U.sunCol, uSkyTop: U.skyTop, uSkyHor: U.skyHorizon, uPixel: { value: 0.001 },
    uAir: U.air, uAirBox: U.airBox,
  };
  const slots = Array.from({ length: SLOTS }, (_, i) => new Slot(i));
  const quad = (g) => { g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };

  // falls: one instanced quad mesh per slot, sharing the seeds
  const BUDGET = 6000, PER_SLOT = 2600, DENSITY = 260;
  const seeds = new Float32Array(PER_SLOT * 4), ranks = new Float32Array(PER_SLOT);
  for (let i = 0; i < PER_SLOT; i++) { for (let k = 0; k < 4; k++) seeds[i * 4 + k] = Math.random(); ranks[i] = (i + 0.5) / PER_SLOT; }
  const seedAttr = new THREE.InstancedBufferAttribute(seeds, 4), rankAttr = new THREE.InstancedBufferAttribute(ranks, 1);
  const falls = slots.map((s) => {
    const g = quad(new THREE.InstancedBufferGeometry());
    g.setAttribute('aSeed', seedAttr); g.setAttribute('aRank', rankAttr);
    g.instanceCount = 0;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      vertexShader: FALL_VERT, fragmentShader: FALL_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { ...base, uSrc: { value: new THREE.Vector4() }, uCol: { value: new THREE.Vector4() }, uProf: { value: new THREE.Vector4() }, uRun: { value: new THREE.Vector4() }, uMisc: { value: new THREE.Vector4() } },
    }));
    m.frustumCulled = false; m.renderOrder = 8; m.visible = false;
    group.add(m);
    return m;
  });
  const targets = new Float32Array(SLOTS);

  let sheets, splashes, hail;
  // sheets: a few camera-facing veils per slot, all in one mesh
  const vec4s = () => Array.from({ length: SLOTS }, () => new THREE.Vector4());
  const sheetU = { ...base, uCuSrc: { value: vec4s() }, uCuCol: { value: vec4s() }, uCuProf: { value: vec4s() }, uCuRun: { value: vec4s() } };
  {
    const P = [], A = [], I = [];
    let at = 0;
    for (let s = 0; s < SLOTS; s++) for (let k = 0; k < 3; k++) {
      const lat = (k + 0.5) / 3 * 0.8 + 0.1 + (Math.random() - 0.5) * 0.15, dep = Math.random(), wid = Math.random();
      for (let j = 0; j <= SHEET_SEGS; j++) {
        const y = j / SHEET_SEGS;
        P.push(-1, y, 0, 1, y, 0); A.push(s, lat, dep, wid, s, lat, dep, wid);
        if (j < SHEET_SEGS) { const m = at + j * 2; I.push(m, m + 1, m + 2, m + 1, m + 3, m + 2); }
      }
      at += (SHEET_SEGS + 1) * 2;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('aSheet', new THREE.Float32BufferAttribute(A, 4));
    g.setIndex(I);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: SHEET_VERT, fragmentShader: SHEET_FRAG, uniforms: sheetU, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    m.frustumCulled = false; m.renderOrder = 7;
    group.add(m);
    sheets = m;
  }

  // splashes
  const SPL = 60;
  const splashU = { ...base, uSpSrc: { value: vec4s() }, uSpCol: { value: vec4s() }, uIce: { value: 0 } };
  {
    const n = SPL * SLOTS, sd = new Float32Array(n * 4), sl = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { for (let k = 0; k < 4; k++) sd[i * 4 + k] = Math.random(); sl[i * 2] = i % SLOTS; sl[i * 2 + 1] = (Math.floor(i / SLOTS) + 0.5) / SPL; }
    const g = quad(new THREE.InstancedBufferGeometry());
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(sd, 4)); g.setAttribute('aSlot', new THREE.InstancedBufferAttribute(sl, 2));
    g.instanceCount = n;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: SPLASH_VERT, fragmentShader: SPLASH_FRAG, uniforms: splashU, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    m.frustumCulled = false; m.renderOrder = 8;
    group.add(m);
    splashes = m;
  }

  // hail
  const HAIL = 120;
  const hailU = { ...base, uHaSrc: { value: vec4s() }, uHaCol: { value: vec4s() } };
  {
    const n = HAIL * SLOTS, ico = new THREE.IcosahedronGeometry(1, 1);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', ico.getAttribute('position')); g.setAttribute('normal', ico.getAttribute('normal'));
    if (ico.index) g.setIndex(ico.index);
    const sd = new Float32Array(n * 4), sl = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { for (let k = 0; k < 4; k++) sd[i * 4 + k] = Math.random(); sl[i * 2] = i % SLOTS; sl[i * 2 + 1] = (Math.floor(i / SLOTS) + 0.5) / HAIL; }
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(sd, 4)); g.setAttribute('aSlot', new THREE.InstancedBufferAttribute(sl, 2));
    g.instanceCount = n;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: HAIL_VERT, fragmentShader: HAIL_FRAG, uniforms: hailU }));
    m.frustumCulled = false; m.visible = false; m.castShadow = false;
    group.add(m);
    hail = m;
  }

  const ctx = {
    windV: new THREE.Vector2(), seaT: 15, lakeY: LAKE.y / K, bottom: MAP.BOTTOM / K,
    floor: (x, z) => {
      const wx = Math.min(MAP.X1 - 0.1, Math.max(MAP.X0 + 0.1, x * K)), wz = Math.min(MAP.Z1 - 0.1, Math.max(MAP.Z0 + 0.1, z * K));
      const w = waterAt(wx, wz);
      return Math.max(heightAt(wx, wz), w ?? -99) / K;
    },
  };
  let hailAmount = 0;

  return {
    group, slots,
    get hail() { return hailAmount; },
    /**
     * sources: [{ cloud, x, y, z, radius, rate, storm }] in world units (y = the cloud's base).
     */
    update(dt, sources, camera, renderHeight) {
      const st = climate.state;
      ctx.seaT = st.seaTemp;
      ctx.windV.set(st.wind.x, st.wind.y).multiplyScalar(st.windStr * 1.3);
      base.uSeaT.value = st.seaTemp;
      base.uWindV.value.copy(ctx.windV);
      base.uPixel.value = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / Math.max(1, renderHeight);
      splashU.uIce.value = st.lakeIce > 0.5 ? 1 : 0;

      // match sources to slots: keep the slot a cloud already has, start new ones in free slots
      const src = sources.map((s) => ({ ...s, x: s.x / K, y: Math.min(s.y, CASE.TOP - 1) / K, z: s.z / K, radius: s.radius / K }));
      for (const s of slots) {
        const m = s.cloud && src.find((q) => q.cloud === s.cloud);
        if (m) { s.feed(m, dt); m.taken = true; } else s.stop();
      }
      for (const q of src) {
        if (q.taken) continue;
        const free = slots.find((s) => !s.visible) || slots.filter((s) => !s.live).sort((a, b) => b.lo - a.lo)[0];
        if (free) free.begin(q.cloud, q);
      }
      for (const s of slots) if (s.visible) s.update(dt, ctx);

      // drop counts by rate and area, within one budget
      let want = 0;
      slots.forEach((s, i) => {
        let n = 0;
        if (s.visible) { const r = Math.max(0.3, s.radius); n = Math.min(PER_SLOT, DENSITY * Math.pow(Math.max(0, s.rate), 0.8) * Math.PI * r * r) * (1 + 0.5 * s.snowTop); }
        targets[i] = n; want += n;
      });
      const scale = want > BUDGET ? BUDGET / want : 1;
      slots.forEach((s, i) => {
        const m = falls[i];
        if (!s.visible) { m.visible = false; return; }
        const goal = targets[i] * scale;
        if (s.live || goal > s.count) s.count += (goal - s.count) * (1 - Math.exp(-dt * 3));
        if (s.count < 1) { m.visible = false; return; }
        m.visible = true;
        m.geometry.instanceCount = Math.min(PER_SLOT, Math.ceil(s.count * 1.06) + 1);
        const u = m.material.uniforms;
        u.uSrc.value.set(s.x, s.z, s.radius, s.seed);
        s.col(u.uCol.value); s.prof(u.uProf.value);
        u.uRun.value.set(s.phase, s.total, s.lo, s.hi);
        u.uMisc.value.set(s.count / PER_SLOT, 0.72 + 0.28 * Math.min(1, s.rate), s.vx, s.vz);
      });

      // sheets, splashes, hail
      hailAmount = 0;
      slots.forEach((s, i) => {
        const on = s.visible;
        const amt = on ? Math.min(1, s.rate * 0.85) * (0.6 + 0.4 * s.storm) : 0;
        sheetU.uCuSrc.value[i].set(s.x, s.z, s.radius, amt);
        s.col(sheetU.uCuCol.value[i]); s.prof(sheetU.uCuProf.value[i]);
        sheetU.uCuRun.value[i].set(s.vx, s.vz, s.live ? -1 : s.fallDist(s.lo), s.fallDist(s.hi));
        const frac = on ? Math.min(1, 0.25 + s.rate * 0.6) * s.arrival * (1 - s.snowGround) : 0;
        splashU.uSpSrc.value[i].set(s.x, s.z, s.radius, frac);
        splashU.uSpCol.value[i].set(s.y, Math.min(1, s.rate), s.vx, s.vz);
        let h = 0;
        if (on && s.arrival > 0.01 && s.snowGround < 0.1) h = ss(0.6, 0.95, s.storm) * ss(1.05, 1.6, s.rate) * ss(12, 18, ctx.seaT - LAPSE * (s.groundY - ctx.lakeY)) * s.arrival;
        hailU.uHaSrc.value[i].set(s.x, s.z, s.radius, h);
        hailU.uHaCol.value[i].set(s.y, s.vx, s.vz, splashU.uIce.value);
        hailAmount = Math.max(hailAmount, h);
      });
      hail.visible = hailAmount > 0.001;
      sheets.visible = slots.some((s) => s.visible);
      splashes.visible = sheets.visible;
    },
  };
}
