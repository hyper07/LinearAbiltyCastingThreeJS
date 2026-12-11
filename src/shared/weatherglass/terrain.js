// The island: a terraced heightfield sealed in the glass — mountains with a
// waterfall notch, a river meandering down to the lake, blossom and pine
// trees, rocks, and the cut strata sides of the earth. Seasonal colour comes
// from the artifact's own palette tables (grass / grassDry / foliage / pine /
// leafAmount / flowers), smooth-stepped between the four seasons.

import * as THREE from 'three';

const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];
const PAL = {
  grass: [[0.33, 0.6, 0.2], [0.33, 0.5, 0.15], [0.6, 0.5, 0.2], [0.46, 0.42, 0.3]],
  grassDry: [[0.52, 0.62, 0.25], [0.62, 0.58, 0.26], [0.7, 0.52, 0.24], [0.55, 0.5, 0.4]],
  foliage: [[0.42, 0.68, 0.22], [0.2, 0.42, 0.12], [0.86, 0.36, 0.08], [0.55, 0.3, 0.12]],
  pine: [[0.13, 0.3, 0.16], [0.11, 0.26, 0.13], [0.12, 0.25, 0.14], [0.13, 0.24, 0.2]],
  leafAmount: [0.85, 1, 0.72, 0],
  flowers: [0.8, 1, 0.15, 0],
};

const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, t) => { const x = Math.min(1, Math.max(0, (t - a) / (b - a))); return x * x * (3 - 2 * x); };

// palette lookup at a continuous season position, like the artifact's ks()
function pal(table, t) {
  const i = Math.floor(t) & 3, j = (i + 1) & 3, s = smooth(0, 1, t - Math.floor(t));
  const a = table[i], b = table[j];
  return typeof a === 'number' ? mix(a, b, s) : [mix(a[0], b[0], s), mix(a[1], b[1], s), mix(a[2], b[2], s)];
}

// the river's course, waterfall notch to lake
const RIVER = [[-3.4, -6.2], [-2.6, -3.4], [-1.2, -1.6], [0.6, -0.4], [2.6, 0.8], [4.6, 2.4], [6.2, 4.0]];
const LAKE = { x: 7.0, z: 5.0, r: 4.6 };

function distToRiver(x, z) {
  let best = 1e9;
  for (let i = 0; i < RIVER.length - 1; i++) {
    const [ax, az] = RIVER[i], [bx, bz] = RIVER[i + 1];
    const dx = bx - ax, dz = bz - az;
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    const px = ax + dx * t, pz = az + dz * t;
    best = Math.min(best, Math.hypot(x - px, z - pz));
  }
  return best;
}

let seed = 11;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function noise2(x, z) {
  return Math.sin(x * 1.7 + z * 0.8) * 0.5 + Math.sin(x * 0.6 - z * 1.9 + 2.1) * 0.35 + Math.sin(x * 3.1 + z * 2.7 + 5.0) * 0.15;
}

export function heightAt(x, z) {
  const r = Math.hypot(x, z) / 13.5;
  const edge = noise2(x * 0.22, z * 0.22) * 0.09;
  const mask = smooth(1.28 + edge, 0.88 + edge, r);
  // mountains in the back-left, a plateau shoulder in the middle
  const mount = smooth(3.4, 0.6, Math.hypot(x + 4.5, z + 4.0)) * 5.6;
  const ridge = Math.max(0, 1 - Math.abs(noise2(x * 0.5 + 9, z * 0.5 - 4))) * 2.2;
  let h = 1.2 + mount + ridge * smooth(0.6, 0.2, Math.hypot(x + 4.5, z + 4.0) / 6);
  h += noise2(x * 0.8, z * 0.8) * 0.5;
  // the lake bowl and the river cut
  const lk = smooth(LAKE.r, 1.2, Math.hypot(x - LAKE.x, z - LAKE.z));
  h = mix(h, -1.4, lk);
  const rv = smooth(2.2, 0.5, distToRiver(x, z));
  h = mix(h, Math.min(h, 0.16), rv);
  h *= mask;
  // terraces: the stepped read of the artifact's voxel hills
  const steps = 0.95;
  h = Math.round(h / steps) * steps;
  return h;
}

