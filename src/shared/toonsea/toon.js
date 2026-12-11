/**
 * toonMaterial — banded toon light for props, islands, boats.
 *
 * Built on MeshToonMaterial (so shadow maps, skinning, instancing and vertex
 * colours keep working) with two changes made in onBeforeCompile:
 *  - the dark side is the base colour times a palette shadow tint (shared
 *    uniforms, so one setToonPalette() recolours every toon object at once),
 *    replacing whatever ambient light the scene holds;
 *  - an optional stepped rim light.
 * Received shadows fall into the same tint (three folds the shadow into the
 * direct light, which the gradient bands).
 *
 * After the toon partials of Robin Payot's Three.js ocean (MIT): smoothstep
 * banded N·L with an ambient floor and toon shadow receive. Reimplemented.
 */
import * as THREE from 'three';

/** Shared toon uniforms: one palette drives every toon material. */
export const toonShared = {
  uToonTint: { value: new THREE.Color('#5a74a8') },
  uToonAmbient: { value: 0.6 },
  uRimColor: { value: new THREE.Color('#ffffff') }
};

/** Point all toon materials at a palette (palettes.js). */
export function setToonPalette(pal) {
  toonShared.uToonTint.value.set(pal.shadowTint);
  toonShared.uToonAmbient.value = pal.ambient;
  toonShared.uRimColor.value.set(pal.sunGlow ?? '#ffffff');
}

const gradientCache = new Map();
/**
 * A gradient map for MeshToonMaterial: `bands` hard steps of N·L.
 * 2 bands: lit / dark; 3: lit / half / dark; 4: lit / two halves / dark.
 */
export function toonGradient(bands = 3) {
  if (gradientCache.has(bands)) return gradientCache.get(bands);
  const n = 64;
  const data = new Uint8Array(n);
  const edges = { 2: [[0.02, 1]], 3: [[-0.05, 0.62], [0.42, 1]], 4: [[-0.1, 0.45], [0.25, 0.75], [0.6, 1]] }[bands] ?? [[0, 1]];
  for (let i = 0; i < n; i++) {
    const nl = ((i + 0.5) / n) * 2 - 1;
    let v = 0;
    for (const [e, val] of edges) if (nl > e) v = val;
    data[i] = Math.round(v * 255);
  }
  const t = new THREE.DataTexture(data, n, 1, THREE.RedFormat, THREE.UnsignedByteType);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  gradientCache.set(bands, t);
  return t;
}

/**
 * @param {object} [o]
 * @param {THREE.ColorRepresentation} [o.color='#ffffff']
 * @param {number} [o.bands=3]          light steps (2–4)
 * @param {THREE.ColorRepresentation} [o.shadowColor]  this material's own dark-side tint (default: the palette's)
 * @param {number} [o.rim=0]            stepped rim strength (0 = off)
 * @param {boolean} [o.receiveShadows=true]  remembered in userData; toonify() applies it to meshes
 * @param {boolean} [o.vertexColors=false]
 * @param {THREE.Texture} [o.map]
 * @param {THREE.ColorRepresentation} [o.emissive]
 * @param {number} [o.emissiveIntensity=1]
 * @param {boolean} [o.flatShading=false]
 * @param {THREE.Side} [o.side]
 */
export function toonMaterial({ color = '#ffffff', bands = 3, shadowColor = null, rim = 0, receiveShadows = true, vertexColors = false, map = null, emissive = '#000000', emissiveIntensity = 1, flatShading = false, side = THREE.FrontSide, transparent = false, opacity = 1 } = {}) {
  const m = new THREE.MeshToonMaterial({ color, gradientMap: toonGradient(bands), vertexColors, map, emissive, emissiveIntensity, side, transparent, opacity });
  m.flatShading = flatShading;
  const own = shadowColor ? { value: new THREE.Color(shadowColor) } : null;
  const rimU = { value: rim };
  m.userData.toon = { receiveShadows, rim: rimU, shadowColor: own };
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uToonTint = own ?? toonShared.uToonTint;
    shader.uniforms.uToonAmbient = toonShared.uToonAmbient;
    shader.uniforms.uRimColor = toonShared.uRimColor;
    shader.uniforms.uRim = rimU;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uToonTint;\nuniform float uToonAmbient;\nuniform vec3 uRimColor;\nuniform float uRim;')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n\treflectedLight.indirectDiffuse = diffuseColor.rgb * uToonTint * uToonAmbient;')
      .replace(
        '#include <opaque_fragment>',
        `if (uRim > 0.0) {
  float tsRim = 1.0 - max(dot(normal, normalize(vViewPosition)), 0.0);
  float tsLit = clamp(dot(reflectedLight.directDiffuse, vec3(0.5)) * 2.0, 0.0, 1.0);
  outgoingLight += uRimColor * uRim * smoothstep(0.66, 0.72, tsRim) * (0.35 + 0.65 * tsLit);
}
#include <opaque_fragment>`
      );
  };
  m.customProgramCacheKey = () => 'toonsea-toon';
  return m;
}

