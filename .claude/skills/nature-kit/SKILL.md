---
name: nature-kit
description: Use when building outdoor 3D nature or weather in this repo for any game or app — landscapes and heightfields (mountains, cliffs, strata, caves, paths), water (lakes with mirror reflections, rivers, ponds, waterfalls, ice, icicles), plants (pines, spruces, oaks, maples, birches, willows, shrubs, grass, wildflowers, ferns, weeds, mushrooms, autumn colours, wind sway), rocks and scree, weather (volumetric clouds, rain, snow, hail, lightning with scorch and sparks, local wind, mist, seasons, snow cover, stars, aurora, rainbow), animals (rigged deer, bears, wolves, goats, foxes, hares, rabbits, frogs, ducks, owls with behaviour and a fur shader; fish; birds; butterflies, bees, dragonflies, fireflies, snakes, lizards), a log cabin with chimney smoke, a floating rowboat, and diorama rendering (GTAO, bloom, tilt-shift, fit-to-screen camera). Draws on Pocket Weather's components catalogued in knowledge/nature-kit.md.
---

# Nature kit: reuse Pocket Weather's 3D components

Pocket Weather (`/weatherglass.html`, `src/shared/weatherglass/`) is a 124 × 88
living island. It holds land, water, plants, weather, animals, insects,
reptiles, a cabin and a render chain, all procedural WebGL2 three.js r185.
Every piece is meant to be reused. Don't write a tree, a cloud, lightning or a
river again: take this one.

## 1. Find the piece (cheap)

```bash
npm run kb -- tree autumn --kind module      # own.nature.trees
npm run kb -- lightning                      # own.nature.lightning
npm run kb -- nature-kit                     # every component record
npm run kb -- --show own.nature.water        # one record in full
```

Then read only the section of `knowledge/nature-kit.md` for that piece:
- §1 how to take a piece: shared uniforms, standalone vs GLSL chunk vs map-bound, the render chain;
- §2 land;
- §3 water;
- §4 plants;
- §5 weather and sky;
- §6 life;
- §7 cabin and smoke;
- §8 camera and UI;
- §9 checking your work;
- §10 ready-made assets (GLB files and code assets).

## 2. Ready-made assets first

There are two ready-made forms.

**GLB files: drop into any scene.** There are 45 of them, in
`public/assets/nature/*.glb` (see `catalog.json`). They cover:
- trees in their seasons;
- rocks;
- the cabin, jetty and rowboat;
- ten rigged animals with Idle, Walk and Run;
- small creatures;
- undergrowth.

Load them with the stock `GLTFLoader`. They need no custom shaders and
look right under a sun plus an environment light. Credit the animals
(polyfork, CC BY 4.0).

**Code assets: the same objects alive.** Import from
`src/shared/nature/index.js`. Each object stands at the origin and keeps its
wind, seasons, snow and fur:

```js
import { createNatureShared, createTree, createRock, createCabinAsset, createAnimal } from '../shared/nature/index.js';
const nature = createNatureShared({ season: 1.9 });   // autumn
scene.add(createTree('maple', { size: 3, shared: nature }));
```

Regenerate the GLBs after changing a builder: `npm run nature:export`.
§10 of the guide has the list and what a GLB keeps and loses.

## 2. Rules for reusing

- **Start from `createShared()`** in `src/shared/weatherglass/game.js` for the
  uniforms, and keep the ones your pieces read. Drive `time`, the light
  (`sunDir`, `sunCol`, `keyI`, `night`) and the season (`leafCol`,
  `leafAmount`, `autumn`, `snow`…) yourself, or keep `sky.js` and
  `climate.js` to do it.
- **Standalone pieces need nothing else.** Import them directly:
  - `smoke.js` `createSmoke(scene, shared, origin)`;
  - `cloudvol.js`;
  - `lightning.js` `createLightning(scene, shared, { heightAt, waterAt })`;
  - `life.js` `furnish(mesh, kind)`, for any faceted vertex-coloured GLB animal;
  - `render.js`;
  - `camera.js`;
  - `noise.js`.
- **GLSL chunks** go into any `onBeforeCompile` shader:
  - `NOISE_GLSL`;
  - `ROCK_GLSL`, `BUMP_GLSL`, `VORONOI_GLSL`, `STRATA_GLSL`, `CAVE_GLSL` (terrain.js);
  - `WIND_GLSL`, `AUTUMN_GLSL` (vegetation.js);
  - `AIR_GLSL` (air.js).
- **Map-bound pieces** import the island's `world.js`. These are terrain,
  water, vegetation, life, critters, cave, cabin, climate, precip, fog and
  air. Give your game a `world.js` with the same exports (`MAP`,
  `heightAt`, `waterAt`, `rockiness`, `pathDist`, the lake/river/cabin
  constants they read), or copy the module and swap its imports. The
  building and shading code carries over unchanged.
- **Keep the lessons** (each is in the guide):
  - world-space rock normals, not `dFdx` bumps;
  - clamp `pow()` inputs (one NaN blacks out the frame through bloom);
  - fill crowns with small-leaf cards and cut the core with the leaf texture;
  - fade river ribbons into still water;
  - a blocked animal re-plans, it never spins;
  - a held cloud must survive a merge;
  - never read an uninitialised state field into a shader or simulation.
- **Credit the animals.** They are polyfork, CC BY 4.0
  (`public/models/animals/`). Credit them visibly with the website and the
  licence. Everything else is ours, made in code.
- **Performance budget:** the full island runs at about 55 fps in headless
  Chromium with about 500k leaf cards, about 270k grass tufts and 16 volume
  clouds. Measure after changing any count.

## 3. Check the result

Open the page with the dev server and take Playwright screenshots
(`--use-angle=metal`). Set the camera through the game's orbit, probe state
through the `window` handle, and compare against what the guide says the
piece should do. Then run `npm test` and `npm run build`.
