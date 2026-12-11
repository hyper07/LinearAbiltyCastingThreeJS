// The sky in the case, driven by the clock: a sun with a limb-darkened disc,
// corona and glare, and a moon with maria, craters and its phase, both riding
// one arc across the case (drag either to turn the time); stars that come out
// and twinkle at night; an aurora on clear frozen nights; a rainbow when the
// sun is low behind a shower. It also sets the light of the whole scene —
// colour and strength of the key light, the sky fill, the baked sky
// reflection and the exposure — from golden hour to blue moonlight.

import * as THREE from 'three';
import { NOISE_GLSL, rng } from './noise.js';
import { CASE } from './case.js';

const ARC = { cx: 0, cy: 10, cz: -20, r: 62, tilt: 0.42 };

/** Where the sun (or, with +0.5 day, the moon) sits for a time of day 0..1. */
export function bodyAt(t, out = new THREE.Vector3()) {
  const a = (t - 0.25) * Math.PI * 2; // 0 at sunrise, π/2 at noon
  return out.set(ARC.cx - Math.cos(a) * ARC.r * 1.05, ARC.cy + Math.sin(a) * ARC.r * 0.95, ARC.cz + Math.sin(a) * ARC.r * ARC.tilt * 0.5);
}
/** The inverse: time of day for a point dragged near the arc. */
export function timeFromPoint(x, y, night) {
  const a = Math.atan2((y - ARC.cy) / 0.95, -(x - ARC.cx) / 1.05);
  let t = a / (Math.PI * 2) + 0.25 + (night ? 0.5 : 0);
  return ((t % 1) + 1) % 1;
}

const smooth = THREE.MathUtils.smoothstep;
const lerpC = (a, b, t) => a.clone().lerp(b, t);

