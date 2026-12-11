// Stained glass on a canvas: Pendulum Lab's 13th-century medallion window
// (materials.js stainedGlass(), a TSL node) redrawn per pixel in plain JS, so
// a WebGL2 scene — or node, for tests — gets the same layout as a texture:
//   border     a ruby band, a fillet of white pearls, a blue band;
//   medallions up the centre line, ruby or blue ground in turn, figure pieces
//              (white, flesh, amber, green, murrey) ringed white and amber;
//   ground     the blue diagonal mosaic of Chartres in red fillets;
//   rose       sixteen folded sectors of pieces in ring zones;
//   lead       cames round every piece, iron saddle bars every 72 cm;
//   glass      each piece its own density, streaks and grisaille paint.
// A window's shape is Pendulum Lab's per-vertex tag: { half, spring, rise,
// sill } in metres (a pointed lancet: half-width, springing height, the
// arch's rise, the sill), or a rose { radius, centre } (sill < 0 in the tag).
// `local` coordinates are metres across from the window's axis (x) and up
// from the floor (y), as the glass geometry's uv holds them.
// After mrdoob's codevember-2026/18 "Pendulum" (MIT, src/shared/pendulum/LICENSE).
import { CanvasTexture, SRGBColorSpace } from 'three';

/** The glass colours of a palette, linear RGB, as the lab's (`medieval`). */
export const GLASS_PALETTES = {
  medieval: { ruby: [.42, .025, .03], blue: [.03, .085, .36], white: [.42, .42, .36], amber: [.5, .3, .06], green: [.05, .2, .08], murrey: [.17, .04, .2], flesh: [.45, .3, .22] },
  // Sainte-Chapelle: deeper blue and red, almost no white.
  royal: { ruby: [.5, .02, .04], blue: [.02, .06, .42], white: [.3, .3, .3], amber: [.45, .26, .05], green: [.04, .18, .1], murrey: [.22, .03, .25], flesh: [.42, .26, .2] },
  // Flamboyant: silver-stain yellows and warm whites.
  amber: { ruby: [.45, .08, .03], blue: [.08, .14, .32], white: [.55, .52, .4], amber: [.62, .4, .08], green: [.14, .26, .07], murrey: [.3, .1, .12], flesh: [.55, .38, .26] },
  emerald: { ruby: [.38, .04, .06], blue: [.03, .14, .3], white: [.4, .44, .36], amber: [.45, .34, .07], green: [.04, .3, .12], murrey: [.15, .05, .2], flesh: [.42, .3, .22] }
};

/** Window shapes from the Amiens plan (tags), for ready textures. */
export const WINDOW_SHAPES = {
  clerestory: { half: 2.75, spring: 34, rise: 5.6, sill: 26 },     // nave clerestory, four lights
  aisle: { half: 2.1, spring: 13.6, rise: 3.6, sill: 6.8 },        // aisle windows
  apse: { half: 1.05, spring: 35.2, rise: 3.2, sill: 26 },         // apse clerestory, two lights
  lancet: { half: .7, spring: 24.4, rise: 1.3, sill: 21.6 },       // west front lancets
  chapel: { half: 1.1, spring: 11.2, rise: 2.4, sill: 4.2 },       // radiating chapels
  rose: { radius: 5.4, centre: 31.5 }                              // west rose
};

/** A shape as the 4-number tag the lab's geometry carries: [half, spring, rise, sill]. */
export const shapeTag = s => s.radius !== undefined ? [s.radius, s.centre, 0, -1] : [s.half, s.spring, s.rise, s.sill];
/** The rectangle a shape fills in its local metres: [x0, y0, x1, y1]. */
export function shapeBounds(tag) {
  const [half, spring, rise, sill] = Array.isArray(tag) ? tag : shapeTag(tag);
  return sill < 0 ? [-half, spring - half, half, spring + half] : [-half, sill, half, spring + rise];
}

