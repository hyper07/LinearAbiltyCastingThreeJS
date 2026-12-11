// Deterministic noise for the island, on the CPU (placing things, carving the
// heightfield) and as a GLSL chunk (surface detail in the shaders). Both are
// plain value noise with a quintic fade; fbm sums octaves, ridged folds them.

const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);

function hash2(x, z) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

export function noise2(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z);
  const xf = x - xi, zf = z - zi;
  const u = fade(xf), v = fade(zf);
  const a = hash2(xi, zi), b = hash2(xi + 1, zi), c = hash2(xi, zi + 1), d = hash2(xi + 1, zi + 1);
  return (a + (b - a) * u) + ((c + (d - c) * u) - (a + (b - a) * u)) * v;
}

export function fbm2(x, z, oct = 5) {
  let s = 0, amp = 0.5, f = 1, norm = 0;
  for (let i = 0; i < oct; i++) {
    s += noise2(x * f + i * 17.3, z * f - i * 9.1) * amp;
    norm += amp; amp *= 0.5; f *= 2.03;
  }
  return s / norm;
}

export function ridged2(x, z, oct = 5) {
  let s = 0, amp = 0.5, f = 1, norm = 0;
  for (let i = 0; i < oct; i++) {
    const n = 1 - Math.abs(noise2(x * f + i * 31.7, z * f + i * 11.3) * 2 - 1);
    s += n * n * amp;
    norm += amp; amp *= 0.5; f *= 2.1;
  }
  return s / norm;
}

/** A seeded random stream, so every visit grows the same island. */
export function rng(seed = 1) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// The same value noise in GLSL, 2D and 3D, plus fbm.
export const NOISE_GLSL = /* glsl */ `
float wgHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float wgHash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float wgNoise(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(wgHash(i), wgHash(i + vec3(1,0,0)), f.x), mix(wgHash(i + vec3(0,1,0)), wgHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(wgHash(i + vec3(0,0,1)), wgHash(i + vec3(1,0,1)), f.x), mix(wgHash(i + vec3(0,1,1)), wgHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float wgNoise2(vec2 x) {
  vec2 i = floor(x); vec2 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(wgHash2(i), wgHash2(i + vec2(1,0)), f.x), mix(wgHash2(i + vec2(0,1)), wgHash2(i + vec2(1,1)), f.x), f.y);
}
float wgFbm(vec3 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * wgNoise(p); p = p * 2.02 + 13.7; a *= 0.5; } return s; }
float wgFbm2(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * wgNoise2(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }
`;
