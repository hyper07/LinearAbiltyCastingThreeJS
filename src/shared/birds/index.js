// Bird kit: feathers, plumage, a generic avian rig with species presets, and
// realistic movement (flapping, bounding, gliding, soaring, hovering, take-off,
// landing, perching, hopping, flocking) for any three.js scene in this repo.
// After Feather Lab (ttillberg's codevember-2026/12 "Feather", MIT —
// src/shared/feather/LICENSE). Guide: knowledge/bird-kit.md.
//
//   import { createBird, createFlightController, createPerchBehaviour, createFlock, SPECIES } from '../shared/birds/index.js';
//   const bird = createBird('robin', { lod: 'hero' });
//   scene.add(bird.root);
//   const fly = createFlightController(bird, { perch });   // perch: { at(out) → { point, up, tangent, radius } }
//   …  fly.update(dt);   fly.takeOff();  fly.land(perch);
export * from './math.js';
export * from './featherShape.js';
export * from './biomech.js';
export * from './flock.js';
export * from './species.js';
export { createRig, createPose, applyPose, headAngles, bodyProfile, loftPoint, loftNormal, setBindAngles, EYE_DEPTH, discFrame, discPoint, discPolar, discHeart, discDepthAt, spineStations, perchStance, CARRIAGE, NECK_SHARE, HEAD_PIVOT_LOW, toeLayout, TOE_SEGMENTS, tarsusRadius, toeRadius } from './rig.js';
export { createEyeMaterial, eyeSpec, irisTexture, spineSkin, THROAT_SKEW } from './body.js';
export { createFeather, createFeatherAtlas, paintFeather, featherSurface } from './feather.js';
export { createPlumage, plumageTiles } from './plumage.js';
export { createPlumageMaterial, applyPlumage, IRIDESCENCE_GLSL, BARE_GLSL } from './iridescence.js';
export { createBird, speciesAtlas, coatPose } from './bird.js';
export { buildCoat, coatLooks, foldedWingTip, tousleAt, TOUSLE_SLEEK, clipShaft } from './coat.js';
export { Loft, restWingDef } from './loft.js';
export { createCoatMaterial, createCoatDepthMaterial } from './plumageMaterial.js';
export { createPerchBehaviour, headYawLimit, callStyle } from './perch.js';
export { createBirdCalls, callEnvelope, envelopeAt, CALLS_BASE } from './calls.js';
export { createFlightController, createFlock, perchFrame, perchedOffset } from './flight.js';
export { createBirdSong } from './song.js';
export { BIRD_QUALITY, resolveBirdQuality, detectGpu } from './quality.js';
