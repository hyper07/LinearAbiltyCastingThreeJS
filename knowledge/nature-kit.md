# Nature kit: Pocket Weather's 3D components

Every 3D object and effect built for Pocket Weather (`/weatherglass.html`,
`src/shared/weatherglass/`) is listed here, with what it makes, how to call
it, what it needs and what we learned building it. Use it for any game or
app that needs land, water, plants, weather, animals or a lived-in cabin.
Each component also has a record: `npm run kb -- <words> --kind module`
(ids `own.nature.*`).

Everything is WebGL2 three.js r185. The look comes from procedural GLSL on
`MeshStandardMaterial` (`onBeforeCompile`) and `ShaderMaterial`; there are no
texture files. The only assets are the animals: polyfork models,
CC BY 4.0, in `public/models/animals/`. Credit them on the page.

## 1. How to take a piece

**Shared uniforms.** Nearly every factory takes `shared`, an object whose
`uniforms` hold the scene's living state. Start from `createShared()` in
`game.js` and keep only the fields your pieces read. These fields matter
most:

| Uniform | Meaning |
| --- | --- |
| `time` | seconds |
| `wind` (vec2), `windStr` | ambient wind |
| `air`, `airBox` | local wind texture from `air.js` |
| `sunDir`, `sunCol`, `keyI`, `night`, `sunAmount`, `skyTop`, `skyHorizon` | the light; `sky.js` drives them |
| `snow`, `frost`, `wet`, `dry` | surface state |
| `leafCol`, `leafAmount`, `blossom`, `autumn`, `pineCol`, `flowers` | season colours; `climate.js` drives them |
| `field`, `fieldBox` | climate field texture: wet, snow, mist |
| `flash` | lightning flash |
| `windowGlow`, `smoke` | cabin lights and stove |

**Three kinds of component:**

| Kind | Components | How to reuse |
| --- | --- | --- |
| **Standalone** | `noise.js`, `cloudvol.js`, `smoke.js`, `render.js`, `audio.js`, `camera.js` (give it your own box), `lightning.js` (pass `{ heightAt, waterAt }`), `life.js` `furnish()` | Import and use. |
| **GLSL chunks** | `NOISE_GLSL`, `ROCK_GLSL`, `BUMP_GLSL`, `VORONOI_GLSL`, `STRATA_GLSL`, `CAVE_GLSL` (terrain.js), `WIND_GLSL`, `AUTUMN_GLSL` (vegetation.js), `AIR_GLSL` (air.js) | Paste into any shader with `onBeforeCompile`. |
| **Map-bound** | terrain, water, vegetation, life, critters, cave, cabin, climate, precip, fog, air | They import the island's `world.js` (`heightAt`, `waterAt`, `rockiness`, rivers, lake, cabin spot). To reuse one, write a `world.js` for your own map with the same exports, or copy the module and swap its imports. The shading and building code carries over unchanged. |

**Render chain.** `render.js` → `createRender(canvas)` gives the renderer, the
scene, the camera, the sun with a 4096 shadow map, and a composer. The
composer runs these passes in order:
1. opaque pass;
2. GTAO at half resolution;
3. copy-back;
4. transparent pass;
5. UnrealBloom;
6. tilt-shift;
7. output.

Water, clouds and particles are drawn after the AO pass, so they never take
false AO. `R.beforeRender` hooks run before each frame (the lake mirror uses
one).

## 2. Land

- **Heightfield** (`world.js` `heightAt(x, z)`). The single source of truth:
  terrain, trees, animals and weather all ask it.
  - Building blocks: `fbm2`, `ridged2` and peak cones; stepped strata (`terrace`); a waterfall slot carved along a parabola; rivers as Catmull-Rom lines with banks and beds; lake, pond and marsh bowls; a flattened yard; a cave mouth cut into a cliff.
  - `polyDist` keeps a bounding box per line, so a far point skips the line at once. A full 124 × 88 map at 0.2 resolution takes about 0.2 s.
  - Shifting a map: keep sampling the noise at the old coordinates (the `DZ` offset), so the old land stays the same land.
- **Terrain mesh and shader** (`terrain.js` `createTerrain`). A 0.2-unit grid plus the cut side walls. One ground shader blends:
  - grass, moss and dirt paths;
  - sand at the water's edge and a river bed;
  - rock from slope and height (`ROCK_GLSL`: dipping beds, joints, water stains, lichen, world-space normals);
  - snow, frost and wet patches read from the climate field;
  - natural gravel strata on the cut sides (`STRATA_GLSL`);
  - darkness inside the cave (`CAVE_GLSL`).

  `heightTexture()` packs the ground into a float texture for shaders that need it.
  - *Lesson:* derivative (`dFdx`) bumps on sharp features show 2×2 blocks. Compute rock normals in world space by finite differences (`wgRockNormal`).
