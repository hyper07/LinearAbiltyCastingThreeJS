/**
 * createSailboat — a small procedural catboat for the toon sea: a lofted round-
 * bilge hull (cream topsides, a teal boot stripe, terracotta bottom, wood rail
 * and deck), a cuddy, mast, boom and gaff, a billowing gaff sail painted on a
 * canvas (panels and a lantern emblem), sagging ropes, and spray particles
 * from the bow, the sides and hard landings.
 *
 *   const boat = createSailboat({ palette });
 *   scene.add(boat.object);
 *   // each frame: place boat.group (x, z, heading), then
 *   boat.update(dt, { ocean, speed, heading, twa, side, trim, steer, luff, strength });
 *
 * float(ocean, dt) sets heave, pitch and roll from four hull points sampled
 * with ocean.heightAt, through damped springs (the hull never sinks into a
 * crest or hangs over a trough).
 *
 * After the boat of Robin Payot's Three.js ocean (MIT): sail billow in a vertex
 * shader, rope stripes, bow/side/jump spray particles, pitch and roll from the
 * waves. Everything here is our own geometry and paint.
 */
import * as THREE from 'three';
import { toonMaterial } from './toon.js';
import { QUALITY } from './quality.js';
import { boomAngle, NO_GO_DEG, damp, clamp } from './math.js';

const L0 = 5.6; // lofted hull length
const B0 = 2.2; // beam
const L = L0;
const B = B0;
const MAST_Z = -1.85;

/**
 * The sea mask (after the original's sea box): a closed solid filling the
 * hull up to just under the gunwale, drawn after the boat with colour writes
 * off and depth writes on. The ocean, drawn after it, fails the depth test
 * inside the boat, so no water, foam or wake shows through the floor. It is
 * a child of the hull's parent, so it heaves, pitches and rolls with it.
 * The outline is measured from the hull's own vertices near the gunwale.
 */
export function hullMask(hullObject, parent, { stations = 24, inset = 0.94, below = 0.06 } = {}) {
  hullObject.updateWorldMatrix(true, true);
  const inv = new THREE.Matrix4().copy(parent.matrixWorld).invert();
  const pts = [];
  const v = new THREE.Vector3();
  hullObject.traverse((o) => {
    if (!o.isMesh || !o.visible) return;
    const p = o.geometry.attributes.position;
    const m = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
    for (let i = 0; i < p.count; i++) pts.push(v.fromBufferAttribute(p, i).applyMatrix4(m).clone());
  });
  let minZ = Infinity, maxZ = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const q of pts) {
    minZ = Math.min(minZ, q.z); maxZ = Math.max(maxZ, q.z); minY = Math.min(minY, q.y); maxY = Math.max(maxY, q.y);
  }
  const topY = maxY - below - 0.12;
  const half = new Float32Array(stations + 1);
  for (const q of pts) {
    if (q.y < minY + (maxY - minY) * 0.45) continue;
    const k = Math.round(((q.z - minZ) / (maxZ - minZ)) * stations);
    half[k] = Math.max(half[k], Math.abs(q.x));
  }
  // stations no vertex fell into borrow from their neighbours (a pinched mask would let the sea in)
  for (let k = 1; k < stations; k++) if (!half[k]) half[k] = Math.max(half[k - 1], half[k + 1]);
  const pos = [];
  const idx = [];
  const ring = (k) => {
    const z = minZ + ((maxZ - minZ) * k) / stations;
    const w = half[k] * inset;
    return [[-w, topY, z], [w, topY, z], [w * 0.55, minY + 0.06, z], [-w * 0.55, minY + 0.06, z]];
  };
  for (let k = 0; k <= stations; k++) for (const p of ring(k)) pos.push(...p);
  for (let k = 0; k < stations; k++)
    for (let e = 0; e < 4; e++) {
      const a = k * 4 + e;
      const b = k * 4 + ((e + 1) % 4);
      idx.push(a, a + 4, b, b, a + 4, b + 4);
    }
  const last = stations * 4;
  idx.push(0, 1, 2, 0, 2, 3, last, last + 2, last + 1, last, last + 3, last + 2);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  const mask = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: true, side: THREE.DoubleSide }));
  mask.name = 'hullSeaMask';
  mask.renderOrder = 1; // after the boat (0), before the ocean (2)
  mask.castShadow = false;
  mask.receiveShadow = false;
  return mask;
}

function isUnder(o, root) {
  for (let p = o; p; p = p.parent) if (p === root) return true;
  return false;
}

