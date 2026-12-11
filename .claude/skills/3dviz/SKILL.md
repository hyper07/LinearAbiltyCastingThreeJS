---
name: 3dviz
description: Use when designing or building a 3D scene, diorama, explainer, interactive model or game set-piece in this repo and you want a disciplined workflow plus ready parts — reasoning about the hero object's silhouette, parts, joins and materials before building; choosing a look (low-poly, toy-miniature, tilt-shift diorama, Ghibli pastoral, cel, clay, papercraft, voxel, neon-noir, photoreal, technical illustration…) or a lighting mood (golden hour, dawn, overcast, night lanterns, fog shafts, studio product, underwater, noir) and applying its tone mapping, sky, fog and key/fill/rim lights in one call; building village/medieval kits (timber cottage, long hall, watermill, round tower, market stall, stone bridge, well, cart, barrel, crate, fence, lantern post, signboard, clothesline, trees, rocks, reeds, walking biped and quadruped creatures) at T0 blockout / T1 flat / T2 procedural-textured / T3 baked-GLB quality with LOD; scientific or mechanical visualisations that must stay truthful; and reviewing rendered frames against a 17-point visual review and a per-frame inspection list. Draws on the vendored 3dviz-pro-max knowledge (vendor/3dviz) and the callable helpers in src/shared/viz3d/.
---

# 3dviz: reason first, build with kits, check the frames

3dviz-pro-max (MIT, vendored in `vendor/3dviz/`) is a design method for 3D
work plus the parts to carry it out: 223 scene recipes, 440 design records
(37 styles, 22 lighting profiles, materials, motion, composition, physical
behaviour, domain checks), 22 parametric kits, 5 rigs and two review
checklists. This skill is our version of its workflow, wired to this repo's
tools. The kits and records speed decisions up. They are not a ceiling: build
custom geometry whenever the subject needs it.

## 1. Find what exists (cheap)

```bash
npm run kb -- timber cottage --kind blueprint     # the 22 kits
npm run kb -- golden hour --kind lighting-profile # lighting moods
npm run kb -- toy miniature --kind style-profile  # looks
npm run kb -- gear mesh contact                   # recipes + reasoning rules + domain checks
npm run kb -- --show knowledge.style-low-poly     # one record in full
```

Read only the record you picked. Other skills may own the subject:
`nature-kit` (terrain, water, weather, animals), `threejs-rendering` (render
techniques), `game-visuals` (HUD and game look), `character-motion`,
`apartment-builder`, `racing-rc`, `circuit-lab`. Use those first.

## 2. The skill functions

`src/shared/viz3d/index.js` is a plain ES module. Import it from game code,
or from a page console through the dev server
(`await import('/src/shared/viz3d/index.js')`).

```js
import { listKits, buildKit, applyLook, createPostStack, postOptionsFor,
         createCameraRig, cameraLimits, lodFor, attach, CHECKLISTS } from '../shared/viz3d/index.js';

const look = applyLook(renderer, scene, 'dusk-golden-hour', { camera, shadowExtent: 30 });
const cottage = await buildKit('timber-cottage', { width: 5, seed: 3 }, { tier: 'T2' });
scene.add(cottage.group);                 // y = 0 on the ground, centred on its footprint
attach(cottage.group, cottage.sockets, 'chimney', smokeEmitter);
const mill = await buildKit('watermill'); // animate(dt) turns the wheel; returns true when it moved
const post = createPostStack({ renderer, scene, camera, ...postOptionsFor('dusk-golden-hour') });
```

**Kits**
- `listKits({ group, look, tier, query })`: the groups are buildings, props,
  nature, creatures and gltf. `look` lists the kits proved under that look.
