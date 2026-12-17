# The knowledge base

[← Back to the README](../README.md)

Everything reusable for building games, simulators and pages on the platform is
collected in one searchable index, so a person or an AI agent finds a ready
piece in a few lines instead of reading files or writing it again.

```bash
npm run kb -- night lantern lighting     # search (BM25 over title, tags and summary)
npm run kb -- tank --models              # search the 3D models
npm run kb -- shake --kind technique     # one kind only
npm run kb -- --kinds                    # what kinds there are
npm run kb -- --show own.pixel.art       # one full record
npm run kb:build                         # rebuild knowledge/index.json after adding things
```

A search prints the id, a one-line summary and the file to open. Nothing else
needs reading until a record is chosen.

## What is in it

| What | How many | Where | Use |
| --- | --- | --- | --- |
| Pixel-art effects (fire, ice, lightning, explosions, pickups, whole attack moves…) | 244 | `vendor/pixelfx/` | `playFx('fire/campfire')` from `src/pixel/fx.js` — a canvas to draw, or `.texture(THREE)` for a sprite in 3D |
| Pixel-art kit and rules | 14 rules | `src/pixel/art.js`, `knowledge/pixel-art-guide.md` | `shadeSprite(rows, ramps, { scale: 4 })` lights and outlines a letter-map sprite at 1×, 2× or 4× detail; `ramp()`, `dither()`, `pixelCanvas()`, `paintGround()` |
| Ready 3D kits (buildings, nature, props, creatures, GLB heroes) | 22 | `vendor/3dviz/kits/` | `await buildKit('timber-cottage', params, { tier: 'T2' })` from `src/shared/viz3d/` → `{ group, sockets, colliders, animate }`; T0 blockout, T1 flat, T2 procedural textures, T3 baked GLB; or the module's own `create(params)` |
| Scene recipes and design knowledge (lighting, materials, motion, composition) | 223 + 440 | `vendor/3dviz/recipes/`, `vendor/3dviz/knowledge/` | Read the record; adapt the code it points to |
| Rigs | 5 | `vendor/3dviz/rigs/` | Orbit/follow camera, sun, night-lantern and studio lighting, post stack; re-exported by `src/shared/viz3d/` (its `createPostStack` is rebuilt on three's EffectComposer) |
| 3D scene method: the `3dviz` skill (object reasoning, design synthesis, lighting direction and scale, physical interaction, subject clarity, research and truth; a 17-point visual review and a per-frame inspection list; looks applied in one call) | 10 guides + 2 checklists + 41 looks | `vendor/3dviz/references/`, `vendor/3dviz/checklists/`, `.claude/skills/3dviz/SKILL.md`, `src/shared/viz3d/` | `npm run kb -- object reasoning`; `applyLook(renderer, scene, 'dusk-golden-hour')`, `CHECKLISTS` as data; regenerate `src/shared/viz3d/catalog.js` with `node scripts/viz3d-catalog.mjs` after changing a record |
| Shader and character templates (pixel-art pass with a 64-colour palette, toon looks, water, procedural people) | 28 + 7 guides | `vendor/diorama/` | `pixelPass(renderer, { detail: 4 })` from `src/pixel/post.js` (our palette, see-through background); the rest is reference to adapt |
| Techniques from other games (flow fields, wave budgets, fog of war, formations, cloth, crowds, adaptive music…) | 41 | `knowledge/techniques.json`, some code in `vendor/last-stand/` | Each record says how it works; some point to reference code |
| A live 3D dollhouse, studied (walls and door cuts from a 2D plan, the camera-facing wall cutaway, room lights masked by walls, stairs and floors, real sun, GPU weather, procedural people and pets, street traffic, a primitive furniture kit, render-on-demand, synthesized sound) | 25 techniques + a study guide | `knowledge/homescape-study.md`, records in `knowledge/techniques.json` | Read the section a record names (§1–17); each ends with how to do it in our plain three.js and which of our games can use it |
| Low-poly 3D models | 4,082 in 64 kits | all fetched into `library/polyfork/` (1.2 GB, never committed); index `knowledge/polyfork.json` | `npm run library:polyfork -- <id>` or `--kit "words"` or `--all`; refresh the index with `npm run library:polyfork-index`; load with `src/shared/polyfork/` (the `polyfork` skill), browse at `/tools/polyfork/` |
| Rigged, animated characters and creatures (KayKit, Mesh2Motion humans and animals with 234 shared clips, Gobkit, VRM avatars, three.js and Kenney), plus HDRIs | 162 | fetched into `library/` on `npm run dev` / build | `npm run kb -- fox --models` shows the clips and licence; load and retarget with `src/library/characters.js`; picks and generation options in `knowledge/assets-guide.md` |
| Reference screenshots, studied (HUD layouts, skill bars and wheels, skill effects, dress-up and select screens, maps, scene palettes, and game concepts such as a plush bunny snowboarder) | 295 catalogued, 252 searchable + 6 techniques | `knowledge/visual-study.md`, `knowledge/visual-refs.json`; the images in `images/` (never committed) | `npm run kb -- skill wheel --kind visual-ref`; read the study section; shrink and view the image itself when a layout matters |
| Engine-grade rendering (what makes three.js look like Unity or Unreal, WebGL2 upgrades, the WebGPU/TSL pipeline with SSGI and TRAA, tiers, plush and toy characters, snow trails, effect layering, open-source picks) | 9 techniques + a guide | `knowledge/render-quality.md` | `npm run kb -- render quality`; the `game-visuals` skill loads both guides |
| Electronics parts and the circuit lab plan (every part an electrical-engineering class uses with pins, simulation model, 3D look and level; the MNA solver, mixed signal, code runtimes, breadboard builder, lessons) | 192 parts + 7 techniques + a guide | `knowledge/circuit-components.json`, `knowledge/circuit-lab.md` | `npm run kb -- relay --kind circuit-part`; the `circuit-lab` skill loads the guide |
| Board teardowns for Circuit Lab's Inspect mode (every on-board part of the ESP32 DevKit V1 and DevKitC, Arduino Uno, Mega, Nano and Raspberry Pi Pico: designator, position, package, marking, role, specs, nets, a kid line and a deeper explanation; pin groups with warnings; picking, pull-out, x-ray, synced schematic, toon look) | 6 boards, 228 parts + a guide | `knowledge/circuit-boards.json`, `knowledge/board-teardown.md` | `npm run kb -- regulator --kind circuit-board`; the `circuit-lab` skill (§3) loads the guide |
| Character motion (free motion sources and licences, three.js retargeting, layers and masks, clip compression, plush/chibi rules, beat-synced procedural dances, springs, IK, generative models) | 11 techniques + a guide + a module | `knowledge/motion-study.md`, `src/shared/motion/` | `npm run kb -- dance beat`; the `character-motion` skill loads the guide; demo `motion-lab.html` |
| Nature kit: every Pocket Weather 3D component (land, cave, rocks, water and waterfall, trees and weeds with autumn colours, volume clouds, lightning, rain/snow, local wind, seasons, sky, rigged animals with a fur shader, insects, reptiles, cabin, smoke, render chain, camera) | 18 modules + a guide | `src/shared/weatherglass/`, `knowledge/nature-kit.md` | `npm run kb -- nature-kit`; the `nature-kit` skill loads the guide; standalone pieces import directly, map-bound ones need a `world.js` of your own |
| The three.js resources list, studied and kept (matcaps — ours plus 641 catalogued; camera-controls fly-to; Bad TV / VHS / CRT pass; GPU particle emitter; procedural VFX textures; Three D Scans statues; Freesound fetcher; Spector hook; every listed site checked for life, licence and API) | 11 modules + 9 techniques + a guide + 641 matcaps + 5 scans | `knowledge/threejs-resources.md`, `knowledge/matcaps.json`, `src/shared/{matcap,cameracontrols,retro,particles,vfxtex,debug}/`, `library/matcaps/`, `library/threedscans/` | `npm run kb -- matcap`; the `threejs-resources` skill; proof `/resources-lab.html` |
| Painted animation, learnt from ClaudeAnimationBase (hand-painted 2D shorts and cutscenes on Canvas 2D: wash, watercolour, boiling ink, glow, paper; shots and brush-wipe/iris transitions; painted emotes; Dumpling, our plush with 31 acted emotions, key views, hats and dances; engine-agnostic acting helpers for three.js too; the storyboard → review loop) | 8 records + a guide + a review tool | `vendor/claude-animation-base/`, `knowledge/painted-animation.md`, `src/shared/painted/`, `src/shared/motion/acting.js`, `scripts/painted/render.mjs` | `npm run kb -- painted animation`; the `painted-animation` skill; proof `/painted-studio.html` |
| Our own modules | 10 | `knowledge/own.json` | Add a record when you write something reusable |

## The pixel lab

One screen that shows the pieces running together — eight effects, auto-shaded
sprites, dithered ground, and two 3D kits through the pixel-art pass. With the
game open, in the browser console:

```js
(await import('/src/pixel/lab.js')).openLab()
```

## Adding to it

- Something of ours: a record in `knowledge/own.json` (`id`, `kind`, `title`, `summary`, `tags`, `path`).
- A technique learned elsewhere: a record in `knowledge/techniques.json`.
- Code from another project: a folder under `vendor/` with its `LICENSE`, a credit in [Third-party services](third-party.md), and a section in `scripts/kb-build.mjs`.

Then `npm run kb:build`. The unit test `tests/unit/kb.test.mjs` checks that every record points at a real file and every vendored folder keeps its licence.
