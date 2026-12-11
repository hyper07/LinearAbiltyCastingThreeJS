/**
 * Bayline's world: a heightfield island — hills and ridges for the touge,
 * a carved bay with water, a flat city plateau — with a closed road spline
 * draped over it as an asphalt ribbon, pines on the grass, gems along the
 * route and the city's blocks. `heightAt` and `road.dist` are the CPU side
 * the car rides on (the same maths the ribbon is built from), so the car sits
 * exactly on the road the eye sees.
 */
import * as THREE from 'three';

function hash(x, z) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function noise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}
function fbm(x, z) {
  return noise(x, z) * 0.62 + noise(x * 2.13 + 7.3, z * 2.13 + 3.1) * 0.26 + noise(x * 4.7 + 11.7, z * 4.7 + 19.3) * 0.12;
}

/** The city plateau and the carved bay, in world metres. */
export const CITY = { x: 92, z: 62, r: 46 };
export const BAY = { x: -165, z: -145, r: 96 };
export const WATER_Y = 0.55;

export function heightAt(x, z) {
  let h = fbm(x * 0.011, z * 0.011) * 26 - 7;
  // ridges, for the touge feel
  h += Math.max(0, fbm(x * 0.004 + 31, z * 0.004 + 17) - 0.55) * 46;
  // the bay: carve below the waterline
  const db = Math.hypot(x - BAY.x, z - BAY.z);
  h -= Math.max(0, 1 - db / BAY.r) ** 1.6 * 22;
  // the city: flatten to a plateau
  const dc = Math.hypot(x - CITY.x, z - CITY.z);
  const t = THREE.MathUtils.clamp(1 - (dc - CITY.r * 0.55) / (CITY.r * 0.45), 0, 1);
  return h * (1 - t) + 2.4 * t;
}

/** The road's control points: a closed loop through the hills, past the city. */
const CTRL = [
  [0, -150], [70, -130], [130, -70], [120, 10], [60, 40], [20, 90],
  [-50, 120], [-120, 80], [-150, 0], [-110, -80], [-40, -140],
];
export const ROAD_HALF = 4.6;

