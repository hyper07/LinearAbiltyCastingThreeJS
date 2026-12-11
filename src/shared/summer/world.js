/**
 * Summer Afternoon's village: a procedural low-poly seaside suburb in the
 * pastel of vlucendo's demo — a road with a crosswalk and a gate at the top
 * of the hill, sidewalks, houses with prismatic roofs, lamp posts with sagging
 * wires, palms, trees, bushes, rocks, domed hills and chunky cream clouds.
 * Everything is flat-shaded Lambert under one warm shadow-casting sun, which
 * is what gives the reference its soft baked look.
 *
 * `colliders` (circles in xz) push the player out of the solids; `clouds`
 * drift and wrap. Postcard spots and pedestrian waypoints live in collect.js
 * and npcs.js, placed against the landmarks built here.
 */
import * as THREE from 'three';

/** Where the player may walk: the road plus a margin of grass on each side. */
export const BOUNDS = { minX: -15, maxX: 15, minZ: -64, maxZ: 42 };
/** Road half width and the z it runs over (the crosswalk sits at CROSSWALK_Z). */
export const ROAD = { half: 3.5, zMin: -66, zMax: 44, crosswalkZ: -38 };

const lambert = (color, opts) => new THREE.MeshLambertMaterial({ color, ...opts });

/** A faint grain so no surface reads as flat plastic: near-white noise multiplied by the colour. */
let grainTex = null;
function grain(repeatX, repeatY) {
  if (!grainTex) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    const img = g.createImageData(128, 128);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = 230 + Math.floor(Math.random() * 26);
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    grainTex = new THREE.CanvasTexture(c);
    grainTex.wrapS = grainTex.wrapT = THREE.RepeatWrapping;
  }
  const t = grainTex.clone();
  t.repeat.set(repeatX, repeatY);
  t.needsUpdate = true;
  return t;
}

/** A soft dark disc under the solids: the baked contact shadow the reference paints in. */
let aoTex = null;
function contactShadow(r) {
  if (!aoTex) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(32, 32, 4, 32, 32, 32);
    grad.addColorStop(0, 'rgba(30,42,30,0.45)');
    grad.addColorStop(1, 'rgba(30,42,30,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    aoTex = new THREE.CanvasTexture(c);
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2), new THREE.MeshBasicMaterial({ map: aoTex, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.025;
  return m;
}

function box(w, h, d, color, x = 0, y = 0, z = 0, flat = false) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lambert(color, flat ? { flatShading: true } : undefined));
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function blob(r, color, x, y, z, detail = 0) {
  const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, detail), lambert(color, { flatShading: true }));
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** A triangular prism roof: a three-sided cylinder laid on its side, apex up. */
function prismRoof(w, d, h, color) {
  const geo = new THREE.CylinderGeometry(w * 0.62, w * 0.62, d * 1.04, 3, 1);
  geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, lambert(color, { flatShading: true }));
  m.scale.y = h / (w * 0.62 * 1.5);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function house(spec, colliders) {
  const { w, d, h, wall, roof, windows = 2, awning = false, chimney = false } = spec;
  const g = new THREE.Group();
  const walls = box(w, h, d, wall, 0, h / 2, 0);
  walls.material = lambert(wall, { map: grain(2, 1) });
  g.add(walls);
  const r = prismRoof(w, d, w * 0.42, roof);
  r.material = lambert(roof, { map: grain(2, 1), flatShading: true });
  r.position.y = h;
  g.add(r);
  // windows and a door on the front (+z), dark glass slightly proud of the wall
  const rows = h > 4.4 ? 2 : 1;
  for (let row = 0; row < rows; row++) {
    for (let i = 0; i < windows; i++) {
      const x = (i - (windows - 1) / 2) * (w / (windows + 0.6));
      g.add(box(w / (windows + 1.4), h / (rows + 0.9), 0.08, 0x3c4c54, x, h * (0.32 + row * 0.42), d / 2 + 0.02));
    }
  }
  g.add(box(0.7, 1.3, 0.08, 0x6a4a38, w / (windows + 0.6) + 0.1, 0.65, d / 2 + 0.02));
  if (awning) {
    const aw = box(w * 0.7, 0.06, 0.9, 0xc05858, 0, h * 0.52, d / 2 + 0.45);
    aw.rotation.x = 0.28;
    g.add(aw);
  }
  if (chimney) g.add(box(0.4, 1.1, 0.4, 0x8a6a58, w * 0.25, h + w * 0.3, 0));
  const ao = contactShadow(Math.max(w, d) * 0.8);
  ao.position.y = 0.03;
  g.add(ao);
  g.position.set(spec.x, 0, spec.z);
  g.rotation.y = spec.rot;
  colliders.push({ x: spec.x, z: spec.z, r: Math.max(w, d) * 0.62 });
  return g;
}

