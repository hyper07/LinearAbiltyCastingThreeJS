/**
 * Pure matcap helpers: no three.js, no DOM, so node, tests and the fetch script
 * use the same code as the browser.
 *
 *  - parseMatcapName(file)        nidorx/matcaps file name → { id, colors }
 *  - matcapFeatures(rgb, w, h, c) pixel statistics inside the lit-sphere disc
 *  - classifyMatcap(features)     → rough material tag: toon / textured / metal / glass-ish / plastic / skin / clay
 *  - pickMatcap(catalogue, query) choose by tag, colour, brightness or seed
 *  - matcapPixels(size, look)     our own procedural matcap (RGBA bytes), licence-free
 *  - MATCAP_LOOKS                 ready procedural looks (clay, plush, plastic, chrome, gold, toon, skin, jelly…)
 *
 * The library matcaps (library/matcaps/, catalogue knowledge/matcaps.json) come
 * from github.com/nidorx/matcaps, a collection gathered from ZBrush community
 * sites with no licence file: fine to prototype with, but a shipped game should
 * prefer the procedural looks here (ours) — see knowledge/threejs-resources.md §2.
 */

export const MATCAP_TAGS = ['clay', 'plastic', 'metal', 'skin', 'toon', 'glass-ish', 'textured'];

/* ---------------------------------------------------------------------- */
/* Colour maths                                                            */
/* ---------------------------------------------------------------------- */

export function hexToRgb(hex) {
  const h = String(hex).replace('#', '');
  const n = parseInt(h.length === 3 ? h.replace(/./g, '$&$&') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export const rgbToHex = ([r, g, b]) => `#${[r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;

/** RGB 0–255 → { h: 0–360, s: 0–1, l: 0–1 }. */
export function rgbToHsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d < 1e-9) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  let h;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return { h: (h * 60 + 360) % 360, s: Math.min(1, s), l };
}

const srgbToLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

/** RGB 0–255 → CIE Lab (D65), for perceptual colour distance. */
export function rgbToLab(rgb) {
  const [r, g, b] = rgb.map((v) => srgbToLinear(v / 255));
  const x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047;
  const y = r * 0.2126 + g * 0.7152 + b * 0.0722;
  const z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}

export function colorDistance(a, b) {
  const la = rgbToLab(typeof a === 'string' ? hexToRgb(a) : a);
  const lb = rgbToLab(typeof b === 'string' ? hexToRgb(b) : b);
  return Math.hypot(la[0] - lb[0], la[1] - lb[1], la[2] - lb[2]);
}

/* ---------------------------------------------------------------------- */
/* Catalogue                                                               */
/* ---------------------------------------------------------------------- */

/**
 * nidorx names every file after its main colours, dominant first:
 * `3B3C3F_DAD9D5_929290_ABACA8-256px.png` → id '3B3C3F_DAD9D5_929290_ABACA8', colors ['#3b3c3f', …].
 * Returns null for anything else.
 */
export function parseMatcapName(file) {
  const base = String(file).split('/').pop().replace(/\.(png|jpe?g)$/i, '').replace(/-(\d+px|palette)$/i, '');
  const parts = base.split('_');
  if (parts.length < 2 || !parts.every((p) => /^[0-9a-f]{6}$/i.test(p))) return null;
  return { id: base, colors: parts.map((p) => `#${p.toLowerCase()}`) };
}

/**
 * Statistics of a matcap image inside its sphere disc. `rgb` holds `channels`
 * bytes per pixel (3 or 4), row-major. Luminance drives brightness and contrast;
 * the HSV value (max channel) drives gradients, so saturated blues count too.
 */
export function matcapFeatures(rgb, width, height, channels = 3) {
  const cx = (width - 1) / 2;
  const cy = (height - 1) / 2;
  const R = Math.min(width, height) * 0.47;
  const lumAt = (x, y) => {
    const i = (y * width + x) * channels;
    return (0.2126 * rgb[i] + 0.7152 * rgb[i + 1] + 0.0722 * rgb[i + 2]) / 255;
  };
  const valAt = (x, y) => {
    const i = (y * width + x) * channels;
    return Math.max(rgb[i], rgb[i + 1], rgb[i + 2]) / 255;
  };
  let n = 0, sum = 0, sum2 = 0, sat = 0, spec = 0, bright = 0, dark = 0, grad = 0, flat = 0, edge = 0;
  let rim = 0, rimN = 0, centre = 0, centreN = 0, hx = 0, hy = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const r = Math.hypot(x - cx, y - cy) / R;
      if (r > 1) continue;
      const i = (y * width + x) * channels;
      const L = lumAt(x, y);
      const { h, s, l } = rgbToHsl([rgb[i], rgb[i + 1], rgb[i + 2]]);
      n++; sum += L; sum2 += L * L;
      if (l > 0.08 && l < 0.92) {
        sat += s;
        hx += Math.cos((h * Math.PI) / 180) * s;
        hy += Math.sin((h * Math.PI) / 180) * s;
      }
      const mx = Math.max(rgb[i], rgb[i + 1], rgb[i + 2]);
      if (L > 0.88 && (mx - Math.min(rgb[i], rgb[i + 1], rgb[i + 2])) / Math.max(1, mx) < 0.25) spec++; // near-white highlight (HSV sat)
      if (L > 0.85) bright++;
      if (L < 0.15) dark++;
      if (r < 0.95) {
        const g = (Math.abs(valAt(x + 1, y) - valAt(x - 1, y)) + Math.abs(valAt(x, y + 1) - valAt(x, y - 1))) / 2;
        grad += g;
        if (g < 0.0015) flat++;
        if (g > 0.04) edge++;
      }
      if (r > 0.82) { rim += L; rimN++; }
      if (r < 0.3) { centre += L; centreN++; }
    }
  }
  const mean = sum / n;
  return {
    mean,
    std: Math.sqrt(Math.max(0, sum2 / n - mean * mean)),
    saturation: sat / n,
    hue: ((Math.atan2(hy, hx) * 180) / Math.PI + 360) % 360,
    specular: spec / n,
    bright: bright / n,
    dark: dark / n,
    grad: grad / n,
    flat: flat / n,
    edge: edge / n,
    rimRatio: (rim / Math.max(1, rimN)) / Math.max(0.02, centre / Math.max(1, centreN))
  };
}

