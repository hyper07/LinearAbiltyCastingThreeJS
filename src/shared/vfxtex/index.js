/**
 * Procedural VFX textures for three.js — glow, flare, star, ring, shockwave,
 * spark, smoke, tileable noise and cells, beam, dot and a smoke flipbook —
 * painted once on a canvas and cached. Pair them with the GPU emitter
 * (src/shared/particles/emitter.js), sprites, light cards or dissolve masks.
 *
 *   import { vfxTexture, vfxCanvas, VFX_KINDS } from '/src/shared/vfxtex/index.js';
 *   const glow = vfxTexture('glow');                              // 128 px, white
 *   const flare = vfxTexture('flare', { points: 6, color: '#ffcc80', size: 256 });
 *   const noise = vfxTexture('noise', { period: 8 });            // RepeatWrapping, tileable
 *   const sheet = vfxTexture('smokeSheet');                      // sheet.userData.frames for the emitter
 *   new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, blending: THREE.AdditiveBlending, depthWrite: false }));
 *
 * Pixels come from ./pixels.js (pure; usable in node and tests).
 */
import * as THREE from 'three';
import { VFX_KINDS, vfxPixels } from './pixels.js';

export { VFX_KINDS, vfxPixels, fbm, valueNoise } from './pixels.js';

const cache = new Map();

/** The pixels drawn on a canvas (for HUD/2D use, or to save as PNG). */
export function vfxCanvas(kind, opts = {}) {
  const p = vfxPixels(kind, opts);
  const canvas = document.createElement('canvas');
  canvas.width = p.width;
  canvas.height = p.height;
  canvas.getContext('2d').putImageData(new ImageData(p.data, p.width, p.height), 0, 0);
  canvas.frames = p.frames;
  return canvas;
}

/** A cached CanvasTexture (sRGB, mipmapped; tileable kinds repeat). */
export function vfxTexture(kind, opts = {}) {
  const key = `${kind}:${JSON.stringify(opts)}`;
  if (cache.has(key)) return cache.get(key);
  const canvas = vfxCanvas(kind, opts);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.name = `vfx:${kind}`;
  if (kind === 'noise' || kind === 'cells') tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  if (canvas.frames) tex.userData.frames = canvas.frames;
  cache.set(key, tex);
  return tex;
}

/** Every kind once, for galleries and pickers. */
export const vfxGallery = (opts = {}) => VFX_KINDS.map((kind) => ({ kind, texture: vfxTexture(kind, opts) }));
