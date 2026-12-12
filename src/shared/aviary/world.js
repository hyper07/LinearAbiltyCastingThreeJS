// The aviary's world: a late-afternoon meadow with a lake, a tree line and
// soft hills under a painted sky, and the perch — a procedural branch that
// bends under a bird and sways in the breeze (its perch frame follows it).
import * as THREE from 'three';
import { Spring, mulberry32, noise1, clamp, lerp } from '../birds/math.js';

export const LAKE = { centre: new THREE.Vector3(18, 0, -26), radius: 22 };

export function createSky() {
  const geo = new THREE.SphereGeometry(400, 32, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { uSun: { value: new THREE.Vector3(-0.5, 0.35, -0.8).normalize() } },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z = gl_Position.w; }`,
    fragmentShader: `varying vec3 vDir; uniform vec3 uSun;
      void main(){
        float h = clamp(vDir.y, -0.2, 1.0);
        vec3 zenith = vec3(0.16, 0.36, 0.78), horizon = vec3(0.98, 0.84, 0.62), ground = vec3(0.62, 0.62, 0.48);
        vec3 c = mix(horizon, zenith, pow(clamp(h, 0.0, 1.0), 0.55));
        c = mix(c, ground, smoothstep(0.0, -0.15, h));
        float s = max(dot(normalize(vDir), uSun), 0.0);
        c += vec3(1.0, 0.82, 0.55) * (pow(s, 600.0) * 6.0 + pow(s, 12.0) * 0.25);
        // a few soft cloud bands
        float cl = smoothstep(0.55, 0.9, sin(vDir.x * 7.0 + sin(vDir.z * 5.0) * 1.5) * 0.5 + 0.5) * smoothstep(0.05, 0.3, h) * (1.0 - smoothstep(0.4, 0.8, h));
        c = mix(c, vec3(1.0, 0.97, 0.92), cl * 0.35);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(geo, mat);
  m.name = 'sky';
  m.renderOrder = -1;
  m.frustumCulled = false;
  return m;
}

/** Ground: a gently rolling meadow with painted grass colours; a lake cut into it. */
export function createGround({ quality = 'high' } = {}) {
  const group = new THREE.Group();
  group.name = 'meadow';
  const n = quality === 'low' ? 120 : 220;
  const geo = new THREE.PlaneGeometry(600, 600, n, n);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const r = Math.hypot(x, z);
    let y = heightAt(x, z);
    pos.setY(i, y);
    const g = noise1(x * 0.11, 3) * 0.5 + noise1(z * 0.13 + x * 0.05, 7) * 0.5;
    const dry = noise1(x * 0.03 + 5, 11) * 0.5 + 0.5;
    c.setRGB(lerp(0.16, 0.3, dry) + g * 0.03, lerp(0.3, 0.36, dry) + g * 0.05, lerp(0.08, 0.12, dry), THREE.SRGBColorSpace);
    const dl = Math.hypot(x - LAKE.centre.x, z - LAKE.centre.z);
    if (dl < LAKE.radius + 2.5) c.lerp(new THREE.Color(0x6b6248), clamp((LAKE.radius + 2.5 - dl) / 2.5, 0, 1));
    if (r > 120) c.lerp(new THREE.Color(0x7d8a7a), clamp((r - 120) / 120, 0, 0.6));
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const ground = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
  ground.receiveShadow = true;
  ground.name = 'ground';
  group.add(ground);
  // the lake: dark, glossy, reflecting the sky
  const lake = new THREE.Mesh(new THREE.CircleGeometry(LAKE.radius, 64), new THREE.MeshStandardMaterial({ color: 0x1e3a48, roughness: 0.12, metalness: 0.2, envMapIntensity: 0.55 }));
  lake.rotation.x = -Math.PI / 2;
  lake.position.copy(LAKE.centre).setY(-0.35);
  lake.name = 'lake';
  group.add(lake);
  // trees: a ring of low-poly broadleaves and conifers, instanced
  const rng = mulberry32(17);
  const nTrees = quality === 'low' ? 70 : 140;
  const trunk = new THREE.CylinderGeometry(0.18, 0.28, 3, 6).translate(0, 1.5, 0);
  const crown = new THREE.IcosahedronGeometry(2.2, 1).translate(0, 4.4, 0);
  const cone = new THREE.ConeGeometry(1.8, 6, 7).translate(0, 5, 0);
  const trunks = new THREE.InstancedMesh(trunk, new THREE.MeshStandardMaterial({ color: 0x4a3a2c, roughness: 1 }), nTrees);
  const crowns = new THREE.InstancedMesh(crown, new THREE.MeshStandardMaterial({ color: 0x3e6a32, roughness: 0.9, flatShading: true }), nTrees);
  const cones = new THREE.InstancedMesh(cone, new THREE.MeshStandardMaterial({ color: 0x2c4a30, roughness: 0.9, flatShading: true }), nTrees);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  let nc = 0, nk = 0;
  for (let i = 0; i < nTrees; i++) {
    let x, z;
    do {
      const a = rng() * Math.PI * 2, r = 30 + rng() * 90;
      x = Math.cos(a) * r; z = Math.sin(a) * r;
    } while (Math.hypot(x - LAKE.centre.x, z - LAKE.centre.z) < LAKE.radius + 4 || (z > -4 && Math.abs(x) < 26));
    const k = 0.7 + rng() * 0.9;
    p.set(x, heightAt(x, z) - 0.2, z);
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rng() * 6);
    s.set(k, k * (0.8 + rng() * 0.5), k);
    m.compose(p, q, s);
    trunks.setMatrixAt(i, m);
    const tint = new THREE.Color().setHSL(0.24 + rng() * 0.08, 0.45, 0.22 + rng() * 0.1);
    if (rng() < 0.55) { crowns.setMatrixAt(nc, m); crowns.setColorAt(nc++, tint); }
    else { cones.setMatrixAt(nk, m); cones.setColorAt(nk++, tint.offsetHSL(0.03, 0, -0.06)); }
  }
  crowns.count = nc; cones.count = nk;
  for (const t of [trunks, crowns, cones]) { t.castShadow = true; t.receiveShadow = true; group.add(t); }
  // distant hills
  const hills = new THREE.Mesh(new THREE.CylinderGeometry(260, 260, 40, 64, 1, true), new THREE.MeshBasicMaterial({ color: 0x8d9e93, side: THREE.BackSide, fog: true }));
  const hp = hills.geometry.attributes.position;
  for (let i = 0; i < hp.count; i++) if (hp.getY(i) > 0) hp.setY(i, 2 + 14 * (noise1(Math.atan2(hp.getZ(i), hp.getX(i)) * 4, 9) * 0.5 + 0.5));
  hills.position.y = -10;
  group.add(hills);
  return { group, lake };
}