export function createSky(scene, R, shared) {
  const U = shared.uniforms;
  const group = new THREE.Group();
  scene.add(group);

  // ---- sun: a disc that faces the camera, plus glow ----
  const sunMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: U.time, uCol: { value: new THREE.Color(1, 0.92, 0.75) }, uVis: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv * 2.0 - 1.0; vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); mv.xy += position.xy; gl_Position = projectionMatrix * mv; }',
    fragmentShader: /* glsl */ `uniform float uTime, uVis; uniform vec3 uCol; varying vec2 vUv; ${NOISE_GLSL}
      void main() {
        float r = length(vUv);
        float disc = smoothstep(0.205, 0.195, r);
        float limb = sqrt(max(0.0, 1.0 - (r / 0.2) * (r / 0.2)));
        float gran = 0.92 + wgNoise(vec3(vUv * 60.0, uTime * 0.3)) * 0.1;
        vec3 c = uCol * disc * (0.55 + 0.45 * limb) * gran * 9.0;
        float ang = atan(vUv.y, vUv.x);
        float rays = pow(abs(cos(ang * 6.0 + uTime * 0.05)), 40.0) * 0.6 + pow(abs(cos(ang * 4.0 - 0.4)), 60.0) * 0.4;
        c += uCol * (exp(-r * 7.0) * 1.6 + exp(-r * 2.6) * 0.35 + rays * exp(-r * 4.5) * 0.9);
        gl_FragColor = vec4(c * uVis * smoothstep(1.0, 0.7, r), 1.0);
      }`,
  });
  const sun = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), sunMat);
  sun.renderOrder = 1;
  sun.frustumCulled = false;
  group.add(sun);
  // an invisible ball to grab it by
  const sunGrab = new THREE.Mesh(new THREE.SphereGeometry(2.4, 12, 8), new THREE.MeshBasicMaterial({ visible: false }));
  sun.add(sunGrab);

  // ---- moon: lit by the sun's direction for its phase ----
  const moonMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uPhase: { value: 0.35 }, uVis: { value: 0 }, uHumid: U.humidity },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv * 2.0 - 1.0; vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); mv.xy += position.xy; gl_Position = projectionMatrix * mv; }',
    fragmentShader: /* glsl */ `uniform float uPhase, uVis, uHumid; varying vec2 vUv; ${NOISE_GLSL}
      ${'' /* voronoi craters */}
      float crater(vec2 p) {
        vec2 n = floor(p), f = fract(p); float best = 0.0;
        for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
          vec2 g = vec2(float(i), float(j));
          vec2 o = vec2(wgHash2(n + g), wgHash2(n + g + 5.1));
          float r = 0.15 + wgHash2(n + g + 9.3) * 0.25;
          float d = length(g + o - f);
          best += smoothstep(r, r * 0.7, d) * 0.5 - smoothstep(r * 1.15, r, d) * smoothstep(r * 0.9, r * 1.1, d) * 0.4;
        }
        return best;
      }
      void main() {
        float r = length(vUv) / 0.42;
        vec3 halo = vec3(0.75, 0.82, 1.0) * (exp(-max(0.0, r - 1.0) * 3.0) * 0.28 + exp(-max(0.0, r - 1.0) * 0.9) * 0.12 * (0.5 + uHumid));
        if (r > 1.0) { gl_FragColor = vec4(halo * uVis, (halo.b) * uVis); return; }
        vec3 n = vec3(vUv / 0.42, sqrt(max(0.0, 1.0 - r * r)));
        vec2 sp = n.xy * 3.0;
        float maria = smoothstep(0.45, 0.6, wgFbm2(sp * 0.9 + 3.0));
        float cr = crater(sp * 2.6) + crater(sp * 6.0 + 2.0) * 0.5;
        vec3 alb = mix(vec3(0.82, 0.8, 0.76), vec3(0.5, 0.5, 0.52), maria * 0.7) * (0.9 + cr * 0.25);
        // phase: the sun's light comes in from the side
        float ph = uPhase * 6.2831853;
        vec3 L = normalize(vec3(sin(ph), 0.0, -cos(ph)));
        float lit = smoothstep(-0.05, 0.12, dot(n, L));
        vec3 c = alb * (lit * 1.6 + 0.045);   // a whisper of earthshine on the dark side
        gl_FragColor = vec4((c + halo * 0.4) * uVis, uVis);
      }`,
  });
  const moon = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), moonMat);
  moon.renderOrder = 1;
  moon.frustumCulled = false;
  group.add(moon);
  const moonGrab = new THREE.Mesh(new THREE.SphereGeometry(2.2, 12, 8), new THREE.MeshBasicMaterial({ visible: false }));
  moon.add(moonGrab);

  // ---- stars: a dense field on the back and side walls of the case and in the
  // air above the land. Each star has a magnitude — most are faint pin-pricks,
  // a few are bright with a soft halo and a four-point glint — a colour from
  // blue-white to warm, and scintillates (two beating sines; faint stars more).
  const SR = rng(31);
  const N = 3400;
  const sp = new Float32Array(N * 3), ss = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const r = SR();
    let x, y, z;
    if (r < 0.55) {            // the back wall
      x = (SR() * 2 - 1) * (CASE.X - 0.6); y = 7 + Math.pow(SR(), 0.8) * (CASE.TOP - 8); z = -CASE.Z + 0.5;
    } else if (r < 0.8) {      // the side walls
      const side = SR() < 0.5 ? -1 : 1;
      x = side * (CASE.X - 0.5); y = 9 + SR() * (CASE.TOP - 10); z = (SR() * 2 - 1) * (CASE.Z - 0.6);
    } else {                   // the air high in the case
      x = (SR() * 2 - 1) * (CASE.X - 1); y = 24 + SR() * (CASE.TOP - 25); z = (SR() * 2 - 1) * (CASE.Z - 1);
    }
    sp.set([x, y, z], i * 3);
    const mag = Math.pow(SR(), 8.0);              // 0 faint … 1 bright, mostly faint
    ss.set([SR(), mag, SR()], i * 3);             // seed, magnitude, colour
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  starGeo.setAttribute('aStar', new THREE.BufferAttribute(ss, 3));
  const starMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: U.time, uNight: U.night, uCloud: U.cloudCover, uPR: { value: R.renderer.getPixelRatio() } },
    vertexShader: `attribute vec3 aStar; uniform float uTime, uPR; varying float vB, vMag, vPx; varying vec3 vCol;
      void main() {
        float seed = aStar.x, mag = aStar.y;
        vec3 p = position;
        p.x += sin(uTime * 0.05 + seed * 29.0) * 0.06; p.y += sin(uTime * 0.07 + seed * 17.0) * 0.04;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float tw = sin(uTime * (1.6 + seed * 4.1) + seed * 61.0) * sin(uTime * (0.85 + seed * 2.3) + seed * 13.0);
        tw = 1.0 + tw * mix(0.6, 0.22, mag);
        // a size that holds on screen whatever the zoom, bigger for bright stars
        float px = mix(1.5, 8.0, mag * mag) * uPR * clamp(150.0 / -mv.z, 0.75, 1.4);
        gl_PointSize = px;
        vPx = px;
        vMag = mag;
        vB = mix(0.2, 1.25, sqrt(mag)) * tw;
        vCol = mix(vec3(0.74, 0.83, 1.0), vec3(1.0, 0.86, 0.68), smoothstep(0.55, 1.0, aStar.z)) ;
        vCol = mix(vCol, vec3(1.0), 0.45);
      }`,
    fragmentShader: `uniform float uNight, uCloud; varying float vB, vMag, vPx; varying vec3 vCol;
      void main() {
        vec2 q = (gl_PointCoord - 0.5) * vPx;           // pixels from the centre
        float r = length(q);
        float core = exp(-r * r / 0.8);
        float halo = exp(-r / max(1.0, vPx * 0.12)) * 0.22 * vMag;
        float spikes = (exp(-abs(q.x) * 1.6) * exp(-abs(q.y) / (vPx * 0.22)) + exp(-abs(q.y) * 1.6) * exp(-abs(q.x) / (vPx * 0.22))) * smoothstep(0.35, 0.9, vMag) * 0.55;
        float a = (core + halo + spikes) * smoothstep(0.5 * vPx, 0.3 * vPx, r);
        float vis = smoothstep(0.35, 0.85, uNight) * (1.0 - uCloud * 0.75);
        gl_FragColor = vec4(vCol * vB * a * vis, 1.0);
      }`,
  });
  const stars = new THREE.Points(starGeo, starMat);
  stars.frustumCulled = false;
  group.add(stars);

  // ---- aurora: folded curtains of light in the island's own sky, under the case top ----
  // Each curtain is a tall ribbon whose path folds slowly in depth. Light is
  // emitted along vertical field-line rays: a sharp green lower edge where the
  // particles stop (with a pink fringe when it is active), fading upward into a
  // dim red-violet top. Where a fold is seen edge-on the line of sight crosses
  // more of the sheet, so it glows brighter; brightness waves and the rays
  // themselves drift along the curtain.
  const AUR_VS = /* glsl */ `uniform float uTime, uSeed, uWidth, uHeight, uBase, uZ, uAmp;
    varying vec3 vW; varying float vU, vV, vFold, vEnd;
    float fold(float x, float t) {
      return sin(x * 0.075 + uSeed + t * 0.045) * uAmp
           + sin(x * 0.2 + uSeed * 2.1 - t * 0.08) * uAmp * 0.45
           + sin(x * 0.45 + uSeed * 3.7 + t * 0.12) * uAmp * 0.16;
    }
    float dfold(float x, float t) {
      return cos(x * 0.075 + uSeed + t * 0.045) * uAmp * 0.075
           + cos(x * 0.2 + uSeed * 2.1 - t * 0.08) * uAmp * 0.45 * 0.2
           + cos(x * 0.45 + uSeed * 3.7 + t * 0.12) * uAmp * 0.16 * 0.45;
    }
    void main() {
      float x = position.x * uWidth, v = position.y + 0.5;
      float t = uTime;
      // the lower edge sways up and down along the curtain and the height varies,
      // so it reads as a hanging ribbon, not a strip
      float sway = sin(x * 0.06 + uSeed * 1.3 + t * 0.03) * 2.2 + sin(x * 0.17 - uSeed + t * 0.05) * 0.8;
      float tall = uHeight * (0.8 + 0.25 * sin(x * 0.04 + uSeed * 0.7 - t * 0.02));
      vec3 p = vec3(x, uBase + sway + v * tall, uZ + fold(x, t) - v * tall * 0.18);
      vec4 w = modelMatrix * vec4(p, 1.0);
      vec3 n = normalize((modelMatrix * vec4(-dfold(x, t), 0.0, 1.0, 0.0)).xyz);
      float ndv = abs(dot(n, normalize(cameraPosition - w.xyz)));
      vFold = mix(0.55, 2.3, pow(clamp(1.0 - ndv, 0.0, 1.0), 3.0));   // ndv can round past 1: pow of a negative is NaN
      vU = x; vV = v; vW = w.xyz;
      vEnd = smoothstep(0.0, 0.14, 0.5 - abs(position.x));
      gl_Position = projectionMatrix * viewMatrix * w;
    }`;
  const AUR_FS = /* glsl */ `uniform float uTime, uAmt, uSeed, uBright; varying vec3 vW; varying float vU, vV, vFold, vEnd; ${NOISE_GLSL}
    void main() {
      float t = uTime, u = vU, h = vV;
      // the lower edge wanders a little along the curtain
      float edge = 0.03 + 0.05 * wgNoise2(vec2(u * 0.06 + uSeed, t * 0.025));
      float above = h - edge;
      // activity: bright patches and dark gaps that travel along the curtain, breathing
      float a1 = wgNoise2(vec2(u * 0.022 - t * 0.04, uSeed * 1.7));
      float a2 = wgNoise2(vec2(u * 0.07 + t * 0.09, uSeed * 2.9));
      float act = smoothstep(0.3, 0.85, a1 * 0.7 + a2 * 0.3);
      act *= 0.8 + 0.2 * sin(t * 0.4 + u * 0.02 + uSeed * 4.0);
      // rays: irregular vertical striations, sharper where it is active, sliding along
      float r1 = wgNoise2(vec2(u * 0.9 + t * 0.25, h * 0.35 + uSeed));
      float r2 = wgNoise2(vec2(u * 3.1 - t * 0.55, h * 0.8 + uSeed * 3.1));
      float rr = clamp(r1 * 0.65 + r2 * 0.35, 0.0, 1.0);
      float rays = mix(0.55, pow(rr, 3.0) * 3.2 + 0.08, 0.35 + 0.65 * act);
      // vertical profile: a sharp bright lower edge, decaying upward; rays stretch further when active
      float body = smoothstep(0.0, 0.018, above) * exp(-max(above, 0.0) * mix(3.6, 1.9, act * rr));
      float core = smoothstep(0.0, 0.012, above) * exp(-max(above, 0.0) * 14.0);
      float top = smoothstep(0.35, 0.7, h) * smoothstep(1.0, 0.75, h);
      float fringe = smoothstep(-0.006, 0.004, above) * smoothstep(0.022, 0.0, above) * smoothstep(0.55, 0.95, act);
      vec3 col = vec3(0.1, 1.0, 0.36) * body * rays
               + vec3(0.55, 1.0, 0.7) * core * act * 1.4                  // the hot lower edge
               + vec3(0.05, 0.45, 0.22) * body * 0.25                     // diffuse glow between the rays
               + vec3(0.6, 0.06, 0.32) * top * (0.2 + 0.6 * rr) * 0.45   // faint high red
               + vec3(1.0, 0.25, 0.6) * fringe * 1.2;                     // pink lower fringe
      col *= act * vFold * vEnd * smoothstep(0.0, 0.02, h);
      gl_FragColor = vec4(col * uAmt * uBright, 1.0);
    }`;
  const aurora = new THREE.Group();
  // they stay inside the island's footprint (|x| < CASE.X, |z| < CASE.Z) and under CASE.TOP
  const CURTAINS = [
    // seed, width, height, base y, z, fold amplitude, brightness
    [0.3, 110, 12, 29, -24, 6, 1.1],
    [2.7, 96, 10, 31, -33, 5, 0.75],
    [8.4, 116, 13, 27, -13, 5, 0.5],
  ];
  for (const [seed, w, h, base, z, amp, bright] of CURTAINS) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 360, 24), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uTime: U.time, uAmt: U.aurora, uSeed: { value: seed }, uWidth: { value: w }, uHeight: { value: h },
        uBase: { value: base }, uZ: { value: z }, uAmp: { value: amp }, uBright: { value: bright } },
      vertexShader: AUR_VS, fragmentShader: AUR_FS,
    }));
    m.frustumCulled = false; m.renderOrder = -1;
    aurora.add(m);
  }
  group.add(aurora);

  // ---- rainbow: an arc that faces the camera, opposite the sun ----
  const bowMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uAmt: U.rainbow },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv * 2.0 - vec2(1.0, 0.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uAmt; varying vec2 vUv;
      vec3 spectrum(float t) { return clamp(vec3(abs(t * 6.0 - 3.0) - 1.0, 2.0 - abs(t * 6.0 - 2.0), 2.0 - abs(t * 6.0 - 4.0)), 0.0, 1.0); }
      void main() {
        float r = length(vUv);
        float p = (r - 0.78) / 0.08;           // primary bow, red outside
        float s = (r - 0.97) / 0.06;           // secondary bow, reversed and fainter
        vec3 c = vec3(0.0);
        if (p > 0.0 && p < 1.0) c += spectrum(1.0 - p) * sin(p * 3.14159) * 0.9;
        if (s > 0.0 && s < 1.0) c += spectrum(s) * sin(s * 3.14159) * 0.35;
        c += vec3(0.08) * smoothstep(0.78, 0.6, r) * step(0.0, vUv.y); // brighter inside the bow
        c *= smoothstep(0.0, 0.25, vUv.y);
        gl_FragColor = vec4(c * uAmt * 0.55, 1.0);
      }`,
  });
  const rainbow = new THREE.Mesh(new THREE.PlaneGeometry(56, 28), bowMat);
  rainbow.position.set(0, 2, -6);
  rainbow.frustumCulled = false;
  group.add(rainbow);

  // ---- the light rig, per time of day ----
  const C = {
    noonSun: new THREE.Color(1.0, 0.96, 0.88), goldSun: new THREE.Color(1.0, 0.62, 0.32), moon: new THREE.Color(0.62, 0.78, 1.0),
    dayTop: new THREE.Color(0.36, 0.56, 0.8), dayHor: new THREE.Color(0.78, 0.84, 0.86),
    goldTop: new THREE.Color(0.42, 0.42, 0.6), goldHor: new THREE.Color(1.0, 0.66, 0.42),
    nightTop: new THREE.Color(0.05, 0.07, 0.13), nightHor: new THREE.Color(0.1, 0.13, 0.2),
    stormTop: new THREE.Color(0.22, 0.24, 0.27), stormHor: new THREE.Color(0.38, 0.4, 0.42),
  };
  const AURORA_LIGHT = new THREE.Color(0.25, 0.85, 0.5);
  const tmp = new THREE.Vector3(), sunPos = new THREE.Vector3(), moonPos = new THREE.Vector3();
  let bakeTimer = 0, lastBake = -1;

  return {
    group, sun, moon, sunGrab, moonGrab, stars, aurora, rainbow,
    sunPos, moonPos,
    update(dt, state, camera) {
      const t = state.time;
      bodyAt(t, sunPos);
      bodyAt((t + 0.5) % 1, moonPos);
      sun.position.copy(sunPos);
      moon.position.copy(moonPos);
      const elev = Math.sin((t - 0.25) * Math.PI * 2);          // -1..1
      const day = smooth(elev, -0.08, 0.25);
      const gold = smooth(elev, -0.05, 0.08) * (1 - smooth(elev, 0.12, 0.42));
      const moonUp = smooth(-elev, -0.05, 0.2);
      const storm = state.storm, cover = state.cloudCover;
      sunMat.uniforms.uVis.value = smooth(elev, -0.12, 0.02);
      moonMat.uniforms.uVis.value = smooth(-elev, -0.12, 0.05);
      moonMat.uniforms.uPhase.value = state.moonPhase;
      U.night.value = 1 - smooth(elev, -0.25, 0.02);
      U.sunAmount.value = THREE.MathUtils.clamp(day * (1 - cover * 0.45 - storm * 0.35) + moonUp * 0.12, 0.05, 1);

      // key light: the sun by day, the moon by night
      const L = R.sun;
      if (elev > -0.04) {
        L.position.copy(sunPos).sub(tmp.set(0, 0, 0)).normalize().multiplyScalar(170);
        L.color.copy(lerpC(C.noonSun, C.goldSun, gold));
        L.intensity = (0.4 + 3.4 * Math.sqrt(Math.max(0, elev + 0.04))) * (1 - cover * 0.55) * (1 - storm * 0.5);
      } else {
        L.position.copy(moonPos).normalize().multiplyScalar(170);
        L.color.copy(C.moon);
        L.intensity = 1.9 * moonUp * (1 - cover * 0.6) * (0.6 + 0.4 * Math.abs(Math.cos(state.moonPhase * Math.PI * 2)));
      }
      L.intensity += state.flash * 2.5;
      shared.uniforms.sunDir.value.copy(L.position).normalize();
      shared.uniforms.sunCol.value.copy(L.color);
      shared.uniforms.keyI.value = L.intensity;
      shared.uniforms.gold.value = gold;

      // sky colours: reflection in water, fill light, the baked sky light
      const top = lerpC(C.nightTop, lerpC(C.dayTop, C.goldTop, gold), day).lerp(C.stormTop, storm * 0.7 * day);
      const hor = lerpC(C.nightHor, lerpC(C.dayHor, C.goldHor, gold), day).lerp(C.stormHor, storm * 0.7 * day);
      U.skyTop.value.copy(top); U.skyHorizon.value.copy(hor);
      R.hemi.color.copy(top).lerp(hor, 0.4);
      R.hemi.groundColor.setRGB(0.25, 0.2, 0.15).multiplyScalar(0.3 + day * 0.7);
      R.hemi.intensity = 0.12 + day * 0.14 + U.night.value * 0.4;
      R.envMat.uniforms.uTop.value.copy(top);
      R.envMat.uniforms.uHorizon.value.copy(hor);
      R.envMat.uniforms.uSunDir.value.copy(shared.uniforms.sunDir.value);
      R.envMat.uniforms.uSunCol.value.copy(L.color).multiplyScalar(elev > 0 ? 1 : 0.2);
      bakeTimer += dt;
      const key = Math.round(t * 200) + Math.round(storm * 10) * 1000;
      if (bakeTimer > 0.4 && key !== lastBake) { R.bakeSky(); bakeTimer = 0; lastBake = key; }
      R.scene.environmentIntensity = 0.12 + day * 0.28 + U.night.value * 0.25;
      // exposure opens up at night and at golden hour, like the eye does
      R.renderer.toneMappingExposure = 0.95 + U.night.value * 0.55 + gold * 0.15;
      R.bloom.strength = 0.3 + U.night.value * 0.25 + state.flash * 0.3;
      R.finish.uniforms.uNight.value = U.night.value;

      // the aurora and the rainbow
      U.aurora.value += ((state.auroraOn ? 1 : 0) - U.aurora.value) * Math.min(1, dt * 0.4);
      aurora.visible = U.aurora.value > 0.01;
      // its green light falls faintly on the snow
      if (aurora.visible) R.hemi.color.lerp(AURORA_LIGHT, Math.min(0.5, U.aurora.value * U.night.value * 0.35));
      U.rainbow.value += ((state.rainbowOn ? 1 : 0) - U.rainbow.value) * Math.min(1, dt * 0.5);
      rainbow.visible = U.rainbow.value > 0.01;
      if (rainbow.visible) {
        // stand opposite the sun, facing the camera
        rainbow.position.set(-sunPos.x * 0.35, 1.5, -CASE.Z * 0.4);
        rainbow.quaternion.copy(camera.quaternion);
      }
      return { elev, day, gold, moonUp };
    },
  };
}