export function createRoad() {
  const pts = CTRL.map(([x, z]) => new THREE.Vector3(x, 0, z));
  const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal');
  const samples = curve.getSpacedPoints(260);
  samples.pop(); // closed: the last equals the first
  const dist = (x, z) => {
    let best = Infinity;
    for (const s of samples) {
      const d = (s.x - x) * (s.x - x) + (s.z - z) * (s.z - z);
      if (d < best) best = d;
    }
    return Math.sqrt(best);
  };
  return { samples, dist, curve };
}
/** The ribbon draped on the terrain, the dashes, the scatter, the gems. */
export function createWorld(scene, road) {
  const group = new THREE.Group();
  scene.add(group);

  // ── the ground ──
  const SIZE = 400, SEG = 140;
  const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const grass = new THREE.Color(0x6fae5c), grass2 = new THREE.Color(0x8cc46e);
  const rock = new THREE.Color(0x8d8578), sand = new THREE.Color(0xd8c491);
  const cityC = new THREE.Color(0xb9b4ac);
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = heightAt(x, z);
    pos.setY(i, h);
    const slope = Math.abs(heightAt(x + 2, z) - h) + Math.abs(heightAt(x, z + 2) - h);
    if (h < WATER_Y + 1.1) tmp.copy(sand);
    else if (slope > 2.6) tmp.copy(rock);
    else if (Math.hypot(x - CITY.x, z - CITY.z) < CITY.r * 0.9) tmp.copy(cityC);
    else tmp.copy(grass).lerp(grass2, fbm(x * 0.05 + 3, z * 0.05 + 9));
    col.set([tmp.r, tmp.g, tmp.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const ground = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
  ground.receiveShadow = true;
  group.add(ground);

  // ── the water ──
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(SIZE, SIZE),
    new THREE.MeshLambertMaterial({ color: 0x2f6fb8, transparent: true, opacity: 0.92 }),
  );
  water.rotation.x = -Math.PI / 2;
  water.position.y = WATER_Y;
  group.add(water);

  // ── the road ribbon ──
  // Five vertices across, each sampled from the exact height: with only the two
  // edges, the coarser ground mesh poked through the asphalt on every crest.
  const n = road.samples.length;
  const ACROSS = [-1, -0.5, 0, 0.5, 1];
  const W = ACROSS.length;
  const rPos = [], rCol = [], rIdx = [];
  const asphalt = new THREE.Color(0x43464c), edge = new THREE.Color(0x5a5d63);
  for (let i = 0; i < n; i++) {
    const s = road.samples[i];
    const nx = road.samples[(i + 1) % n], px = road.samples[(i - 1 + n) % n];
    const tx = nx.x - px.x, tz = nx.z - px.z;
    const tl = Math.hypot(tx, tz) || 1;
    const lx = tz / tl, lz = -tx / tl; // left of travel
    for (const side of ACROSS) {
      const ex = s.x + lx * ROAD_HALF * side, ez = s.z + lz * ROAD_HALF * side;
      rPos.push(ex, heightAt(ex, ez) + 0.16, ez);
      const c = Math.abs(side) === 1 ? edge : asphalt;
      rCol.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < n; i++) {
    const row = i * W, next = ((i + 1) % n) * W;
    for (let j = 0; j < W - 1; j++) {
      const a = row + j, b = row + j + 1, c = next + j, d = next + j + 1;
      rIdx.push(a, c, b, b, c, d);
    }
  }
  const rGeo = new THREE.BufferGeometry();
  rGeo.setAttribute('position', new THREE.Float32BufferAttribute(rPos, 3));
  rGeo.setAttribute('color', new THREE.Float32BufferAttribute(rCol, 3));
  rGeo.setIndex(rIdx);
  rGeo.computeVertexNormals();
  const ribbon = new THREE.Mesh(rGeo, new THREE.MeshLambertMaterial({
    vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  }));
  ribbon.receiveShadow = true;
  group.add(ribbon);

  // centre dashes
  const dashGeo = new THREE.BoxGeometry(0.34, 0.06, 2.2);
  const dashMat = new THREE.MeshLambertMaterial({ color: 0xe8d878 });
  const dashes = new THREE.InstancedMesh(dashGeo, dashMat, Math.floor(n / 3));
  const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), at = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  const up = new THREE.Vector3(0, 1, 0);
  let di = 0;
  for (let i = 0; i < n; i += 3) {
    const s = road.samples[i], nx = road.samples[(i + 1) % n];
    at.set(s.x, heightAt(s.x, s.z) + 0.2, s.z);
    q.setFromAxisAngle(up, Math.atan2(nx.x - s.x, nx.z - s.z));
    mtx.compose(at, q, one);
    dashes.setMatrixAt(di++, mtx);
  }
  dashes.count = di;
  group.add(dashes);
  // ── pines on the grass, off the road and out of the city ──
  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.22, 1.4, 5);
  const coneGeo = new THREE.ConeGeometry(1.1, 3.4, 6);
  const trunkMat = new THREE.MeshLambertMaterial({ color: 0x7a5a3a });
  const coneMat = new THREE.MeshLambertMaterial({ color: 0x2e6e46, flatShading: true });
  const TREES = 300;
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, TREES);
  const cones = new THREE.InstancedMesh(coneGeo, coneMat, TREES);
  let ti = 0;
  for (let i = 0; i < TREES * 6 && ti < TREES; i++) {
    const x = (hash(i * 3.1, 7.7) - 0.5) * SIZE * 0.94;
    const z = (hash(9.3, i * 2.7) - 0.5) * SIZE * 0.94;
    const h = heightAt(x, z);
    if (h < WATER_Y + 1.4 || road.dist(x, z) < 8) continue;
    if (Math.hypot(x - CITY.x, z - CITY.z) < CITY.r) continue;
    const s = 0.7 + hash(i, i) * 0.8;
    q.identity();
    mtx.compose(at.set(x, h + 0.7 * s, z), q, one.set(s, s, s));
    trunks.setMatrixAt(ti, mtx);
    mtx.compose(at.set(x, h + 2.6 * s, z), q, one.set(s, s, s));
    cones.setMatrixAt(ti, mtx);
    one.set(1, 1, 1);
    ti++;
  }
  trunks.count = cones.count = ti;
  trunks.castShadow = cones.castShadow = true;
  group.add(trunks, cones);

  // ── the city's blocks, with a lit window band each ──
  const blockMats = [0xc8b8a8, 0xa8b8c8, 0xd8c8b0, 0x98a8b8, 0xe0d0b8].map((c) => new THREE.MeshLambertMaterial({ color: c }));
  const winMat = new THREE.MeshLambertMaterial({ color: 0xf6e8b0, emissive: 0x8a6a20 });
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + hash(i, 3) * 0.7;
    const r = CITY.r * (0.25 + hash(i, 9) * 0.6);
    const x = CITY.x + Math.cos(a) * r, z = CITY.z + Math.sin(a) * r;
    if (road.dist(x, z) < 8) continue;
    const w = 5 + hash(i, 5) * 6, d = 5 + hash(i, 6) * 6, h = 7 + hash(i, 7) * 20;
    const y = heightAt(x, z);
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), blockMats[i % blockMats.length]);
    b.position.set(x, y + h / 2, z);
    b.castShadow = b.receiveShadow = true;
    group.add(b);
    const win = new THREE.Mesh(new THREE.BoxGeometry(w * 0.7, h * 0.16, d * 1.02), winMat);
    win.position.set(x, y + h * 0.62, z);
    group.add(win);
  }

  // ── the gems: along the route, one in the city, one at the bay ──
  const gemGeo = new THREE.OctahedronGeometry(0.62, 0);
  const gemMat = new THREE.MeshLambertMaterial({ color: 0x58d8c8, emissive: 0x14605a });
  const gems = [];
  const gemSpots = [];
  // On the asphalt, a lane either side of the centre line in turn, so a car
  // that keeps to the road can pick them all up.
  for (let i = 0; i < 11; i++) {
    const k = Math.floor((i / 11) * n + 7) % n;
    const s = road.samples[k], nx = road.samples[(k + 1) % n];
    const tl = Math.hypot(nx.x - s.x, nx.z - s.z) || 1;
    const lx = (nx.z - s.z) / tl, lz = -(nx.x - s.x) / tl;
    const lane = i % 2 ? 2 : -2;
    gemSpots.push([s.x + lx * lane, s.z + lz * lane]);
  }
  gemSpots.push([CITY.x + 8, CITY.z + 6], [BAY.x + 60, BAY.z + 62]);
  for (const [x, z] of gemSpots) {
    const y = Math.max(heightAt(x, z), WATER_Y) + 1.5;
    const mesh = new THREE.Mesh(gemGeo, gemMat);
    mesh.position.set(x, y, z);
    mesh.scale.set(0.7, 1.1, 0.7);
    mesh.castShadow = true;
    group.add(mesh);
    gems.push({ mesh, taken: false, base: y, phase: Math.random() * 6 });
  }

  // ── clouds ──
  const clouds = new THREE.Group();
  const cloudMat = new THREE.MeshBasicMaterial({ color: 0xfdfbf6 });
  for (let i = 0; i < 10; i++) {
    const g = new THREE.Group();
    const k = 4 + Math.floor(hash(i, 11) * 3);
    for (let j = 0; j < k; j++) {
      const r = 3 + hash(i, j) * 4;
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), cloudMat);
      m.position.set((j - k / 2) * r * 1.1, hash(j, i) * 1.6, hash(i, j + 3) * 2);
      m.scale.y = 0.45;
      g.add(m);
    }
    g.position.set(-180 + i * 38 + hash(i, 2) * 16, 42 + hash(i, 4) * 22, -160 + hash(i, 5) * 260);
    clouds.add(g);
  }
  scene.add(clouds);

  return {
    group,
    gems,
    clouds,
    update(t, dt) {
      for (const g of gems) {
        if (g.taken) continue;
        g.mesh.rotation.y = t * 2 + g.phase;
        g.mesh.position.y = g.base + Math.sin(t * 1.7 + g.phase) * 0.16;
      }
      clouds.position.x += dt * 0.5;
      if (clouds.position.x > 120) clouds.position.x = -120;
    },
    reset() {
      for (const g of gems) { g.taken = false; g.mesh.visible = true; }
    },
  };
}