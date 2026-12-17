/**
 * Procedural VFX textures, pure (no DOM, no three.js): each kind returns RGBA
 * bytes — the colour (white, or a tint burning to white at hot centres) in rgb
 * and the shape in alpha, so additive (src·α + dst) and normal blending both
 * show the shape at its intended strength.
 *
 * The kinds are the everyday ones mebiusbox's EffectTextureMaker
 * (mebiusbox.github.io/contents/EffectTextureMaker, MIT pixy.js fxgen) bakes
 * for game VFX — reimplemented here from the maths, not ported:
 *
 *   glow       soft radial falloff (sprites, light cards, particles)
 *   flare      hot core + n spikes (sun glints, muzzle flash, magic hits)
 *   star       4-point cross streaks (sparkle, twinkle, lens star)
 *   ring       thin bright ring (shockwave, target marker, portal)
 *   shockwave  ring with a soft inner trail (impact waves)
 *   spark      radial rays of random length (hit sparks, explosions)
 *   smoke      fbm puff with a soft round edge (smoke, dust, clouds)
 *   noise      tileable fbm value noise (dissolve masks, distortion, fog)
 *   cells      tileable Voronoi cells (caustics, magic shields, scales)
 *   beam       horizontal bar with a soft falloff (lasers, trails, slashes)
 *   dot        hard-edged disc with a 1-px soft edge (pixel-ish particles)
 *   smokeSheet 4×4 flipbook of a growing, thinning puff (sprite-sheet particles)
 *
 *   vfxPixels('flare', { size: 128, points: 6, color: '#ffd080' }) → { width, height, data }
 */

export const VFX_KINDS = ['glow', 'flare', 'star', 'ring', 'shockwave', 'spark', 'smoke', 'noise', 'cells', 'beam', 'dot', 'smokeSheet'];

/* ---------------------------------------------------------------- noise */

function hash2(x, y, seed) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 982451653);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const fade = (t) => t * t * (3 - 2 * t);

/** Value noise in [0, 1], periodic in `period` cells when given (tileable). */
export function valueNoise(x, y, seed = 0, period = 0) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const w = (i) => (period ? ((i % period) + period) % period : i);
  const a = hash2(w(xi), w(yi), seed), b = hash2(w(xi + 1), w(yi), seed);
  const c = hash2(w(xi), w(yi + 1), seed), d = hash2(w(xi + 1), w(yi + 1), seed);
  const u = fade(xf), v = fade(yf);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/** Fractal value noise in [0, 1]; tileable over `period` base cells. */
export function fbm(x, y, { octaves = 5, seed = 0, period = 0, gain = 0.5 } = {}) {
  let sum = 0, amp = 0.5, norm = 0, f = 1;
  for (let o = 0; o < octaves; o++) {
    sum += amp * valueNoise(x * f, y * f, seed + o * 17, period ? period * f : 0);
    norm += amp;
    amp *= gain;
    f *= 2;
  }
  return sum / norm;
}

