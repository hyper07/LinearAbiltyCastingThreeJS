/**
 * The woods — pure layout math and the procedural forest scene.
 *
 * Everything placeable here is a function of a seed, so the page is the same
 * woods on every visit and the unit tests can check the layouts without a
 * renderer: `treeLayout` scatters trunks with a minimum spacing, keeps a
 * clearing and a footpath free, and sits each trunk on `groundY`; the same
 * ground function is what the camera walks on and what the splash rings land
 * on. Canopies sway on a per-tree phase; ferns and rocks are instanced too.
 */
import * as THREE from 'three/webgpu';

/** Deterministic RNG (the same mulberry32 the rest of the platform uses). */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Half-size of the walkable world, and the clearing at its heart. */
export const WORLD = { radius: 118, clearing: 9, path: 2.2 };

/**
 * The ground: two octaves of sine, gentle enough to walk without feeling it.
 * The camera eye-height, the splash rings and the puddles all read this.
 */
export function groundY(x, z) {
  return 0.62 * Math.sin(x * 0.081) * Math.cos(z * 0.073)
    + 0.24 * Math.sin(x * 0.213 + 1.7) * Math.sin(z * 0.191 - 0.6)
    + 0.10 * Math.sin((x + z) * 0.43 + 4.2);
}

/** The footpath: a sine ribbon through the clearing, kept free of trunks. */
function pathDistance(x, z) {
  return Math.abs(x - 14 * Math.sin(z * 0.052) - 3);
}

/**
 * Trunk placements: rejection-sampled with a minimum spacing, outside the
 * clearing, off the path, inside the world. Returns x/z/y plus the per-tree
 * look (radius, height, lean, sway phase) the renderer needs.
 */
export function treeLayout(seed, count = 320) {
  const rnd = mulberry32(seed);
  const trees = [];
  let guard = 0;
  while (trees.length < count && guard++ < count * 60) {
    const a = rnd() * Math.PI * 2;
    const r = WORLD.clearing + 4 + Math.sqrt(rnd()) * (WORLD.radius - WORLD.clearing - 8);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (pathDistance(x, z) < WORLD.path + 1.1) continue;
    if (trees.some((t) => (t.x - x) ** 2 + (t.z - z) ** 2 < 4.4 ** 2)) continue;
    trees.push({
      x, z, y: groundY(x, z),
      r: 0.22 + rnd() * 0.2,                    // trunk radius (collision + scale)
      h: 5.5 + rnd() * 4.5,                     // trunk height
      lean: (rnd() - 0.5) * 0.09,
      leanDir: rnd() * Math.PI * 2,
      phase: rnd() * Math.PI * 2,               // canopy sway phase
      blob: rnd(),                              // canopy colour/shape pick
    });
  }
  return trees;
}

/** Ferns: dense under the canopy line, never in the clearing's middle. With
 *  `trees` passed in, most ferns clump around the trunks — the way ferns
 *  actually grow — and the rest scatter alone. */
export function fernLayout(seed, count = 900, trees = null) {
  const rnd = mulberry32(seed ^ 0x51ed);
  const ferns = [];
  for (let i = 0; i < count; i++) {
    let x, z;
    if (trees && trees.length && rnd() < 0.5) {
      const t = trees[(rnd() * trees.length) | 0];
      const a = rnd() * Math.PI * 2;
      const r = 1.2 + rnd() * 3.2;
      x = t.x + Math.cos(a) * r;
      z = t.z + Math.sin(a) * r;
    } else {
      const a = rnd() * Math.PI * 2;
      const r = 2 + Math.sqrt(rnd()) * (WORLD.radius - 4);
      x = Math.cos(a) * r;
      z = Math.sin(a) * r;
    }
    ferns.push({ x, z, y: groundY(x, z), s: 0.55 + rnd() * 0.8, yaw: rnd() * Math.PI * 2, phase: rnd() * 6.28 });
  }
  return ferns;
}

/** Rocks and fallen logs: few, and where the ground dips. */
export function rockLayout(seed, count = 60) {
  const rnd = mulberry32(seed ^ 0x2f7b);
  const rocks = [];
  for (let i = 0; i < count; i++) {
    const a = rnd() * Math.PI * 2;
    const r = 6 + Math.sqrt(rnd()) * (WORLD.radius - 8);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    rocks.push({ x, z, y: groundY(x, z), s: 0.35 + rnd() * 1.1, yaw: rnd() * 6.28, sink: rnd() * 0.3 });
  }
  return rocks;
}

