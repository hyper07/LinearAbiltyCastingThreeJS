import * as THREE from 'three';
import { mergeStatic } from './drawcost.js';

/**
 * Gyeongbokgung's axis behind Gwanghwamun, laid out where the building register has it (its low blocks for
 * the gates and corridors are left out: SKIP_IN) and drawn as the palace is — from the south, going north:
 *
 *   the south wall       white plaster, a dark tiled cap, either side of the gate (the gate's own wings are the model's)
 *   the forecourt        pale paving; Geumcheon, the palace stream, across it, Yeongjegyo's stone bridge over it
 *   Heungnyemun          the second gate: a stone base with a tunnel, two storeys, two roofs; its corridors to either side
 *   the second yard      paving, the stone path up its middle, corridors east and west
 *   Geunjeongmun         the gate to the throne court: one storey on a stone base, one great roof
 *   the throne court     paving, the raised stone path to the hall (the hall itself: skyline.js), corridors round it
 *
 * The corridors (haenggak): a stone plinth, cream plaster between vermilion columns with a small window a bay,
 * a dark hipped roof. The long ones step with the land, a chunk at a time. Everything is drawn in code (the
 * tiles, plaster and paving are canvas textures) from skyline.js's own hanok kit, which it passes in (`kit`),
 * and merged by material (drawcost.js).
 */

/** Where things are (world metres, x east, z south; north is −z): the register's gates, the palace's walls. */
export const COURTS = {
  /** Gwanghwamun's south wall, either side of the gate. */
  wall: { z: -1084, thick: 3, high: 4, west: [-240, -107], east: [-67, 62] },
  /** Geumcheon, the stream across the forecourt, and Yeongjegyo over it on the axis. */
  stream: { z: -1150, x0: -172, x1: -2, wide: 8.4, bridge: { x: -90, wide: 13, long: 10 } },
  /** The second gate (the register's block at (−92, −1186)) and the third (−88, −1273). */
  heungnyemun: { x: -92, z: -1186, wide: 30, deep: 15 },
  geunjeongmun: { x: -88, z: -1273, wide: 24, deep: 12 },
  /** The corridors' middle lines: east and west (running north–south), south line of the second yard, the court's south and north. */
  sides: { west: -146, east: -29, z0: -1186, z1: -1436 },
  lines: { second: -1186, third: -1273, north: -1436 },
  /** The yards' paving (x0, x1, z0, z1, with z0 < z1: the grid faces up that way): forecourt, second yard, throne court. */
  floors: { fore: [-168, -6, -1180, -1092], second: [-142, -33, -1269, -1190], court: [-142, -33, -1432, -1277] },
  /** The raised stone path up the axis, from Heungnyemun's north door to the throne hall's steps. */
  path: { wide: 6.4, from: [-92, -1196], to: [-83, -1328] }
};

/** Register blocks whose middles are inside these rectangles (minx, minz, maxx, maxz) and under 10 m are not drawn: they are these corridors and gates. */
export const SKIP_IN = [
  [-165, -1445, -12, -1172],
  // the forecourt's own little blocks (by the stream, the bridge)
  [-170, -1182, -5, -1092],
  [-142, -1091, -98, -1077],
  [-80, -1091, -35, -1077]
];

const CORRIDOR = { deep: 8, high: 4.2, plinth: 0.9 };