/* --------------------------------------------------------------- shapes */

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (e0, e1, x) => { const t = clamp01((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t); };

/** Intensity 0–1 at normalised coords (x, y ∈ [-1, 1], centre 0) for each kind. */
const SHAPES = {
  glow: (x, y, o) => {
    const d = Math.hypot(x, y);
    return clamp01(clamp01(1 - d) ** (o.falloff ?? 1.8) + 0.5 * Math.exp(-(d * d) / 0.02)) * (1 - smooth(0.92, 1, d));
  },
  dot: (x, y, o) => 1 - smooth((o.radius ?? 0.8) - 2 / o.size, o.radius ?? 0.8, Math.hypot(x, y)),
  flare: (x, y, o) => {
    const d = Math.hypot(x, y);
    const a = Math.atan2(y, x) + (o.rotation ?? 0);
    const n = o.points ?? 6;
    const spike = Math.abs(Math.cos((a * n) / 2)) ** (o.sharpness ?? 40);
    const rays = spike * clamp01(1 - d) ** 1.5 * (o.rays ?? 0.9);
    const core = clamp01(1 - d / (o.core ?? 0.35)) ** 2;
    const halo = clamp01(1 - d) ** 4 * 0.5;
    return clamp01(core + rays + halo) * (1 - smooth(0.95, 1, d));
  },
  star: (x, y, o) => {
    const w = o.width ?? 0.035;
    const ax = Math.abs(x), ay = Math.abs(y);
    const streak = (along, across) => Math.exp(-((across / w) ** 2)) * clamp01(1 - along) ** 1.2;
    const diag = o.diagonal ? 0.45 * streak(Math.abs(x + y) / 1.414, Math.abs(x - y) / 1.414) + 0.45 * streak(Math.abs(x - y) / 1.414, Math.abs(x + y) / 1.414) : 0;
    const core = clamp01(1 - Math.hypot(x, y) / 0.25) ** 2;
    return clamp01(streak(ax, ay) + streak(ay, ax) + diag * 0.6 + core) * (1 - smooth(0.95, 1, Math.max(ax, ay)));
  },
  ring: (x, y, o) => {
    const d = Math.hypot(x, y);
    const r = o.radius ?? 0.7, w = o.width ?? 0.06;
    return clamp01(Math.exp(-(((d - r) / w) ** 2)) * 1.1) * (1 - smooth(0.96, 1, d));
  },
  shockwave: (x, y, o) => {
    const d = Math.hypot(x, y);
    const r = o.radius ?? 0.8, w = o.width ?? 0.05;
    const edge = Math.exp(-(((d - r) / w) ** 2));
    const trail = d < r ? smooth(r * 0.35, r, d) ** 2 * 0.45 : 0;
    return clamp01(edge + trail) * (1 - smooth(0.96, 1, d));
  },
  spark: (x, y, o) => {
    const d = Math.hypot(x, y);
    const n = o.rays ?? 24;
    const a = ((Math.atan2(y, x) / (Math.PI * 2)) + 1) % 1;
    const cell = Math.floor(a * n);
    const within = a * n - cell;
    const len = 0.35 + 0.65 * hash2(cell, 3, o.seed ?? 1);
    const thin = Math.exp(-(((within - 0.5) / ((o.thickness ?? 0.22) * (1 - d * 0.6))) ** 2));
    const ray = thin * clamp01(1 - d / len) ** 0.9;
    const core = clamp01(1 - d / 0.25) ** 1.5 + 0.35 * clamp01(1 - d) ** 3;
    return clamp01(ray + core);
  },
  smoke: (x, y, o) => {
    const d = Math.hypot(x, y);
    const s = o.scale ?? 2.5;
    const n = fbm(x * s + 10, y * s + 10, { octaves: 5, seed: o.seed ?? 3 });
    const shape = clamp01(1 - d * (0.95 + 0.4 * (n - 0.5)));
    return clamp01(shape ** 0.9 * (0.3 + 1.4 * n) * (o.density ?? 1)) * (1 - smooth(0.9, 1, d));
  },
  beam: (x, y, o) => {
    const w = o.width ?? 0.25;
    const across = Math.exp(-((y / w) ** 2));
    const core = Math.exp(-((y / (w * 0.25)) ** 2));
    const ends = smooth(1, 0.7, Math.abs(x));
    return clamp01((across * 0.7 + core * 0.6) * ends);
  }
};

/** Tileable kinds work in [0, 1) uv space instead of centred coords. */
const TILES = {
  noise: (u, v, o) => {
    const p = o.period ?? 4;
    return fbm(u * p, v * p, { octaves: o.octaves ?? 5, seed: o.seed ?? 5, period: p });
  },
  cells: (u, v, o) => {
    const p = o.period ?? 6;
    const x = u * p, y = v * p;
    const xi = Math.floor(x), yi = Math.floor(y);
    let f1 = 9, f2 = 9;
    for (let j = -1; j <= 1; j++) {
      for (let i = -1; i <= 1; i++) {
        const cx = xi + i, cy = yi + j;
        const wx = ((cx % p) + p) % p, wy = ((cy % p) + p) % p;
        const px = cx + hash2(wx, wy, o.seed ?? 9), py = cy + hash2(wy, wx, (o.seed ?? 9) + 1);
        const d = Math.hypot(px - x, py - y);
        if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
      }
    }
    // Bright cell borders (F2 − F1 small) — the caustic / shield look.
    return o.fill ? clamp01(f1) : clamp01(1 - smooth(0, o.edge ?? 0.18, f2 - f1));
  }
};

function tintOf(color) {
  if (!color) return [255, 255, 255];
  const h = String(color).replace('#', '');
  const n = parseInt(h.length === 3 ? h.replace(/./g, '$&$&') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/**
 * RGBA pixels for one kind. Options: size (px, default 128), color (tint),
 * gamma (shape contrast), plus the kind's own (points, rays, radius, width,
 * falloff, scale, period, seed, frames…).
 */
export function vfxPixels(kind, opts = {}) {
  const o = { size: 128, gamma: 1, ...opts };
  if (kind === 'smokeSheet') return smokeSheet(o);
  const shape = SHAPES[kind];
  const tile = TILES[kind];
  if (!shape && !tile) throw new Error(`unknown vfx kind ${kind}; known: ${VFX_KINDS.join(', ')}`);
  const W = o.width ?? o.size, H = o.height ?? (kind === 'beam' ? Math.max(8, Math.round(o.size / 4)) : o.size);
  const data = new Uint8ClampedArray(W * H * 4);
  const [tr, tg, tb] = tintOf(o.color);
  for (let py = 0; py < H; py++) {
    for (let px = 0; px < W; px++) {
      let v;
      if (tile) v = tile(px / W, py / H, o);
      else v = shape(((px + 0.5) / W) * 2 - 1, 1 - ((py + 0.5) / H) * 2, { ...o, size: Math.min(W, H) });
      v = clamp01(v) ** o.gamma;
      const i = (py * W + px) * 4;
      // Hot centres burn towards white, as light does.
      const hot = smooth(0.75, 1, v) * (o.color ? 0.8 : 0);
      data[i] = tr + (255 - tr) * hot;
      data[i + 1] = tg + (255 - tg) * hot;
      data[i + 2] = tb + (255 - tb) * hot;
      data[i + 3] = 255 * v;
    }
  }
  return { width: W, height: H, data, kind };
}

/** A 4×4 (frames) flipbook: a puff that grows, breaks up and fades. Use with the emitter's frames. */
function smokeSheet(o) {
  const cols = o.cols ?? 4, rows = o.rows ?? 4, cell = o.cell ?? 64;
  const W = cols * cell, H = rows * cell;
  const data = new Uint8ClampedArray(W * H * 4);
  const [tr, tg, tb] = tintOf(o.color);
  for (let f = 0; f < cols * rows; f++) {
    const t = f / (cols * rows - 1);
    const ox = (f % cols) * cell, oy = Math.floor(f / cols) * cell;
    for (let py = 0; py < cell; py++) {
      for (let px = 0; px < cell; px++) {
        const x = ((px + 0.5) / cell) * 2 - 1, y = 1 - ((py + 0.5) / cell) * 2;
        const grow = 0.75 + 0.25 * t;
        const v = SHAPES.smoke(x / grow, (y - t * 0.1) / grow, { scale: 2.2 + t, seed: o.seed ?? 3, density: 1.15 - 0.75 * t }) * (1 - t * 0.35);
        const i = ((oy + py) * W + ox + px) * 4;
        data[i] = tr; data[i + 1] = tg; data[i + 2] = tb; data[i + 3] = 255 * clamp01(v);
      }
    }
  }
  return { width: W, height: H, data, kind: 'smokeSheet', frames: { cols, rows, count: cols * rows } };
}