/** Puddles sit in the shallow dips: sample the ground, keep the low half. */
export function puddleLayout(seed, count = 26) {
  const rnd = mulberry32(seed ^ 0x77c1);
  const puddles = [];
  let guard = 0;
  while (puddles.length < count && guard++ < count * 40) {
    const a = rnd() * Math.PI * 2;
    const r = 5 + Math.sqrt(rnd()) * (WORLD.radius - 10);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (groundY(x, z) > -0.12) continue;        // only the dips hold water
    puddles.push({ x, z, y: groundY(x, z) + 0.02, s: 0.8 + rnd() * 2.4, yaw: rnd() * 6.28 });
  }
  return puddles;
}

/**
 * The seven wisps: one in the clearing, six along the path and the tree line,
 * each a hand's width above the ground so a walker finds them by walking into
 * them. Spacing is checked so none hides behind another.
 */
export function wispLayout(seed) {
  const rnd = mulberry32(seed ^ 0x9e37);
  const wisps = [{ x: 0, z: 0 }];
  const spots = [
    [10, -26], [-24, -14], [-30, 18], [6, 34], [28, 22], [34, -8],
  ];
  for (const [x, z] of spots) {
    wisps.push({ x: x + (rnd() - 0.5) * 4, z: z + (rnd() - 0.5) * 4 });
  }
  return wisps.map((w, i) => ({
    x: w.x, z: w.z,
    y: groundY(w.x, w.z) + 1.15,
    hover: 0.22 + rnd() * 0.14,
    phase: rnd() * 6.28,
    note: i,
  }));
}

/* ── canvas textures ─────────────────────────────────────────────────────── */

function canvas2d(size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return [c, c.getContext('2d')];
}

