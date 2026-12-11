/**
 * Toon sea kit — a stylised cel-shaded ocean and everything that sails on it.
 * Guide: .claude/skills/toon-sea/SKILL.md and knowledge/toonsea-study.md.
 * Techniques after Robin Payot's MIT Three.js ocean, reimplemented.
 */
export * from './math.js';
export * from './palettes.js';
export * from './quality.js';
export { createToonOcean, bakeShoreTexture, SWELL_GLSL, OCEAN_HEIGHT_GLSL } from './ocean.js';
export { toonMaterial, toonGradient, toonShared, setToonPalette, toonify, toonLightIntensity, toonifyModel, remapVertexColors } from './toon.js';
export * from './islandShape.js';
export { createIslandGeometry, chalkMaterial, toonRocks } from './island.js';
export { createToonSky, createRain, paintCloud } from './sky.js';
export { createLightning, boltPath } from './lightning.js';
export { createWindStreaks, streakPath } from './wind.js';
export { createSailboat, createSpray, paintSail, hullLines, hullMask } from './boat.js';
export { createLightColumn, createLightRing } from './pickups.js';
export { createCompass } from './compass.js';
export { ribbonGeometry, RIBBON_VERT } from './ribbon.js';