- `kitInfo(id)` gives params with ranges and defaults, sockets, tiers and the record path.
- `buildKit(id, params, { tier })` is async. It returns
  `{ group, sockets, colliders, animate?, instancing?, info }`.
  - T0: the record's blockout box.
  - T1: flat colours.
  - T2: seeded canvas albedo, normal and roughness maps plus baked vertex AO
    (browser only, 10–400 ms).
  - T3: the Blender-baked GLB. Only `timber-cottage` and `watermill` ship
    one. The `gltf` kits (`iron-lantern`, `stone-guildhall`) are GLBs at
    every tier.
- `loadKit(id)` returns the raw module.
- `lodFor({ T2, T1, T0 }, { distances })` puts tiers into one `THREE.LOD`.
- `scatterInstances` plants a field with one draw call. Nature kits return
  `instancing` for it.
- `planVillage` / `place` / `pathRibbon` give a seeded village plan.
- Also exported: `seeded`, `materialFor`, `bevelledBox`, `wallWithOpenings`, `twoBoneIk`, `footCycle`.

**Looks**
- `listLooks()` lists the 33 styles and 8 lighting moods that carry numbers.
- `lookFor(id)` returns those numbers and is pure: tone mapping, sky, fog,
  lights by elevation and azimuth, camera and orbit limits, shadow,
  environment, bloom and vignette, palette.
- `applyLook(renderer, scene, id, opts)` applies them and returns
  `{ look, lights, dispose() }`.
  - Ids can be short: `'low-poly'`, `'night-lantern'`.
  - Local lights (spot, point, rect) land at a generic distance. Move them
    onto their real emitter.
  - Dense-fog moods (night-lantern, underwater, fog-shafts) are meant for
    close cameras.
- `cameraLimits(id)` feeds `createCameraRig`.

**Rigs**
- `createCameraRig`: orbit with damping, named views, focus tween, and
  follow that yields to the user.
- `createSunRig`, `createNightLanternRig`, `createStudioRig`: these are the
  vendor rigs as they are.
- `createPostStack`: bloom, optional Bokeh DOF and vignette, with tone
  mapping applied once by `OutputPass`. It is rebuilt on three's
  EffectComposer because pmndrs `postprocessing` is not installed. Its bloom
  numbers are starting points, so retune them by eye.

**Checks**
- `CHECKLISTS.visual` holds the 17 review prompts.
- `CHECKLISTS.frame` holds the 10 per-frame checks.
- `CHECKLISTS.frameViews` lists the views to capture.
- `inspectionPrompts()` returns both lists flattened.

Data comes from `src/shared/viz3d/catalog.js`, which is generated. After
changing a vendored record, run `node scripts/viz3d-catalog.mjs`. The unit
test fails when the catalog is stale.

## 3. Workflow (new scene; for an edit, inspect first and do only the steps it touches)

1. **Intent.** Decide what the viewer should see, feel, understand or do, and
   from how far. Pick one visual idea, then a look and a mood (`listLooks`).
   Half a mood reads as a mistake, so take a whole block and tune from it.
2. **The hard object first.** Name its silhouette, proportions, parts,
   joins, surface identity and behaviour before touching a kit
   (`vendor/3dviz/references/object-reasoning.md`, `object-craft.md`).
   Solve the most distinctive object early.
3. **Ground it.** Choose illustration, discrete states, simulation or
   playback, and keep their boundaries clear. Scientific or technical claims
   need a real source checked through claim → model → pixels
   (`references/research-and-truth.md`, `reasoning-and-checks.md`). A pretty
   mesh certifies nothing.
4. **Route each object.**
   - Use a kit as-is when it truly fits.
   - Adapt a kit by changing silhouette, joins and articulation, not just
     colour.
   - Author custom geometry when no kit fits.
   - Use a credited external model (`npm run kb -- <thing> --models`).
   - Or mix the routes.
   - Treat recipes and defaults as candidates, not orders.
5. **Quality targets.** State what each object must survive at overview,
   inspection and close-up distance. Pick tiers for that (T2 near, T1 mid,
   T0 for blocking) and wrap them with `lodFor`. Never put a LOD around an
   instanced background.
