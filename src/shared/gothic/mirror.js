// The polished floor that mirrors the nave (WebGL2): three's Reflector, a
// plane 2 mm under the floor (as the lab's, so the undersides of what stands
// on it are drawn, not cut), seen through the marble made partly
// transparent. The lab's WebGPU mirror — a TSL reflector() added to the
// marble's specular, blurred by its roughness on a spiral of 16 reads — is
// tsl.js createLabFloor. Trap the lab found: a glossy floor over a mirror
// turns into a blue pool at grazing angles from the sky's Fresnel; keep the
// marble's own environment reflection low (envMapIntensity ≈ .25) and its
// roughness ≈ .3 when it is also mirrored.
import { Color, PlaneGeometry, Vector2 } from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';

/**
 * floor: the floor Mesh (createCathedral().meshes.floor) or null; bounds:
 * Box3 of the floor; strength: how much mirror shows through (.5);
 * resolution: of the mirror relative to the canvas (.5, a little soft like
 * the lab's polish). Returns { mirror, setStrength(v), dispose() }.
 */
export function createMirrorFloor(renderer, { floor = null, bounds, strength = .5, resolution = .5, tint = 0xb9bcc2, y = -.002 } = {}) {
  if (renderer.isWebGPURenderer) throw new Error('createMirrorFloor is for WebGLRenderer; with WebGPU use tsl.js createLabFloor');
  const size = bounds.getSize(new (bounds.min.constructor)()), centre = bounds.getCenter(new (bounds.min.constructor)());
  const px = renderer.getDrawingBufferSize(new Vector2());
  const mirror = new Reflector(new PlaneGeometry(size.x + 2, size.z + 2), { textureWidth: Math.round(px.x * resolution), textureHeight: Math.round(px.y * resolution), color: new Color(tint), clipBias: .003 });
  mirror.rotation.x = -Math.PI / 2; mirror.position.set(centre.x, y, centre.z);
  mirror.name = 'Floor mirror';
  const materials = floor ? [floor.material].flat() : [];
  function setStrength(v) {
    for (const m of materials) { m.transparent = v > 0; m.opacity = 1 - v; m.envMapIntensity = .25; m.roughness = Math.max(m.roughness, .3); m.depthWrite = true; m.needsUpdate = true; }
  }
  setStrength(strength);
  if (floor) floor.renderOrder = 1;
  return { mirror, setStrength, dispose() { mirror.dispose(); } };
}