// ------------------------------------------------------------ noise
const fract = x => x - Math.floor(x);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** A hash of three numbers (floored) into [0, 1): cell noise. */
export function cellNoise(x, y, z) {
  let h = Math.imul(Math.floor(x) | 0, 0x8da6b343) ^ Math.imul(Math.floor(y) | 0, 0xd8163841) ^ Math.imul(Math.floor(z * 7.31) | 0, 0xcb1ab31f);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
function valueNoise(x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), fx = x - ix, fy = y - iy, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz);
  const c = (a, b, d) => cellNoise(ix + a, iy + b, iz + d);
  const l = (a, b, t) => a + (b - a) * t;
  return l(l(l(c(0, 0, 0), c(1, 0, 0), u), l(c(0, 1, 0), c(1, 1, 0), u), v), l(l(c(0, 0, 1), c(1, 0, 1), u), l(c(0, 1, 1), c(1, 1, 1), u), v), w);
}
const fbm = (x, y, z, octaves = 4) => { let s = 0, a = .5, t = 0, f = 1; for (let o = 0; o < octaves; o++) { s += valueNoise(x * f, y * f, z * f + o * 3.1) * a; t += a; a *= .5; f *= 2; } return s / t; };

// Nearest feature of a jittered grid: its distance, the distance to the
// nearest cell edge (the bisector with the second nearest), and the cell.
function voronoi(px, py, seed) {
  const cx = Math.floor(px), cy = Math.floor(py), fx = px - cx, fy = py - cy;
  let d1 = 9, d2 = 9, r1x = 0, r1y = 0, r2x = 0, r2y = 0, idx = 0, idy = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const kx = cx + i, ky = cy + j;
    const rx = i + cellNoise(kx, ky, 1 + seed) * .8 + .1 - fx, ry = j + cellNoise(kx, ky, 2 + seed) * .8 + .1 - fy, dd = rx * rx + ry * ry;
    if (dd < d1) { d2 = d1; r2x = r1x; r2y = r1y; d1 = dd; r1x = rx; r1y = ry; idx = kx; idy = ky; } else if (dd < d2) { d2 = dd; r2x = rx; r2y = ry; }
  }
  return { d: Math.sqrt(d1), edge: (d2 - d1) / Math.max(1e-6, 2 * Math.hypot(r2x - r1x, r2y - r1y)), idx, idy };
}

const LEAD = .006;

/**
 * One point of a window: { rgb (linear light let through, 0–1), lead (0–1
 * opaque), inside (distance inside the outline, metres; < 0 outside) }.
 * `px` is the pixel's size in metres (for the leads' coverage).
 */
