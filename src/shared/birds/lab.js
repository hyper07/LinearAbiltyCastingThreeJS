// Feather Lab's own hero hummingbird (src/shared/feather/, TypeScript — Vite
// strips the types, so this file only works in the Vite app, not in node).
// The richest single bird: per-barb glints, gorget scallops, fuzz shells, IK
// foraging, a tongue — bound to its own species table and pose solver
// (knowledge/bird-kit.md §2–§6). For other species, flight and flocks use
// createBird() from index.js.
//
//   import { createLabBird } from '../shared/birds/lab.js';
//   const bird = createLabBird();   scene.add(bird.root);   …   bird.update(dt);
export { createBird as createLabBird } from '../feather/bird/index.ts';
export { createPlumageMaterial as createLabPlumageMaterial, createPlumageDepthMaterial as createLabPlumageDepthMaterial } from '../feather/bird/plumageMaterial.ts';
export { PALETTES as LAB_PALETTES, paletteMatrices, turnMatrix } from '../feather/bird/palettes.ts';
export { MOUNTAIN_GEM } from '../feather/bird/species.ts';
