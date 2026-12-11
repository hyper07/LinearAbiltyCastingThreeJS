/**
 * createWindStreaks — white wind lines that curl once and run past the camera
 * along the wind, so you can read where it blows from. A visible window
 * travels along each ribbon, tapered at both ends.
 *
 * After the wind entities of Robin Payot's Three.js ocean (MIT): ribbons built
 * from a curve with a travelling alpha window. Ours are camera-facing ribbons
 * (ribbon.js) with a loop-de-loop path and spawn upwind of a moving centre.
 */
import * as THREE from 'three';
import { ribbonGeometry, RIBBON_VERT } from './ribbon.js';
import { headingVector } from './math.js';

const STREAK_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uHead, uLen, uOpacity;
varying float vU;
varying float vV;
varying float vViewZ;
void main() {
  float tail = uHead - uLen;
  float a = smoothstep(tail, tail + uLen * 0.6, vU) * (1.0 - smoothstep(uHead - 0.02, uHead, vU));
  float width = smoothstep(tail, uHead, vU);           // thicker toward the head
  a *= 1.0 - smoothstep(width * 0.8, width * 0.8 + 0.2, abs(vV));
  a *= smoothstep(8.0, 20.0, vViewZ); // never a big stroke across the lens
  if (a < 0.02) discard;
  gl_FragColor = vec4(uColor, a * uOpacity);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/** A wind streak path: runs along +Z (local), curling once in the middle. */
export function streakPath(length = 22, loop = 1.4, n = 90, curl = 1) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const s = i / (n - 1);
    const t = Math.min(1, Math.max(0, (s - 0.4) / 0.24));
    const phi = Math.PI * 2 * t * t * (3 - 2 * t) * curl;
    pts.push({ x: Math.sin(s * 5.0) * 0.5, y: loop * (1 - Math.cos(phi)) + Math.sin(s * 3) * 0.3, z: s * length - loop * Math.sin(phi) * 1.4 });
  }
  return pts;
}

/**
 * @param {object} [o]
 * @param {number} [o.count=8]
 * @param {THREE.ColorRepresentation} [o.color='#ffffff']
 * @param {number} [o.length=22]
 * @param {number} [o.width=0.22]
 * @param {number} [o.life=2.6]  seconds a streak lives
 */
export function createWindStreaks({ count = 8, color = '#ffffff', length = 22, width = 0.16, life = 2.6 } = {}) {
  const group = new THREE.Group();
  group.name = 'windStreaks';
  const geos = [streakPath(length, 1.3, 90, 1), streakPath(length * 0.8, 0.0, 60, 0), streakPath(length * 1.1, 1.8, 100, 1)].map((p) => ribbonGeometry(p, width));
  const items = [];
  for (let i = 0; i < count; i++) {
    const mat = new THREE.ShaderMaterial({
      vertexShader: RIBBON_VERT, fragmentShader: STREAK_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uColor: { value: new THREE.Color(color) }, uHead: { value: 0 }, uLen: { value: 0.35 }, uOpacity: { value: 0 }, uWidthScale: { value: 1 } }
    });
    const m = new THREE.Mesh(geos[i % geos.length], mat);
    m.frustumCulled = false;
    m.visible = false;
    group.add(m);
    items.push({ m, t: -Math.random() * life * 1.5, life: life * (0.8 + Math.random() * 0.4) });
  }
  let opacity = 0.6;

  /**
   * @param {number} dt
   * @param {THREE.Vector3} center   spawn around this (the boat)
   * @param {number} windFrom        compass radians the wind comes from
   * @param {number} strength        0..1.5 — how many streaks show
   */
  function update(dt, center, windFrom, strength = 1) {
    const to = headingVector(windFrom + Math.PI);
    const active = Math.round(items.length * Math.min(1, 0.25 + strength * 0.6));
    items.forEach((it, i) => {
      it.t += dt;
      if (it.t > it.life) {
        it.t = -Math.random() * 1.2;
        if (i < active) {
          // spawn upwind and to the side of the centre, so it blows past
          const side = (Math.random() < 0.5 ? -1 : 1) * (9 + Math.random() * 24);
          const back = -18 - Math.random() * 22;
          it.m.position.set(center.x + to.x * back - to.z * side, 2.5 + Math.random() * 7, center.z + to.z * back + to.x * side);
          it.m.rotation.set(0, Math.atan2(to.x, to.z), (Math.random() - 0.5) * 0.6);
          it.m.visible = true;
        } else it.m.visible = false;
      }
      const k = Math.max(0, it.t) / it.life;
      it.m.material.uniforms.uHead.value = k * 1.4;
      it.m.material.uniforms.uOpacity.value = opacity * Math.sin(Math.PI * Math.min(1, k)) * (it.t > 0 ? 1 : 0);
      it.m.position.x += to.x * dt * 3;
      it.m.position.z += to.z * dt * 3;
    });
  }
  return {
    group, update,
    setColor(c) { items.forEach((it) => it.m.material.uniforms.uColor.value.set(c)); },
    setOpacity(v) { opacity = v; }
  };
}
