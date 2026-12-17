/**
 * Matcaps for three.js: a lit-sphere picture is the whole material — no lights,
 * no shadows, one texture fetch per pixel. The cheapest good-looking material
 * there is, for low-GPU tiers, sculpt/clay looks, kids' plush and toy props,
 * thumbnails and debug views.
 *
 *   import { matcapMaterial, loadMatcap, generateMatcap, findMatcaps } from '/src/shared/matcap/index.js';
 *
 *   mesh.material = matcapMaterial('plush');                       // our procedural look (ships anywhere)
 *   mesh.material = matcapMaterial({ look: 'clay', base: '#88c' }); // a look with your colours
 *   mesh.material = await matcapMaterial({ tag: 'metal', color: '#c9a050' }); // closest library matcap
 *   mesh.material = await matcapMaterial('3B3C3F_DAD9D5_929290_ABACA8');      // a library matcap by id
 *   const tex = await loadMatcap(id);                               // just the texture (cached)
 *   (await findMatcaps({ tag: 'skin' })).slice(0, 12);              // catalogue rows for a picker
 *
 * A procedural look returns a material synchronously. A library query returns a
 * Promise (the catalogue and PNG load lazily); if library/matcaps is missing
 * (not fetched yet) the material falls back to a procedural matcap painted from
 * the row's own colours, so a page never shows black.
 *
 * Library matcaps: github.com/nidorx/matcaps (no licence file upstream; gathered
 * from ZBrush community sites) — prototype with them, credit "MatCaps by nidorx",
 * and ship the procedural looks or your own. Fetch: `npm run library:fetch -- --sources matcaps`.
 */
import * as THREE from 'three';
import { LOOK_TAGS, MATCAP_LOOKS, MATCAP_TAGS, hexToRgb, matcapPixels, pickMatcaps, rgbToHsl } from './catalog.js';

export { MATCAP_LOOKS, MATCAP_TAGS, LOOK_TAGS, pickMatcaps, pickMatcap } from './catalog.js';

let base = '/library/matcaps/256/';
/** Where the fetched PNGs are served (default '/library/matcaps/256/'). */
export const setMatcapBase = (url) => { base = url.endsWith('/') ? url : `${url}/`; };

let cataloguePromise = null;
/** The catalogue (knowledge/matcaps.json) as rows { id, tag, colors, words, hue, sat, lum, file, url }. */
export function matcapCatalogue() {
  cataloguePromise ??= import('../../../knowledge/matcaps.json').then((m) => {
    const json = m.default ?? m;
    const cols = json.columns;
    const items = json.items.map((row) => {
      const o = Object.fromEntries(cols.map((c, i) => [c, row[i]]));
      return { ...o, colors: o.colors.split(' ').map((c) => `#${c}`), words: o.words ? o.words.split(' ') : [], file: `${o.id}-256px.png`, get url() { return `${base}${o.id}-256px.png`; } };
    });
    return { ...json, items };
  });
  return cataloguePromise;
}

/** Catalogue rows matching a query ({ tag, color, word, bright, seed, exclude }), best first. */
export async function findMatcaps(query = {}) {
  return pickMatcaps(await matcapCatalogue(), query);
}

const textures = new Map();

/** A procedural matcap as a CanvasTexture (cached per look+options). */
export function generateMatcap(look = 'clay', { size = 256, ...over } = {}) {
  const opts = typeof look === 'string' ? { ...MATCAP_LOOKS[look], ...over } : { ...look, ...over };
  const key = `gen:${size}:${JSON.stringify(opts)}`;
  if (textures.has(key)) return textures.get(key);
  const pixels = matcapPixels(size, opts);
  let tex;
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    canvas.getContext('2d').putImageData(new ImageData(pixels, size, size), 0, 0);
    tex = new THREE.CanvasTexture(canvas);
  } else {
    tex = new THREE.DataTexture(pixels, size, size);
    tex.flipY = true;
  }
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.name = `matcap:${typeof look === 'string' ? look : 'custom'}`;
  tex.needsUpdate = true;
  textures.set(key, tex);
  return tex;
}

/** Procedural stand-in painted from a catalogue row's colours (when the PNG is missing). */
function fallbackFor(row) {
  const [a, b] = row.colors;
  const lighter = rgbToHsl(hexToRgb(a)).l > rgbToHsl(hexToRgb(b ?? a)).l;
  const look = { clay: 'clay', plastic: 'plastic', metal: 'chrome', skin: 'skin', toon: 'toon', 'glass-ish': 'jelly', textured: 'rubber' }[row.tag] ?? 'clay';
  return generateMatcap(look, { base: a, highlight: lighter ? '#ffffff' : b ?? a, shadow: lighter ? b ?? a : '#101010' });
}

/** A library matcap texture by id (or row). Cached. Falls back to a painted stand-in if the PNG is absent. */
export async function loadMatcap(idOrRow) {
  const cat = await matcapCatalogue();
  const row = typeof idOrRow === 'string' ? cat.items.find((r) => r.id === idOrRow) : idOrRow;
  if (!row) throw new Error(`unknown matcap ${idOrRow}`);
  const key = `lib:${row.id}`;
  if (textures.has(key)) return textures.get(key);
  const promise = new THREE.TextureLoader().loadAsync(row.url).then(
    (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.name = `matcap:${row.id}`;
      return tex;
    },
    () => fallbackFor(row)
  );
  textures.set(key, promise);
  return promise;
}

/**
 * A MeshMatcapMaterial.
 *   what: a look name ('clay', 'plush', 'chrome'…) → sync
 *         { look, ...lookOptions, ...materialOptions } → sync
 *         a library id, or { tag, color, word, bright, seed } → Promise
 *   opts: MeshMatcapMaterial options (color tint, flatShading, side, transparent…)
 */
export function matcapMaterial(what = 'clay', opts = {}) {
  if (typeof what === 'string' && MATCAP_LOOKS[what]) return new THREE.MeshMatcapMaterial({ matcap: generateMatcap(what), ...opts });
  if (what && typeof what === 'object' && what.look) {
    const { look, base: b, shadow, highlight, rim, rimColor, spec, shininess, toonSteps, metal, ...mat } = what;
    const over = Object.fromEntries(Object.entries({ base: b, shadow, highlight, rim, rimColor, spec, shininess, toonSteps, metal }).filter(([, v]) => v !== undefined));
    return new THREE.MeshMatcapMaterial({ matcap: generateMatcap(look, over), ...mat, ...opts });
  }
  return (async () => {
    const row = typeof what === 'string' ? (await matcapCatalogue()).items.find((r) => r.id === what) ?? (await findMatcaps(what))[0] : (await findMatcaps(what))[0];
    if (!row) return new THREE.MeshMatcapMaterial({ matcap: generateMatcap(LOOK_TAG_FALLBACK[what?.tag] ?? 'clay'), ...opts });
    const mat = new THREE.MeshMatcapMaterial({ matcap: await loadMatcap(row), ...opts });
    mat.userData.matcap = { id: row.id, tag: row.tag, credit: 'MatCaps by nidorx — github.com/nidorx/matcaps' };
    return mat;
  })();
}

const LOOK_TAG_FALLBACK = Object.fromEntries(MATCAP_TAGS.map((t) => [t, Object.keys(LOOK_TAGS).find((k) => LOOK_TAGS[k] === t) ?? 'clay']));
