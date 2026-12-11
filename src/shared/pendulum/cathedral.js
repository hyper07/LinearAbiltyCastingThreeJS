/**
 * A procedural Gothic cathedral for the pendulum lab — this platform's answer to
 * codevember 2026 / 18 ("Pendulum": two chrome pendulums swinging through a
 * sunlit cathedral, mrdoob.github.io/codevember-2026/18/). Everything is
 * generated: ashlar and flagstone canvases, stained glass, the vault, the
 * colonnade, the light shafts, the dust. Pure layout helpers (columnLayout,
 * windowLayout, archPoints, lancetHole) are unit-tested in
 * tests/unit/pendulum.test.mjs; the canvas parts run in the browser only.
 *
 * Metres. Nave: 48 m long (z −24…24), walls at x = ±7.5, colonnade at x = ±4.5
 * on 6 m bays, arcade springing y = 8, vault springs at y = 13 to an apex of 21.
 * The sun comes from +x and high (SUN_DIR) so the clerestory on that side throws
 * shafts across the nave — the same vector the directional light uses (lab.js).
 */
import * as THREE from 'three/webgpu';
import { mix, texture } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const NAVE = {
  length: 48, halfLength: 24,
  halfWidth: 7.5,          // side-wall centreline
  columnX: 4.5,            // colonnade axis
  bay: 6,
  columnH: 8,              // capital top = arcade springing
  wallH: 21,
  wallT: 0.7,
  vaultSpring: 13, vaultRise: 8, vaultT: 0.55,
  windowW: 1.8, windowY0: 12, windowY1: 18.5,
  eyeHeight: 1.7
};

/** Unit vector from the scene toward the sun; the light and the shafts share it.
 *  Low and from +x: the clerestory then washes the floor and the far wall with
 *  long sun patches instead of thin strips in a shadowed nave. */
export const SUN_DIR = new THREE.Vector3(0.35, 0.62, -0.42).normalize();

/** The nine column stations along the nave (z = −24 … 24, every 6 m). */
export const COLUMN_Z = Array.from({ length: 9 }, (_, i) => -NAVE.halfLength + i * NAVE.bay);

/** 18 columns: both sides of the colonnade at every station. */
export function columnLayout() {
  const out = [];
  for (const z of COLUMN_Z) for (const x of [-NAVE.columnX, NAVE.columnX]) out.push({ x, z });
  return out;
}

/** 16 clerestory lancets: eight per side wall, one per bay, centred on the bay. */
export function windowLayout() {
  const out = [];
  for (let i = 0; i < 8; i++) {
    const z = -21 + i * NAVE.bay;
    for (const x of [-NAVE.halfWidth, NAVE.halfWidth]) out.push({ x, z, y0: NAVE.windowY0, y1: NAVE.windowY1, w: NAVE.windowW });
  }
  return out;
}

/**
 * A two-arc pointed arch in the XY plane, springing at y = 0:
 * (−span/2, 0) → apex (0, rise) → (span/2, 0). Each arc is centred on the
 * springing line at (±cx, 0) with cx = rise²/span − span/4 and radius
 * R = span/4 + rise²/span, so an equilateral arch (rise = span·√3/2) gives
 * cx = span/2, R = span — the classic definition — for free.
 */
export function archPoints(span, rise, segments = 16) {
  const cx = rise * rise / span - span / 4;
  const R = span / 4 + rise * rise / span;
  const aApex = Math.atan2(rise, -cx);
  const pts = [];
  for (let i = 0; i <= segments; i++) {
    const a = Math.PI + (aApex - Math.PI) * (i / segments);
    pts.push(new THREE.Vector2(cx + R * Math.cos(a), R * Math.sin(a)));
  }
  for (let i = 1; i <= segments; i++) {
    const a = (Math.PI - aApex) * (1 - i / segments);
    pts.push(new THREE.Vector2(-cx + R * Math.cos(a), R * Math.sin(a)));
  }
  return pts;
}

