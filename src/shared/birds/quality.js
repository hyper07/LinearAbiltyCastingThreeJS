// Quality tiers for birds: which LODs to build and show, atlas tile size,
// contour feather density, shadows. Pure tables + a pure resolver; detectGpu
// reads the WebGL renderer string (the 'auto' choice).
export const BIRD_QUALITY = {
  high: { name: 'high', heroLod: 'hero', heroLods: ['hero'], flockLods: ['hero', 'mid', 'far'], tile: 'high', shadows: true, shadowMap: 2048, pixelRatio: 2, density: 1 },
  low: { name: 'low', heroLod: 'hero', heroLods: ['hero'], flockLods: ['far'], tile: 'low', shadows: true, shadowMap: 1024, pixelRatio: 1, density: 0.75 },
};

const WEAK_GPU = /(swiftshader|llvmpipe|softpipe|mesa offscreen|intel\(r\) (hd|uhd) graphics [2-6]\d\d|intel hd|mali-[gt][0-7]\d|adreno \(tm\) [3-5]\d\d|powervr|apple gpu.*a(9|10|11))/i;

export function resolveBirdQuality(choice = 'auto', { gpu = '', cores = 8, mobile = false, memory = 8 } = {}) {
  if (choice === 'high' || choice === 'low') return BIRD_QUALITY[choice];
  if (WEAK_GPU.test(gpu) || cores <= 2 || (mobile && (cores <= 6 || memory <= 4))) return BIRD_QUALITY.low;
  return BIRD_QUALITY.high;
}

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
  return { gpu, cores: nav.hardwareConcurrency ?? 8, memory: nav.deviceMemory ?? 8, mobile: /Android|iPhone|iPad|Mobile/i.test(nav.userAgent ?? '') };
}