export function glassAt(x, y, tag, { palette = GLASS_PALETTES.medieval, seed = 0, grisaille = 0, px = .01 } = {}) {
  const [hw, spring, rise, sill] = Array.isArray(tag) ? tag : shapeTag(tag);
  const P = typeof palette === 'string' ? GLASS_PALETTES[palette] ?? GLASS_PALETTES.medieval : palette;
  const isRose = sill < 0, ax = Math.abs(x);
  const lineCover = (d, half) => clamp((half + px * .5 - d) / Math.max(px, 1e-6));
  let rich, lead;
  if (isRose) {
    const s = hw / 4.4, rx = x / s, ry = (y - spring) / s, rr = Math.hypot(rx, ry), sector = Math.atan2(ry, rx) * 16 / (Math.PI * 2);
    const folded = [Math.abs(fract(sector) - .5) * rr * .39, rr];
    const cells = voronoi(folded[0] * 5.5, folded[1] * 4.5, seed);
    const rh = cellNoise(cells.idx, cells.idy, 3 + seed);
    const zone = fract(fract(Math.floor(rr / 1.1) * .37) + rh * .35);
    rich = zone < .4 ? P.blue : zone < .62 ? P.ruby : zone < .74 ? P.amber : zone < .84 ? P.green : P.white;
    lead = lineCover(cells.edge * s / 5, .003);
    // the rings between the zones
    lead = Math.max(lead, lineCover(Math.abs(rr / 1.1 - Math.round(rr / 1.1)) * 1.1 * s, LEAD));
    const inside = hw - Math.hypot(x, y - spring);
    const g = glassTexture(x, y, cells.idx * 7 + cells.idy, seed, px);
    return finish(rich, lead, g, 0, inside, grisaille);
  }
  // Distance inside the lancet's outline (two-centred arch above the springing).
  const rho = Math.max(1e-3, (hw * hw + rise * rise) / (hw * 2)), cc = hw - rho;
  const dArch = rho - Math.hypot(ax - cc, y - spring);
  const dEdge = Math.min(y > spring ? dArch : hw - ax, y - sill);
  const band = Math.min(.16, hw * .18);
  if (dEdge < band) {
    const along = y > spring ? Math.atan2(y - spring, ax - cc) * rho : y;
    const pearl = Math.hypot((fract(along / .055) - .5) * .055, dEdge - band * .55);
    rich = dEdge < band * .45 ? P.ruby : dEdge < band * .65 ? (pearl < .016 ? P.white : [.05, .04, .04]) : P.blue;
    lead = Math.max(lineCover(Math.abs(dEdge - band * .45), LEAD), lineCover(Math.abs(dEdge - band * .65), LEAD), lineCover(Math.abs(dEdge - band), LEAD),
      dEdge > band * .45 && dEdge < band * .65 ? lineCover(Math.abs(pearl - .016), LEAD * .6) : 0);
    const g = glassTexture(x, y, Math.floor(along / .055), seed, px);
    return finish(rich, lead, g, 0, dEdge, grisaille, y);
  }
  // Medallions up the centre line.
  const R = Math.max(.2, Math.min(.72, hw - band - .1));
  const first = sill + band + R + .2, period = R * 2 + .32;
  const k = Math.max(0, Math.round((y - first) / period)), mc = first + k * period;
  const dm = Math.hypot(x, y - mc);
  if (dm < R && mc < spring + rise * .3) {
    const pieces = voronoi(x / .1 + k * 17, (y - mc) / .1, seed);
    const h = cellNoise(pieces.idx, pieces.idy, 3 + seed);
    const figure = smooth(.45, .55, fbm(x * 1.4 * 2, (y - mc) * 1.4 * 2, k * 3.7 + seed * 5.3));
    const figureColour = h < .3 ? P.white : h < .5 ? P.flesh : h < .66 ? P.amber : h < .8 ? P.green : h < .9 ? P.murrey : P.blue;
    const ground = k % 2 === 0 ? P.ruby : P.blue, inner = R - .08;
    rich = dm < inner ? mix3(ground, figureColour, figure) : dm < R - .04 ? P.white : P.amber;
    lead = Math.max(lineCover(Math.abs(dm - inner), LEAD), lineCover(Math.abs(dm - (R - .04)), LEAD), lineCover(Math.abs(dm - R), LEAD), dm < inner ? lineCover(pieces.edge * .1, .0035) : 0);
    const g = glassTexture(x, y, pieces.idx * 31 + pieces.idy, seed, px);
    return finish(rich, lead, g, dm < inner ? figure : 0, dEdge, grisaille, y);
  }
  // The mosaic ground: blue squares in red fillets, on the diagonal.
  const la = (x + y) / .13, lb = (x - y) / .13, FILLET = .012 / .13, CAME = LEAD / .13;
  const da = Math.abs(la - Math.round(la)), db = Math.abs(lb - Math.round(lb));
  const middle = da < FILLET - CAME || db < FILLET - CAME, square = da > FILLET + CAME && db > FILLET + CAME;
  rich = middle ? P.ruby : P.blue.map(c => c * (cellNoise(Math.floor(la), Math.floor(lb), 9 + seed) * .5 + .75));
  lead = middle || square ? 0 : 1;
  if (px * 2 > .13 * CAME) lead *= clamp(CAME * .13 * 2 / px); // far off: its share
  const g = glassTexture(x, y, Math.floor(la) * 13 + Math.floor(lb), seed, px);
  return finish(rich, lead, g, 0, dEdge, grisaille, y);
}

// Density per piece, streaks and seed bubbles.
function glassTexture(x, y, piece, seed, px) {
  const h2 = cellNoise(piece, 7, 7 + seed);
  const streak = (valueNoise(x * .9 * 6, y * 3.2 * 6, h2 * 7) - .5) * (px < .02 ? .5 : .2) + 1;
  return (h2 * .6 + .65) * streak;
}