/** A lancet window hole in shape space: rectangle with a pointed (two-curve) head. */
/** A lancet window hole in shape space: rectangle with a pointed (two-curve) head, centred on x = cx. */
export function lancetHole(w, y0, y1, cx = 0) {
  const p = new THREE.Path();
  const hw = w / 2, shoulder = y1 - w * 0.8;
  p.moveTo(cx - hw, y0);
  p.lineTo(cx - hw, shoulder);
  p.quadraticCurveTo(cx - hw * 0.85, y1, cx, y1);
  p.quadraticCurveTo(cx + hw * 0.85, y1, cx + hw, shoulder);
  p.lineTo(cx + hw, y0);
  p.closePath();
  return p;
}

// ── canvas textures ────────────────────────────────────────────────────────
// Deterministic speckle: the same cathedral every load.
const rnd = (seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647)(1234567);

function canvasTexture(w, h, draw, { repeat } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (repeat) t.repeat.set(repeat[0], repeat[1]);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function speckle(ctx, w, h, n, a = 0.07) {
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = rnd() < 0.5 ? `rgba(255,250,235,${rnd() * a})` : `rgba(40,32,22,${rnd() * a})`;
    ctx.fillRect(rnd() * w, rnd() * h, 1.6, 1.6);
  }
}

/** Ashlar: 4 m of wall per tile, four staggered courses, mortar joints, weathering. */
function drawStone(ctx, s) {
  ctx.fillStyle = '#6f6759'; ctx.fillRect(0, 0, s, s);
  const courses = 4, ch = s / courses, bw = ch * 1.4;
  for (let r = 0; r < courses; r++) {
    const off = (r % 2) * bw * 0.5;
    for (let x0 = -bw; x0 < s + bw; x0 += bw) {
      const j = 0.86 + rnd() * 0.28;
      ctx.fillStyle = `rgb(${(143 * j) | 0},${(134 * j) | 0},${(116 * j) | 0})`;
      ctx.fillRect(x0 + off + 1.5, r * ch + 1.5, bw - 3, ch - 3);
    }
  }
  speckle(ctx, s, s, 5000);
}

/** Flagstones: 4 m of floor per tile, 2×2 worn slabs. */
function drawFloor(ctx, s) {
  ctx.fillStyle = '#4c463c'; ctx.fillRect(0, 0, s, s);
  const n = 2, cell = s / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const k = 0.85 + rnd() * 0.3;
    ctx.fillStyle = `rgb(${(95 * k) | 0},${(88 * k) | 0},${(76 * k) | 0})`;
    ctx.fillRect(i * cell + 2, j * cell + 2, cell - 4, cell - 4);
    const g = ctx.createRadialGradient(i * cell + cell / 2, j * cell + cell / 2, cell * 0.1, i * cell + cell / 2, j * cell + cell / 2, cell * 0.7);
    g.addColorStop(0, 'rgba(205,195,172,0.10)'); g.addColorStop(1, 'rgba(0,0,0,0.07)');
    ctx.fillStyle = g; ctx.fillRect(i * cell + 2, j * cell + 2, cell - 4, cell - 4);
  }
  speckle(ctx, s, s, 4000, 0.09);
}

const GLASS_PALETTES = [
  ['#a11d2e', '#1d3a8f', '#c98a1b', '#1f6b40', '#5c3998', '#b5541a'],
  ['#1d3a8f', '#a11d2e', '#1f6b40', '#c98a1b', '#2f5a94', '#7c1d47'],
  ['#c98a1b', '#5c3998', '#a11d2e', '#2a7d5c', '#1d3a8f', '#b08a3e']
];