export function createTerrain(scene) {
  const group = new THREE.Group();
  scene.add(group);
  const N = 84, SIZE = 27;
  const geo = new THREE.PlaneGeometry(SIZE, SIZE, N, N);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    pos.setY(i, heightAt(x, z));
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  group.add(mesh);

  // --- the cut strata sides and base of the island ---
  const skirt = new THREE.BufferGeometry();
  const sp = [], sc = [];
  const BANDS = [[1.0, 0.1, 0.36, 0.26, 0.17], [0.1, -0.9, 0.42, 0.34, 0.24], [-0.9, -1.9, 0.45, 0.42, 0.38], [-1.9, -3.0, 0.3, 0.29, 0.28]];
  const ring = [];
  for (let i = 0; i <= 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    let rr = 12.2;
    for (let k = 15.2; k > 4; k -= 0.2) {
      if (heightAt(Math.cos(a) * k, Math.sin(a) * k) > 0.05) { rr = k; break; }
    }
    ring.push([Math.cos(a) * rr, Math.sin(a) * rr]);
  }
  for (const [y0, y1, r, g, b] of BANDS) {
    for (let i = 0; i < 64; i++) {
      const [ax, az] = ring[i], [bx, bz] = ring[i + 1];
      sp.push(ax, y0, az, bx, y0, bz, bx, y1, bz, ax, y0, az, bx, y1, bz, ax, y1, az);
      for (let k = 0; k < 6; k++) sc.push(r, g, b);
    }
  }
  skirt.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  skirt.setAttribute('color', new THREE.Float32BufferAttribute(sc, 3));
  skirt.computeVertexNormals();
  group.add(new THREE.Mesh(skirt, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1, side: THREE.DoubleSide })));

  // Keep only the island: past its cut sides the square grid was a flat sheet
  // sticking out over the base. Drop every triangle with a corner beyond the rim.
  const TAU = Math.PI * 2;
  const rimAt = (x, z) => {
    const i = Math.round((((Math.atan2(z, x) % TAU) + TAU) % TAU) / TAU * 64) % 64;
    return Math.hypot(ring[i][0], ring[i][1]);
  };
  const tri = geo.index.array, keep = [];
  for (let t = 0; t < tri.length; t += 3) {
    let inside = true;
    for (let k = 0; k < 3 && inside; k++) {
      const x = pos.getX(tri[t + k]), z = pos.getZ(tri[t + k]);
      if (Math.hypot(x, z) > rimAt(x, z) + 0.1) inside = false;
    }
    if (inside) keep.push(tri[t], tri[t + 1], tri[t + 2]);
  }
  geo.setIndex(keep);

  // --- water: lake, river ribbon, waterfall ---
  const waterMat = new THREE.MeshStandardMaterial({ color: 0x4fb8d8, roughness: 0.25, metalness: 0.1, transparent: true, opacity: 0.88 });
  const lake = new THREE.Mesh(new THREE.CircleGeometry(LAKE.r - 0.5, 40), waterMat);
  lake.rotateX(-Math.PI / 2);
  lake.position.set(LAKE.x, 0.35, LAKE.z);
  group.add(lake);
  const ribbon = (pts, width, y) => {
    const rp = [], ri = [];
    for (let i = 0; i < pts.length; i++) {
      const [x, z] = pts[i];
      const [px, pz] = pts[Math.max(0, i - 1)], [nx, nz] = pts[Math.min(pts.length - 1, i + 1)];
      const dx = nx - px, dz = nz - pz, l = Math.hypot(dx, dz) || 1;
      const ox = -dz / l * width, oz = dx / l * width;
      rp.push(x + ox, y, z + oz, x - ox, y, z - oz);
      if (i < pts.length - 1) ri.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3));
    g.setIndex(ri);
    g.computeVertexNormals();
    return new THREE.Mesh(g, waterMat);
  };
  const riverPts = [];
  for (let i = 0; i < RIVER.length - 1; i++) {
    for (let t = 0; t < 1; t += 0.2) riverPts.push([mix(RIVER[i][0], RIVER[i + 1][0], t), mix(RIVER[i][1], RIVER[i + 1][1], t)]);
  }
  group.add(ribbon(riverPts, 0.8, 0.3));
  const fall = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 2.6, 1, 6), waterMat);
  fall.position.set(RIVER[0][0], 1.35, RIVER[0][1]);
  group.add(fall);

  // --- trees and rocks ---
  const spots = { pine: [], blossom: [], rock: [] };
  for (let i = 0; i < 900 && spots.pine.length < 46; i++) {
    const x = (rnd() - 0.5) * SIZE * 0.92, z = (rnd() - 0.5) * SIZE * 0.92;
    const h = heightAt(x, z);
    if (h > 1.0 && h < 3.6 && distToRiver(x, z) > 1.1 && Math.hypot(x - LAKE.x, z - LAKE.z) > LAKE.r) spots.pine.push([x, h, z]);
  }
  for (let i = 0; i < 900 && spots.blossom.length < 22; i++) {
    const x = (rnd() - 0.5) * SIZE * 0.9, z = (rnd() - 0.5) * SIZE * 0.9;
    const h = heightAt(x, z);
    if (h > 0.9 && h < 2.8 && distToRiver(x, z) > 1.0 && Math.hypot(x - LAKE.x, z - LAKE.z) > LAKE.r - 0.5) spots.blossom.push([x, h, z]);
  }
  for (let i = 0; i < 400 && spots.rock.length < 16; i++) {
    const x = (rnd() - 0.5) * SIZE * 0.9, z = (rnd() - 0.5) * SIZE * 0.9;
    const h = heightAt(x, z);
    if (h > 0.6 && distToRiver(x, z) > 0.8) spots.rock.push([x, h, z]);
  }
  const dummy = new THREE.Object3D();
  const pines = new THREE.InstancedMesh(new THREE.ConeGeometry(0.42, 1.5, 6), new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.9 }), spots.pine.length);
  const blossom = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.42, 1), new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.85 }), spots.blossom.length);
  const rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.34, 0), new THREE.MeshStandardMaterial({ color: 0x8d8778, flatShading: true, roughness: 1 }), spots.rock.length);
  pines.castShadow = blossom.castShadow = rocks.castShadow = true;
  const pineScales = [], blossomScales = [];
  spots.pine.forEach(([x, y, z], i) => {
    const s = 0.8 + rnd() * 0.5; pineScales.push(s);
    dummy.position.set(x, y + 0.75, z); dummy.scale.setScalar(s); dummy.rotation.y = rnd() * 6.28;
    dummy.updateMatrix(); pines.setMatrixAt(i, dummy.matrix);
  });
  spots.blossom.forEach(([x, y, z], i) => {
    const s = 0.8 + rnd() * 0.5; blossomScales.push(s);
    dummy.position.set(x, y + 0.55, z); dummy.scale.setScalar(s); dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix(); blossom.setMatrixAt(i, dummy.matrix);
  });
  spots.rock.forEach(([x, y, z], i) => {
    dummy.position.set(x, y + 0.15, z); dummy.scale.setScalar(0.6 + rnd() * 0.8);
    dummy.rotation.set(rnd(), rnd(), rnd()); dummy.updateMatrix(); rocks.setMatrixAt(i, dummy.matrix);
  });
  group.add(pines, blossom, rocks);

  // --- the bears' cave: a dark mouth with a stone arch on the mountain's
  // south slope, and a path of stones leading down from it ---
  const CAVE = { x: -3.2, z: -0.6 };
  const caveY = heightAt(CAVE.x, CAVE.z);
  const stone = new THREE.MeshStandardMaterial({ color: 0x6a5a48, flatShading: true, roughness: 1 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x241a12, roughness: 1 });
  const mouth = new THREE.Mesh(new THREE.SphereGeometry(1.15, 14, 10), dark);
  mouth.scale.set(1, 0.82, 0.7);
  mouth.position.set(CAVE.x, caveY + 0.5, CAVE.z + 0.55);
  group.add(mouth);
  const arch = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.3, 8, 14, Math.PI), stone);
  arch.position.set(CAVE.x, caveY + 0.42, CAVE.z + 0.62);
  arch.castShadow = true;
  group.add(arch);
  for (const sx of [-1.2, 1.2]) {
    const jamb = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.9, 8), stone);
    jamb.position.set(CAVE.x + sx, caveY + 0.1, CAVE.z + 0.62);
    jamb.castShadow = true;
    group.add(jamb);
  }
  for (let i = 0; i < 5; i++) {
    const s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.34 - i * 0.03, 0), stone);
    const t = i / 4;
    s.position.set(CAVE.x + 0.4 + t * 2.6, heightAt(CAVE.x + 0.4 + t * 2.6, CAVE.z + 1.4 + t * 2.2) + 0.1, CAVE.z + 1.4 + t * 2.2);
    s.rotation.set(i, i * 2, 0);
    s.castShadow = true;
    group.add(s);
  }

  // --- seasonal repaint: grass, blossom and pine colour from the tables ---
  const col = new THREE.Color();
  function applySeason(t) {
    const grass = pal(PAL.grass, t), dry = pal(PAL.grassDry, t);
    const foliage = pal(PAL.foliage, t), pineC = pal(PAL.pine, t);
    const leaves = pal(PAL.leafAmount, t), flowers = pal(PAL.flowers, t);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i), h = pos.getY(i);
      const dryness = smooth(0.4, 1.6, noise2(x * 0.5 + 3, z * 0.5 - 7) * 0.5 + 0.5) * 0.5;
      let r = mix(grass[0], dry[0], dryness), g = mix(grass[1], dry[1], dryness), b = mix(grass[2], dry[2], dryness);
      // rock on the steep and high, sand at the water's edge, snow in winter
      const rock = smooth(2.6, 4.2, h);
      r = mix(r, 0.48, rock); g = mix(g, 0.45, rock); b = mix(b, 0.42, rock);
      const waterNear = Math.min(distToRiver(x, z), Math.hypot(x - LAKE.x, z - LAKE.z));
      const sand = smooth(0.5, 0.12, h) * smooth(3.4, 1.2, waterNear);
      r = mix(r, 0.76, sand); g = mix(g, 0.7, sand); b = mix(b, 0.55, sand);
      const snow = smooth(3.6, 4.6, h) * smooth(-0.4, 0.4, t - 3);
      r = mix(r, 0.93, snow); g = mix(g, 0.95, snow); b = mix(b, 0.98, snow);
      colors[i * 3] = r; colors[i * 3 + 1] = g; colors[i * 3 + 2] = b;
    }
    geo.attributes.color.needsUpdate = true;
    col.setRGB(foliage[0], foliage[1], foliage[2]);
    blossom.material.color.copy(col);
    blossom.material.color.lerp(new THREE.Color(0xf49cc4), flowers * 0.9);
    spots.blossom.forEach(([x, y, z], i) => {
      const s = blossomScales[i] * smooth(0, 0.25, leaves);
      dummy.position.set(x, y + 0.55, z); dummy.scale.setScalar(Math.max(0.001, s));
      dummy.updateMatrix(); blossom.setMatrixAt(i, dummy.matrix);
    });
    blossom.instanceMatrix.needsUpdate = true;
    col.setRGB(pineC[0], pineC[1], pineC[2]);
    pines.material.color.copy(col);
    pines.material.needsUpdate = true;
  }
  applySeason(0);

  return { group, applySeason, water: waterMat, fall, lake, cave: CAVE, caveY };
}