function finish(rich, lead, density, figure, inside, grisaille, y = 0) {
  let colour = rich;
  if (grisaille > 0) {
    const l = rich[0] * .2126 + rich[1] * .7152 + rich[2] * .0722;
    colour = mix3(rich, [.78, .96, 1].map(c => Math.min(.8, l * c * 2.2 + .12)), grisaille);
  }
  // Iron saddle bars across the lancets every 72 cm.
  if (y && Math.abs(fract(y / .72) - .5) * .72 < .016) lead = 1;
  const paint = figure * .35;
  return { rgb: colour.map(c => clamp(c * density * (1 - paint))), lead: clamp(lead), inside };
}

/**
 * Draws a window into RGBA pixels: `rgb` the light it lets through times
 * `gain` (sRGB-encoded), the lead black, nothing outside the outline.
 * Returns { width, height, data (Uint8ClampedArray), bounds }.
 */
export function renderStainedGlass(shape, { palette = 'medieval', seed = 0, grisaille = 0, pxPerMetre = 96, gain = 1.9, maxSize = 2048 } = {}) {
  const tag = Array.isArray(shape) ? shape : shapeTag(shape);
  const bounds = shapeBounds(tag), [x0, y0, x1, y1] = bounds;
  const scale = Math.min(pxPerMetre, maxSize / Math.max(x1 - x0, y1 - y0));
  const width = Math.max(1, Math.round((x1 - x0) * scale)), height = Math.max(1, Math.round((y1 - y0) * scale)), px = 1 / scale;
  const data = new Uint8ClampedArray(width * height * 4);
  const enc = c => 255 * (c <= .0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - .055);
  const opts = { palette, seed, grisaille, px };
  for (let j = 0; j < height; j++) {
    const y = y1 - (j + .5) * px;
    for (let i = 0; i < width; i++) {
      const x = x0 + (i + .5) * px, p = glassAt(x, y, tag, opts), o = (j * width + i) * 4;
      const a = clamp(p.inside / px + .5);
      const k = (1 - p.lead) * gain;
      data[o] = enc(Math.min(1, p.rgb[0] * k)); data[o + 1] = enc(Math.min(1, p.rgb[1] * k)); data[o + 2] = enc(Math.min(1, p.rgb[2] * k)); data[o + 3] = a * 255;
    }
  }
  return { width, height, data, bounds, tag };
}

/**
 * A stained-glass window as a three.js CanvasTexture (sRGB): use it as an
 * emissiveMap (the light it lets through) on the glass, with `uvForShape`
 * mapping the lab's local-metre uv into it. createStainedGlass('royal', 3)
 * or createStainedGlass({ palette, seed, shape, grisaille, pxPerMetre }).
 */
export function createStainedGlass(palette = 'medieval', seed = 0, options = {}) {
  if (typeof palette === 'object' && !Array.isArray(palette) && !palette.ruby) { options = palette; palette = options.palette ?? 'medieval'; seed = options.seed ?? 0; }
  const { shape = WINDOW_SHAPES.aisle, ...rest } = options;
  const img = renderStainedGlass(shape, { palette, seed, ...rest });
  const canvas = typeof OffscreenCanvas !== 'undefined' && typeof document === 'undefined' ? new OffscreenCanvas(img.width, img.height) : Object.assign(document.createElement('canvas'), { width: img.width, height: img.height });
  canvas.getContext('2d').putImageData(new ImageData(img.data, img.width, img.height), 0, 0);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  texture.userData.glass = { bounds: img.bounds, tag: img.tag, palette, seed };
  return texture;
}

/** uv in a shape's texture from the lab's local metres (x across, y up). */
export function uvForShape(x, y, tag) {
  const [x0, y0, x1, y1] = shapeBounds(tag);
  return [(x - x0) / (x1 - x0), (y - y0) / (y1 - y0)];
}

/** Mean light let through by a shape (0–1 luminance, lead included), as the lab measures its windows. */
export function meanTransmission(shape, options = {}) {
  const img = renderStainedGlass(shape, { pxPerMetre: 24, gain: 1, ...options });
  let l = 0, n = 0;
  const dec = v => { const c = v / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; };
  for (let i = 0; i < img.data.length; i += 4) if (img.data[i + 3] > 128) { l += dec(img.data[i]) * .2126 + dec(img.data[i + 1]) * .7152 + dec(img.data[i + 2]) * .0722; n++; }
  return n ? l / n : 0;
}