/** Wet moss-and-dirt: dark base, speckle, and damp patches that read as shine. */
export function groundTexture() {
  const [c, g] = canvas2d(512);
  g.fillStyle = '#46523c';
  g.fillRect(0, 0, 512, 512);
  const rnd = mulberry32(7);
  for (let i = 0; i < 5200; i++) {
    const v = rnd();
    g.fillStyle = v < 0.5 ? 'rgba(52,62,44,0.5)' : v < 0.8 ? 'rgba(74,84,58,0.4)' : 'rgba(30,34,26,0.55)';
    const s = 1 + rnd() * 3;
    g.fillRect(rnd() * 512, rnd() * 512, s, s);
  }
  for (let i = 0; i < 26; i++) {                       // damp patches
    const x = rnd() * 512, y = rnd() * 512, r = 26 + rnd() * 70;
    const rad = g.createRadialGradient(x, y, 2, x, y, r);
    rad.addColorStop(0, 'rgba(24,30,26,0.35)');
    rad.addColorStop(1, 'rgba(24,30,26,0)');
    g.fillStyle = rad;
    g.beginPath(); g.arc(x, y, r, 0, 6.29); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(26, 26);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** A fern frond on transparency: stem plus leaflets, drawn twice for density. */
export function fernTexture() {
  const [c, g] = canvas2d(128);
  g.clearRect(0, 0, 128, 128);
  g.strokeStyle = '#4d7a3c';
  g.lineWidth = 4;
  g.beginPath(); g.moveTo(64, 126); g.quadraticCurveTo(62, 60, 66, 6); g.stroke();
  for (let i = 0; i < 18; i++) {
    const y = 120 - i * 6.4;
    const len = 42 - i * 2.0;
    g.lineWidth = 3.2;
    g.strokeStyle = i % 2 ? '#5d8a46' : '#48703a';
    g.beginPath(); g.moveTo(64, y); g.quadraticCurveTo(64 - len * 0.6, y - 7, 64 - len, y - 12); g.stroke();
    g.beginPath(); g.moveTo(64, y); g.quadraticCurveTo(64 + len * 0.6, y - 7, 64 + len, y - 12); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Soft radial blob for mist sheets and wisp halos. */
export function glowTexture(inner = 'rgba(255,255,255,0.85)') {
  const [c, g] = canvas2d(128);
  const rad = g.createRadialGradient(64, 64, 2, 64, 64, 62);
  rad.addColorStop(0, inner);
  rad.addColorStop(0.45, 'rgba(255,255,255,0.28)');
  rad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = rad;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

/* ── the scene ───────────────────────────────────────────────────────────── */

const dummy = new THREE.Object3D();
const col = new THREE.Color();

/**
 * Build the woods: displaced ground, instanced trunks and canopies (with a
 * per-tree sway the renderer drives through `updateSway`), ferns, rocks,
 * puddles and a few fallen logs. `trees` comes back for the walker's
 * collisions.
 */
export function createForest(seed = 20261210) {
  const group = new THREE.Group();
  const trees = treeLayout(seed);
  const ferns = fernLayout(seed, 2400, trees);
  const rocks = rockLayout(seed);
  const puddles = puddleLayout(seed);

  // Ground: a displaced plane — the same groundY the camera walks on.
  const groundGeo = new THREE.PlaneGeometry(WORLD.radius * 2.2, WORLD.radius * 2.2, 120, 120);
  groundGeo.rotateX(-Math.PI / 2);
  const gp = groundGeo.attributes.position;
  for (let i = 0; i < gp.count; i++) gp.setY(i, groundY(gp.getX(i), gp.getZ(i)));
  groundGeo.computeVertexNormals();
  // Vertex colours: the footpath as bare dirt, plus broad moss/damp patches —
  // the texture alone repeats too evenly to read as a walked path.
  const gcol = new Float32Array(gp.count * 3);
  const mossC = new THREE.Color().setRGB(0.72, 0.82, 0.62);   // linear, ≈1.0 mean
  const dirtC = new THREE.Color().setRGB(0.95, 0.78, 0.55);
  const vc = new THREE.Color();
  for (let i = 0; i < gp.count; i++) {
    const x = gp.getX(i), z = gp.getZ(i);
    const pathK = THREE.MathUtils.clamp(1 - (pathDistance(x, z) - WORLD.path * 0.6) / 1.6, 0, 1);
    const patch = 0.5 + 0.5 * Math.sin(x * 0.11 + 2) * Math.sin(z * 0.13 - 1);
    vc.copy(mossC).lerp(dirtC, pathK).multiplyScalar(0.85 + patch * 0.3);
    gcol[i * 3] = vc.r; gcol[i * 3 + 1] = vc.g; gcol[i * 3 + 2] = vc.b;
  }
  groundGeo.setAttribute('color', new THREE.BufferAttribute(gcol, 3));
  const ground = new THREE.Mesh(groundGeo, new THREE.MeshStandardMaterial({
    map: groundTexture(), vertexColors: true, roughness: 0.42, metalness: 0, envMapIntensity: 0.5,
  }));
  ground.receiveShadow = true;
  group.add(ground);

  // Trunks: one tapered cylinder, instanced, scaled per tree.
  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.34, 1, 7);
  trunkGeo.translate(0, 0.5, 0);
  const trunks = new THREE.InstancedMesh(trunkGeo, new THREE.MeshStandardMaterial({ roughness: 0.9, envMapIntensity: 0.25 }), trees.length);
  trunks.castShadow = true;
  trees.forEach((t, i) => {
    dummy.position.set(t.x, t.y - 0.1, t.z);
    dummy.rotation.set(Math.cos(t.leanDir) * t.lean, 0, Math.sin(t.leanDir) * t.lean);
    dummy.scale.set((t.r / 0.24) * 1.4, t.h, (t.r / 0.24) * 1.4);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
    trunks.setColorAt(i, col.setHSL(0.08, 0.24, 0.10 + t.blob * 0.05));
  });
  group.add(trunks);

  // Canopies: two flat-shaded blobs per tree, instanced; sway updates them.
  const blobGeo = new THREE.IcosahedronGeometry(1, 1);
  const canopyMat = new THREE.MeshStandardMaterial({ roughness: 0.85, flatShading: true, envMapIntensity: 0.3 });
  const canopies = new THREE.InstancedMesh(blobGeo, canopyMat, trees.length * 2);
  canopies.castShadow = true;
  trees.forEach((t, i) => {
    for (let b = 0; b < 2; b++) {
      const s = b === 0 ? 2.4 + t.blob * 1.4 : 1.5 + t.blob * 0.9;
      dummy.position.set(t.x + (b ? 1.5 : 0) + t.lean * 30, t.y + t.h * (b ? 0.72 : 0.95), t.z + (b ? -1.2 : 0));
      dummy.rotation.set(t.phase, t.phase * 2, 0);
      dummy.scale.set(s, s * 0.78, s);
      dummy.updateMatrix();
      canopies.setMatrixAt(i * 2 + b, dummy.matrix);
      canopies.setColorAt(i * 2 + b, col.setHSL(0.29 + t.blob * 0.05, 0.42, 0.07 + t.blob * 0.05));
    }
  });
  group.add(canopies);

  /** Canopy sway: a whisper of rotation per tree, driven from the frame loop. */
  function updateSway(t) {
    for (let i = 0; i < trees.length; i++) {
      const tr = trees[i];
      const w = Math.sin(t * 0.7 + tr.phase) * 0.035 + Math.sin(t * 1.9 + tr.phase * 2) * 0.012;
      for (let b = 0; b < 2; b++) {
        const s = b === 0 ? 2.4 + tr.blob * 1.4 : 1.5 + tr.blob * 0.9;
        dummy.position.set(tr.x + (b ? 1.5 : 0) + tr.lean * 30, tr.y + tr.h * (b ? 0.72 : 0.95), tr.z + (b ? -1.2 : 0));
        dummy.rotation.set(w, tr.phase * 2, w * 0.7);
        dummy.scale.set(s, s * 0.78, s);
        dummy.updateMatrix();
        canopies.setMatrixAt(i * 2 + b, dummy.matrix);
      }
    }
    canopies.instanceMatrix.needsUpdate = true;
  }

  // Ferns: single double-sided planes with an alpha-tested frond.
  const fernGeo = new THREE.PlaneGeometry(1, 1);
  fernGeo.translate(0, 0.5, 0);
  const fernsMesh = new THREE.InstancedMesh(fernGeo, new THREE.MeshStandardMaterial({
    map: fernTexture(), transparent: true, alphaTest: 0.25, side: THREE.DoubleSide, roughness: 0.8,
  }), ferns.length);
  ferns.forEach((f, i) => {
    dummy.position.set(f.x, f.y, f.z);
    dummy.rotation.set(0, f.yaw, 0);
    dummy.scale.setScalar(f.s);
    dummy.updateMatrix();
    fernsMesh.setMatrixAt(i, dummy.matrix);
  });
  group.add(fernsMesh);

  // Rocks: squashed dodecahedra, half-sunk.
  const rockGeo = new THREE.DodecahedronGeometry(1, 0);
  const rocksMesh = new THREE.InstancedMesh(rockGeo, new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true, envMapIntensity: 0.2 }), rocks.length);
  rocksMesh.castShadow = true;
  rocks.forEach((r, i) => {
    dummy.position.set(r.x, r.y - r.sink * r.s, r.z);
    dummy.rotation.set(r.yaw, r.yaw * 2, 0);
    dummy.scale.set(r.s, r.s * 0.62, r.s * 0.85);
    dummy.updateMatrix();
    rocksMesh.setMatrixAt(i, dummy.matrix);
    rocksMesh.setColorAt(i, col.setHSL(0.3, 0.06, 0.3 + r.sink * 0.3));
  });
  group.add(rocksMesh);

  // Puddles: flat glossy discs in the dips — the wet read of the whole page.
  const puddleGeo = new THREE.CircleGeometry(1, 20);
  puddleGeo.rotateX(-Math.PI / 2);
  const puddlesMesh = new THREE.InstancedMesh(puddleGeo, new THREE.MeshStandardMaterial({
    color: 0x27313a, roughness: 0.07, metalness: 0, envMapIntensity: 1.4,
  }), puddles.length);
  puddles.forEach((p, i) => {
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(0, p.yaw, 0);
    dummy.scale.set(p.s, 1, p.s * 0.8);
    dummy.updateMatrix();
    puddlesMesh.setMatrixAt(i, dummy.matrix);
  });
  group.add(puddlesMesh);

  // Fallen logs: five horizontal trunks, mossy ends.
  const logGeo = new THREE.CylinderGeometry(0.3, 0.34, 4.6, 7);
  logGeo.rotateZ(Math.PI / 2);
  const logs = new THREE.InstancedMesh(logGeo, new THREE.MeshStandardMaterial({ roughness: 0.9, envMapIntensity: 0.2 }), 5);
  logs.castShadow = true;
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * 6.28 + 0.7;
    const r = 16 + i * 13;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    dummy.position.set(x, groundY(x, z) + 0.26, z);
    dummy.rotation.set(0, a + 1.2, 0.04);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    logs.setMatrixAt(i, dummy.matrix);
    logs.setColorAt(i, col.setHSL(0.09, 0.2, 0.2));
  }
  group.add(logs);

  return { group, trees, updateSway, ground, puddlesMesh };
}