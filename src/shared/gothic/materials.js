// Portable Gothic materials: plain MeshStandard/MeshPhysical materials with
// canvas textures, for WebGL2 (and they also render under WebGPURenderer).
// Pendulum Lab's own procedural TSL materials (world-space ashlar, stains,
// gilding, the labyrinth floor, chrome off a box-projected probe) are in
// tsl.js; these keep their tuned colours, roughness and metalness:
//   limestone  albedo .44 .42 .39 weathered (.72 .69 .63 restored), roughness .85
//   marble     roughness .15 (≈.11–.23 walked), white .62/.36, black .03–.06
//   oak        .06 .035 .018 under a clearcoat .8 (roughness .12), roughness .6
//   brass      .82 .6 .3, metal, roughness .28 · chrome .55 .556 .565, metal
//   gilding    1 .71 .29 metal · ultramarine .016 .032 .15 with gilt stars
//   steel      .2 .2 .21 metal .45 · iron .025 .025 .028 metal .85 .45
import { CanvasTexture, Color, DoubleSide, MeshPhysicalMaterial, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace } from 'three';
import { cellNoise } from './glass.js';

const canvas = (w, h) => typeof document !== 'undefined' ? Object.assign(document.createElement('canvas'), { width: w, height: h }) : new OffscreenCanvas(w, h);
const fract = x => x - Math.floor(x);
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function vnoise(x, y, z = 0) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const c = (a, b) => cellNoise(ix + a, iy + b, z);
  return (c(0, 0) * (1 - u) + c(1, 0) * u) * (1 - v) + (c(0, 1) * (1 - u) + c(1, 1) * u) * v;
}
// Periodic fBm on a torus of `period` cells (so the textures tile).
function pnoise(x, y, period, z = 0) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const m = a => ((a % period) + period) % period;
  const c = (a, b) => cellNoise(m(ix + a), m(iy + b), z);
  return (c(0, 0) * (1 - u) + c(1, 0) * u) * (1 - v) + (c(0, 1) * (1 - u) + c(1, 1) * u) * v;
}
const pfbm = (x, y, period, oct = 4, z = 0) => { let s = 0, a = .5, t = 0; for (let o = 0; o < oct; o++) { const f = 2 ** o; s += pnoise(x * f, y * f, period * f, z + o) * a; t += a; a *= .5; } return s / t; };
const enc = c => Math.round(255 * (c <= .0031308 ? c * 12.92 : 1.055 * Math.min(1, c) ** (1 / 2.4) - .055));

function texture(c, repeat = 1) {
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace; t.wrapS = t.wrapT = RepeatWrapping; t.anisotropy = 8;
  t.repeat.set(repeat, repeat);
  return t;
}

/**
 * Running-bond ashlar, 2.1 m square (five 42 cm courses), tileable: blocks
 * a little lighter or darker each, recessed joints, cloudy stains. Values
 * around 1 (mean ≈ .9), to multiply the stone's albedo. With the builder's
 * uv in metres, set repeat 1 / 2.1 (createStoneMaterial does).
 */