- **Cave** (`cave.js` `createCave`). The heightfield cuts the mouth back into a cliff; the roof is a subdivided box whose underside is bent into an arch and whose top follows `heightUncut`. A black throat sits at the back, and `CAVE_GLSL` darkens the floor with depth.
- **Rocks** (vegetation.js, the boulders section). Three instanced shapes share one rock material (`wgRock`, moss on the tops, snow, wet):
  - rounded: a noise-pushed icosahedron;
  - blocks: an icosahedron cut by seven random planes, so it looks split along joints;
  - slabs: flattened rounded stones.

  Placement: river stones, scree under the cliffs, mossy boulders in the woods, erratics on the meadows, a rocky tor, slabs at the cave apron.

## 3. Water (`water.js` `createWater`)

One hand-written water shader covers every water body:
- Fresnel reflection of the sky;
- the bed seen through shallow water (from a baked depth texture);
- flowing streaks on rivers, white water at the banks and rapids;
- rain rings, ripples from splashes and fish;
- freezing into ice: Voronoi plates, cracks, black ice and drifts.

The pieces:
- **Lake mirror:** a planar reflection with an oblique near clip, rendered at half resolution in HalfFloat.
- **Rivers:** ribbons laid along the river lines. `aFade` fades a ribbon out where it opens into still water, so there is no seam.
- **Flat patches:** the lake, pond, plunge pool and marsh.
- **Waterfall:** one sheet on a projectile arc, with a glassy tongue, aerated white water and fraying strands. It freezes into fluted ice with growing 3D icicles.
- **Plunge foam ring and spray.**
- **Front cross-section:** where the island is cut open, the water shows as a section with light shafts and floating motes.

**Lessons**
- Rotate a ribbon's flow noise with −t, or the water runs uphill.
- Clamp `pow()` inputs: one NaN spreads through bloom and turns the frame black.

## 4. Plants (`vegetation.js` `createVegetation`)

All plants are instanced, sway with `WIND_GLSL` (travelling gusts, flutter, the local air from `air.js`, a shiver when shaken), take snow on their upper faces, and follow the season uniforms.

- **Grass:** tufts of nine tapered blades on a 0.2 grid, coloured by noise patches, dry and wet, flattened by snow.
- **Wildflowers:** six species, bloom and fade with `flowers`.
- **Conifers:** pines (round) and spruces (`slim < 1`: tall, narrow, droopy, blue-dark). Each has a trunk, tiers of drooping bough cards drawn with needles, and a dark tiered core lit as a cone.
- **Broadleaf crowns:** the `KIND` table sets leaf cards per tree, lobes, card size and limb form for oak, cherry, birch, maple, willow and shrub.
  - Limbs: a recursive tapered-tube tree (`branchGeometry`, four orders, bark shader with furrows, lichen and birch lenticels).
  - Crowns: leaf cards scattered through lobes (240 leaves drawn on each card), lit as a soft ball through `aCenter`.
  - The dark core inside each lobe is cut by the leaf texture, so it never reads as a ball.
  - Willows have no core: their cards hang in curtains (`hang`).
- **Autumn:** each broadleaf tree has its own colour in `aTree`, run through `AUTUMN_GLSL` (gold → orange → scarlet → crimson). `U.autumn` turns the woods leaf by leaf.
- **Dead snags.**
- **Weeds** (`createWeeds`):
  - ferns: canvas-drawn fronds, rust in autumn, gone in winter;
  - seed grasses (timothy);
  - thistles: purple, then seed;
  - toadstools in autumn: fly agarics with warts, and brown boletes;
  - heather that flowers in late summer.
- **Cattails and reeds:** in `life.js`, round every still water and along the slow river.

**Lessons**
- Small cards and a solid core read as faceted balloons. Fill the whole crown with cards, put many small leaves on each card, and cut the core with the leaf texture.
- Measure the frame rate after any change to card counts. About 500k cards across the island runs at about 55 fps.

## 5. Weather and sky

- **Volume clouds** (`cloudvol.js` `createCloudVolumes(U)`): one ray-marched volume per cloud.
  - The shape is puff spheres blended by smooth-min and eaten by tileable 64³ noise.
  - Light: Beer–Lambert marching toward the light, a two-lobe Henyey–Greenstein phase function, multiple-scattering octaves, and the powder effect.
  - The base is a rounded, lumpy bowl, not a flat cut.
