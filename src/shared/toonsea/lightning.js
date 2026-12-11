/**
 * createLightning — forked bolts over the sea: a stepped leader that races
 * down, three return strokes, a violet afterglow; it reports a flash level the
 * sky, clouds and sea can add, and stamps a foam ring where it hits.
 *
 * After the lightnings of Robin Payot's Three.js ocean (MIT), which animate a
 * flash shape's alpha over time; ours builds each bolt as a jagged
 * camera-facing ribbon with branches, all procedural.
 */
import * as THREE from 'three';
import { ribbonGeometry, RIBBON_VERT } from './ribbon.js';

const BOLT_FRAG = /* glsl */ `
uniform vec3 uCore, uGlow;
uniform float uI, uReveal;
varying float vU;
varying float vV;
void main() {
  if (vU > uReveal) discard;
  float a = abs(vV);
  float core = 1.0 - smoothstep(0.12, 0.32, a);
  float glow = (1.0 - a) * 0.75;
  vec3 col = uGlow * glow + uCore * core;
  float alpha = clamp((core + glow * 0.6) * uI, 0.0, 1.0);
  gl_FragColor = vec4(col * uI, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/** A jagged path from a to b (pure maths on plain objects). */
export function boltPath(a, b, { steps = 26, jag = 0.16, rand = Math.random } = {}) {
  const pts = [];
  const L = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
  let ox = 0;
  let oz = 0;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const taper = Math.sin(Math.PI * t) * 0.8 + 0.2;
    if (i > 0 && i < steps) {
      ox += (rand() - 0.5) * L * jag * 0.35;
      oz += (rand() - 0.5) * L * jag * 0.35;
      ox *= 0.86;
      oz *= 0.86;
    }
    const k = i === steps ? 0 : taper;
    pts.push({ x: a.x + (b.x - a.x) * t + ox * k, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t + oz * k });
  }
  return pts;
}

/**
 * @param {object} [o]
 * @param {THREE.ColorRepresentation} [o.core='#ffffff']
 * @param {THREE.ColorRepresentation} [o.glow='#b49cff']
 * @param {object} [o.ocean]  a createToonOcean result: strikes leave a foam ring
 */
export function createLightning({ core = '#ffffff', glow = '#b49cff', ocean = null } = {}) {
  const group = new THREE.Group();
  group.name = 'lightning';
  const bolts = [];
  let flash = 0;

  /** Strike at (x, z) from a cloud base `top` metres up. Returns the bolt. */
  function strike(x, z, { top = 230, spread = 50, width = 2.4, onHit } = {}) {
    const a = { x: x + (Math.random() - 0.5) * spread, y: top, z: z + (Math.random() - 0.5) * spread };
    const main = boltPath(a, { x, y: 0, z }, { steps: 30 });
    const mat = new THREE.ShaderMaterial({
      vertexShader: RIBBON_VERT, fragmentShader: BOLT_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uCore: { value: new THREE.Color(core) }, uGlow: { value: new THREE.Color(glow) }, uI: { value: 0 }, uReveal: { value: 0 }, uWidthScale: { value: 1 } }
    });
    const parts = new THREE.Group();
    parts.add(new THREE.Mesh(ribbonGeometry(main, (u) => width * (0.6 + 0.4 * (1 - u))), mat));
    const branches = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < branches; i++) {
      const from = main[4 + Math.floor(Math.random() * 14)];
      const len = top * (0.15 + Math.random() * 0.25);
      const ang = Math.random() * Math.PI * 2;
      const to = { x: from.x + Math.cos(ang) * len * 0.7, y: from.y - len, z: from.z + Math.sin(ang) * len * 0.7 };
      parts.add(new THREE.Mesh(ribbonGeometry(boltPath(from, to, { steps: 12, jag: 0.25 }), (u) => width * 0.5 * (1 - u * 0.8)), mat));
    }
    parts.traverse((o) => (o.frustumCulled = false));
    group.add(parts);
    const bolt = { parts, mat, t: 0, x, z, hit: false, onHit };
    bolts.push(bolt);
    return bolt;
  }

  // a leader (0–70 ms) then return strokes at 70, 190, 330 ms, fading by 0.9 s
  const strokes = [0.07, 0.19, 0.33];
  function intensity(t) {
    let i = t < 0.07 ? 0.35 : 0;
    for (const s of strokes) if (t >= s) i = Math.max(i, Math.exp(-(t - s) * 16));
    return i + (t > 0.07 ? 0.18 * Math.exp(-(t - 0.07) * 3.5) : 0);
  }

  function update(dt) {
    let f = 0;
    for (let k = bolts.length - 1; k >= 0; k--) {
      const b = bolts[k];
      b.t += dt;
      const i = intensity(b.t);
      b.mat.uniforms.uI.value = i * 1.4;
      b.mat.uniforms.uReveal.value = Math.min(1, b.t / 0.07);
      f = Math.max(f, b.t > 0.07 ? i : 0);
      if (!b.hit && b.t >= 0.07) {
        b.hit = true;
        ocean?.splash(b.x, b.z, 9, 1.2, true);
        ocean?.splash(b.x, b.z, 3.5, 1.2, false);
        b.onHit?.(b);
      }
      if (b.t > 0.95) {
        b.parts.traverse((o) => o.geometry?.dispose());
        b.mat.dispose();
        group.remove(b.parts);
        bolts.splice(k, 1);
      }
    }
    flash = f;
    return flash;
  }

  return {
    group, strike, update,
    get flash() { return flash; },
    get active() { return bolts.length; }
  };
}