export function ashlarTexture({ size = 512, seed = 0 } = {}) {
  const c = canvas(size, size), ctx = c.getContext('2d'), img = ctx.createImageData(size, size), d = img.data;
  const course = size / 5, rows = [];
  for (let r = 0; r < 5; r++) {
    // block lengths that add up to the tile, varying 0.6–1.2 m
    const cuts = [0]; let x = cellNoise(r, seed, 1) * size * .4;
    while (x < size - 40) { cuts.push(x); x += (cellNoise(r, cuts.length, 2 + seed) * .6 + .6) * size / 2.1; }
    cuts.push(size); rows.push(cuts);
  }
  for (let j = 0; j < size; j++) {
    const r = Math.floor(j / course), fy = j - r * course, cuts = rows[r];
    for (let i = 0; i < size; i++) {
      let k = 1; while (k < cuts.length - 1 && cuts[k] <= i) k++;
      const toHead = Math.min(i - cuts[k - 1], cuts[k] - i), toBed = Math.min(fy, course - fy);
      const id = cellNoise(r, k, 5 + seed), u = i / size, v = j / size;
      const tone = (.94 + id * .12) * (id > .83 ? .86 : 1);
      const mottle = (.82 + .3 * pfbm(u * 4, v * 4, 4, 4, 11 + seed)) * (.92 + .12 * pfbm(u * 16, v * 16, 16, 3, 21 + seed));
      const joint = Math.max(smooth(2.2, .6, toBed), smooth(2.2, .6, toHead));
      const edge = 1 - .06 * smooth(5, 1.5, Math.min(toBed, toHead));
      const val = Math.min(1, tone * mottle * edge * (1 - joint * .32));
      const o = (j * size + i) * 4, warm = .02 * (id - .5);
      d[o] = enc(val * (1 + warm)); d[o + 1] = enc(val); d[o + 2] = enc(val * (1 - warm)); d[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return texture(c, 1 / 2.1);
}

/** The stone's mean albedo at a weathering (0 restored … 1 as it is): the lab's stoneAlbedo. */
export const stoneAlbedo = (w, target = new Color()) => target.setRGB(.72 + (.44 - .72) * w, .69 + (.42 - .69) * w, .63 + (.39 - .63) * w);

// Vertex colours, when on (`vertexColors`), carry the light only — the
// baked light of bakeVertexAO / bakeVertexLight or a gothic GLB, a grey or
// tinted factor — and the material keeps the albedo, as glTF multiplies them.

/** Limestone at a weathering, with the ashlar texture on the builder's metre uv. */
export function createStoneMaterial({ weathering = 1, vertexColors = false, map = true, roughness = .85 } = {}) {
  const m = new MeshStandardMaterial({ color: stoneAlbedo(weathering), roughness, vertexColors, map: map ? ashlarTexture() : null });
  m.name = 'Limestone';
  return m;
}

/** Gold leaf (paint 1). */
export function createGiltMaterial({ vertexColors = false } = {}) {
  const m = new MeshStandardMaterial({ color: new Color().setRGB(1, .71, .29), metalness: 1, roughness: .32, vertexColors });
  m.name = 'Gilding';
  return m;
}

/** Ultramarine vault webs sown with gilt eight-pointed stars (paint 2). */
export function createUltramarineMaterial({ vertexColors = false, stars = true } = {}) {
  let map = null;
  if (stars) {
    const s = 256, c = canvas(s, s), ctx = c.getContext('2d');
    ctx.fillStyle = `rgb(${enc(.016)},${enc(.032)},${enc(.15)})`; ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = `rgb(${enc(1)},${enc(.71)},${enc(.29)})`;
    for (let k = 0; k < 9; k++) {
      const cx = ((k % 3) + .2 + cellNoise(k, 1, 31) * .6) * s / 3, cy = (Math.floor(k / 3) + .2 + cellNoise(k, 2, 31) * .6) * s / 3, r = s * (.02 + cellNoise(k, 3, 31) * .015);
      ctx.beginPath();
      for (let i = 0; i < 16; i++) { const t = i / 16 * Math.PI * 2, rr = i % 2 ? r * .35 : r; ctx.lineTo(cx + Math.cos(t) * rr, cy + Math.sin(t) * rr); }
      ctx.fill();
    }
    map = texture(c, 6);
  }
  const m = new MeshStandardMaterial({ color: map ? 0xffffff : new Color().setRGB(.016, .032, .15), roughness: .86, vertexColors, map });
  m.name = 'Ultramarine';
  return m;
}

/**
 * Marble paving on the diagonal, 72 cm slabs of white Carrara and black
 * Nero with veins (tileable; the builder's floor uv is world x, z in metres:
 * repeat 1 / (0.72 √2)). Polished: roughness .15.
 */
export function marbleTexture({ size = 512, tile = .72, weathering = 1 } = {}) {
  const c = canvas(size, size), ctx = c.getContext('2d'), img = ctx.createImageData(size, size), d = img.data;
  const period = tile * Math.SQRT2;
  const white = [.62 + (.36 - .62) * weathering, .61 + (.37 - .61) * weathering, .58 + (.35 - .58) * weathering], black = [.03 + .03 * weathering, .03 + .035 * weathering, .033 + .03 * weathering];
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const x = i / size * period, z = j / size * period;
    const qa = (x + z) / Math.SQRT2 / tile, qb = (z - x) / Math.SQRT2 / tile;
    const fa = fract(qa), fb = fract(qb), edge = Math.min(fa, 1 - fa, fb, 1 - fb) * tile;
    const dark = ((Math.floor(qa) + Math.floor(qb)) % 2 + 2) % 2;
    const u = i / size, v = j / size;
    const warp = pfbm(u * 3, v * 3, 3, 3, 7 + dark);
    const vein = smooth(.82, .96, 1 - Math.abs(2 * pfbm(u * 2 + warp * 1.6, v * 6, 2, 5, 13 + dark) - 1));
    const base = dark ? black.map(cc => cc * (.85 + .3 * warp) + .4 * vein * .5) : white.map(cc => cc * (.96 + .08 * warp) * (1 - .45 * vein));
    const joint = smooth(.003, .0012, edge);
    const o = (j * size + i) * 4;
    for (let k = 0; k < 3; k++) d[o + k] = enc(base[k] * (1 - .45 * joint));
    d[o + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return texture(c, 1 / period);
}

/** Polished marble floor (portable). Pair with createMirrorFloor for the lab's reflections. */
export function createMarbleMaterial({ weathering = 1, vertexColors = false, roughness = .15, transparent = false, opacity = 1 } = {}) {
  const m = new MeshStandardMaterial({ color: 0xffffff, roughness, map: marbleTexture({ weathering }), vertexColors, transparent, opacity });
  m.name = 'Marble paving';
  return m;
}

/** Dark stained quarter-sawn oak under varnish (clearcoat). Grain along x. */
export function createOakMaterial({ vertexColors = false } = {}) {
  const s = 256, c = canvas(s, s), ctx = c.getContext('2d'), img = ctx.createImageData(s, s), d = img.data;
  for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) {
    const u = i / s, v = j / s, fig = pfbm(u * 2, v * 8, 2, 3, 3);
    const rings = fract(v * 40 + fig * 3), late = smooth(.55, .9, rings), ray = smooth(.62, .78, pfbm(u * 8, v * 32, 8, 2, 5)) * .8;
    const dark = [.03, .02, .013], light = [.07, .047, .03], k = Math.min(1, late * .7 + fig * .4);
    const o = (j * s + i) * 4;
    // the grain around 1, the albedo in the colour
    for (let q = 0; q < 3; q++) { const w = light[q] + (dark[q] - light[q]) * k; d[o + q] = enc((w + ([.11, .085, .06][q] - w) * ray) / .07); }
    d[o + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const m = new MeshPhysicalMaterial({ color: new Color().setRGB(.06, .035, .018), map: texture(c, 1), roughness: .6, clearcoat: .8, clearcoatRoughness: .12, vertexColors });
  m.name = 'Oak';
  return m;
}

export function createBrassMaterial() { const m = new MeshStandardMaterial({ color: new Color().setRGB(.82, .6, .3), metalness: 1, roughness: .28 }); m.name = 'Brass'; return m; }
/** Polished chrome (F0 ≈ .55): needs an environment (scene.environment or envMap) to show anything. */
export function createChromeMaterial({ envMap = null } = {}) { const m = new MeshStandardMaterial({ color: new Color().setRGB(.55, .556, .565), metalness: 1, roughness: .04, envMap }); m.name = 'Chrome'; return m; }
export function createSteelMaterial() { const m = new MeshStandardMaterial({ color: new Color().setRGB(.2, .2, .21), metalness: 1, roughness: .45 }); m.name = 'Steel'; return m; }
export function createIronMaterial() { const m = new MeshStandardMaterial({ color: new Color().setRGB(.025, .025, .028), metalness: .85, roughness: .45 }); m.name = 'Wrought iron'; return m; }

/**
 * Stained glass lit from behind: dark glossy glass whose emissive map is
 * the window (createStainedGlass), at `glow`. Double-sided.
 */
export function createGlassMaterial(map, { glow = 1.6 } = {}) {
  const m = new MeshStandardMaterial({ color: new Color().setRGB(.015, .015, .02), roughness: .05, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: glow, side: DoubleSide });
  m.name = 'Stained glass';
  return m;
}

/** Linear albedo of each `paint` value (the stone material's averages). */
export const PAINT_ALBEDO = { 0: [.44, .42, .39], 1: [1, .71, .29], 2: [.016, .032, .15], 3: [.34, .32, .3], 4: [.44, .42, .39] };

/**
 * The material for each `paint` (0 stone, 1 gilding, 2 ultramarine, 3 carved
 * foliage, 4 sculpture), for splitByPaint's groups.
 */
export function createPaintMaterials({ weathering = 1, vertexColors = false } = {}) {
  const stone = createStoneMaterial({ weathering, vertexColors });
  const foliage = createStoneMaterial({ weathering, vertexColors, map: false }); foliage.color.multiplyScalar(.78); foliage.name = 'Carved foliage';
  const sculpture = createStoneMaterial({ weathering, vertexColors, map: false }); sculpture.name = 'Sculpture';
  return [stone, createGiltMaterial({ vertexColors }), createUltramarineMaterial({ vertexColors }), foliage, sculpture];
}