- **Clouds** (`clouds.js`): grab, carry and fling them; they merge, rain or snow by the thermometer, build storm towers, and drift with the local air.
  - Holding a cloud spreads it out flat (`c.hold`), squeezes rain or snow out of it, charges it, crackles (`onCrackle`), and fires lightning after 3 seconds.
  - The cloud you hold always survives a merge.
- **Lightning** (`lightning.js` `createLightning(scene, shared, { heightAt, waterAt })`).
  - The strike: a stepped leader, 3–4 return strokes and a violet afterglow.
  - The channel is a ribbon turned toward the camera in the vertex shader and never thinner than a pixel.
  - Around it: glows at the cloud and at the ground, a point light, an orange scorch with embers that cool, sparks, and an orange ember light.
  - `fire(start, end, strength)` starts a strike; `update(dt, camera)` returns the flash.
- **Rain, snow and hail** (`precip.js`):
  - rain: motion-blurred streaks at least a pixel wide, falling sheets, crown and ring splashes;
  - snow: tumbling six-lobed flakes;
  - hail: stones that bounce;
  - rain or snow by the temperature, with a melting layer between.
- **Air** (`air.js`): a 2D semi-Lagrangian wind field (96 × 68) that wind strokes push only where they pass. White wisp trails show it, and the shake-burst particles (snow, petals, leaves, dust) ride it.
- **Climate** (`climate.js`): the season ring, the thermometer, and a field texture holding wet, snow and mist. Snow settles below 0 °C and melts as it warms. Water freezes, and `autumn` turns the leaves.
- **Sky** (`sky.js`): the sun and moon arc, a starfield (magnitudes, halos, diffraction spikes), aurora and rainbow; it drives the light uniforms.
- **Mist** (`fog.js`): ground-hugging billboards over the climate field's mist.

## 6. Life

- **Rigged animals** (`life.js` `createLife`): deer, bear and cub, wolf pack, goats, fox, hares, rabbits, frogs, ducks and owl (polyfork GLBs with Idle, Walk and Run clips).
  - Behaviour, from `SPEC` homes and ranges: wander, flee from taps and wolves, shelter in rain, bed down at night.
  - Bears: sleep and hibernate in the cave.
  - Ducks: fly south when the lake freezes.
  - Frogs: out only in spring and summer.
  - Goats: keep to the crags (`onCrag`).
  - A blocked animal stops and chooses a new goal; it never turns on the spot.
  - **`furnish(mesh, kind)`** (exported) turns any faceted vertex-coloured GLB into a smooth, furry one: averaged normals, colours half-blended across the seams, and a coat shader (hair streaks, sheen, darker legs and belly).
- **Fish:** trout with a body wave. They leap only where open water lies ahead, and a stranded fish returns to the lake.
- **Birds:** swallows with forked tails and swept wings that flap by span (`aWing` 0 at the root → 1 at the tip). They flock and perch on the fence.
- **Insects and reptiles:**

  | Creature | Where | When | Notes |
  | --- | --- | --- | --- |
  | Butterflies | `life.js` | spring | patterned wings |
  | Fireflies | `life.js` | summer nights | |
  | Bumblebees | `critters.js` `createCritters` | spring–summer | |
  | Dragonflies | `critters.js` | late summer–autumn | hover and dart over water |
  | Snakes | `critters.js` | spring–summer | the body wave is pinned to the ground, so it runs back down the body as fast as the snake moves, as a real snake's does |
  | Lizards | `critters.js` | spring–summer | diagonal-pair gait, bask on warm rock |

## 7. The cabin and props (`cabin.js` `createCabin`)

- **Log cabin:** logs on every course with ringed, split ends; chinking; cedar shakes that take snow; plank door and green shutters with worn paint; lit windows with curtains; firewood stack; fence.
  - The wood is shaded from each part's own UV (`aUv`), so the grain follows every log.
  - Lamp and hearth lights come on at dusk and in storms.
- **Jetty and rowboat:** the boat floats with 20 cm of freeboard and floorboards, bobs, swings on its rope, and is held fast in ice.
- **Chimney smoke** (`smoke.js` `createSmoke(scene, shared, origin)`, standalone).
  - Each puff is simulated: it rises, cools, swells and thins, takes up the wind more as it ages and climbs, and is stirred by turbulence.
  - Puffs are drawn as noise-eroded soft spheres, lit by the sun or moon and the sky, glowing through toward the sun, and warmed from below by the fire. They are sorted far to near.
  - `update(dt, camera, { f, amount, rain, fireGlow, airAt })`.
  - The cabin lights its stove for warmth (heavy smoke in winter) and only at mealtimes when it is warm.