/** A canvas texture helper from the kit: (w, h, draw) → texture. */
function textures(canvasTex) {
  return {
    // pale granite flags, a joint every 2.4 m
    paving: canvasTex(128, 128, (x, w, h) => {
      x.fillStyle = '#d8d0c0';
      x.fillRect(0, 0, w, h);
      for (let j = 0; j < 4; j++) {
        for (let i = 0; i < 4; i++) {
          const v = 200 + ((i * 7 + j * 13) % 5) * 5;
          x.fillStyle = `rgb(${v + 12},${v + 6},${v - 6})`;
          x.fillRect(i * 32 + 1, j * 32 + 1, 30, 30);
        }
      }
      x.fillStyle = 'rgba(70,62,50,0.22)';
      for (let k = 0; k < 4; k++) {
        x.fillRect(k * 32, 0, 1.5, h);
        x.fillRect(0, k * 32, w, 1.5);
      }
      for (let k = 0; k < 160; k++) {
        x.fillStyle = `rgba(${k % 2 ? '90,80,64' : '255,255,255'},0.08)`;
        x.fillRect(((k * 53) % 126) + 1, ((k * 31) % 126) + 1, 2, 2);
      }
    }),
    // the stone path: long slabs, a darker pair of edge lines
    path: canvasTex(64, 128, (x, w, h) => {
      x.fillStyle = '#c9c2b4';
      x.fillRect(0, 0, w, h);
      x.fillStyle = 'rgba(60,54,44,0.3)';
      x.fillRect(0, 0, w, 3);
      x.fillRect(0, 62, w, 3);
      x.fillRect(0, 0, 2, h);
      x.fillRect(w - 2, 0, 2, h);
      x.fillRect(w / 2 - 1, 0, 2, h);
      for (let k = 0; k < 90; k++) {
        x.fillStyle = `rgba(${k % 2 ? '90,80,64' : '255,255,255'},0.1)`;
        x.fillRect(((k * 29) % 60) + 2, ((k * 47) % 124) + 2, 2, 2);
      }
    }),
    // white plaster with courses of brick-like joints
    plaster: canvasTex(64, 64, (x, w, h) => {
      x.fillStyle = '#efe9dc';
      x.fillRect(0, 0, w, h);
      x.fillStyle = 'rgba(120,108,90,0.18)';
      for (let r = 0; r < 8; r++) {
        x.fillRect(0, r * 8, w, 1);
        for (let c = 0; c < 4; c++) x.fillRect(((c * 16 + (r % 2) * 8) % w), r * 8, 1, 8);
      }
    }),
    // a corridor's wall: cream between columns, one small window a bay, the beam's paint above, a stone footing below
    corridor: canvasTex(64, 64, (x, w, h) => {
      x.fillStyle = '#eadfc4';
      x.fillRect(0, 0, w, h);
      x.fillStyle = '#9b958a';
      x.fillRect(0, 54, w, 10);
      x.fillStyle = '#a8392b';
      x.fillRect(18, 20, 28, 22);
      x.fillStyle = '#3a2a22';
      x.fillRect(21, 23, 22, 16);
      x.fillStyle = '#c9a56a';
      x.fillRect(31, 23, 2, 16);
      x.fillRect(21, 30, 22, 2);
      x.fillStyle = '#2f7a64';
      x.fillRect(0, 0, w, 8);
      x.fillStyle = '#c8432f';
      for (let k = 0; k < 8; k++) x.fillRect(k * 8 + 2, 2, 4, 4);
    })
  };
}

/** A grid of paving following the land: `x0 … x1` × `z0 … z1`, `up` over the ground, texture repeating every `per` m. */
function floor(g, mat, origin, y, [x0, x1, z0, z1], { up = 0.3, step = 6, per = 4.8 } = {}) {
  const nx = Math.max(1, Math.ceil((x1 - x0) / step));
  const nz = Math.max(1, Math.ceil((z1 - z0) / step));
  const pos = [];
  const uv = [];
  const idx = [];
  for (let j = 0; j <= nz; j++) {
    for (let i = 0; i <= nx; i++) {
      const x = x0 + ((x1 - x0) * i) / nx;
      const z = z0 + ((z1 - z0) * j) / nz;
      pos.push(x - origin.x, y(x, z) + up, z - origin.z);
      uv.push(x / per, z / per);
    }
  }
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i;
      const b = a + 1;
      const c = a + nx + 1;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat);
  m.receiveShadow = true;
  g.add(m);
}

