// Light shafts: the sun's beams through the windows, as soft additive
// volumes (plain materials: WebGL2 and WebGPU). Pendulum Lab has none — its
// sun is a tinted shadow map, the patches of colour on the floor — so these
// are the kit's addition for a scene that wants visible beams (dusty air,
// incense, a game's mood): each window's outline swept along the sunlight
// into the room, fading with distance, tinted by its glass.
import { AdditiveBlending, BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, Vector3 } from 'three';
import { lancet, circle } from '../pendulum/arch.js';

/**
 * windows: the glass geometry's userData.windows ({ origin, u, w, tag }) —
 * createCathedral().windows — sunDirection: towards the sun (Vector3 or
 * [x, y, z]); length (m) of the beams, opacity, colour (or per-window
 * colours from `tint(window)`), `inset` to shrink the outline (the tracery
 * eats the edge). Only windows the sun shines through get a beam.
 */
export function createLightShafts(windows, sunDirection, { length = 30, opacity = .07, color = 0xfff0d8, tint = null, inset = .12, segments = 12, maxWindows = 200 } = {}) {
  const sun = new Vector3().fromArray(Array.isArray(sunDirection) ? sunDirection : sunDirection.toArray()).normalize();
  const along = sun.clone().negate();
  const group = new Group(); group.name = 'Light shafts';
  const base = new Color(color);
  let count = 0;
  for (const win of windows) {
    if (count >= maxWindows) break;
    const W = new Vector3(...win.w), U = new Vector3(...win.u), O = new Vector3(...win.origin);
    if (sun.dot(W) <= .02) continue; // the sun is behind this wall
    const [hw, spring, rise, sill] = win.tag;
    const outline = sill < 0 ? circle(0, spring, Math.max(.2, hw - inset), 32) : lancet(0, Math.max(.15, hw - inset), sill + inset, spring, Math.max(.1, rise - inset), segments);
    // (A scaled building's windows carry `scale`: tags are in native metres.)
    const [sx, sy] = win.scale ?? [1, 1];
    const ring = outline.map(([x, y]) => O.clone().addScaledVector(U, x * sx).setY(y * sy));
    const pos = [], col = [], k = ring.length;
    const c = tint ? new Color(tint(win)) : base;
    for (let i = 0; i < k; i++) {
      const a = ring[i], b = ring[(i + 1) % k];
      const a2 = a.clone().addScaledVector(along, length), b2 = b.clone().addScaledVector(along, length);
      for (const [p, f] of [[a, 1], [b, 1], [b2, 0], [a, 1], [b2, 0], [a2, 0]]) { pos.push(p.x, p.y, p.z); col.push(c.r * f, c.g * f, c.b * f); }
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setAttribute('color', new Float32BufferAttribute(col, 3));
    const mesh = new Mesh(g, new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, toneMapped: true, fog: false }));
    mesh.name = 'Light shaft'; mesh.renderOrder = 10;
    group.add(mesh); count++;
  }
  return {
    group, count,
    setOpacity(v) { group.traverse(m => { if (m.isMesh) m.material.opacity = v; }); },
    dispose() { group.traverse(m => { if (m.isMesh) { m.geometry.dispose(); m.material.dispose(); } }); }
  };
}
