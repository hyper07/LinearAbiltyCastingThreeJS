// Korean fortress gate pavilion — procedural Three.js model
// Three.js r160+ (ES modules). Import and call createKoreanFortress(scene).
// Coordinates: X = width, Y = height, Z = depth. Front entrance faces -Z.
//
// Kickrani's Gwanghwamun Gate (skyline.js palace()): the user's own model (korean_fortress.js at the repo root),
// copied in as it is but for: `options.ground` — false leaves out its grass slab and tufts, which would lie over
// the city's streets; the roofs wound to face up (they faced down: unseen from above, black when lit from
// below) and drawn both sides (their eaves seen from the street); the front wall's stone courses kept off the
// arched way through (they covered it). skyline.js turns it to face south, scales it to the real gate's size and merges it by
// material (drawcost.js).

import * as THREE from "three";

const mat = (color, roughness = 0.88) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.02 });

const M = {
  stone: mat("#b9b1a1"),
  stoneLight: mat("#d1c8b7"),
  stoneDark: mat("#827d73"),
  mortar: mat("#756f66"),
  brick: mat("#d2c9b9"),
  roof: Object.assign(mat("#25282b", 0.96), { side: THREE.DoubleSide }),
  roofEdge: mat("#e5dfd0"),
  red: mat("#9f3023"),
  redDark: mat("#70241d"),
  green: mat("#176b50"),
  green2: mat("#27856a"),
  teal: mat("#176b72"),
  blue: mat("#245c82"),
  gold: mat("#c59b45"),
  cream: mat("#eee4ce"),
  wood: mat("#75432b"),
  woodLight: mat("#98613d"),
  grass: mat("#536b35"),
  grass2: mat("#6c813f"),
  dark: mat("#292827"),
};