/**
 * A rough material tag from matcapFeatures(). Rules, in order; clay is the soft default.
 * 'textured' = a surface pattern baked in (stone, leather, cloth, noise).
 */
export function classifyMatcap(f) {
  if (f.flat > 0.5 && f.edge > 0.02 && f.std > 0.2) return 'toon';
  if (f.grad > 0.015 && f.std < 0.2) return 'textured';
  if (f.std > 0.18 && f.bright > 0.02 && f.dark > 0.1) return 'metal';
  if (f.rimRatio > 1.6 && f.mean < 0.5) return 'glass-ish';
  if (f.specular > 0.002 && f.specular < 0.15 && f.std > 0.1) return 'plastic';
  if (f.hue >= 5 && f.hue <= 45 && f.saturation > 0.18 && f.saturation < 0.7 && f.mean > 0.35 && f.mean < 0.85) return 'skin';
  return 'clay';
}

/** Extra search words for a catalogue row. */
export function colourWords({ h, s, l }) {
  const out = [];
  if (l < 0.18) out.push('black', 'dark');
  else if (l > 0.82 && s < 0.25) out.push('white', 'light');
  if (s < 0.15 && l >= 0.18 && l <= 0.82) out.push('grey', 'gray');
  if (s >= 0.15) {
    const names = [[15, 'red'], [40, 'orange'], [65, 'yellow'], [160, 'green'], [195, 'cyan'], [255, 'blue'], [290, 'purple'], [335, 'pink'], [360, 'red']];
    out.push(names.find(([edge]) => h < edge)[1]);
    if (h >= 20 && h < 45 && l < 0.45) out.push('brown');
    if (h >= 40 && h < 60 && s > 0.4 && l > 0.35) out.push('gold');
  }
  return out;
}

