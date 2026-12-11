/**
 * Toon sea palettes — original colour sets for the sky, sea, clouds, toon
 * shadows and light. Pure data + maths (node-testable). Colours are sRGB hex;
 * numbers lerp linearly. `paletteAt(phase)` walks dawn → day → sunset → night
 * on phase 0 → 3; `mixPalette(a, b, t)` blends any two (the squall overlay).
 *
 *  skyTop / skyHorizon  sky gradient; fog matches the horizon so the sea melts into it
 *  sun / sunGlow        disc and halo (the moon at night)
 *  seaDeep/seaMid/seaLit  the three cel bands of open water
 *  seaShallow           tint near shores
 *  foam                 web, crests, wake, shore lines, spray
 *  cloudLit/cloudShade  painted clouds, lit top and shaded belly
 *  shadowTint           what toon materials turn to on their dark side
 *  light / lightIntensity / ambient   the key light and the toon fill level
 *  sunElevation / sunAzimuth (deg)    where the key light comes from
 *  stars / moon (0..1)  night sky layers
 */

export const PALETTES = {
  dawn: {
    skyTop: '#6c79b4', skyHorizon: '#f5c4a6', sun: '#fff0d4', sunGlow: '#ffc497',
    seaDeep: '#2c5888', seaMid: '#467fab', seaLit: '#8cbcd2', seaShallow: '#5cc0b8', foam: '#f6f0e6',
    fog: '#e8c2b2', cloudLit: '#ffe4d0', cloudShade: '#ad94b6', shadowTint: '#6866a0',
    light: '#ffd6b2', lightIntensity: 2.3, ambient: 0.56, sunElevation: 9, sunAzimuth: 100, stars: 0.12, moon: 0
  },
  day: {
    skyTop: '#3d8bd6', skyHorizon: '#c2e4f1', sun: '#fffbe6', sunGlow: '#fff2c4',
    seaDeep: '#145b98', seaMid: '#2283c2', seaLit: '#5cbde4', seaShallow: '#34cdc4', foam: '#ffffff',
    fog: '#c0e0ee', cloudLit: '#ffffff', cloudShade: '#b2c8df', shadowTint: '#5a74a8',
    light: '#fff5e4', lightIntensity: 3.0, ambient: 0.62, sunElevation: 50, sunAzimuth: 160, stars: 0, moon: 0
  },
  sunset: {
    skyTop: '#584c98', skyHorizon: '#ff965a', sun: '#ffd47c', sunGlow: '#ff7c4e',
    seaDeep: '#2a3b74', seaMid: '#475894', seaLit: '#e08f68', seaShallow: '#4b9ba2', foam: '#ffe8d4',
    fog: '#ef9f7a', cloudLit: '#ffbe88', cloudShade: '#865c8c', shadowTint: '#583d78',
    light: '#ffae6c', lightIntensity: 2.4, ambient: 0.5, sunElevation: 7, sunAzimuth: 262, stars: 0.06, moon: 0
  },
  night: {
    skyTop: '#0a112e', skyHorizon: '#283364', sun: '#e8eefc', sunGlow: '#7c8cc6',
    seaDeep: '#07132c', seaMid: '#0f2548', seaLit: '#38578a', seaShallow: '#164658', foam: '#b6c6e4',
    fog: '#1d274e', cloudLit: '#6a78a6', cloudShade: '#212a50', shadowTint: '#1a2246',
    light: '#9cb2e6', lightIntensity: 0.95, ambient: 0.44, sunElevation: 34, sunAzimuth: 215, stars: 1, moon: 1
  },
  /** A squall overlay: blend toward it with mixPalette(p, PALETTES.storm, k). */
  storm: {
    skyTop: '#3a4356', skyHorizon: '#74808f', sun: '#d8dde4', sunGlow: '#9aa4b0',
    seaDeep: '#1f3344', seaMid: '#2f4a5c', seaLit: '#6d8796', seaShallow: '#3f6f70', foam: '#e4ebef',
    fog: '#6f7b8a', cloudLit: '#9aa5b2', cloudShade: '#3d4554', shadowTint: '#39445a',
    light: '#c9d3de', lightIntensity: 1.3, ambient: 0.6, sunElevation: 30, sunAzimuth: 200, stars: 0, moon: 0
  }
};

export const CYCLE = ['dawn', 'day', 'sunset', 'night'];

/** '#rrggbb' → [r, g, b] in 0..1. */
export function hexToRgb(hex) {
  const n = parseInt(hex.replace('#', ''), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/** [r, g, b] 0..1 → '#rrggbb'. */
export function rgbToHex([r, g, b]) {
  const c = (v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

/** Blend two palettes (colours in sRGB, numbers linearly; azimuth the short way round). */
export function mixPalette(a, b, t) {
  t = Math.min(1, Math.max(0, t));
  const out = {};
  for (const key of Object.keys(a)) {
    const va = a[key];
    const vb = b[key] ?? va;
    if (typeof va === 'string') {
      const ca = hexToRgb(va);
      const cb = hexToRgb(vb);
      out[key] = rgbToHex(ca.map((v, i) => v + (cb[i] - v) * t));
    } else if (key === 'sunAzimuth') {
      const d = ((((vb - va) % 360) + 540) % 360) - 180;
      out[key] = (va + d * t + 360) % 360;
    } else out[key] = va + (vb - va) * t;
  }
  return out;
}

/** Palette along the day: phase 0 dawn, 1 day, 2 sunset, 3 night (clamped). */
export function paletteAt(phase, palettes = PALETTES) {
  const p = Math.min(CYCLE.length - 1, Math.max(0, phase));
  const i = Math.min(CYCLE.length - 2, Math.floor(p));
  return mixPalette(palettes[CYCLE[i]], palettes[CYCLE[i + 1]], p - i);
}

/** Key light direction (unit, pointing FROM the scene TO the light) for a palette. */
export function lightDirection(pal) {
  const el = (pal.sunElevation * Math.PI) / 180;
  const az = (pal.sunAzimuth * Math.PI) / 180;
  return { x: Math.sin(az) * Math.cos(el), y: Math.sin(el), z: -Math.cos(az) * Math.cos(el) };
}
