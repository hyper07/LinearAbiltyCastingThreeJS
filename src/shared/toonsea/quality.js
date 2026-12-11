/**
 * Quality tiers for the toon sea. Pure tables + a pure resolver; the one
 * browser bit (detectGpu) only reads the WebGL renderer string.
 *
 * The GPU heightmap is (seaSegments + 1)² texels, one per sea vertex.
 * low is for weak laptops: a smaller heightmap and wake buffer, a coarser sea
 * grid, fewer particles and clouds, pixel ratio 1, no shadow map, no bloom.
 */

export const QUALITY = {
  high: {
    name: 'high', wake: 256, wakeSize: 180, seaSegments: 240, seaSize: 480,
    pixelRatio: 2, shadows: true, shadowMap: 2048, particles: 700, puffs: 26, longClouds: 9, streaks: 10, rain: 2600, bloom: true, foamLayers: 2
  },
  low: {
    name: 'low', wake: 128, wakeSize: 150, seaSegments: 150, seaSize: 420,
    pixelRatio: 1, shadows: false, shadowMap: 512, particles: 220, puffs: 12, longClouds: 5, streaks: 5, rain: 900, bloom: false, foamLayers: 1
  }
};

const WEAK_GPU = /(swiftshader|llvmpipe|softpipe|mesa offscreen|intel\(r\) (hd|uhd) graphics [2-6]\d\d|intel hd|mali-[gt][0-7]\d|adreno \(tm\) [3-5]\d\d|powervr|apple gpu.*a(9|10|11))/i;

/**
 * Pick a tier.
 * @param {'auto'|'high'|'low'} choice
 * @param {{ gpu?: string, cores?: number, mobile?: boolean, memory?: number }} [info]
 */
export function resolveQuality(choice = 'auto', info = {}) {
  if (choice === 'high' || choice === 'low') return QUALITY[choice];
  const { gpu = '', cores = 8, mobile = false, memory = 8 } = info;
  if (WEAK_GPU.test(gpu)) return QUALITY.low;
  if (mobile && (cores <= 6 || memory <= 4)) return QUALITY.low;
  if (cores <= 2) return QUALITY.low;
  return QUALITY.high;
}

/** Read what the browser tells about the GPU (renderer is a THREE.WebGLRenderer). */
export function detectGpu(renderer) {
  let gpu = '';
  try {
    const gl = renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    gpu = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '');
  } catch {
    /* no info */
  }
  const nav = globalThis.navigator ?? {};
  return {
    gpu,
    cores: nav.hardwareConcurrency ?? 8,
    memory: nav.deviceMemory ?? 8,
    mobile: /Android|iPhone|iPad|Mobile/i.test(nav.userAgent ?? '')
  };
}