/** Build one catalogue row (the fetch script runs this for every downloaded file). */
export function catalogueRow(file, features, preview) {
  const parsed = parseMatcapName(file);
  if (!parsed) return null;
  const hsl = rgbToHsl(hexToRgb(parsed.colors[0]));
  const tag = classifyMatcap(features);
  return {
    id: parsed.id,
    file: String(file).split('/').pop(),
    colors: parsed.colors,
    tag,
    words: colourWords(hsl),
    hue: Math.round(hsl.h),
    sat: +hsl.s.toFixed(2),
    lum: +features.mean.toFixed(3),
    preview
  };
}

/**
 * Choose matcaps from a catalogue ({ items } or an array).
 *   query: { tag, color: '#c08060', word: 'gold', bright: 0–1, seed, exclude: [ids] }
 * Returns rows best first. With a seed and no colour, the order is a stable shuffle.
 */
export function pickMatcaps(catalogue, query = {}) {
  const items = Array.isArray(catalogue) ? catalogue : catalogue?.items ?? [];
  const { tag, color, word, bright, seed, exclude = [] } = typeof query === 'string' ? (MATCAP_TAGS.includes(query) ? { tag: query } : { color: query }) : query;
  let rows = items.filter((r) => !exclude.includes(r.id));
  if (tag) rows = rows.filter((r) => r.tag === tag);
  if (word) rows = rows.filter((r) => r.words?.includes(word) || r.tag === word);
  const score = (r) => {
    let s = 0;
    if (color) s += Math.min(...r.colors.slice(0, 2).map((c, i) => colorDistance(c, color) * (i ? 1.35 : 1)));
    if (bright != null) s += Math.abs(r.lum - bright) * 60;
    if (seed != null && !color) s += hash01(`${seed}:${r.id}`) * 10;
    return s;
  };
  return rows.map((r) => [score(r), r]).sort((a, b) => a[0] - b[0] || (a[1].id < b[1].id ? -1 : 1)).map(([, r]) => r);
}

export const pickMatcap = (catalogue, query) => pickMatcaps(catalogue, query)[0] ?? null;

function hash01(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return ((h >>> 0) % 100000) / 100000;
}

/* ---------------------------------------------------------------------- */
/* Procedural matcaps (ours)                                               */
/* ---------------------------------------------------------------------- */

/**
 * Looks for matcapPixels(). Colours are sRGB hex. `light` is the key light
 * direction in view space (x right, y up, z towards the viewer).
 */
export const MATCAP_LOOKS = {
  clay: { base: '#c98f6a', shadow: '#5a3426', highlight: '#f2c9a8', spec: 0.08, shininess: 6, rim: 0.12 },
  plush: { base: '#f3b6c8', shadow: '#9c5a74', highlight: '#fff0f4', spec: 0, shininess: 2, rim: 0.55, rimColor: '#ffffff', rimPower: 1.6, wrap: 0.45 },
  plastic: { base: '#2f7fe0', shadow: '#0b2350', highlight: '#9fd0ff', spec: 1, shininess: 60, rim: 0.2 },
  toy: { base: '#f2c230', shadow: '#8a5a10', highlight: '#fff1a0', spec: 0.9, shininess: 40, rim: 0.25, toonSteps: 0 },
  chrome: { base: '#8a929c', shadow: '#15181c', highlight: '#ffffff', spec: 1, shininess: 90, rim: 0.3, metal: true },
  gold: { base: '#d6a53a', shadow: '#4a2c06', highlight: '#fff2b0', spec: 1, shininess: 50, rim: 0.3, metal: true },
  toon: { base: '#7cc46b', shadow: '#2f5e3a', highlight: '#e6ffd6', spec: 0.6, shininess: 30, rim: 0.35, toonSteps: 3 },
  skin: { base: '#e8b49a', shadow: '#9a5a4c', highlight: '#ffe6d8', spec: 0.15, shininess: 12, rim: 0.3, rimColor: '#ff9a8a', wrap: 0.35 },
  jelly: { base: '#3fb6c8', shadow: '#06303a', highlight: '#e0ffff', spec: 1, shininess: 70, rim: 0.9, rimColor: '#c8ffff', rimPower: 2.2, centreDark: 0.45 },
  ceramic: { base: '#f4efe6', shadow: '#8c8478', highlight: '#ffffff', spec: 0.8, shininess: 80, rim: 0.15 },
  rubber: { base: '#34363b', shadow: '#0a0b0d', highlight: '#7b7f88', spec: 0.15, shininess: 8, rim: 0.2 }
};