function lampPost(x, z, towardRoad) {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 4.4, 6), lambert(0x62665c));
  pole.position.y = 2.2;
  pole.castShadow = true;
  g.add(pole);
  const arm = box(0.08, 0.08, 1.1, 0x62665c, 0, 4.3, towardRoad * 0.5);
  g.add(arm);
  const head = box(0.34, 0.12, 0.6, 0x4c5048, 0, 4.24, towardRoad * 1.05);
  head.material = lambert(0x4c5048, { emissive: 0x2a2416 });
  g.add(head);
  g.add(contactShadow(0.7));
  g.position.set(x, 0, z);
  return { group: g, head: new THREE.Vector3(x, 4.24, z + towardRoad * 1.05) };
}

function palm(x, z, colliders) {
  const g = new THREE.Group();
  let px = 0, py = 0;
  for (let i = 0; i < 5; i++) {
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.11 - i * 0.012, 0.14 - i * 0.012, 0.85, 6), lambert(0x8a6a48));
    px += 0.09 * i * 0.35;
    seg.position.set(px, py + 0.42, 0);
    seg.rotation.z = -0.06 * i;
    seg.castShadow = true;
    g.add(seg);
    py += 0.78;
  }
  for (let i = 0; i < 7; i++) {
    const frond = new THREE.Mesh(new THREE.ConeGeometry(0.16, 1.9, 4), lambert(0x2e8b57, { flatShading: true }));
    const a = (i / 7) * Math.PI * 2;
    frond.position.set(px + Math.cos(a) * 0.8, py + 0.28, Math.sin(a) * 0.8);
    frond.rotation.set(Math.sin(a) * 1.25, 0, Math.cos(a) * -1.25);
    frond.castShadow = true;
    g.add(frond);
  }
  g.position.set(x, 0, z);
  colliders.push({ x, z, r: 0.45 });
  g.add(contactShadow(1.1));
  return g;
}

function tree(x, z, scale, colliders) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12 * scale, 0.17 * scale, 1.3 * scale, 6), lambert(0x7a5a40));
  trunk.position.y = 0.65 * scale;
  trunk.castShadow = true;
  g.add(trunk);
  const greens = [0x2e7d5b, 0x35906a, 0x1d6b52, 0x4aa06a];
  const c = greens[Math.floor(Math.random() * greens.length)];
  g.add(blob(1.05 * scale, c, 0, 1.75 * scale, 0));
  g.add(blob(0.7 * scale, c, 0.5 * scale, 1.45 * scale, 0.3 * scale));
  g.add(blob(0.62 * scale, c, -0.45 * scale, 1.5 * scale, -0.3 * scale));
  g.position.set(x, 0, z);
  colliders.push({ x, z, r: 0.5 * scale });
  g.add(contactShadow(1.5 * scale));
  return g;
}

function cloud(x, y, z, s) {
  const g = new THREE.Group();
  const n = 4 + Math.floor(Math.random() * 3);
  for (let i = 0; i < n; i++) {
    const r = (0.9 + Math.random() * 1.1) * s;
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), lambert(0xf3e8d2));
    m.position.set((i - n / 2) * r * 1.15 + Math.random() * s, Math.random() * s * 0.7, Math.random() * s * 0.8);
    m.scale.y = 0.72;
    g.add(m);
  }
  g.position.set(x, y, z);
  return g;
}