6. **First convincing view.** Keep the game's stack. Reuse rigs,
   `applyLook` and kits. For a large scene, prove one demanding object
   before multiplying it. Read `references/lighting-direction-and-scale.md`
   before changing directional, practical or rescaled lighting.
   - Every light has a purpose and an owner.
   - Shadows fit the final world size.
   - Authored darkness stays dark.
7. **Behaviour belongs to the model.**
   - Transforms, joints and contacts follow the authoritative state.
   - Supports touch the ground.
   - Rays stop at opaque things.
   - Creatures have clearance.
   - Geometry is allocated once and buffers are updated.
   - Static scenes park the loop, and reduced motion is honoured.
   - See `references/physical-interaction.md`, `motion-and-state.md` and
     `subject-clarity-and-motion.md`.
8. **Look at the real frames.** Run the page on the dev server and take
   headless Playwright shots. The pattern is in `scripts/pendulum-shots.mjs`:
   `chromium.launch({ args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=metal'] })`.
   - Capture the overview, a close-up of each important object family, a
     motion state and the key control states.
   - Shrink a PNG with `sips -Z 640` before viewing it.
   - Log `pageerror` and console errors.
   - Never describe a frame you didn't open.
9. **Refine by evidence.** Walk `CHECKLISTS.visual` (shape and identity,
   material and light, composition, behaviour and truth) and
   `CHECKLISTS.frame` against the shots. Fix the most consequential problem
   first.
   - A wrong shape needs a different construction, not more texture.
   - When pose fixes keep failing, diagnose deformation at the region that
     fails (`object-craft.md`).
   - Stop churning on an approach that keeps failing.
10. **Report honestly.** Keep four things separate: what was built, what was
    seen in a frame, what was checked numerically and what is still limited.
    Say which records and kits you actually used, and which parts you
    wrote yourself. For a large deliverable, the templates in
    `vendor/3dviz/templates/docs/` hold the decisions (`design-system.md`,
    `scene-spec.json`, `validation-report.md`). Skip that paperwork for
    small edits.

Small edits (a colour, a text, a bit of geometry) skip the workflow. Change
it, look at the frame and keep the user's working choices.

## 4. Read only what helps (`vendor/3dviz/`)

- `references/object-reasoning.md`, `object-craft.md`: identity, joins,
  material direction, deformation diagnosis.
- `references/design-synthesis.md`: one coherent visual system without
  uniform objects.
- `references/lighting-direction-and-scale.md`: direction, rescaling local
  lights, shadow fit.
- `references/physical-interaction.md`, `motion-and-state.md`,
  `subject-clarity-and-motion.md`: contact, state and meaning.
- `references/research-and-truth.md`, `reasoning-and-checks.md`: factual
  grounding and choosing a check that can answer the question.
- `references/blender-threejs-handoff.md`, `kits/blender/*.py`: baking a
  hero in Blender (the bpy scripts the T3 GLBs came from).
- `kits/README.md`: the kit contract, T0–T4, surface families, LOD rules,
  and the rules for writing a new kit module.
- `kits/_harness/`: the upstream proof page (four named views per kit),
  kept for reference. Use our Playwright shots in its place.
- `checklists/*.md`: the two checklists in full prose.

## 5. Rules

- The vendor files are MIT. Keep `vendor/3dviz/LICENSE` and the credit in
  `docs/third-party.md`. Edit copies in your game, not the vendor folder.
- No pmndrs `postprocessing` is installed. Use `createPostStack` from viz3d
  or three's own passes.
- Everything is three r185 on WebGL2. Nothing in viz3d is WebGPU or TSL.
- Kits stand at y = 0 in metres. Sockets and colliders are descriptors in
  the kit's local space, not meshes.
- Run `npm test` and `npm run build` when done. If you added a page, also
  take the Playwright shots.