## 8. Camera and UI

- `camera.js` `createCameraRig(camera)`: fits a box into the part of the window the panels leave free (it measures the DOM panels), named views, a hold-to-move pad, and keys.
- `ui.js`: the tool bar, the clock arc, the season ring and thermometer, the hint stepper, and the camera pad.

## 10. Ready-made assets: GLB files and code assets

Every object exists in two forms. Use whichever fits.

**GLB files: drop into any engine or tool.** There are 45 of them in
`public/assets/nature/`, served at `/assets/nature/<id>.glb`.
`public/assets/nature/catalog.json` lists each one with its kind, size in
metres, triangle count, bytes, clips and credit.
- **Form:** metres, y up, standing on y = 0; the boat and jetty origin is at the waterline.
- **Loading:** stock `GLTFLoader`, `MeshStandardMaterial`; no custom shaders, so no extra rendering step is needed.

| Group | Assets |
| --- | --- |
| Trees | `tree-pine`, `tree-spruce`, `tree-snag`; `tree-oak-`, `tree-maple-` and `tree-birch-` each in `summer` and `autumn`; `tree-willow`; `tree-cherry-blossom`, `tree-cherry-summer`; `shrub` |
| Rocks | `rock-boulder-a`, `rock-boulder-b`, `rock-block`, `rock-slab` |
| Buildings and props | `cabin`, `jetty`, `rowboat` |
| Animals (rigged, all clips: Idle, Walk, Run) | `animal-deer`, `-bear`, `-wolf`, `-goat`, `-fox`, `-hare`, `-rabbit`, `-frog`, `-duck`, `-owl` |
| Small creatures | `trout`, `swallow`, `butterfly`, `dragonfly`, `bumblebee`, `snake`, `lizard` |
| Undergrowth | `fern`, `thistle`, `seed-grass`, `grass-tuft`, `heather`, `toadstool-fly-agaric`, `toadstool-bolete`, `cattails` |

**What a GLB keeps and loses**
- Kept: the shape, and the surface baked from the in-game shader into an albedo texture (bark, rock, wood grain, log ends, shakes, paint, scales, wing patterns), plus baked ambient occlusion.
- Kept on leaf and needle cards: the season colour and the game's soft crown lighting, in vertex colours and normals, over the shared leaf texture (alpha-tested).
- Kept on animals: the smoothed coat with sheen.
- Lost: wind sway, season change, snow, and the procedural bump detail.

**Lighting:** they look right under ordinary lighting (a sun plus an
environment such as `RoomEnvironment` or an HDRI). Check them in
`/tools/nature-export/view.html?ids=a,b,c`.

**Code assets: full live quality.** Use `src/shared/nature/index.js`:
- `createNatureShared({ season })` makes the shared uniforms, with `setSeason`, `setSun`, `setWind`, `setSnow` and `tick(dt)`;
- `createTree(kind, { size, seed, shared })` makes pine, spruce, oak, maple, birch, willow, cherry, shrub or snag;
- `createRock(shape, { size, seed, shared })` makes round, block or slab;
- `createCabinAsset({ shared, dock })` makes the cabin, its lights and smoke, and an optional jetty with the rowboat; call `update(dt, camera, { time, dusk, temp })`;
- `createAnimal(kind)` loads an animal, smoothed and furred, with `play('walk')` and `update(dt)`;
- it also re-exports `createSmoke`, `createLightning`, `createCloudVolumes`, `furnish`, `paintSeason` and every GLSL chunk.

These keep wind, seasons, autumn turning, snow and the fur shader. They need
nothing from the island: each object stands at the origin on y = 0.

**Regenerating the GLBs** after changing a builder:
1. Start the dev server.
2. Run `npm run nature:export`, or `npm run nature:export -- tree-oak-summer cabin` for single assets.

The tool is `tools/nature-export/export.js`. Lessons from building it:
- Give each baked material its own `customProgramCacheKey`. three.js keys programs partly by `onBeforeCompile`'s source text, so otherwise bakes silently reuse another material's shader.
- Only alpha-test materials that really cut holes; blend materials that are see-through, such as insect wings.
- Repair NaN normals before baking: they bake black.

## 9. Checking your work

Use Playwright headless with `--use-angle=metal`:
- set the camera through `window.weatherglass.orbit` / `applyCamera()`;
- screenshot after a few hundred milliseconds;
- probe state with `window.weatherglass.*`.

The scratch tools used while building this were `look`, `bolt`, `hold`, `fish` and `behave`. Write similar ones for a new game.