/** Leaded diamond lattice in three palette variants; doubles as the emissive map that makes the glass glow. */
function glassTexture(variant) {
  return canvasTexture(256, 512, (ctx, w, h) => {
    const pal = GLASS_PALETTES[variant % GLASS_PALETTES.length];
    ctx.fillStyle = '#141009'; ctx.fillRect(0, 0, w, h);
    const cols = 4, rows = 9, cw = w / cols, ch = h / rows;
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const x = i * cw, y = j * ch;
      ctx.beginPath();
      ctx.moveTo(x + cw / 2, y); ctx.lineTo(x + cw, y + ch / 2); ctx.lineTo(x + cw / 2, y + ch); ctx.lineTo(x, y + ch / 2);
      ctx.closePath();
      ctx.fillStyle = pal[(i * 7 + j * 5 + variant) % pal.length];
      ctx.fill();
      ctx.strokeStyle = '#241d14'; ctx.lineWidth = 3; ctx.stroke();
    }
    ctx.strokeStyle = '#d9b45e'; ctx.lineWidth = 10; ctx.strokeRect(5, 5, w - 10, h - 10);
    const g = ctx.createRadialGradient(w / 2, h * 0.45, 20, w / 2, h * 0.45, h * 0.6);
    g.addColorStop(0, 'rgba(255,240,200,0.35)'); g.addColorStop(1, 'rgba(255,240,200,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  });
}

/** The west rose: two rings of petals, a gilt centre, a tracery ring. */
function roseTexture() {
  return canvasTexture(512, 512, (ctx, s) => {
    const pal = GLASS_PALETTES[0];
    ctx.fillStyle = '#1a1510'; ctx.fillRect(0, 0, s, s);
    const cx = s / 2, cy = s / 2;
    for (let ring = 0; ring < 2; ring++) {
      const r0 = ring === 0 ? s * 0.10 : s * 0.26, r1 = ring === 0 ? s * 0.26 : s * 0.44;
      const n = ring === 0 ? 6 : 12;
      for (let i = 0; i < n; i++) {
        const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx + r0 * Math.cos(a0), cy + r0 * Math.sin(a0));
        ctx.arc(cx, cy, r1, a0, a1);
        ctx.closePath();
        ctx.fillStyle = pal[(i + ring * 3) % pal.length]; ctx.fill();
        ctx.strokeStyle = '#241d14'; ctx.lineWidth = 4; ctx.stroke();
      }
    }
    ctx.beginPath(); ctx.arc(cx, cy, s * 0.09, 0, Math.PI * 2);
    ctx.fillStyle = '#e8c86a'; ctx.fill();
    ctx.strokeStyle = '#241d14'; ctx.lineWidth = 4; ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, s * 0.47, 0, Math.PI * 2);
    ctx.strokeStyle = '#d9b45e'; ctx.lineWidth = 12; ctx.stroke();
    const g = ctx.createRadialGradient(cx, cy, 20, cx, cy, s * 0.55);
    g.addColorStop(0, 'rgba(255,240,200,0.30)'); g.addColorStop(1, 'rgba(255,240,200,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, s, s);
  });
}

/** A light shaft: bright at the window (v = 1), fading to the floor (v = 0), soft u edges, dusty streaks. */
function shaftTexture() {
  return canvasTexture(64, 256, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(255,236,190,0.90)');
    g.addColorStop(0.55, 'rgba(255,232,180,0.35)');
    g.addColorStop(1, 'rgba(255,230,175,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'destination-out';
    const e = ctx.createLinearGradient(0, 0, w, 0);
    e.addColorStop(0, 'rgba(0,0,0,1)'); e.addColorStop(0.18, 'rgba(0,0,0,0)');
    e.addColorStop(0.82, 'rgba(0,0,0,0)'); e.addColorStop(1, 'rgba(0,0,0,1)');
    ctx.fillStyle = e; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 7; i++) {
      ctx.fillStyle = `rgba(0,0,0,${0.1 + rnd() * 0.25})`;
      ctx.fillRect(rnd() * w, 0, 1 + rnd() * 2, h);
    }
    ctx.globalCompositeOperation = 'source-over';
  });
}

/** A dust mote: a soft round sprite for the Points cloud. */
function dustSprite() {
  return canvasTexture(32, 32, (ctx, s) => {
    const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(255,244,220,1)'); g.addColorStop(0.4, 'rgba(255,240,210,0.5)'); g.addColorStop(1, 'rgba(255,240,210,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, s, s);
  });
}