/** Builds the whole village into `scene`; returns colliders, clouds and the gate. */
export function createWorld(scene) {
  const colliders = [];
  const root = new THREE.Group();
  scene.add(root);

  // ── sky: a gradient dome, cream at the horizon under blue ──
  const skyGeo = new THREE.SphereGeometry(260, 24, 16);
  const pos = skyGeo.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const top = new THREE.Color(0x3f97d4), mid = new THREE.Color(0x8ec8e8), low = new THREE.Color(0xf4ecd8);
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const t = THREE.MathUtils.clamp(pos.getY(i) / 260, 0, 1);
    if (t < 0.02) tmp.copy(low).lerp(mid, t / 0.02);
    else tmp.copy(mid).lerp(top, (t - 0.02) / 0.98);
    col.set([tmp.r, tmp.g, tmp.b], i * 3);
  }
  skyGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const sky = new THREE.Mesh(skyGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false }));
  root.add(sky);

  // ── ground, road, sidewalks, markings ──
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(420, 420), lambert(0x74b060, { map: grain(60, 60) }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  root.add(ground);

  const roadLen = ROAD.zMax - ROAD.zMin;
  const roadMid = (ROAD.zMax + ROAD.zMin) / 2;
  const road = new THREE.Mesh(new THREE.PlaneGeometry(ROAD.half * 2, roadLen), lambert(0xa9ada8, { map: grain(2, 30) }));
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0.01, roadMid);
  road.receiveShadow = true;
  root.add(road);
  for (const side of [-1, 1]) {
    const walk = new THREE.Mesh(new THREE.PlaneGeometry(1.5, roadLen), lambert(0xcfc9b6, { map: grain(1, 30) }));
    walk.rotation.x = -Math.PI / 2;
    walk.position.set(side * (ROAD.half + 0.75), 0.02, roadMid);
    walk.receiveShadow = true;
    root.add(walk);
  }
  for (const side of [-1, 1]) {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.09, roadLen), lambert(0xe8e4d6));
    curb.position.set(side * (ROAD.half + 0.08), 0.045, roadMid);
    curb.receiveShadow = true;
    root.add(curb);
  }
  // centre dashes and the crosswalk, one instanced mesh each
  const dashGeo = new THREE.BoxGeometry(0.16, 0.02, 1.7);
  const dashMat = lambert(0xf2efe2);
  const dashes = new THREE.InstancedMesh(dashGeo, dashMat, 24);
  const mtx = new THREE.Matrix4();
  for (let i = 0; i < 24; i++) {
    mtx.makeTranslation(0, 0.03, ROAD.zMin + 4 + i * 4.6);
    dashes.setMatrixAt(i, mtx);
  }
  root.add(dashes);
  const stripes = new THREE.InstancedMesh(new THREE.BoxGeometry(0.52, 0.02, 2.4), lambert(0xf2efe2), 9);
  for (let i = 0; i < 9; i++) {
    mtx.makeTranslation(-2.8 + i * 0.7, 0.03, ROAD.crosswalkZ);
    stripes.setMatrixAt(i, mtx);
  }
  root.add(stripes);

  // ── houses ──
  const houseSpecs = [
    { x: -11, z: -14, w: 6.5, d: 5, h: 4.6, wall: 0xc9a0a4, roof: 0xb85058, rot: Math.PI / 2, windows: 2, chimney: true },
    { x: -12, z: -2, w: 5.5, d: 4.5, h: 4.2, wall: 0xc9a0a4, roof: 0xb85058, rot: Math.PI / 2, windows: 2 },
    { x: -11.5, z: -30, w: 6, d: 5, h: 4.4, wall: 0xd8c8a8, roof: 0xa84848, rot: Math.PI / 2, windows: 2, chimney: true },
    { x: 11, z: -16, w: 6, d: 5, h: 5.2, wall: 0xe4d4b4, roof: 0xd87050, rot: -Math.PI / 2, windows: 2, awning: true },
    { x: 12, z: -28, w: 6.5, d: 5.5, h: 4.8, wall: 0xe4d4b4, roof: 0xd87050, rot: -Math.PI / 2, windows: 3, chimney: true },
    { x: 10.5, z: -6, w: 3.5, d: 3, h: 2.6, wall: 0xb8a890, roof: 0x8898b0, rot: -Math.PI / 2, windows: 1 },
  ];
  for (const spec of houseSpecs) root.add(house(spec, colliders));

  // ── lamp posts with sagging wires down both sides ──
  const wires = [];
  for (const side of [-1, 1]) {
    let prev = null;
    for (let z = 30; z >= -60; z -= 12) {
      const post = lampPost(side * 4.7, z, -side);
      root.add(post.group);
      colliders.push({ x: side * 4.7, z, r: 0.22 });
      if (prev) wires.push([prev, post.head]);
      prev = post.head;
    }
  }
  const wireMat = lambert(0x55584f);
  for (const [a, b] of wires) {
    const mid = a.clone().lerp(b, 0.5);
    mid.y -= 0.7;
    const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
    root.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.016, 4), wireMat));
  }

  // ── planting: palms, trees, bushes, rocks ──
  root.add(palm(-9.5, -6, colliders));
  root.add(palm(-8.6, -9.5, colliders));
  root.add(palm(9.4, 8, colliders));
  const treeSpots = [
    [-7.5, -22, 1.1], [-8.2, 6, 1.0], [7.6, -10, 1.15], [8.4, 2, 0.9], [-7.8, 16, 1.05],
    [7.8, 20, 1.1], [-13, -44, 1.2], [13.5, -42, 1.15], [-6.8, -50, 1.0], [7.2, -52, 1.05],
    [-14.5, 24, 1.2], [14, 30, 1.1],
  ];
  for (const [x, z, s] of treeSpots) root.add(tree(x, z, s, colliders));
  for (let i = 0; i < 26; i++) {
    const side = i % 2 ? 1 : -1;
    const z = -58 + i * 3.6 + Math.random() * 2;
    const x = side * (5.9 + Math.random() * 1.6);
    root.add(blob(0.45 + Math.random() * 0.5, 0x1d6b52, x, 0.3, z));
  }
  for (const [x, z, s] of [[8.5, 14, 1.1], [9.6, 15.2, 0.7], [-8.8, 24, 1.0], [6.9, -44, 0.9]]) {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), lambert(0xb8b4a8, { flatShading: true }));
    rock.position.set(x, s * 0.5, z);
    rock.rotation.set(Math.random(), Math.random() * 3, Math.random());
    rock.castShadow = rock.receiveShadow = true;
    root.add(rock);
    const ao = contactShadow(s * 1.7);
    ao.position.set(x, 0.03, z);
    root.add(ao);
    colliders.push({ x, z, r: s * 0.9 });
  }

  // ── hills doming the horizon, and the gate at the top of the road ──
  for (const [x, z, r, sy, c] of [
    [0, -96, 36, 0.3, 0x6aa860], [-48, -64, 28, 0.3, 0x74b068], [50, -46, 26, 0.3, 0x74b068],
    [-42, 22, 22, 0.26, 0x7ab86a], [46, 12, 20, 0.26, 0x7ab86a], [0, 84, 28, 0.3, 0x6aa860],
  ]) {
    const hill = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), lambert(c));
    hill.scale.y = sy;
    hill.position.set(x, 0, z);
    hill.receiveShadow = true;
    root.add(hill);
  }
  const gate = new THREE.Group();
  for (const side of [-1, 1]) gate.add(box(0.22, 1.5, 0.22, 0xc8b898, side * 1.5, 0.75, 0));
  gate.add(box(3.4, 0.24, 0.12, 0xc8b898, 0, 1.1, 0));
  gate.add(box(0.9, 0.5, 0.06, 0xe8e0cc, 0, 1.55, 0));
  gate.position.set(0, 0, -62);
  root.add(gate);
  colliders.push({ x: -1.5, z: -62, r: 0.3 }, { x: 1.5, z: -62, r: 0.3 });

  // ── clouds, drifting and wrapping ──
  const clouds = new THREE.Group();
  for (let i = 0; i < 9; i++) {
    const c = cloud(-120 + i * 30 + Math.random() * 10, 14 + Math.random() * 10, -110 + Math.random() * 170, 3 + Math.random() * 3);
    clouds.add(c);
  }
  root.add(clouds);

  return { root, colliders, clouds };
}