function smooth(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Hull lines: half-beam, sheer (deck edge) and keel height at station s (0 bow → 1 stern). */
export function hullLines(s) {
  const w = s < 0.55 ? (B / 2) * Math.pow(Math.sin((Math.min(1, s / 0.55) * Math.PI) / 2), 0.75) : (B / 2) * (1 - 0.2 * ((s - 0.55) / 0.45) ** 2);
  const sheer = 0.66 + 0.36 * Math.pow(1 - s, 2.4);
  let keel = 0.3 + (-0.44 - 0.3) * smooth(0, 0.32, s);
  keel += (0.12 + 0.44) * smooth(0.72, 1, s);
  return { w, sheer, keel };
}

function hullGeometry() {
  const S = 28;
  const K = 18;
  const pos = [];
  const idx = [];
  for (let i = 0; i <= S; i++) {
    const s = i / S;
    const z = -L / 2 + s * L;
    const { w, sheer, keel } = hullLines(s);
    for (let k = 0; k <= K; k++) {
      const phi = (k / K) * Math.PI - Math.PI / 2; // -90 (port sheer) → 0 (keel) → 90 (starboard sheer)
      const c = 1 - Math.cos(phi);
      const flare = 1 + 0.06 * c;
      pos.push(w * Math.sin(phi) * flare, keel + (sheer - keel) * Math.pow(c, 1.25), z);
    }
  }
  const row = K + 1;
  for (let i = 0; i < S; i++)
    for (let k = 0; k < K; k++) {
      const a = i * row + k;
      idx.push(a, a + row, a + 1, a + 1, a + row, a + row + 1);
    }
  // transom: fan from its centre
  const c0 = pos.length / 3;
  const last = hullLines(1);
  pos.push(0, (last.sheer + last.keel) / 2, L / 2);
  for (let k = 0; k < K; k++) idx.push(c0, S * row + k, S * row + k + 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function deckGeometry() {
  const S = 28;
  const pos = [];
  const idx = [];
  for (let i = 0; i <= S; i++) {
    const s = i / S;
    const { w, sheer } = hullLines(s);
    const z = -L / 2 + s * L;
    pos.push(-w * 1.04, sheer - 0.02, z, w * 1.04, sheer - 0.02, z);
  }
  for (let i = 0; i < S; i++) {
    const a = i * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Sail outline in the sail's own frame (mast on the y axis, boom along +z). */
const SAIL = { tack: [0, 1.38, 0.12], clew: [0, 1.5, 3.85], throat: [0, 5.3, 0.12], peak: [0, 7.35, 2.75] };

function sailGeometry(nu = 16, nv = 18) {
  const pos = [];
  const uv = [];
  const idx = [];
  const lerp3 = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  for (let j = 0; j <= nv; j++) {
    const v = j / nv;
    for (let i = 0; i <= nu; i++) {
      const u = i / nu;
      const p = lerp3(lerp3(SAIL.tack, SAIL.clew, u), lerp3(SAIL.throat, SAIL.peak, u), v);
      p[2] += Math.sin(Math.PI * v) * 0.28 * u; // a little roach on the leech
      pos.push(...p);
      uv.push(u, v);
    }
  }
  const row = nu + 1;
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const a = j * row + i;
      idx.push(a, a + 1, a + row, a + 1, a + row + 1, a + row);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Paint the sail: panels, tabling and a simple lantern emblem (our own mark). */
export function paintSail({ sail = '#e2a72e', seam = '#c98f1f', emblem = '#7b2f22', flame = '#fff2c8' } = {}) {
  const N = 512;
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d');
  g.fillStyle = sail;
  g.fillRect(0, 0, N, N);
  // horizontal cloth panels
  g.strokeStyle = seam;
  g.lineWidth = 3;
  for (let i = 1; i < 8; i++) {
    const y = (i / 8) * N;
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(N, y - 10);
    g.stroke();
  }
  // tabling round the edges
  g.lineWidth = 14;
  g.strokeRect(0, 0, N, N);
  // lantern emblem, centred a little low (the canvas y runs head → foot as v goes 1 → 0)
  const cx = N * 0.42;
  const cy = N * 0.6;
  const s = N * 0.0042;
  g.save();
  g.translate(cx, cy);
  g.scale(s, -s); // uv v is up: flip so the lantern stands upright on the sail
  g.fillStyle = emblem;
  g.strokeStyle = emblem;
  g.lineWidth = 6;
  // handle ring
  g.beginPath();
  g.arc(0, 50, 9, 0, Math.PI * 2);
  g.stroke();
  // cap
  g.beginPath();
  g.moveTo(-20, 36);
  g.lineTo(20, 36);
  g.lineTo(9, 44);
  g.lineTo(-9, 44);
  g.closePath();
  g.fill();
  // glass body: outline with two posts
  g.lineWidth = 7;
  g.beginPath();
  g.roundRect(-18, -24, 36, 58, 8);
  g.stroke();
  // base
  g.beginPath();
  g.moveTo(-23, -24);
  g.lineTo(23, -24);
  g.lineTo(16, -34);
  g.lineTo(-16, -34);
  g.closePath();
  g.fill();
  // flame
  g.fillStyle = flame;
  g.beginPath();
  g.moveTo(0, 22);
  g.bezierCurveTo(10, 8, 9, -12, 0, -13);
  g.bezierCurveTo(-9, -12, -10, 8, 0, 22);
  g.fill();
  g.fillStyle = emblem;
  g.beginPath();
  g.ellipse(0, -5, 3.5, 6, 0, 0, Math.PI * 2);
  g.fill();
  // rays
  g.lineWidth = 5;
  for (const a of [-0.5, -0.2, 0.2, 0.5].map((v) => v * Math.PI)) {
    g.beginPath();
    g.moveTo(Math.sin(a) * 34, 5 + Math.cos(a) * 34);
    g.lineTo(Math.sin(a) * 46, 5 + Math.cos(a) * 46);
    g.stroke();
  }
  g.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

const SPRAY_VERT = /* glsl */ `
attribute float aLife;
attribute float aSize;
varying float vLife;
void main() {
  vLife = aLife;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * (300.0 / max(-mv.z, 0.5)) * (0.5 + 0.5 * aLife);
  gl_Position = projectionMatrix * mv;
}
`;
const SPRAY_FRAG = /* glsl */ `
uniform vec3 uColor, uShade;
varying float vLife;
void main() {
  vec2 p = gl_PointCoord - 0.5;
  float r = length(p);
  if (r > 0.5 || vLife <= 0.0) discard;
  float lit = step(r, 0.3 - p.y * 0.25);
  vec3 col = mix(uShade, uColor, lit);
  float a = (1.0 - smoothstep(0.4, 0.5, r)) * smoothstep(0.0, 0.25, vLife);
  gl_FragColor = vec4(col, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/** A pool of spray droplets simulated on the CPU (one Points draw). */
export function createSpray({ max = 600, color = '#ffffff', shade = '#bcd9ea' } = {}) {
  const pos = new Float32Array(max * 3);
  const life = new Float32Array(max);
  const size = new Float32Array(max);
  const vel = new Float32Array(max * 3);
  const maxLife = new Float32Array(max);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('aLife', new THREE.BufferAttribute(life, 1).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('aSize', new THREE.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage));
  const mat = new THREE.ShaderMaterial({ vertexShader: SPRAY_VERT, fragmentShader: SPRAY_FRAG, transparent: true, depthWrite: false, uniforms: { uColor: { value: new THREE.Color(color) }, uShade: { value: new THREE.Color(shade) } } });
  const points = new THREE.Points(g, mat);
  points.frustumCulled = false;
  points.renderOrder = 3;
  let next = 0;
  let alive = 0;
  function emit(x, y, z, vx, vy, vz, s = 0.35, l = 0.9) {
    const i = next;
    next = (next + 1) % max;
    pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    vel[i * 3] = vx; vel[i * 3 + 1] = vy; vel[i * 3 + 2] = vz;
    life[i] = 1;
    maxLife[i] = l;
    size[i] = s;
  }
  function update(dt, heightAt) {
    alive = 0;
    for (let i = 0; i < max; i++) {
      if (life[i] <= 0) continue;
      alive++;
      vel[i * 3 + 1] -= 9.8 * dt;
      const drag = Math.exp(-0.8 * dt);
      vel[i * 3] *= drag;
      vel[i * 3 + 2] *= drag;
      pos[i * 3] += vel[i * 3] * dt;
      pos[i * 3 + 1] += vel[i * 3 + 1] * dt;
      pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
      life[i] -= dt / maxLife[i];
      if (heightAt && vel[i * 3 + 1] < 0 && pos[i * 3 + 1] < heightAt(pos[i * 3], pos[i * 3 + 2]) - 0.1) life[i] = 0;
      if (life[i] < 0) life[i] = 0;
    }
    g.attributes.position.needsUpdate = true;
    g.attributes.aLife.needsUpdate = true;
    g.attributes.aSize.needsUpdate = true;
  }
  return {
    points, emit, update, max,
    get alive() { return alive; },
    setColors(c, s) { mat.uniforms.uColor.value.set(c); if (s) mat.uniforms.uShade.value.set(s); }
  };
}

/**
 * @param {object} [o]
 * @param {object} [o.colors]  { hull, boot, bottom, rail, deck, cabin, roof, spar, rope, sail, seam, emblem, flame }
 * @param {object} [o.quality] QUALITY tier (particle count)
 */
export function createSailboat({ colors = {}, quality = QUALITY.high, hull: hullModel = null } = {}) {
  const C = { hull: '#f4e9d2', boot: '#2d5f63', bottom: '#b4553a', rail: '#8a5a35', deck: '#c99a62', cabin: '#efe2c6', roof: '#2d5f63', spar: '#a27142', rope: '#3d3128', sail: '#e2a72e', seam: '#c48c1e', emblem: '#7b2f22', flame: '#fff2c8', sailShade: '#ffd9a8', ...colors };
  const object = new THREE.Group();
  object.name = 'sailboat';
  const group = new THREE.Group(); // placed by the caller: x, z, heading
  const body = new THREE.Group(); // heave / pitch / roll / heel
  group.add(body);
  object.add(group);

  // the hull: a supplied model (e.g. a polyfork hull, bow toward -Z, waterline at y = 0) or our lofted one
  const custom = hullModel?.object ?? null;
  const L = custom ? hullModel.length : L0;
  const B = custom ? hullModel.beam : B0;
  const rigLift = custom ? hullModel.gunwale - 0.72 : 0;
  const top = new THREE.Group(); // everything above the gunwale: mast, rig, ropes, lantern
  top.position.y = rigLift;
  body.add(top);
  let hull;
  let deck = null;
  let cabin = null;
  let roof = null;
  if (custom) {
    hull = custom;
    body.add(custom);
    body.add(hullMask(custom, body));
  } else {
    // hull with painted bands by height (crisp: decided per pixel)
    const hullMat = toonMaterial({ color: '#ffffff', rim: 0.22 });
    const baseCompile = hullMat.onBeforeCompile;
    const hullU = { uHull: { value: new THREE.Color(C.hull) }, uBoot: { value: new THREE.Color(C.boot) }, uBottom: { value: new THREE.Color(C.bottom) }, uRail: { value: new THREE.Color(C.rail) } };
    hullMat.onBeforeCompile = (sh) => {
      baseCompile(sh);
      Object.assign(sh.uniforms, hullU);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHullP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHullP = position;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vHullP;\nuniform vec3 uHull, uBoot, uBottom, uRail;')
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
    float sheerY = 0.66 + 0.36 * pow(clamp(1.0 - (vHullP.z + ${(L / 2).toFixed(2)}) / ${L.toFixed(2)}, 0.0, 1.0), 2.4);
    vec3 hc = uHull;
    if (vHullP.y < 0.16) hc = uBoot;
    if (vHullP.y < 0.04) hc = uBottom;
    if (vHullP.y > sheerY - 0.1) hc = uRail;
    diffuseColor.rgb *= hc;`
        );
    };
    hullMat.customProgramCacheKey = () => 'toonsea-hull';
    hull = new THREE.Mesh(hullGeometry(), hullMat);
    body.add(hull);
    deck = new THREE.Mesh(deckGeometry(), toonMaterial({ color: C.deck, bands: 2 }));
    body.add(deck);
    // cockpit well and coaming
    const cockpit = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.12, 1.9), toonMaterial({ color: '#7a5634', bands: 2 }));
    cockpit.position.set(0, 0.62, 1.15);
    body.add(cockpit);
    const coamingMat = toonMaterial({ color: C.rail });
    for (const sx of [-1, 1]) {
      const c = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.2, 2.0), coamingMat);
      c.position.set(sx * 0.68, 0.76, 1.15);
      body.add(c);
    }
    // cuddy cabin
    cabin = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.42, 1.25), toonMaterial({ color: C.cabin, rim: 0.2 }));
    cabin.position.set(0, 0.86, -0.55);
    body.add(cabin);
    roof = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.08, 1.35), toonMaterial({ color: C.roof }));
    roof.position.set(0, 1.1, -0.55);
    body.add(roof);
    for (const sx of [-1, 1]) {
      const port = new THREE.Mesh(new THREE.CircleGeometry(0.09, 12), toonMaterial({ color: '#33424a', bands: 2 }));
      port.position.set(sx * 0.678, 0.88, -0.55);
      port.rotation.y = (sx * Math.PI) / 2;
      body.add(port);
    }
  }
  // a small lantern hung forward of the mast (lit at night by the game via boat.setLamp)
  const lampMat = new THREE.MeshBasicMaterial({ color: '#ffd98a' });
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), lampMat);
  lamp.position.set(0, 2.35, MAST_Z - 0.26);
  top.add(lamp);
  const lampCage = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.26, 6, 1, true), toonMaterial({ color: '#3a2a20', bands: 2, side: THREE.DoubleSide }));
  lampCage.position.copy(lamp.position);
  lampCage.material.wireframe = true;
  top.add(lampCage);

  // spars
  const sparMat = toonMaterial({ color: C.spar, rim: 0.2 });
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.085, 6.6, 10), sparMat);
  mast.position.set(0, 0.7 + 3.3, MAST_Z);
  top.add(mast);
  if (custom) {
    // the mast runs down through a partner thwart to a step on the keel
    const heelLen = 0.72 - (hullModel.keel - rigLift) - 0.1;
    const heel = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.09, heelLen, 10), sparMat);
    heel.position.set(0, 0.72 - heelLen / 2, MAST_Z);
    top.add(heel);
    const partner = new THREE.Mesh(new THREE.BoxGeometry(B * 0.86, 0.07, 0.3), toonMaterial({ color: C.spar, bands: 2 }));
    partner.position.set(0, 0.64, MAST_Z);
    top.add(partner);
  }
  const truck = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), toonMaterial({ color: C.boot }));
  truck.position.set(0, 0.7 + 6.62, MAST_Z);
  top.add(truck);
  const pennant = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.9, 3), toonMaterial({ color: C.emblem, bands: 2 }));
  pennant.rotation.z = Math.PI / 2;
  pennant.scale.set(1, 1, 0.15);
  const pennantPivot = new THREE.Group();
  pennantPivot.position.set(0, 0.7 + 6.48, MAST_Z);
  pennant.position.set(0.45, 0, 0);
  pennantPivot.add(pennant);
  top.add(pennantPivot);

  // rudder hung on the transom, tiller reaching forward into the boat
  const rudder = new THREE.Group();
  rudder.position.set(0, 0, L / 2 - 0.02);
  // a narrow wooden blade that lives mostly under water (only its head shows above the waterline),
  // a thin stock from it up to the tiller, the blade's trailing edge rounded off below
  const bladeTop = 0.22;
  const bladeBot = -0.72 - rigLift;
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(0, bladeTop);
  bladeShape.lineTo(0.2, bladeTop);
  bladeShape.lineTo(0.28, bladeTop - 0.25);
  bladeShape.lineTo(0.28, bladeBot + 0.18);
  bladeShape.quadraticCurveTo(0.27, bladeBot, 0.08, bladeBot);
  bladeShape.lineTo(0, bladeBot);
  bladeShape.closePath();
  const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, { depth: 0.045, bevelEnabled: false });
  bladeGeo.rotateY(-Math.PI / 2);          // the shape's x runs aft (+z), its depth across the boat
  bladeGeo.translate(0.0225, 0, 0.02);
  const blade = new THREE.Mesh(bladeGeo, sparMat);
  const stock = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.62, 6), sparMat);
  stock.position.set(0, 0.42, 0.05);
  const tiller = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 1.0, 6), sparMat);
  tiller.rotation.x = Math.PI / 2 - 0.1;
  tiller.position.set(0, 0.74, -0.42);
  rudder.add(blade, stock, tiller);
  top.add(rudder);

  // the sail rig turns about the mast
  const rig = new THREE.Group();
  rig.position.set(0, 0, MAST_Z);
  top.add(rig);
  const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 4.1, 8), sparMat);
  boom.rotation.x = Math.PI / 2;
  boom.position.set(0, 1.42, 2.0);
  rig.add(boom);
  const gaffLen = Math.hypot(SAIL.peak[2] - SAIL.throat[2], SAIL.peak[1] - SAIL.throat[1]) + 0.2;
  const gaff = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, gaffLen, 8), sparMat);
  gaff.position.set(0, (SAIL.peak[1] + SAIL.throat[1]) / 2 + 0.04, (SAIL.peak[2] + SAIL.throat[2]) / 2);
  gaff.rotation.x = Math.atan2(SAIL.peak[2] - SAIL.throat[2], SAIL.peak[1] - SAIL.throat[1]);
  rig.add(gaff);

  const sailTex = paintSail({ sail: C.sail, seam: C.seam, emblem: C.emblem, flame: C.flame });
  const sailMat = toonMaterial({ color: '#ffffff', map: sailTex, side: THREE.DoubleSide, rim: 0.15, shadowColor: C.sailShade });
  const sailU = { uFull: { value: 0.5 }, uSideS: { value: 1 }, uFlutter: { value: 0 }, uSailTime: { value: 0 } };
  const sailCompile = sailMat.onBeforeCompile;
  sailMat.onBeforeCompile = (sh) => {
    sailCompile(sh);
    Object.assign(sh.uniforms, sailU);
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uFull, uSideS, uFlutter, uSailTime;
// belly: deepest a third of the way back, fuller low down; flutter runs aft along the leech
float sailF(vec2 q) {
  float chord = mix(3.7, 2.6, q.y);
  float belly = pow(sin(3.14159 * clamp(q.x, 0.0, 1.0)), 0.85) * (1.0 - 0.25 * q.x) * (0.7 + 0.3 * sin(3.14159 * q.y));
  float flap = sin(uSailTime * 17.0 - q.x * 9.0 + q.y * 4.0) * q.x * q.x * uFlutter * 0.35;
  return (belly * uFull * chord * 0.13 + flap) * uSideS;
}`
      )
      .replace(
        '#include <beginnormal_vertex>',
        `vec3 objectNormal = vec3(0.0);
{
  vec2 q = uv;
  float e = 0.02;
  float dU = (sailF(q + vec2(e, 0.0)) - sailF(q - vec2(e, 0.0))) / (2.0 * e) / 3.2;
  float dV = (sailF(q + vec2(0.0, e)) - sailF(q - vec2(0.0, e))) / (2.0 * e) / 5.0;
  objectNormal = normalize(vec3(1.0, -dV, -dU));
}
#ifdef USE_TANGENT
  vec3 objectTangent = vec3( tangent.xyz );
#endif`
      )
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.x += sailF(uv);');
  };
  sailMat.customProgramCacheKey = () => 'toonsea-sail';
  const sail = new THREE.Mesh(sailGeometry(), sailMat);
  sail.castShadow = true;
  rig.add(sail);

  // ropes (thin lines; the sheet and halyards sag and are rebuilt each frame)
  const ropeMat = new THREE.LineBasicMaterial({ color: C.rope });
  const ropes = [];
  function rope(n = 12) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    const l = new THREE.Line(g, ropeMat);
    l.frustumCulled = false;
    top.add(l);
    const r = { line: l, n };
    ropes.push(r);
    return r;
  }
  const forestay = rope(2);
  const sheet = rope(14);
  const peakHalyard = rope(10);
  const throatHalyard = rope(8);
  const tmpA = new THREE.Vector3();
  const tmpB = new THREE.Vector3();
  function setRope(r, a, b, sag) {
    const p = r.line.geometry.attributes.position;
    for (let i = 0; i < r.n; i++) {
      const t = r.n === 1 ? 0 : i / (r.n - 1);
      p.setXYZ(i, a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t - sag * 4 * t * (1 - t), a.z + (b.z - a.z) * t);
    }
    p.needsUpdate = true;
  }
  const rigPoint = (x, y, z, out) => out.set(x, y, z).applyAxisAngle(THREE.Object3D.DEFAULT_UP, rig.rotation.y).add(rig.position);
  setRope(forestay, new THREE.Vector3(0, 0.7 + 6.3, MAST_Z), new THREE.Vector3(0, custom ? 0.72 : 0.95, -L / 2 + 0.12), 0);

  // spray
  const spray = createSpray({ max: quality.particles ?? 500 });
  object.add(spray.points);

  // ---- motion state
  const st = { heave: 0, heaveV: 0, pitch: 0, pitchV: 0, roll: 0, rollV: 0, heel: 0, boom: 0.3, side: 1, lastH: 0, vy: 0, emitAcc: 0, time: 0, landed: 0 };
  const fwd = new THREE.Vector3();
  const right = new THREE.Vector3();

  /** Heave, pitch and roll from the sea under the hull (damped springs). */
  function float(ocean, dt) {
    const p = group.position;
    const h = group.rotation.y;
    fwd.set(-Math.sin(h), 0, -Math.cos(h));
    right.set(Math.cos(h), 0, -Math.sin(h));
    const hb = ocean.heightAt(p.x + fwd.x * L * 0.42, p.z + fwd.z * L * 0.42);
    const hs = ocean.heightAt(p.x - fwd.x * L * 0.42, p.z - fwd.z * L * 0.42);
    const hp = ocean.heightAt(p.x - right.x * B * 0.45, p.z - right.z * B * 0.45);
    const hr = ocean.heightAt(p.x + right.x * B * 0.45, p.z + right.z * B * 0.45);
    const hc = ocean.heightAt(p.x, p.z);
    const targetHeave = (hb + hs + hp + hr + hc * 2) / 6 - 0.04;
    const targetPitch = Math.atan2(hb - hs, L * 0.84);
    const targetRoll = Math.atan2(hp - hr, B * 0.9);
    const k = 38;
    const c = 9;
    st.heaveV += (k * (targetHeave - st.heave) - c * st.heaveV) * dt;
    st.heave += st.heaveV * dt;
    st.pitchV += (k * 0.8 * (targetPitch - st.pitch) - c * 0.9 * st.pitchV) * dt;
    st.pitch += st.pitchV * dt;
    st.rollV += (k * 0.6 * (targetRoll - st.roll) - c * 0.8 * st.rollV) * dt;
    st.roll += st.rollV * dt;
    return { heave: st.heave, pitch: st.pitch, roll: st.roll, surface: hc };
  }

  /**
   * @param {number} dt
   * @param {object} c
   * @param {object} [c.ocean]  createToonOcean result
   * @param {number} [c.speed]  m/s
   * @param {number} [c.twa]    true wind angle (rad, 0..π)
   * @param {number} [c.side]   +1 wind from starboard, -1 from port
   * @param {boolean} [c.trim]
   * @param {number} [c.steer]  -1..1
   * @param {number} [c.sail]   1 full .. 0 luffed
   * @param {number} [c.strength] wind 0..1.5
   */
  function update(dt, { ocean = null, speed = 0, twa = Math.PI / 2, side = 1, trim = false, steer = 0, sail: sailAmt = 1, strength = 1 } = {}) {
    dt = Math.min(dt, 0.05);
    st.time += dt;
    sailU.uSailTime.value = st.time;
    if (ocean) float(ocean, dt);
    // heel: wind pressure on the sail, more when trimmed, plus the lean of a turn
    const press = clamp(Math.sin(twa) * 1.1, 0, 1) * strength * sailAmt * (twa > (NO_GO_DEG * Math.PI) / 180 ? 1 : 0.2);
    const heelTarget = -side * press * (trim ? 0.2 : 0.12) + steer * clamp(speed / 10, 0, 1) * 0.06;
    st.heel = damp(st.heel, heelTarget, 2.2, dt);
    body.position.y = st.heave;
    body.rotation.set(st.pitch, 0, st.roll + st.heel, 'YXZ');

    // sail: boom eased to the leeward side, full when drawing, flogging in irons
    const inIrons = twa < (NO_GO_DEG * Math.PI) / 180;
    const ease = boomAngle(twa) * (trim ? 0.78 : 1) + (1 - sailAmt) * 0.6;
    if (Math.abs(st.side - side) > 0 && !inIrons) st.side = side; // gybe / tack: swing across
    const boomTarget = inIrons ? st.boom * 0.98 : -st.side * Math.min(ease, 1.45);
    st.boom = damp(st.boom, boomTarget, inIrons ? 0.6 : 2.4, dt);
    rig.rotation.y = st.boom;
    const drawing = inIrons ? 0.08 : clamp(0.35 + press * 0.75, 0, 1) * sailAmt + (trim ? 0.12 : 0);
    sailU.uFull.value = damp(sailU.uFull.value, drawing, 3, dt);
    sailU.uSideS.value = damp(sailU.uSideS.value, -Math.sign(st.boom || 1), 4, dt);
    sailU.uFlutter.value = damp(sailU.uFlutter.value, inIrons ? 1 : (1 - sailAmt) * 0.8 + (twa > 2.9 ? 0.15 : 0.02), 3, dt);
    pennantPivot.rotation.y = Math.PI / 2 + side * (Math.PI - twa) + Math.sin(st.time * 9) * 0.15;
    rudder.rotation.y = damp(rudder.rotation.y, steer * 0.45, 6, dt);

    // ropes
    setRope(sheet, rigPoint(0, 1.42, 3.8, tmpA), tmpB.set(0, custom ? 0.66 : 0.82, L / 2 - 0.35), 0.08 + (1 - drawing) * 0.25);
    setRope(peakHalyard, tmpA.set(0, 0.7 + 6.3, MAST_Z), rigPoint(SAIL.peak[0], SAIL.peak[1] - 0.25, SAIL.peak[2] * 0.55, tmpB), 0.05);
    setRope(throatHalyard, tmpA.set(0, 0.7 + 6.1, MAST_Z), rigPoint(0, SAIL.throat[1] + 0.05, 0.12, tmpB), 0.02);

    // spray and wake
    if (ocean) emitWater(dt, ocean, speed, steer);
    spray.update(dt, ocean ? ocean.heightAt : null);
  }

  const wp = new THREE.Vector3();
  function emitWater(dt, ocean, speed, steer) {
    const p = group.position;
    const h = group.rotation.y;
    fwd.set(-Math.sin(h), 0, -Math.cos(h));
    right.set(Math.cos(h), 0, -Math.sin(h));
    const sp = clamp(speed / 10, 0, 1.6);
    // wake: stern and both quarters
    const sx = p.x - fwd.x * L * 0.5;
    const sz = p.z - fwd.z * L * 0.5;
    ocean.emitWake('stern', sx, sz, clamp(sp * 1.15, 0, 1.05), 0.75 + sp * 0.35);
    ocean.emitWake('bow', p.x + fwd.x * L * 0.4, p.z + fwd.z * L * 0.4, sp * 0.45, 0.8);

    // landing slam: heave falling fast then stopping
    const vy = st.heaveV;
    if (st.vy < -1.1 && vy > st.vy + 0.6 && st.time - st.landed > 0.6 && sp > 0.3) {
      st.landed = st.time;
      jumpSplash(Math.min(1.5, -st.vy * 0.6));
    }
    st.vy = vy;

    // bow spray: rate grows with speed and with the bow digging in
    const dig = clamp(-st.pitchV * 0.6, 0, 1.5);
    st.emitAcc += dt * (sp * sp * 55 + dig * 60 * sp + Math.abs(steer) * sp * 25);
    while (st.emitAcc > 1) {
      st.emitAcc -= 1;
      const sideSign = Math.random() < 0.5 ? -1 : 1;
      const along = 0.25 + Math.random() * 0.35;
      wp.set(p.x + fwd.x * L * along + right.x * sideSign * B * 0.45, st.heave + 0.15, p.z + fwd.z * L * along + right.z * sideSign * B * 0.45);
      const out = 1.2 + Math.random() * 2.2 * sp;
      const up = 1.4 + Math.random() * 2.6 * sp + dig * 2;
      spray.emit(wp.x, wp.y, wp.z, right.x * sideSign * out + fwd.x * speed * 0.55, up, right.z * sideSign * out + fwd.z * speed * 0.55, 0.22 + Math.random() * 0.3, 0.6 + Math.random() * 0.5);
    }
  }

  /** A burst of droplets and a foam ring round the hull (call it for a slam or a splash-down). */
  function jumpSplash(power = 1) {
    const p = group.position;
    const n = Math.round(40 * power);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 1 + Math.random() * 1.6;
      const s = 1.5 + Math.random() * 2.5 * power;
      spray.emit(p.x + Math.cos(a) * r, st.heave + 0.1, p.z + Math.sin(a) * r, Math.cos(a) * s, 2 + Math.random() * 3 * power, Math.sin(a) * s, 0.3 + Math.random() * 0.35, 0.7 + Math.random() * 0.5);
    }
    lastSplash = { x: p.x, z: p.z, power };
  }
  let lastSplash = null;

  object.traverse((o) => {
    if (o.isMesh && o !== spray.points) {
      o.castShadow = true;
      o.receiveShadow = o === hull || o === deck || o === cabin || o === roof || (custom && custom !== o && isUnder(o, custom));
    }
  });
  lamp.castShadow = false;
  if (custom) custom.traverse((o) => o.isMesh && (o.receiveShadow = true));

  return {
    object, group, body, rig, sail, hull, spray, float, update, jumpSplash,
    length: L, beam: B,
    get state() { return st; },
    takeSplash() { const s = lastSplash; lastSplash = null; return s; },
    /** Glow the cabin lantern (0..1). */
    setLamp(k) { lampMat.color.set('#5b4a35').lerp(new THREE.Color('#ffd98a'), k); },
    setSprayColors(c, s) { spray.setColors(c, s); }
  };
}