function box(parent, w, h, d, material, x, y, z, bevel = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function cylinder(parent, rTop, rBottom, h, material, x, y, z, radial = 10) {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(rTop, rBottom, h, radial),
    material
  );
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addStoneCourse(parent, x, y, z, width, depth, height, seed = 0, hole = null) {
  // Staggered masonry courses, with shallow relief and varied stone tones.
  const palette = [M.stone, M.stoneLight, M.stoneDark, M.brick];
  const count = Math.max(2, Math.round(width / 0.72));
  const unit = width / count;
  for (let row = 0; row < Math.max(1, Math.round(height / 0.34)); row++) {
    const yy = y + (row + 0.5) * height / Math.max(1, Math.round(height / 0.34));
    const offset = (row % 2) * unit * 0.5;
    for (let i = -1; i <= count; i++) {
      const xx = x - width / 2 + (i + 0.5) * unit + offset;
      if (xx < x - width / 2 - 0.05 || xx > x + width / 2 + 0.05) continue;
      // (none over the arched way through)
      if (hole && Math.abs(xx - x) < hole.w / 2 + unit * 0.5 && yy < hole.h + 0.2) continue;
      const ww = unit * (0.88 + 0.08 * ((i + row + seed) % 2));
      const hh = height / Math.max(1, Math.round(height / 0.34)) * 0.86;
      const block = box(parent, ww, hh, depth, palette[Math.abs(i * 7 + row * 3 + seed) % palette.length],
        xx, yy, z);
      block.position.x = xx;
    }
  }
}

function makeRoof(parent, width, depth, y, z, scale = 1) {
  // Swept Korean hip roof: shallow concave-up profile with raised corners.
  const group = new THREE.Group();
  parent.add(group);
  const w = width * scale, d = depth * scale;
  const nx = 40, nz = 24;
  const positions = [], indices = [];
  for (let iz = 0; iz <= nz; iz++) {
    const v = iz / nz;
    const zz = (v - 0.5) * d;
    for (let ix = 0; ix <= nx; ix++) {
      const u = ix / nx;
      const xx = (u - 0.5) * w;
      const edgeX = Math.abs(u - 0.5) * 2;
      const edgeZ = Math.abs(v - 0.5) * 2;
      const edge = Math.max(edgeX, edgeZ);
      const rise = 0.18 + 0.58 * Math.pow(edge, 2.15) +
        0.16 * Math.pow(edgeX, 5) + 0.05 * Math.cos(u * Math.PI * 2);
      positions.push(xx, rise, zz);
    }
  }
  for (let iz = 0; iz < nz; iz++) {
    for (let ix = 0; ix < nx; ix++) {
      const a = iz * (nx + 1) + ix;
      const b = a + 1, c = a + nx + 1, dd = c + 1;
      indices.push(a, b, c, b, dd, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const surface = new THREE.Mesh(geo, M.roof);
  surface.position.set(0, y, z);
  surface.castShadow = true;
  surface.receiveShadow = true;
  group.add(surface);

  // Light-colored fascia around the eaves, segmented for a clean roof outline.
  const eaveY = y + 0.19;
  box(group, w + 0.12, 0.13, 0.12, M.roofEdge, 0, eaveY, z - d / 2);
  box(group, w + 0.12, 0.13, 0.12, M.roofEdge, 0, eaveY, z + d / 2);
  box(group, 0.12, 0.13, d, M.roofEdge, -w / 2, eaveY, z);
  box(group, 0.12, 0.13, d, M.roofEdge,  w / 2, eaveY, z);

  // Parallel raised tile ribs on the roof surface, subtly following the roof.
  for (let i = -19; i <= 19; i++) {
    const x = (i / 20) * w * 0.48;
    const pts = [];
    for (let j = 0; j <= 18; j++) {
      const v = j / 18;
      const zz = z + (v - 0.5) * d * 0.94;
      const edgeX = Math.abs(x) / (w * 0.5);
      const edgeZ = Math.abs(v - 0.5) * 2;
      const edge = Math.max(edgeX, edgeZ);
      const yy = y + 0.18 + 0.58 * Math.pow(edge, 2.15) + 0.16 * Math.pow(edgeX, 5);
      pts.push(new THREE.Vector3(x, yy + 0.018, zz));
    }
    const rib = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 30, 0.012 * scale, 4, false),
      M.stoneDark
    );
    group.add(rib);
  }

  // Small dark roof-end ornaments along the long eaves.
  for (let side of [-1, 1]) {
    for (let i = -15; i <= 15; i++) {
      const xx = i * w / 33;
      const ornament = box(group, 0.035, 0.075, 0.045, M.dark, xx, eaveY + 0.09, z + side * d * 0.49);
      ornament.rotation.z = side * -0.2;
    }
  }

  // Ridge cap and end finials.
  box(group, w * 0.76, 0.10, 0.12, M.roofEdge, 0, y + 0.82, z);
  for (const sx of [-1, 1]) {
    const finial = cylinder(group, 0.035, 0.055, 0.38, M.dark, sx * w * 0.39, y + 0.98, z, 6);
    finial.rotation.z = sx * 0.14;
  }
  return group;
}

function addDancheongBand(parent, x, y, z, width, depth) {
  box(parent, width, 0.26, depth, M.green, x, y, z);
  box(parent, width * 0.98, 0.045, depth + 0.035, M.red, x, y - 0.14, z);
  box(parent, width * 0.96, 0.045, depth + 0.045, M.gold, x, y + 0.14, z);
  // Repeating painted panels on the visible front.
  const n = Math.max(8, Math.floor(width / 0.42));
  for (let i = 0; i < n; i++) {
    const xx = x - width / 2 + (i + 0.5) * width / n;
    box(parent, 0.19, 0.13, 0.025, i % 2 ? M.teal : M.blue, xx, y, z - depth / 2 - 0.018);
    box(parent, 0.10, 0.045, 0.03, M.gold, xx, y, z - depth / 2 - 0.04);
  }
}

function makePavilionLevel(parent, width, depth, baseY, roofScale, upper = false) {
  const g = new THREE.Group();
  parent.add(g);
  const colH = upper ? 1.25 : 1.65;
  const colW = width * 0.78;
  const colD = depth * 0.72;
  const nX = upper ? 6 : 7;
  const nZ = 3;

  // Timber floor and perimeter beams.
  box(g, width * 0.84, 0.22, depth * 0.80, M.wood, 0, baseY + 0.05, 0);
  box(g, width * 0.88, 0.20, 0.20, M.redDark, 0, baseY + 0.24, -colD / 2);
  box(g, width * 0.88, 0.20, 0.20, M.redDark, 0, baseY + 0.24, colD / 2);

  for (let ix = 0; ix < nX; ix++) {
    const x = -colW / 2 + ix * colW / (nX - 1);
    for (let iz = 0; iz < nZ; iz++) {
      const z = -colD / 2 + iz * colD / (nZ - 1);
      cylinder(g, 0.13, 0.16, colH, M.red, x, baseY + 0.22 + colH / 2, z, 12);
      cylinder(g, 0.17, 0.17, 0.10, M.gold, x, baseY + 0.30, z, 12);
      // Decorative green bracket cluster beneath the eaves.
      box(g, 0.36, 0.10, 0.30, M.green, x, baseY + colH + 0.23, z);
      box(g, 0.24, 0.08, 0.36, M.teal, x, baseY + colH + 0.32, z);
      box(g, 0.12, 0.12, 0.12, M.red, x, baseY + colH + 0.39, z);
    }
  }
  addDancheongBand(g, 0, baseY + colH + 0.45, -colD / 2, width * 0.84, 0.22);
  addDancheongBand(g, 0, baseY + colH + 0.45, colD / 2, width * 0.84, 0.22);
  makeRoof(g, width, depth, baseY + colH + 0.55, 0, roofScale);
  return g;
}

function makeStaircase(parent, x, z, width, steps, rise, run, material = M.stoneDark) {
  const group = new THREE.Group();
  parent.add(group);
  for (let i = 0; i < steps; i++) {
    const h = rise * (i + 1);
    const step = box(group, width, h, run * (i + 1), material,
      x, h / 2, z - run * (steps - i - 1) / 2);
    step.position.z = z - run * (steps - i - 1) / 2;
    const tread = box(group, width + 0.05, 0.045, run * 0.96, M.stoneLight,
      x, h + 0.015, z - run * (steps - i - 1));
    tread.position.z = z - run * (steps - i - 1) + run * 0.48;
  }
  return group;
}

function makeArchFacade(parent, width, height, depth, z) {
  // Stone wall facade with a rounded gate opening, built from blocks around an arch.
  const wallY = height / 2;
  box(parent, width, height, depth, M.stone, 0, wallY, z);
  // Dark opening and inner tunnel lining.
  const openingW = width * 0.27, openingH = height * 0.68;
  box(parent, openingW + 0.06, openingH, depth + 0.04, M.dark, 0, openingH / 2, z);
  // Arch ring: repeated wedge-like stones around a semicircle.
  const rX = openingW / 2, rY = openingW / 2;
  for (let i = 0; i < 17; i++) {
    const a = Math.PI * i / 16;
    const xx = Math.cos(a) * rX;
    const yy = openingH - rY + Math.sin(a) * rY;
    const block = box(parent, 0.22, 0.24, depth + 0.10, M.stoneLight,
      xx, yy, z);
    block.rotation.z = -a + Math.PI / 2;
  }
  // Clear lower opening again to retain the arch silhouette.
  box(parent, openingW * 0.90, openingH * 0.78, depth + 0.08, M.dark,
    0, openingH * 0.39, z - 0.005);
  return { openingW, openingH };
}

export function createKoreanFortress(scene, options = {}) {
  const root = new THREE.Group();
  root.name = "Korean Fortress Gate Pavilion";
  scene.add(root);

  const s = options.scale ?? 1;
  root.scale.setScalar(s);

  // Ground and broad raised stone foundation.
  if (options.ground !== false) box(root, 25, 0.5, 18, M.grass, 0, -0.35, 0);
  box(root, 18, 2.5, 12, M.stone, 0, 0.9, 0.3);

  // Main front retaining wall and arched passage.
  const arch = makeArchFacade(root, 18, 2.7, 1.0, -5.9);
  // Side foundation walls.
  box(root, 1.0, 2.7, 11.8, M.stoneDark, -8.5, 1.35, 0);
  box(root, 1.0, 2.7, 11.8, M.stone, 8.5, 1.35, 0);
  // Masonry relief on front and sides.
  addStoneCourse(root, 0, 0.12, -6.43, 17.8, 0.08, 2.35, 2, { w: arch.openingW, h: arch.openingH });
  addStoneCourse(root, -8.48, 0.12, 0, 0.08, 11.4, 2.35, 4);
  addStoneCourse(root, 8.48, 0.12, 0, 0.08, 11.4, 2.35, 6);

  // Broad grassy stepped terraces on the right and left.
  for (let i = 0; i < 4; i++) {
    const z = -3.8 + i * 2.55;
    const y = 2.35 - i * 0.32;
    box(root, 5.7, 0.34, 1.9, M.stoneLight, 5.2, y, z);
    box(root, 5.25, 0.08, 1.68, M.grass2, 5.2, y + 0.20, z);
    box(root, 5.7, 0.34, 1.9, M.stone, -5.2, y, z);
    box(root, 5.25, 0.08, 1.68, M.grass, -5.2, y + 0.20, z);
  }

  // Upper platform and brick parapet.
  box(root, 13.7, 0.42, 8.4, M.stoneLight, 0, 2.45, 0.0);
  box(root, 13.4, 0.28, 0.32, M.brick, 0, 2.92, -4.0);
  box(root, 13.4, 0.28, 0.32, M.brick, 0, 2.92, 4.0);
  box(root, 0.32, 0.28, 8.0, M.brick, -6.55, 2.92, 0);
  box(root, 0.32, 0.28, 8.0, M.brick, 6.55, 2.92, 0);
  // Parapet capstones.
  for (let i = -6; i <= 6; i++) {
    box(root, 0.78, 0.12, 0.42, M.stoneLight, i, 3.12, -4.0);
    box(root, 0.78, 0.12, 0.42, M.stoneLight, i, 3.12, 4.0);
  }

  // Front approach stairs.
  makeStaircase(root, -4.5, -7.0, 3.0, 15, 0.19, 0.40, M.stoneDark);
  // Stair side cheek walls.
  box(root, 0.45, 2.1, 6.0, M.stone, -6.15, 1.05, -6.7);
  box(root, 0.45, 2.1, 6.0, M.stone, -2.85, 1.05, -6.7);

  // Gate pavilion lower and upper tiers.
  makePavilionLevel(root, 12.8, 8.6, 3.35, 1.0, false);
  makePavilionLevel(root, 9.2, 6.5, 6.15, 0.88, true);

  // Gatehouse enclosure wall and timber entrance door.
  box(root, 9.6, 0.95, 0.28, M.brick, 0, 3.85, -3.8);
  box(root, 1.35, 1.65, 0.14, M.wood, 0, 3.65, -3.98);
  box(root, 1.42, 0.12, 0.18, M.woodLight, 0, 4.5, -3.98);
  for (let i = -2; i <= 2; i++) {
    cylinder(root, 0.025, 0.025, 0.05, M.gold, i * 0.23, 3.7, -4.08, 8);
  }
  // Small tiled awning above door.
  makeRoof(root, 2.1, 1.25, 4.62, -4.05, 0.28);

  // Decorative circular motifs on upper red frieze.
  for (let i = -5; i <= 5; i++) {
    const disc = cylinder(root, 0.11, 0.11, 0.035, M.cream, i * 0.72, 7.82, -2.98, 24);
    disc.rotation.x = Math.PI / 2;
    const inner = cylinder(root, 0.055, 0.055, 0.045, M.blue, i * 0.72, 7.82, -3.01, 24);
    inner.rotation.x = Math.PI / 2;
  }

  // A few grass tufts and low shrubs around the base.
  for (let i = 0; i < (options.ground === false ? 0 : 36); i++) {
    const x = -11 + (i % 9) * 2.7;
    const z = 6.2 + Math.floor(i / 9) * 1.2;
    const tuft = new THREE.Group();
    tuft.position.set(x, -0.05, z);
    root.add(tuft);
    for (let j = 0; j < 4; j++) {
      const blade = new THREE.Mesh(
        new THREE.ConeGeometry(0.08, 0.48 + (j % 2) * 0.12, 5),
        j % 2 ? M.grass2 : M.green
      );
      blade.position.set((j - 1.5) * 0.09, 0.20, 0);
      blade.rotation.z = (j - 1.5) * 0.16;
      tuft.add(blade);
    }
  }

  // Set a useful default orientation: entrance and front stairs face -Z.
  root.rotation.y = options.rotationY ?? 0;
  root.position.set(
    options.position?.x ?? 0,
    options.position?.y ?? 0,
    options.position?.z ?? 0
  );
  return root;
}

// Convenience scene setup. Use this if you want a quick standalone preview.
export function addKoreanFortressLighting(scene) {
  scene.background = new THREE.Color("#9fc5e9");
  scene.fog = new THREE.Fog("#9fc5e9", 45, 110);
  scene.add(new THREE.HemisphereLight(0xeaf4ff, 0x77705b, 2.0));
  const sun = new THREE.DirectionalLight(0xfff1d8, 3.0);
  sun.position.set(-18, 28, -12);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -25;
  sun.shadow.camera.right = 25;
  sun.shadow.camera.top = 25;
  sun.shadow.camera.bottom = -25;
  scene.add(sun);
}