/** Tag of each procedural look, so pickers can mix them with library rows. */
export const LOOK_TAGS = { clay: 'clay', plush: 'clay', plastic: 'plastic', toy: 'plastic', chrome: 'metal', gold: 'metal', toon: 'toon', skin: 'skin', jelly: 'glass-ish', ceramic: 'plastic', rubber: 'clay' };

const mix = (a, b, t) => a + (b - a) * t;
const smooth = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };

/**
 * Paint a lit sphere: RGBA bytes, `size`×`size`, outside the disc filled with
 * the rim colour so mip-mapping never pulls in black. Deterministic.
 */
export function matcapPixels(size = 256, look = {}) {
  const o = { ...MATCAP_LOOKS.clay, light: [-0.45, 0.6, 0.66], wrap: 0.2, rimPower: 3, toonSteps: 0, centreDark: 0, ...(typeof look === 'string' ? MATCAP_LOOKS[look] : look) };
  const base = hexToRgb(o.base), shadow = hexToRgb(o.shadow), hi = hexToRgb(o.highlight), rimC = hexToRgb(o.rimColor ?? o.highlight);
  const Ll = Math.hypot(...o.light);
  const L = o.light.map((v) => v / Ll);
  const H = [L[0], L[1], L[2] + 1];
  const Hl = Math.hypot(...H);
  const out = new Uint8ClampedArray(size * size * 4);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const x = ((px + 0.5) / size) * 2 - 1;
      const y = 1 - ((py + 0.5) / size) * 2;
      const r = Math.hypot(x, y);
      const k = r > 0.999 ? 0.999 / r : 1; // outside the disc: the rim normal
      const nx = x * k;
      const ny = y * k;
      const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
      let ndl = (nx * L[0] + ny * L[1] + nz * L[2] + o.wrap) / (1 + o.wrap);
      ndl = Math.max(0, ndl);
      if (o.toonSteps > 1) ndl = Math.floor(ndl * o.toonSteps + 0.35) / o.toonSteps;
      const ndh = Math.max(0, (nx * H[0] + ny * H[1] + nz * H[2]) / Hl);
      let sp = o.spec * ndh ** o.shininess;
      if (o.toonSteps > 1) sp = sp > 0.5 * o.spec ? o.spec : 0;
      const fres = (1 - nz) ** o.rimPower;
      const c = [0, 1, 2].map((k) => {
        let v = ndl < 0.5 ? mix(shadow[k], base[k], ndl * 2) : mix(base[k], hi[k], (ndl - 0.5) * 2 * (o.metal ? 0.6 : 0.35));
        if (o.metal) {
          // a horizon band: sky above, dark ground below, as chrome balls show
          const band = smooth(-0.1, 0.15, ny) * 0.55 + 0.25;
          v = mix(shadow[k], hi[k], band * ndl + 0.15 * nz);
          v = mix(v, base[k], 0.35);
        }
        v *= 1 - o.centreDark * nz;
        v = mix(v, rimC[k], Math.min(1, o.rim * fres * (o.toonSteps > 1 ? (fres > 0.35 ? 1.6 : 0) : 1)));
        return v + sp * (255 - v);
      });
      const i = (py * size + px) * 4;
      out[i] = c[0]; out[i + 1] = c[1]; out[i + 2] = c[2]; out[i + 3] = 255;
    }
  }
  return out;
}