/** Walk an object: cast shadows, and receive them where the toon material asks to. */
export function toonify(root, { cast = true, receive = true } = {}) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = cast;
    const t = (Array.isArray(o.material) ? o.material[0] : o.material)?.userData?.toon;
    o.receiveShadow = receive && (t ? t.receiveShadows : true);
  });
  return root;
}

/** Key light intensity for a palette so the lit side of a toon colour reads ≈ the colour itself. */
export function toonLightIntensity(pal) {
  return pal.lightIntensity * 0.82;
}

/**
 * Give a loaded model (a polyfork GLB, any MeshStandardMaterial scene) the toon
 * look: every material becomes a toonMaterial keeping its colour, vertex
 * colours, map, transparency and emissive. Night zones patched by polyfork's
 * applyNight() are kept: their shader patch is chained after the toon one, so
 * call applyNight first, then toonifyModel. Materials applyNight lit as a whole
 * part (marked by userData.dayOpacity) stay as they are.
 */
export function toonifyModel(root, { bands = 3, rim = 0.18, shadowColor = null, cast = true, receive = true } = {}) {
  const cache = new Map();
  const convert = (m) => {
    if (!m || m.isMeshToonMaterial || m.isShaderMaterial || m.userData?.dayOpacity !== undefined) return m;
    if (cache.has(m)) return cache.get(m);
    const t = toonMaterial({ color: m.color ?? '#ffffff', bands, rim, shadowColor, vertexColors: m.vertexColors, map: m.map ?? null, transparent: m.transparent, opacity: m.opacity, emissive: m.emissive ?? '#000000', side: m.side });
    if (m.customProgramCacheKey?.() === 'polyfork-night') {
      const night = m.onBeforeCompile;
      const toon = t.onBeforeCompile;
      t.onBeforeCompile = (sh, r) => {
        toon(sh, r);
        night(sh, r);
      };
      t.customProgramCacheKey = () => 'toonsea-toon-night';
    }
    t.name = m.name;
    cache.set(m, t);
    return t;
  };
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.material = Array.isArray(o.material) ? o.material.map(convert) : convert(o.material);
    o.castShadow = cast;
    o.receiveShadow = receive;
  });
  return root;
}

/**
 * Recolour vertex colours zone by zone: pairs of [fromHex, toHex]; a vertex
 * within `tol` (linear RGB distance) of a from-colour takes the to-colour,
 * keeping its own shading offset. For tinting a GLB offline, without its module.
 */
export function remapVertexColors(root, pairs, tol = 0.09) {
  const from = pairs.map(([f]) => new THREE.Color(f));
  const to = pairs.map(([, t]) => new THREE.Color(t));
  const done = new Set();
  root.traverse((o) => {
    const c = o.isMesh && o.geometry.attributes.color;
    if (!c || done.has(o.geometry)) return;
    done.add(o.geometry);
    for (let i = 0; i < c.count; i++) {
      const r = c.getX(i);
      const g = c.getY(i);
      const b = c.getZ(i);
      let best = -1;
      let bd = tol;
      from.forEach((f, k) => {
        const d = Math.abs(f.r - r) + Math.abs(f.g - g) + Math.abs(f.b - b);
        if (d < bd) { bd = d; best = k; }
      });
      if (best >= 0) {
        const f = from[best];
        const t = to[best];
        const k = (r + g + b + 1e-3) / (f.r + f.g + f.b + 1e-3);
        c.setXYZ(i, Math.min(1, t.r * k), Math.min(1, t.g * k), Math.min(1, t.b * k));
      }
    }
    c.needsUpdate = true;
  });
  return root;
}
