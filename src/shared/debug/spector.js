/**
 * WebGL frame inspection with Spector.js (BabylonJS/Spector.js, MIT; npm
 * `spectorjs`, a devDependency): add `?spector` to any page's URL and call
 * this once at start-up — a capture menu appears; press the red button to
 * record one frame and browse every draw call, its shaders, uniforms,
 * textures, render targets and GL state. Without the query it does nothing
 * and the 1.4 MB library is never loaded (dynamic import).
 *
 *   import { spectorHook } from '/src/shared/debug/spector.js';
 *   spectorHook(renderer.domElement);           // before the first frame if you can
 *
 * `?spector=auto` also captures the canvas's next frame straight away.
 * WebGL only: the WebGPU backend needs the browser's own WebGPU tools.
 *
 * three-devtools (the Chrome/Firefox extension listed in the resources) is
 * archived and needs no code: three dispatches `observe` events to
 * `__THREE_DEVTOOLS__` for every Scene and Renderer by itself.
 */
export async function spectorHook(canvas, { query = 'spector' } = {}) {
  if (typeof location === 'undefined') return null;
  const params = new URLSearchParams(location.search);
  if (!params.has(query)) return null;
  const mod = await import('spectorjs');
  const SPECTOR = mod.Spector ? mod : mod.default ?? window.SPECTOR;
  const spector = new SPECTOR.Spector();
  spector.spyCanvases();
  spector.displayUI();
  if (params.get(query) === 'auto' && canvas) setTimeout(() => spector.captureCanvas(canvas), 500);
  window.spector = spector;
  console.info('[spector] capture menu ready — press the red button to record a frame');
  return spector;
}