// ── the building ───────────────────────────────────────────────────────────

/**
 * Builds the whole cathedral. `reflectorNode` (a TSL reflector created in
 * lab.js) turns the floor into a polished mirror; without it the floor is
 * plain stone. Returns { group, floor, shafts, dust, updateDust(t), dispose() }.
 */
export function createCathedral({ reflectorNode = null } = {}) {
  const group = new THREE.Group();
  group.name = 'Cathedral';
  const allMats = [];

  const stoneTex = canvasTexture(512, 512, drawStone);
  const floorTex = canvasTexture(512, 512, drawFloor, { repeat: [4, 12] });
  const glassTex = [0, 1, 2].map(glassTexture);
  const roseTex = roseTexture();
  const shaftTex = shaftTexture();
  const dustTex = dustSprite();

  const stoneMat = (tex, color, roughness = 0.92) => {
    const m = new THREE.MeshStandardMaterial({ map: tex, color, roughness, metalness: 0 });
    allMats.push(m);
    return m;
  };
  // Extrude UVs are in metres (repeat 0.25 → a 4 m tile); instanced and tube
  // UVs run 0..1, so those get their own repeats.
  const cloned = (repeat) => {
    const t = stoneTex.clone();
    t.repeat.set(repeat[0], repeat[1]);
    t.needsUpdate = true;
    return t;
  };
  const wallMat = stoneMat(cloned([0.25, 0.25]), 0xc4b69e);
  const vaultMat = stoneMat(cloned([0.35, 0.35]), 0xa99878);
  const columnMat = stoneMat(cloned([1.2, 2.4]), 0xbcaf97);
  const archMat = stoneMat(cloned([5, 1]), 0xb3a68c);
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xc9a34e, metalness: 1, roughness: 0.3, envMapIntensity: 1.1 });
  allMats.push(brassMat);
  const glassMat = (tex) => {
    const m = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 2.1, roughness: 0.4, metalness: 0, side: THREE.DoubleSide });
    allMats.push(m);
    return m;
  };

  // ── floor: flagstones, or a mirror when a reflector node is given ──
  const floorGeo = new THREE.PlaneGeometry(16.4, 50.2);
  floorGeo.rotateX(-Math.PI / 2);
  let floor;
  if (reflectorNode) {
    // Polished stone: the mirror carries the reflection, the sky's specular
    // stays a whisper (roughness up, envMapIntensity down) or the floor turns
    // into a blue pool at grazing angles. The stone side is darkened so the
    // mirror reads as light streaks on dark polish, not a flat blue sheet.
    const floorMat = new THREE.MeshStandardNodeMaterial({ roughness: 0.3, metalness: 0, envMapIntensity: 0.25 });
    allMats.push(floorMat);
    floorMat.colorNode = mix(texture(floorTex).mul(0.5), reflectorNode, 0.55).mul(0.95);
    floor = new THREE.Mesh(floorGeo, floorMat);
    // The mirror plane is the target's local +z: turn it up and park it 2 mm
    // under the slab, so the undersides of things standing on the floor are
    // drawn instead of clipped (codevember's trick, in one line each).
    reflectorNode.target.rotation.x = -Math.PI / 2;
    reflectorNode.target.position.y = -0.002;
    floor.add(reflectorNode.target);
  } else {
    floor = new THREE.Mesh(floorGeo, stoneMat(floorTex, 0xa79d8a, 0.55));
  }
  floor.receiveShadow = true;
  floor.name = 'Floor';
  group.add(floor);

  // ── colonnade: one merged column geometry, instanced eighteen times ──
  const base = new THREE.BoxGeometry(1.5, 0.9, 1.5); base.translate(0, 0.45, 0);
  const shaft = new THREE.CylinderGeometry(0.42, 0.5, 6.5, 12); shaft.translate(0, 4.15, 0);
  const capital = new THREE.BoxGeometry(1.4, 0.6, 1.4); capital.translate(0, 7.7, 0);
  const abacus = new THREE.BoxGeometry(1.6, 0.2, 1.6); abacus.translate(0, 7.9, 0);
  const columnGeo = mergeGeometries([base, shaft, capital, abacus]);
  const columns = new THREE.InstancedMesh(columnGeo, columnMat, columnLayout().length);
  const m4 = new THREE.Matrix4();
  columnLayout().forEach((c, i) => columns.setMatrixAt(i, m4.makeTranslation(c.x, 0, c.z)));
  columns.castShadow = columns.receiveShadow = true;
  columns.name = 'Columns';
  group.add(columns);

  // ── arches: side arcades between the columns, transverse ribs across the nave ──
  const archGeos = [];
  const tubeAt = (span, rise, radius, matrix) => {
    const pts = archPoints(span, rise, 14).map(p => new THREE.Vector3(p.x, p.y, 0));
    const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 28, radius, 6, false);
    tube.applyMatrix4(matrix);
    archGeos.push(tube);
  };
  for (const x of [-NAVE.columnX, NAVE.columnX]) {
    for (let i = 0; i < COLUMN_Z.length - 1; i++) {
      const zc = (COLUMN_Z[i] + COLUMN_Z[i + 1]) / 2;
      tubeAt(NAVE.bay, NAVE.bay * Math.sqrt(3) / 2, 0.22,
        new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(x, NAVE.columnH, zc));
    }
  }
  for (const z of COLUMN_Z) {
    tubeAt(2 * NAVE.halfWidth, NAVE.vaultRise, 0.3,
      new THREE.Matrix4().makeTranslation(0, NAVE.vaultSpring, z));
  }
  const arches = new THREE.Mesh(mergeGeometries(archGeos), archMat);
  arches.castShadow = arches.receiveShadow = true;
  arches.name = 'Arches';
  group.add(arches);

  // ── vault: an extruded pointed-arch shell, springing y = 13 to an apex of 21 ──
  const outer = archPoints(2 * NAVE.halfWidth, NAVE.vaultRise, 24);
  const vaultShape = new THREE.Shape();
  vaultShape.moveTo(outer[0].x, outer[0].y + NAVE.vaultSpring);
  for (const p of outer.slice(1)) vaultShape.lineTo(p.x, p.y + NAVE.vaultSpring);
  for (let i = outer.length - 1; i >= 0; i--) vaultShape.lineTo(outer[i].x, outer[i].y + NAVE.vaultSpring - NAVE.vaultT);
  vaultShape.closePath();
  const vaultGeo = new THREE.ExtrudeGeometry(vaultShape, { depth: NAVE.length, bevelEnabled: false });
  vaultGeo.translate(0, 0, -NAVE.halfLength);
  const vault = new THREE.Mesh(vaultGeo, vaultMat);
  vault.castShadow = vault.receiveShadow = true;
  vault.name = 'Vault';
  group.add(vault);

  // ── walls: extruded shapes with window holes; the side walls carry the clerestory ──
  const wallGeos = [];
  const sideWallGeo = () => {
    const L = NAVE.length + NAVE.wallT;
    const s = new THREE.Shape();
    s.moveTo(-L / 2, 0); s.lineTo(L / 2, 0); s.lineTo(L / 2, NAVE.wallH); s.lineTo(-L / 2, NAVE.wallH); s.closePath();
    for (let i = 0; i < 8; i++) s.holes.push(lancetHole(NAVE.windowW, NAVE.windowY0, NAVE.windowY1, -21 + i * NAVE.bay));
    return new THREE.ExtrudeGeometry(s, { depth: NAVE.wallT, bevelEnabled: false });
  };
  const wallL = sideWallGeo();
  wallL.rotateY(Math.PI / 2);
  wallL.translate(-NAVE.halfWidth - NAVE.wallT / 2, 0, 0);
  const wallR = sideWallGeo();
  wallR.rotateY(-Math.PI / 2);
  wallR.translate(NAVE.halfWidth + NAVE.wallT / 2, 0, 0);
  wallGeos.push(wallL, wallR);

  const endWall = (holes) => {
    const W = 2 * (NAVE.halfWidth + NAVE.wallT / 2);
    const s = new THREE.Shape();
    s.moveTo(-W / 2, 0); s.lineTo(W / 2, 0); s.lineTo(W / 2, NAVE.wallH); s.lineTo(-W / 2, NAVE.wallH); s.closePath();
    s.holes.push(...holes);
    return new THREE.ExtrudeGeometry(s, { depth: NAVE.wallT, bevelEnabled: false });
  };
  // West: the rose and the door. East: three great lancets.
  const westGeo = endWall([
    new THREE.Path().absarc(0, 15, 2.9, 0, Math.PI * 2, true),
    lancetHole(2.6, -0.2, 5)
  ]);
  westGeo.translate(0, 0, -NAVE.halfLength - NAVE.wallT);
  const eastGeo = endWall([-4, 0, 4].map(x => lancetHole(2.0, 11, 18.5, x)));
  eastGeo.rotateY(Math.PI);
  eastGeo.translate(0, 0, NAVE.halfLength + NAVE.wallT);
  wallGeos.push(westGeo, eastGeo);

  const walls = new THREE.Mesh(mergeGeometries(wallGeos), wallMat);
  walls.castShadow = walls.receiveShadow = true;
  walls.name = 'Walls';
  group.add(walls);

  // ── glass: the glowing windows, in three palette variants ──
  const glassGeos = [[], [], []];
  windowLayout().forEach((win, i) => {
    const g = new THREE.PlaneGeometry(win.w, win.y1 - win.y0);
    g.rotateY(Math.PI / 2);
    g.translate(win.x, (win.y0 + win.y1) / 2, win.z);
    glassGeos[i % 3].push(g);
  });
  glassGeos.forEach((geos, v) => {
    const mesh = new THREE.Mesh(mergeGeometries(geos), glassMat(glassTex[v]));
    mesh.name = `Glass ${v}`;
    group.add(mesh);
  });
  const rose = new THREE.Mesh(new THREE.CircleGeometry(2.9, 40), glassMat(roseTex));
  rose.position.set(0, 15, -NAVE.halfLength - NAVE.wallT / 2);
  rose.name = 'Rose window';
  group.add(rose);
  for (const x of [-4, 0, 4]) {
    const g = new THREE.PlaneGeometry(2.0, 7.5);
    g.translate(x, 14.75, NAVE.halfLength + NAVE.wallT / 2);
    const mesh = new THREE.Mesh(g, glassMat(glassTex[1]));
    mesh.name = 'East glass';
    group.add(mesh);
  }
  // A dark portal behind the west door, so the doorway reads as an opening, not a hole in the sky.
  const portal = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 5.6), new THREE.MeshBasicMaterial({ color: 0x171310 }));
  allMats.push(portal.material);
  portal.position.set(0, 2.6, -NAVE.halfLength - NAVE.wallT - 0.15);
  group.add(portal);

  // ── light shafts: one slab per sun-side window edge, additive, fading to the floor ──
  const shaftGeos = [];
  for (const win of windowLayout()) {
    if (win.x < 0) continue; // only the sun side throws shafts
    for (const yEdge of [win.y0, win.y1]) {
      const t = yEdge / SUN_DIR.y;
      const d = SUN_DIR.clone().multiplyScalar(-t);
      const P1 = new THREE.Vector3(win.x, yEdge, win.z - win.w / 2);
      const P2 = new THREE.Vector3(win.x, yEdge, win.z + win.w / 2);
      const P3 = P2.clone().add(d);
      const P4 = P1.clone().add(d);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([...P1.toArray(), ...P2.toArray(), ...P3.toArray(), ...P4.toArray()], 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2));
      g.setIndex([0, 1, 2, 0, 2, 3]);
      shaftGeos.push(g);
    }
  }
  const shafts = new THREE.Mesh(mergeGeometries(shaftGeos), new THREE.MeshBasicMaterial({
    map: shaftTex, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending,
    depthWrite: false, side: THREE.DoubleSide
  }));
  allMats.push(shafts.material);
  shafts.renderOrder = 2;
  shafts.name = 'Light shafts';
  group.add(shafts);

  // ── coloured floor patches: where each window's sun lands, tinted by the glass ──
  const patchGeos = [[], [], []];
  windowLayout().forEach((win, i) => {
    if (win.x < 0) return;
    const landing = (yEdge) => {
      const d = SUN_DIR.clone().multiplyScalar(-yEdge / SUN_DIR.y);
      const a = new THREE.Vector3(win.x + d.x, 0.02, win.z - win.w / 2 + d.z);
      const b = new THREE.Vector3(win.x + d.x, 0.02, win.z + win.w / 2 + d.z);
      return [a, b];
    };
    const [bl, br] = landing(win.y0);
    const [tl, tr] = landing(win.y1);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([...bl.toArray(), ...br.toArray(), ...tr.toArray(), ...tl.toArray()], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    patchGeos[i % 3].push(g);
  });
  patchGeos.forEach((geos, v) => {
    if (!geos.length) return;
    const m = new THREE.Mesh(mergeGeometries(geos), new THREE.MeshBasicMaterial({
      color: GLASS_PALETTES[v][0], transparent: true, opacity: 0.3,
      blending: THREE.AdditiveBlending, depthWrite: false
    }));
    allMats.push(m);
    m.renderOrder = 2;
    m.name = `Sun patches ${v}`;
    group.add(m);
  });

  // ── dust: slow-drifting motes, warm in the sun ──
  const N_DUST = 600;
  const dustPos = new Float32Array(N_DUST * 3);
  const dustBase = new Float32Array(N_DUST * 3);
  const dustPhase = new Float32Array(N_DUST);
  for (let i = 0; i < N_DUST; i++) {
    dustBase[i * 3] = (rnd() * 2 - 1) * 6.8;
    dustBase[i * 3 + 1] = 0.3 + rnd() * 15;
    dustBase[i * 3 + 2] = (rnd() * 2 - 1) * 22.5;
    dustPhase[i] = rnd() * Math.PI * 2;
  }
  dustPos.set(dustBase);
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  // Points never sample a uv, but the node material asks for one; an empty
  // attribute keeps the console quiet.
  dustGeo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(N_DUST * 2), 2));
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({
    size: 0.055, map: dustTex, transparent: true, opacity: 0.5, color: 0xffe9c9,
    depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true
  }));
  allMats.push(dust.material);
  dust.name = 'Dust';
  group.add(dust);

  function updateDust(t) {
    for (let i = 0; i < N_DUST; i++) {
      const ph = dustPhase[i];
      dustPos[i * 3] = dustBase[i * 3] + Math.sin(t * 0.11 + ph) * 0.5;
      dustPos[i * 3 + 1] = dustBase[i * 3 + 1] + Math.sin(t * 0.23 + ph * 1.7) * 0.35;
      dustPos[i * 3 + 2] = dustBase[i * 3 + 2] + Math.cos(t * 0.09 + ph) * 0.5;
    }
    dustGeo.attributes.position.needsUpdate = true;
  }

  // A brass inlay marks the crossing — the pendulums' ground zero.
  const inlay = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.05, 8, 48), brassMat);
  inlay.rotation.x = -Math.PI / 2;
  inlay.position.set(0, 0.012, 0);
  group.add(inlay);

  function dispose() {
    group.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    for (const m of allMats) m.dispose();
    for (const t of [stoneTex, floorTex, roseTex, shaftTex, dustTex, ...glassTex]) t.dispose();
  }

  return { group, floor, shafts, dust, updateDust, dispose, mirror: reflectorNode };
}