/**
 * The palace's courts, as a group in the landmark's frame. `kit`: skyline.js's hanok kit (roofOn, storey,
 * stoneBox, wallBox, canvasTex), `m` its shared materials, `ground(x, z)` the land, `base` the ground at
 * the group's origin `origin` ({ x, z }). Returns { group, mats } (`mats`: what glows at night — all of them).
 */
export function palaceCourts({ kit, m, ground, origin, base }) {
  const { roofOn, storey, stoneBox, canvasTex } = kit;
  const tex = textures(canvasTex);
  const mats = {
    // (each glows a little after dark, by its own texture: the courts are lit, paving and walls and all)
    paving: new THREE.MeshLambertMaterial({ map: tex.paving, emissive: '#7a6a52', emissiveMap: tex.paving, emissiveIntensity: 0 }),
    path: new THREE.MeshLambertMaterial({ map: tex.path, emissive: '#7a6a52', emissiveMap: tex.path, emissiveIntensity: 0 }),
    plaster: new THREE.MeshLambertMaterial({ map: tex.plaster, emissive: '#c8b898', emissiveMap: tex.plaster, emissiveIntensity: 0 }),
    corridor: new THREE.MeshLambertMaterial({ map: tex.corridor, emissive: '#ffcf8a', emissiveMap: tex.corridor, emissiveIntensity: 0 }),
    water: new THREE.MeshLambertMaterial({ color: '#5b8ea8', emissive: '#1d3d55', emissiveIntensity: 0 })
  };
  const g = new THREE.Group();
  g.name = 'PalaceCourts';
  const y = (x, z) => ground(x, z) - base;
  const put = (o, x, z, dy = 0, rot = 0, parent = g) => {
    o.position.set(x - origin.x, y(x, z) + dy, z - origin.z);
    o.rotation.y = rot;
    parent.add(o);
    return o;
  };

  // ---- the paving: the three yards, and the path up the axis
  floor(g, mats.paving, origin, y, COURTS.floors.fore);
  floor(g, mats.paving, origin, y, COURTS.floors.second);
  floor(g, mats.paving, origin, y, COURTS.floors.court);
  {
    const [x0, z0] = COURTS.path.from;
    const [x1, z1] = COURTS.path.to;
    const n = Math.ceil((z0 - z1) / 11);
    for (let k = 0; k < n; k++) {
      const t0 = k / n;
      const t1 = (k + 1) / n;
      const za = z0 + (z1 - z0) * t0;
      const zb = z0 + (z1 - z0) * t1;
      const xa = x0 + (x1 - x0) * t0;
      const xb = x0 + (x1 - x0) * t1;
      const len = Math.hypot(xb - xa, zb - za);
      const slab = stoneBox(COURTS.path.wide, 0.5, len + 0.4, mats.path, 4.8);
      // (a hand's breadth over the paving; turned to follow the axis, which leans a little)
      put(slab, (xa + xb) / 2, (za + zb) / 2, 0.2, Math.atan2(xb - xa, zb - za));
    }
  }

  // ---- Geumcheon and Yeongjegyo
  {
    const s = COURTS.stream;
    const len = s.x1 - s.x0;
    const xm = (s.x0 + s.x1) / 2;
    for (const side of [-1, 1]) {
      const bank = stoneBox(len, 1.3, 1.4, m.stone, 3);
      put(bank, xm, s.z + (side * (s.wide + 1.4)) / 2, 0.55);
    }
    const water = new THREE.Mesh(new THREE.BoxGeometry(len, 0.2, s.wide), mats.water);
    put(water, xm, s.z, 0.3);
    // the bridge: a stone deck over the water, rails with posts, two steps up at each end
    const b = s.bridge;
    const deck = stoneBox(b.wide, 0.7, b.long, m.stone, 3);
    put(deck, b.x, s.z, 1.35);
    for (const sx of [-1, 1]) {
      const rail = stoneBox(0.5, 0.25, b.long, m.stone, 3);
      put(rail, b.x + sx * (b.wide / 2 - 0.4), s.z, 2.45);
      for (let k = 0; k <= 4; k++) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 1.1, 6), m.stone);
        put(post, b.x + sx * (b.wide / 2 - 0.4), s.z - b.long / 2 + 0.6 + (k * (b.long - 1.2)) / 4, 1.95);
      }
    }
    // two steps up at each end: 0.6 and 1.15 high, the lower one farther out
    for (const sz of [-1, 1]) {
      for (const [h, out] of [[0.6, 2.0], [1.15, 0.7]]) {
        const step = stoneBox(b.wide - 1, h, 1.3, m.stone, 3);
        put(step, b.x, s.z + sz * (b.long / 2 + out), h / 2 - 0.05);
      }
    }
  }

  // ---- the south wall either side of the gate, and the forecourt's side walls
  const wall = (x0, x1, z, thick = COURTS.wall.thick, high = COURTS.wall.high) => {
    const len = x1 - x0;
    const w = stoneBox(len, high + 1.5, thick, mats.plaster, 3);
    put(w, (x0 + x1) / 2, z, (high - 1.5) / 2 + 0);
    // (a thin dark cap with a little overhang, over a course of tile ends)
    const cap = stoneBox(len + 0.4, 0.22, thick + 1.1, m.ridge, 3);
    put(cap, (x0 + x1) / 2, z, high + 0.3);
    const lip = stoneBox(len + 0.1, 0.4, thick + 0.8, m.tiles, 3);
    put(lip, (x0 + x1) / 2, z, high - 0.1);
    // (a post and its little cap every 16 m)
    for (let k = 0; k <= Math.floor(len / 16); k++) {
      const post = stoneBox(1.1, 0.7, thick + 0.4, mats.plaster, 3);
      put(post, x0 + 0.6 + k * 16, z, high + 0.1);
    }
  };
  const W = COURTS.wall;
  wall(W.west[0], W.west[1], W.z);
  wall(W.east[0], W.east[1], W.z);
  for (const x of [COURTS.stream.x0, COURTS.stream.x1]) {
    const len = COURTS.lines.second - W.z;
    const side = stoneBox(3, 5.5, Math.abs(len), mats.plaster, 3);
    put(side, x, (W.z + COURTS.lines.second) / 2, 1.25);
    const cap = stoneBox(4.4, 0.5, Math.abs(len) + 0.6, m.ridge, 3);
    put(cap, x, (W.z + COURTS.lines.second) / 2, 4.2);
  }
  wall(COURTS.stream.x0, COURTS.sides.west - 4, COURTS.lines.second);
  wall(COURTS.sides.east + 4, COURTS.stream.x1, COURTS.lines.second);

  // ---- a corridor of `len` metres (along x about its middle), its wall, roof and footing
  const corridor = (len) => {
    const c = new THREE.Group();
    const foot = stoneBox(len + 1.2, CORRIDOR.plinth + 3, CORRIDOR.deep + 1.2, m.stone, 3);
    foot.position.y = CORRIDOR.plinth / 2 - 1.5;
    c.add(foot);
    const wallMat = m.walls;
    m.walls = mats.corridor; // (storey() draws its walls in m.walls: for the corridors, the cream with windows)
    storey(c, m, len, CORRIDOR.deep, CORRIDOR.high, CORRIDOR.plinth, { bay: 4 });
    m.walls = wallMat;
    roofOn(c, m, len + 3.4, CORRIDOR.deep + 4.2, 2.7, CORRIDOR.plinth + CORRIDOR.high + 0.8, { lift: 0.55, ridge: 1 });
    return c;
  };
  /** A run of corridor from (xa, za) to (xb, zb) (one axis), chunked by `chunk` m, each chunk on the land under it. */
  const run = (xa, za, xb, zb, chunk = 41) => {
    const alongX = Math.abs(xb - xa) >= Math.abs(zb - za);
    const total = alongX ? Math.abs(xb - xa) : Math.abs(zb - za);
    const n = Math.max(1, Math.round(total / chunk));
    const len = total / n;
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n;
      const x = xa + (xb - xa) * t;
      const z = za + (zb - za) * t;
      // the chunk sits on the land's highest point under it (its footing goes down into the slope)
      let top = -Infinity;
      for (let q = 0; q <= 4; q++) {
        const u = (k + q / 4) / n;
        top = Math.max(top, ground(xa + (xb - xa) * u, za + (zb - za) * u));
      }
      const c = corridor(len + 0.1);
      c.position.set(x - origin.x, top - base + 0.05, z - origin.z);
      c.rotation.y = alongX ? 0 : Math.PI / 2;
      g.add(c);
    }
  };

  // ---- Heungnyemun, the second gate: a stone base with a tunnel through it, two storeys, two roofs
  const gate2 = (cx, cz, { wide, deep, two = true }) => {
    const gg = new THREE.Group();
    const open = two ? 7.2 : 6.4;
    const bh = two ? 4.4 : 3.2;
    const side = (wide - open) / 2;
    for (const sx of [-1, 1]) {
      const blk = stoneBox(side, bh, deep, m.stone, 3);
      blk.position.set(sx * (open / 2 + side / 2), bh / 2 - 0.3, 0);
      gg.add(blk);
    }
    const lintel = stoneBox(wide, 0.9, deep, m.stone, 3);
    lintel.position.y = bh + 0.15;
    gg.add(lintel);
    const floorY = bh + 0.6;
    if (two) {
      storey(gg, m, wide - 5, deep - 3, 4.8, floorY, { bay: 4 });
      roofOn(gg, m, wide + 4.5, deep + 7, 2.5, floorY + 5.2, { lift: 1.2 });
      storey(gg, m, wide - 9, deep - 7, 3.4, floorY + 6.2, { bay: 4 });
      roofOn(gg, m, wide + 1.5, deep + 3, 6.2, floorY + 10, { lift: 1.6 });
    } else {
      storey(gg, m, wide - 3, deep - 3, 4.4, floorY, { bay: 4 });
      roofOn(gg, m, wide + 5, deep + 6.5, 5.2, floorY + 4.8, { lift: 1.3 });
    }
    // the passage: a stone floor, the sides' footing
    const way = stoneBox(open, 0.3, deep + 2, mats.path, 3);
    way.position.y = -0.1;
    gg.add(way);
    put(gg, cx, cz);
    return gg;
  };
  const H = COURTS.heungnyemun;
  const G = COURTS.geunjeongmun;
  gate2(H.x, H.z, { wide: H.wide, deep: H.deep });
  gate2(G.x, G.z, { wide: G.wide, deep: G.deep, two: false });

  // ---- the corridors
  const S = COURTS.sides;
  const L = COURTS.lines;
  // the second gate's: south line of the second yard, either side of it
  run(S.west - 4, L.second, H.x - H.wide / 2 - 2, L.second);
  run(H.x + H.wide / 2 + 2, L.second, S.east + 4, L.second);
  // the third gate's: the second yard's north side and the throne court's south side
  run(S.west - 4, L.third, G.x - G.wide / 2 - 2, L.third);
  run(G.x + G.wide / 2 + 2, L.third, S.east + 4, L.third);
  // east and west, all the way up the two yards; the court's north side
  run(S.west, S.z0 + 4, S.west, S.z1 - 4);
  run(S.east, S.z0 + 4, S.east, S.z1 - 4);
  run(S.west + 4, L.north, S.east - 4, L.north, 60);

  mergeStatic(g);
  return { group: g, mats: Object.values(mats) };
}
