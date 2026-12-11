# Toon sea — a study of Robin Payot's Three.js ocean, and our reimplementation

Source studied: [Robpayot/zelda-project-public](https://github.com/Robpayot/zelda-project-public)
(MIT; also its TSL port [tslda](https://github.com/Robpayot/tslda)). Code techniques only: its
`src/public/**` assets (textures, models, sounds, fonts — many ripped from a commercial game) were
never opened, copied or converted, and no motif of that franchise is used. Everything below was
rewritten in our own code in `src/shared/toonsea/` and proven in Lantern Tide (`/lantern-tide.html`).
How to use the kit: `.claude/skills/toon-sea/SKILL.md`.

Each section: **what it does** · **how the original did it** · **how ours does it** · **what to tune**.

## 1. GPU heightmap swell + CPU twin

- **Does:** one wave field drives the sea mesh, things that float and markers that ride the waves.
- **Original:** `glsl/ocean/heightmap.vert/.frag`, `components/Ocean/OceanHeightMap.js` — an ortho
  camera renders a 200×200 plane whose vertex shader sums six sines per axis (`calculateSurface`,
  x and z separately), writing height into a half-float target; the sea (`ocean/main.vert`), wave
  sprites (`ocean/waves.vert`), light rings (`partials/basicHeightmap.vert`) and the boat
  (`partials/toonHeightmap.vert`) sample it, averaging five taps to stop flicker. The world scrolls
  under a boat that stays at the origin (`GridManager.offsetUV`).
- **Ours:** `math.js` `buildWaves` / `waveSample` — six *directional* waves fanned round the wind,
  deep-water dispersion (ω = √(g k)), a crest-sharpening power (mean removed so the sea sits at 0)
  and an exact analytic gradient. `ocean.js` renders it (height, dh/dx, dh/dz) into a
  (segments + 1)² half-float target whose texel centres land on the sea vertices; the sea follows the
  camera snapped to its cell. The same function runs on the CPU (`heightAt`, `normalAt`, edge fade
  included), so the boat in world space rides exactly what is drawn. `OCEAN_HEIGHT_GLSL` lets other
  shaders sample it (the light ring rides vertex by vertex).
- **Tune:** `amplitude`, `WAVE_SET` (lengths, shares, sharpness), wind strength (amplitude
  0.45–1.25×, choppiness), `seaSegments` / `seaSize`.

## 2. The cel-banded sea, foam web and fog

- **Original:** `glsl/ocean/main.frag` — a painted tile texture sampled twice (a bright web and a
  darker offset copy) with sine-sum UV warps, faded to a flat colour with distance, a disc mask,
  exp² fog, a planar custom shadow map.
- **Ours:** `SEA_FRAG` in `ocean.js` — three bands (deep / mid / lit) from height plus the slope's
  facing to the sun, `aaStep` (fwidth) edges; the web is procedural: sine-warped Voronoi borders
  (two scales on high) broken by value noise, darker patchwork cells, crest foam on the highest
  crests; far water settles to one tone that the horizon ring shares; exp² fog to the palette's fog
  colour; sparse twinkling sun/moon glints in the reflection path.
- **Tune:** `uWebScale`, the thickness/gating lines in the web block, band thresholds (−0.32, 0.5),
  `uDetailFar`, `fogDensity`, glint threshold.

## 3. Extended horizon

- **Original:** `glsl/ocean/extend.*` — a 3.5× plane with a hole where the animated disc is.
- **Ours:** the same shader compiled with `SEA_FLAT` on a 24 km plane: discard inside the sea radius,
  flat far tone, shore tint and light pools still on, 3 cm lower so the overlap can't fight. The sky
  dome below the horizon is the fog colour, so the seam disappears.

## 4. Wake

- **Original:** a scrolling trail texture in the sea shader, rotated with the boat, widened with
  distance, faded on jumps (`trailProgress`, `trailTurn`, `trailJump*` uniforms).
- **Ours:** a ping-pong pair of render targets centred on the boat: each frame scroll by the boat's
  motion, blur a little (so the trail spreads into a V), fade (τ 6.5 s) and stamp capsules along each
  emitter's path (`emitWake`) or rings (`splash` — landings, lightning, lighthouses). The sea draws a
  lighter churned band, edge lines and broken fresh foam from it. Spread is scaled per texel size.
- **Tune:** decay τ, `uSpread`, emitter strength/radius in `boat.js`.

## 5. Shore foam

- **Original:** not a distance field; islands sat in the sea with sprites.
- **Ours:** `bakeShoreTexture` bakes the island distance function (the same heightfield the islands
  are meshed from) into an R8 texture; the sea tints shallow water, draws a wobbling contact line and
  foam lines running in to the beach.

## 6. Toon materials and shadows

- **Original:** `partials/toon.frag` (smoothstep N·L × coefShadow + ambient), `toonWorld.vert` /
  `toonScaleY.vert` (skinned toon with a fixed sun), `shadows/receiveShadow.*` (own depth map, 50 %
  darkening), sRGB conversion of the shading term.
- **Ours:** `toon.js` `toonMaterial` on MeshToonMaterial (keeps three's shadows, skinning,
  instancing): a banded gradient map, the dark side = colour × palette shadow tint × ambient (shared
  uniforms), a stepped rim. `toonifyModel` converts loaded models, chaining polyfork's night patch.
  The sea receives three's shadow map through `getShadowMask()` into the same tint.

## 7. Islands and rock (ours, with Pocket Weather)

- **Original:** model islands with baked textures (not studied: assets).
- **Ours:** `islandShape.js` — a chalk-cliff heightfield (lobed waterline, shingle beach arcs,
  steep face with a slumped bench, gullies, domed turf crown), meshed on a polar grid dense across
  the cliff (`island.js`). `chalkMaterial` imports Pocket Weather's `NOISE_GLSL`, `ROCK_GLSL`
  (dipping beds, joints, relief, `wgRockNormal`), `VORONOI_GLSL`/`STRATA_GLSL` (`wgPebbles` for
  shingle and flint nodules) and `BUMP_GLSL`, recoloured to chalk and passed through toon bands.
  `toonRocks` takes Pocket Weather's `rockKit` shapes for scree.

## 8. Sky, clouds, stars, rain

- **Original:** `clouds/long*.frag`, `clouds/small.frag` (painted cloud textures, a sideways UV sway,
  a blur pass), `horizon/main.frag`, `stars/*` (points with sin twinkle), `sky/main.frag`.
- **Ours:** `sky.js` — a dome with a stepped gradient, sun halo rings, a crescent moon, procedural
  stars; long banks on a horizon ring and world-space puffs, all *painted at start-up* on canvases
  (three flat tones in red, shape in alpha) and coloured by the palette; a squall deck; rain lines.

## 9. Lightning

- **Original:** `ocean/lightnings.*`, `Entitites/Lightnings.js` — a flash shape whose alpha animates.
- **Ours:** `lightning.js` — jagged bolt paths with branches as camera-facing ribbons (`ribbon.js`),
  a 70 ms leader reveal, three return strokes, flash level for sky/sea, a foam ring where it hits.

## 10. Wind streaks

- **Original:** `Entitites/Winds.js`, `wind/*` — ribbons from a sine spiral (and one loop model) with
  a travelling alpha window, re-spawned around the boat.
- **Ours:** `wind.js` — loop-de-loop paths, camera-facing ribbons, travelling window, faded near
  the lens, spawned upwind and to the sides of the boat, count by wind strength.

## 11. The boat

- **Original:** `boat/sail.vert` (periodic-noise wind push on a morph-targeted sail), `boat/rope.frag`
  (striped rope), `particlesFront/Side/Jump` (bow, side and jump spray points), `Boat/Seabox.js` (a
  box drawn so the sea never shows inside the hull), pitch/roll from the heightmap.
- **Ours:** `boat.js` — a gaff catboat rig (mast stepped through a partner to the keel, boom, gaff,
  forestay, sagging sheet and halyards, rudder and tiller) on any hull (Lantern Tide: polyfork's
  Painted Rowing Boat, recoloured) or our lofted hull; a canvas-painted sail (panels, lantern
  emblem) with a vertex-shader belly that follows the wind side, flutter when luffing and analytic
  normals; float from four hull points through damped springs, heel from sail pressure and turns;
  one CPU spray pool (bow, sides, slams); `hullMask` — a depth-only solid measured from the hull's
  own vertices, drawn between the boat and the sea.

## 12. Light column and ring

- **Original:** `game/lightColumn.frag`, `game/lightRing.frag`, `Entitites/LightRing.js` — open
  additive cylinders with animated alpha, riding the heightmap.
- **Ours:** `pickups.js` — a column with rising bands and rim glow; a ring that rides each wave
  vertex by vertex, a light running round it, `burst()` and `contains()`.

## 13. Cameras and compass

- **Original:** `cameras/MainCamera.js`, `OrbitCamera.js`, `CinematicManager.js`, a DOM compass.
- **Ours:** Lantern Tide's chase / high / orbit (left-drag) / end-shot cameras that keep out of the
  cliffs; `compass.js` — an SVG card that turns with the heading, the wind arrow and its no-go wedge,
  a target diamond.

## 14. Skipped, and why

- The franchise boat, character, rupees, barrels, walls and the original's screen effects: motifs we
  may not use, and assets we may not touch.
- The heightmap's five-tap averaging: our texels sit on the vertices, so there is nothing to smooth.
- Its custom planar shadow map: three's shadow map does the same job inside toon materials.
- The gsap-driven timelines: a small per-frame state is enough here.