export function heightAt(x, z) {
  const r = Math.hypot(x, z);
  let y = noise1(x * 0.02, 1) * 1.2 + noise1(z * 0.025, 2) * 1.2 + noise1((x + z) * 0.008, 5) * 3 * clamp((r - 20) / 60, 0, 1);
  const dl = Math.hypot(x - LAKE.centre.x, z - LAKE.centre.z);
  y -= clamp((LAKE.radius + 3 - dl) / 3, 0, 1) * 1.2;
  return y;
}

/**
 * The perch: a mossy branch reaching in from the left, sized to the bird
 * (a robin's twig, an eagle's limb). It bends under the bird (a spring kicked
 * by landings and take-offs) and sways in the wind. perch.at(out) → the frame
 * on its top at the grip, offsetAlong (m) along it.
 */
export function createBranch({ scale = 1, at = new THREE.Vector3(0, 2, 0), seed = 5 } = {}) {
  const rng = mulberry32(seed);
  const group = new THREE.Group();
  group.name = 'branch';
  const pivot = new THREE.Group(); // the branch bends about its base, off to the left
  const inner = new THREE.Group();
  group.add(pivot);
  pivot.add(inner);
  group.position.copy(at);
  const L = 1.6 * scale;
  // the centre line: from the base (left, out of frame) to the tip, gently curved
  const pts = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    pts.push(new THREE.Vector3(-L * 0.75 + t * L * 1.2, Math.sin(t * 2.2) * 0.05 * scale - t * t * 0.08 * scale, Math.sin(t * 3.1 + 1) * 0.04 * scale));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  pivot.position.copy(pts[0]);
  inner.position.copy(pts[0]).negate();
  const r0 = 0.022 * scale;
  const segs = 80, rs = 12;
  const geo = new THREE.TubeGeometry(curve, segs, r0, rs, false);
  const pos = geo.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const v = new THREE.Vector3();
  const c = new THREE.Color();
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const ctr = curve.getPointAt(t);
    const k = 1.25 - 0.75 * t; // taper
    for (let j = 0; j <= rs; j++) {
      const idx = i * (rs + 1) + j;
      v.fromBufferAttribute(pos, idx).sub(ctr);
      // bark: knobbly
      const bump = 1 + 0.08 * noise1(t * 40 + j * 0.7, 3) + 0.05 * noise1(t * 120, 7);
      v.multiplyScalar(k * bump).add(ctr);
      pos.setXYZ(idx, v.x, v.y, v.z);
      const moss = Math.max(0, (v.y - ctr.y) / (r0 * k)) * (0.5 + 0.5 * noise1(t * 25, 13));
      c.setRGB(0.24 + 0.05 * noise1(t * 60 + j, 2), 0.18 + 0.03 * noise1(t * 50, 4), 0.12, THREE.SRGBColorSpace);
      c.lerp(new THREE.Color(0x4a5a26), clamp(moss * 0.6, 0, 0.55));
      col.set([c.r, c.g, c.b], idx * 3);
    }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const bark = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 });
  const mesh = new THREE.Mesh(geo, bark);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  inner.add(mesh);
  // side twigs with leaves
  const leafGeo = new THREE.BufferGeometry();
  {
    const s = 0.05 * scale;
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.quadraticCurveTo(s * 0.5, s * 0.6, 0, s * 1.6);
    shape.quadraticCurveTo(-s * 0.5, s * 0.6, 0, 0);
    leafGeo.copy(new THREE.ShapeGeometry(shape, 4));
  }
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x5d8a3a, roughness: 0.7, side: THREE.DoubleSide });
  const nTw = 5;
  const leaves = new THREE.InstancedMesh(leafGeo, leafMat, nTw * 9);
  // (the leafy side twigs: hidden in the Lab look, whose twig is bare)
  const extras = [leaves];
  let li = 0;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let k = 0; k < nTw; k++) {
    const t = 0.12 + 0.8 * (k / nTw) + rng() * 0.05;
    if (Math.abs(t - 0.62) < 0.12) continue; // keep the perch clear
    const p0 = curve.getPointAt(t);
    const dir = new THREE.Vector3(0.4 + rng() * 0.5, 0.5 + rng() * 0.6, (rng() - 0.5) * 1.6).normalize();
    const len = (0.18 + rng() * 0.22) * scale;
    const tw = new THREE.CatmullRomCurve3([p0, p0.clone().addScaledVector(dir, len * 0.5).add(new THREE.Vector3(0, 0.02 * scale, 0)), p0.clone().addScaledVector(dir, len)]);
    const tg = new THREE.TubeGeometry(tw, 8, r0 * 0.28, 5, false);
    const twig = new THREE.Mesh(tg, new THREE.MeshStandardMaterial({ color: 0x4a3a2a, roughness: 0.9 }));
    twig.castShadow = true;
    inner.add(twig);
    extras.push(twig);
    for (let j = 0; j < 9 && li < leaves.count; j++) {
      const u = 0.35 + 0.65 * (j / 8);
      const lp = tw.getPoint(u);
      e.set(rng() * 2 - 1, rng() * 6, rng() * 2 - 1);
      q.setFromEuler(e);
      const ls = 0.7 + rng() * 0.7;
      m.compose(lp, q, new THREE.Vector3(ls, ls, ls));
      leaves.setMatrixAt(li, m);
      leaves.setColorAt(li++, new THREE.Color().setHSL(0.24 + rng() * 0.06, 0.45, 0.3 + rng() * 0.12));
    }
  }
  leaves.count = li;
  leaves.castShadow = true;
  inner.add(leaves);

  // sway: a spring on the bend angle (about the base), wind on top
  const spring = new Spring(1.6 / Math.sqrt(scale), 0.18);
  const springSide = new Spring(1.3 / Math.sqrt(scale), 0.2);
  let load = 0;
  let t = 0;
  const gripT = 0.62;
  const tmp = new THREE.Vector3(), up = new THREE.Vector3(), tan = new THREE.Vector3();
  const perch = {
    offsetAlong: 0,
    radiusAt: (tt) => r0 * (1.25 - 0.75 * tt),
    /** the perch frame at the grip (world): point on top, up, tangent, radius */
    at(out) {
      group.updateMatrixWorld(true);
      const tt = clamp(gripT + perch.offsetAlong / curve.getLength(), 0.15, 0.95);
      const r = perch.radiusAt(tt);
      curve.getPointAt(tt, tmp);
      curve.getTangentAt(tt, tan);
      up.set(0, 1, 0).addScaledVector(tan, -tan.y).normalize();
      out.point.copy(tmp).addScaledVector(up, r).applyMatrix4(inner.matrixWorld);
      out.tangent.copy(tan).transformDirection(inner.matrixWorld);
      out.up.copy(up).transformDirection(inner.matrixWorld);
      out.radius = r;
      return out;
    },
  };
  return {
    group,
    perch,
    curve,
    scale,
    extras,
    /** a push down (kg × something): landings, take-offs */
    push(strength) {
      spring.kick(-strength);
      springSide.kick((rng() - 0.5) * strength * 0.5);
    },
    setLoad(kg) {
      load = kg;
    },
    update(dt, wind = 1) {
      t += dt;
      const gust = (noise1(t * 0.35, 3) * 0.6 + noise1(t * 1.7, 8) * 0.25) * 0.012 * wind;
      const sag = -load * 0.02 / Math.pow(scale, 2.2);
      const a = spring.step(sag + gust, dt);
      const b = springSide.step(noise1(t * 0.5, 5) * 0.01 * wind, dt);
      pivot.rotation.set(b, 0, clamp(a, -0.2, 0.2));
    },
  };
}
