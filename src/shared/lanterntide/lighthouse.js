/**
 * A procedural lighthouse: stone plinth, a tapered cream tower with teal
 * bands, a gallery with railings, a glass lantern room, a domed cap and a
 * keeper's cottage. Dark until lit; then the lamp glows, a halo pulses and two
 * opposite beams sweep round (the game also paints their pools on the sea).
 */
import * as THREE from 'three';
import { toonMaterial } from '../toonsea/toon.js';

const BEAM_VERT = /* glsl */ `
varying vec2 vUv;
varying float vFres;
void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vec3 n = normalize(mat3(modelMatrix) * normal);
  vFres = abs(dot(n, normalize(cameraPosition - wp.xyz)));
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;
const BEAM_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uOn;
varying vec2 vUv;
varying float vFres;
void main() {
  // cone uv.y: 1 at the lamp (apex), 0 at the far end
  float along = vUv.y;
  float a = pow(along, 1.6) * smoothstep(0.0, 0.25, along) * (0.25 + 0.75 * vFres);
  gl_FragColor = vec4(uColor, a * 0.38 * uOn);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
const HALO_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uOn, uTime;
varying vec2 vUv;
void main() {
  float r = length(vUv - 0.5) * 2.0;
  float core = 1.0 - smoothstep(0.08, 0.22, r);
  float glow = pow(max(1.0 - r, 0.0), 2.5) * (0.8 + 0.2 * sin(uTime * 2.3));
  float ring = (1.0 - smoothstep(0.02, 0.05, abs(r - 0.55 - 0.05 * sin(uTime)))) * 0.25;
  gl_FragColor = vec4(uColor, (core + glow * 0.7 + ring) * uOn);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
const HALO_VERT = /* glsl */ `
varying vec2 vUv;
uniform float uSize;
void main() {
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  mv.xy += position.xy * uSize;
  gl_Position = projectionMatrix * mv;
}
`;

export const LAMP_HEIGHT = 15.2;
export const BEAM_RANGE = 230;

/**
 * @param {object} [o]
 * @param {number} [o.seed]
 * @param {number} [o.facing]  compass angle the cottage door faces
 */
export function createLighthouse({ colors = {}, facing = 0 } = {}) {
  const C = { tower: '#f1e8d6', band: '#2e6b6e', stone: '#a89f92', rail: '#2a2f36', cap: '#2e6b6e', glass: '#3b4a59', lamp: '#ffe3a0', cottage: '#efe4cf', roof: '#b0533c', ...colors };
  const group = new THREE.Group();
  group.name = 'lighthouse';
  const towerMat = toonMaterial({ color: C.tower, rim: 0.25 });
  const bandMat = toonMaterial({ color: C.band, rim: 0.2 });
  const stoneMat = toonMaterial({ color: C.stone, bands: 3 });
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.0, 1.4, 10), stoneMat);
  plinth.position.y = 0.2;
  group.add(plinth);
  // tower: alternating bands, tapering
  const H = 11.6;
  const n = 6;
  for (let i = 0; i < n; i++) {
    const y0 = 0.9 + (i / n) * H;
    const y1 = 0.9 + ((i + 1) / n) * H;
    const r0 = 2.05 - (i / n) * 0.75;
    const r1 = 2.05 - ((i + 1) / n) * 0.75;
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, y1 - y0, 20), i % 2 ? bandMat : towerMat);
    seg.position.y = (y0 + y1) / 2;
    group.add(seg);
  }
  // door and windows
  const dark = toonMaterial({ color: '#2c2a2a', bands: 2 });
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.5, 0.2), dark);
  door.position.set(0, 1.6, 1.98);
  group.add(door);
  for (const y of [4.6, 8.2]) {
    const w = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.7, 0.2), dark);
    w.position.set(0, y, 2.05 - ((y - 0.9) / H) * 0.75 - 0.05);
    group.add(w);
  }
  // gallery
  const top = 0.9 + H;
  const gallery = new THREE.Mesh(new THREE.CylinderGeometry(1.95, 1.55, 0.35, 20), toonMaterial({ color: C.stone }));
  gallery.position.y = top + 0.15;
  group.add(gallery);
  const railMat = toonMaterial({ color: C.rail, bands: 2 });
  const rail = new THREE.Mesh(new THREE.TorusGeometry(1.85, 0.05, 6, 28), railMat);
  rail.rotation.x = Math.PI / 2;
  rail.position.y = top + 1.05;
  group.add(rail);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.8, 4), railMat);
    p.position.set(Math.cos(a) * 1.85, top + 0.7, Math.sin(a) * 1.85);
    group.add(p);
  }
  // lantern room
  const glassMat = new THREE.MeshBasicMaterial({ color: C.glass });
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 1.7, 10), glassMat);
  glass.position.y = top + 1.2;
  group.add(glass);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.75, 0.08), railMat);
    m.position.set(Math.cos(a) * 1.07, top + 1.2, Math.sin(a) * 1.07);
    group.add(m);
  }
  const capMat = toonMaterial({ color: C.cap, rim: 0.3 });
  const cap = new THREE.Mesh(new THREE.SphereGeometry(1.25, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), capMat);
  cap.position.y = top + 2.05;
  cap.scale.y = 0.85;
  group.add(cap);
  const vent = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.7, 8), capMat);
  vent.position.y = top + 3.3;
  group.add(vent);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), railMat);
  ball.position.y = top + 3.7;
  group.add(ball);

  // cottage
  const cottage = new THREE.Group();
  const walls = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.4, 3.2), toonMaterial({ color: C.cottage, rim: 0.2 }));
  walls.position.y = 1.2;
  cottage.add(walls);
  const roofGeo = new THREE.CylinderGeometry(0.01, 2.5, 1.6, 4, 1);
  roofGeo.rotateY(Math.PI / 4);
  const roof = new THREE.Mesh(roofGeo, toonMaterial({ color: C.roof, rim: 0.2 }));
  roof.scale.set(1.2, 1, 0.95);
  roof.position.y = 3.2;
  cottage.add(roof);
  const chim = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.2, 0.5), stoneMat);
  chim.position.set(1.1, 3.6, 0.4);
  cottage.add(chim);
  const win = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 0.1), new THREE.MeshBasicMaterial({ color: '#2d2b30' }));
  win.position.set(-0.9, 1.4, 1.62);
  cottage.add(win);
  cottage.position.set(Math.sin(facing + 1.9) * 5.2, 0, -Math.cos(facing + 1.9) * 5.2);
  cottage.rotation.y = -facing;
  group.add(cottage);

  // light: lamp, halo, beams
  const lampMat = new THREE.MeshBasicMaterial({ color: '#4a4436' });
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 8), lampMat);
  lamp.position.y = top + 1.2;
  group.add(lamp);
  const haloMat = new THREE.ShaderMaterial({ vertexShader: HALO_VERT, fragmentShader: HALO_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uColor: { value: new THREE.Color(C.lamp) }, uOn: { value: 0 }, uTime: { value: 0 }, uSize: { value: 9 } } });
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), haloMat);
  halo.position.y = top + 1.2;
  halo.renderOrder = 8;
  halo.frustumCulled = false;
  group.add(halo);
  const beamMat = new THREE.ShaderMaterial({ vertexShader: BEAM_VERT, fragmentShader: BEAM_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uColor: { value: new THREE.Color(C.lamp) }, uOn: { value: 0 } } });
  const beamGeo = new THREE.ConeGeometry(16, BEAM_RANGE * 0.55, 24, 1, true);
  beamGeo.translate(0, -BEAM_RANGE * 0.275, 0);
  beamGeo.rotateZ(Math.PI / 2); // apex at origin, opening toward +x
  const beams = new THREE.Group();
  beams.position.y = top + 1.2;
  for (const s of [0, Math.PI]) {
    const b = new THREE.Mesh(beamGeo, beamMat);
    b.rotation.y = s;
    b.rotation.z = -0.045; // tipped down toward the sea
    b.renderOrder = 7;
    b.frustumCulled = false;
    beams.add(b);
  }
  beams.visible = false;
  group.add(beams);

  group.traverse((o) => {
    if (o.isMesh && o.material?.isMeshToonMaterial) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });

  let on = 0;
  let target = 0;
  let angle = Math.random() * Math.PI * 2;
  return {
    group, lampY: top + 1.2,
    /** Light it (true) or put it out (false); fades over ~1.5 s. */
    setLit(v) { target = v ? 1 : 0; },
    get lit() { return target > 0; },
    /** Compass angle of one beam (the other is opposite). */
    get beamAngle() { return angle; },
    get on() { return on; },
    update(dt, night = 1) {
      on += (target - on) * Math.min(1, dt * 1.6);
      if (on < 0.002 && target === 0) on = 0;
      angle += dt * 0.55 * on;
      lampMat.color.set('#4a4436').lerp(new THREE.Color(C.lamp), on);
      glassMat.color.set(C.glass).lerp(new THREE.Color('#ffd98c'), on * 0.85);
      haloMat.uniforms.uOn.value = on * (0.55 + 0.45 * night);
      haloMat.uniforms.uTime.value += dt;
      beamMat.uniforms.uOn.value = on * (0.25 + 0.75 * night);
      beams.visible = on > 0.01;
      // three's +x beam → compass angle: rotation.y = π/2 - angle
      beams.rotation.y = Math.PI / 2 - angle;
    }
  };
}

/**
 * A lighthouse model (models.js makeLighthouse: a polyfork tower with its night
 * zones on a dimmer) with our halo and two sweeping beam cones at its lamp.
 */
export function createBeacon(model, { colors = {} } = {}) {
  const C = { lamp: '#ffe3a0', ...colors };
  const group = new THREE.Group();
  group.name = 'beacon';
  group.add(model.object);
  const lampY = model.lamp.y;
  const haloMat = new THREE.ShaderMaterial({ vertexShader: HALO_VERT, fragmentShader: HALO_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uColor: { value: new THREE.Color(C.lamp) }, uOn: { value: 0 }, uTime: { value: 0 }, uSize: { value: Math.max(7, model.height * 0.6) } } });
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), haloMat);
  halo.position.copy(model.lamp);
  halo.renderOrder = 8;
  halo.frustumCulled = false;
  group.add(halo);
  const beamMat = new THREE.ShaderMaterial({ vertexShader: BEAM_VERT, fragmentShader: BEAM_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uColor: { value: new THREE.Color(C.lamp) }, uOn: { value: 0 } } });
  const beamGeo = new THREE.ConeGeometry(16, BEAM_RANGE * 0.55, 24, 1, true);
  beamGeo.translate(0, -BEAM_RANGE * 0.275, 0);
  beamGeo.rotateZ(Math.PI / 2);
  const beams = new THREE.Group();
  beams.position.copy(model.lamp);
  for (const s of [0, Math.PI]) {
    const b = new THREE.Mesh(beamGeo, beamMat);
    b.rotation.y = s;
    b.rotation.z = -0.045;
    b.renderOrder = 7;
    b.frustumCulled = false;
    beams.add(b);
  }
  beams.visible = false;
  group.add(beams);
  let on = 0;
  let target = 0;
  let angle = Math.random() * Math.PI * 2;
  return {
    group, lampY, model,
    setLit(v) { target = v ? 1 : 0; },
    get lit() { return target > 0; },
    get beamAngle() { return angle; },
    get on() { return on; },
    update(dt, night = 1) {
      on += (target - on) * Math.min(1, dt * 1.6);
      if (on < 0.002 && target === 0) on = 0;
      angle += dt * 0.55 * on;
      model.night.setAmount(on * (0.5 + 0.9 * night));
      haloMat.uniforms.uOn.value = on * (0.45 + 0.55 * night);
      haloMat.uniforms.uTime.value += dt;
      beamMat.uniforms.uOn.value = on * (0.2 + 0.8 * night);
      beams.visible = on > 0.01;
      beams.rotation.y = Math.PI / 2 - angle;
    }
  };
}
