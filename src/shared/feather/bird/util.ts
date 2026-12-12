// Small math helpers shared by the rig, the feathers and the motion layers.
// One source: they live in the bird kit (src/shared/birds/math.js, plain JS so
// node tests and other scenes import them too); this file only re-exports them.

export type Rng = () => number;

export { mulberry32, clamp, saturate, lerp, DEG, smoothstep, catmull, damp, dampAngle, noise1, rand, randSkew, Spring } from '../../birds/math.js';
