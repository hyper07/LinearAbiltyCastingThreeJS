---
name: toon-sea
description: Use when building a stylised / cel-shaded / toon ocean or anything sailing on it in this repo — a cartoon sea with banded colour, a drifting foam web, crest and shore foam, a boat wake, waves that boats and buoys ride (GPU heightmap + matching CPU heightAt/normalAt), a horizon that melts into the sky; toon materials for props and polyfork models (banded light, coloured shadow side, rim, toon shadow receive); chalk-cliff islands as heightfields with crevices and strata; painted skies with long and puff clouds, stars, rain and a squall; lightning over the sea; wind streaks; a sailboat (catboat rig on any hull, billowing sail shader, sagging ropes, rudder, bow/side/landing spray, float on the waves, a sea mask so water never shows inside the hull); light columns and rings for pickups and goals; a sailing compass HUD with the no-go wedge; dawn/day/sunset/night palettes; sailing physics (polar, no-go zone, trim); and low-GPU quality tiers. Draws on src/shared/toonsea/ and knowledge/toonsea-study.md (techniques after Robin Payot's MIT Three.js ocean, reimplemented). Proof game: /lantern-tide.html.
---

# Toon sea kit

Everything lives in `src/shared/toonsea/` (plain ES modules on `three`, WebGL2 + GLSL).
`import { … } from '../shared/toonsea/index.js'`. The proof is **Lantern Tide**
(`/lantern-tide.html`, `src/shared/lanterntide/`): read its `game.js` for a full composition.

The study of the original (what each technique does, where it was, how ours differs) is
`knowledge/toonsea-study.md`. Records: `npm run kb -- toonsea`.

## 1. Pieces and their options

| Need | Call | Notes |
| --- | --- | --- |
| The sea | `createToonOcean({ renderer, scene, quality, palette, amplitude = 0.55, wind: { windFrom, strength }, shore: { distance(x,z), bounds:[x0,z0,x1,z1], resolution }, fogDensity })` | returns `{ mesh, horizon, group, update(dt, camera, focus), heightAt, normalAt, sample, setWind(from, strength), setPalette, setFlash, setFog, setLightPools([{x,z,angle,range}], colour), emitWake(id, x, z, strength, radius), splash(x, z, r, strength, ring), heightUniforms, materials }` |
| Ride the waves in a shader | `OCEAN_HEIGHT_GLSL` + `ocean.heightUniforms` | `oceanHeight(xz)`, `oceanSample(xz)` = (h, dh/dx, dh/dz) |
| Toon props | `toonMaterial({ color, bands: 2-4, shadowColor, rim, receiveShadows, vertexColors, map, emissive, side })`, `toonify(root)` | dark side = colour × palette shadow tint (shared uniforms) |
| Toon a loaded model | `toonifyModel(root, { bands, rim })`; `remapVertexColors(root, [[from, to]…])` | call polyfork `applyNight` **first**: its night patch is chained after ours |
| One palette everywhere | `setToonPalette(pal)`, `toonLightIntensity(pal)` | |
| Islands | `makeIslandShape({ x, z, r, h, seed, beach, beachAt })`, `islandHeight(shape, x, z)`, `islandDistance`, `createIslandGeometry(shape, { segments, cliffSteps })`, `chalkMaterial({ mode: 'island'|'rock', wet, turfAbove })`, `toonRocks({ wet })` | heightfield = one truth for mesh, shore foam, placement; shading reuses Pocket Weather's `ROCK_GLSL`/`STRATA_GLSL`/`VORONOI_GLSL`/`BUMP_GLSL` (imported, not forked) and its `rockKit` shapes |
| Sky | `createToonSky({ palette, quality, seed, radius })` → `{ group, update(dt, camera), setPalette, setStorm(0..1), setFlash, setWind(x, z) }`; `createRain({ count })`; `paintCloud(kind, seed)` | clouds painted on canvases at start-up, coloured by palette |
| Lightning | `createLightning({ core, glow, ocean })` → `{ group, strike(x, z, { top, spread, onHit }), update(dt) → flash }` | feed `flash` to `ocean.setFlash`, `sky.setFlash` |
| Wind | `createWindStreaks({ count, color, length, width, life })` → `update(dt, centre, windFrom, strength)` | |
| Boat | `createSailboat({ quality, colors, hull })` → `{ object, group, body, rig, sail, spray, update(dt, { ocean, speed, twa, side, trim, steer, sail, strength }), float(ocean, dt), jumpSplash, setLamp, takeSplash }` | `hull` = `{ object, gunwale, keel, beam, length }` (bow −Z); without it the lofted hull. Place `group` (x, z, `rotation.y = -heading`) each frame |
| Keep water out of a hull | `hullMask(hullObject, parent)` (done for you by `createSailboat({ hull })`) | depth-only solid, renderOrder 1; the ocean is renderOrder 2 |
| Goals, pickups | `createLightColumn({ color, height, radius })`, `createLightRing({ color, radius, height, ocean })` → `update(dt)`, `burst()`, `contains(x, z)` | |
| HUD | `createCompass(parent, { size, colors })` → `update({ heading, windFrom, target, noGoDeg })` | |
| Sailing | `stepBoat(b, { steer, trim, sail, boost }, { from, strength }, dt)`, `polarSpeed(deg)`, `trueWindAngle`, `windSide`, `boomAngle`, `NO_GO_DEG` | pure, node-tested |
| Palettes | `PALETTES.{dawn, day, sunset, night, storm}`, `paletteAt(0..3)`, `mixPalette(a, b, t)`, `lightDirection(pal)` | |
| Quality | `resolveQuality('auto'|'high'|'low', detectGpu(renderer))` → `QUALITY.high / .low` | |

Compass convention everywhere: heading 0 = north = −Z, π/2 = east = +X; `headingVector`, `vectorHeading`.

## 2. Compose a scene (the order matters)

```js
const Q = resolveQuality(choice, detectGpu(renderer));
renderer.toneMapping = THREE.NoToneMapping;           // toon colours stay exact
const ocean = createToonOcean({ renderer, scene, quality: Q, palette, shore: { distance, bounds } });
const sky = createToonSky({ palette, quality: Q }); scene.add(sky.group);
const boat = createSailboat({ quality: Q, hull }); scene.add(boat.object);
// each frame
const pal = paletteAt(phase);                          // or mixPalette(pal, PALETTES.storm, k)
ocean.setPalette(pal); sky.setPalette(pal); setToonPalette(pal);
sun.color.set(pal.light); sun.intensity = toonLightIntensity(pal);
boat.update(dt, { ocean, speed, twa, side, trim, steer });
ocean.update(dt, camera, boat.group.position);        // after the camera moved; wake follows the focus
sky.update(dt, camera);
```

The sun is one `DirectionalLight`; no ambient or hemisphere light (the toon materials make their own
dark side). Bloom (high only): threshold 1.0, and give glowing things HDR colours (×1.2–2.5).

## 3. Quality tiers

`high`: 240² sea grid (heightmap 241²), 256² wake buffer, 2048 shadow map, bloom, two foam layers,
700 particles. `low`: 150² grid, 128² wake, no shadow map, no bloom, one foam layer, 220 particles,
pixel ratio 1. Lantern Tide on low also halves islands' segments, scree and palms (≈200k triangles,
80 draw calls vs ≈540k / 145 on high).

## 4. Pitfalls we hit

- `pow(0, k)` is undefined in GLSL: keep wave bases `max(s, 1e-4)`; bloom turns one NaN pixel into a black box.
- Snap the sea mesh to its cell size when it follows the camera, or vertices swim.
- The heightmap is (segments + 1)² texels over (size × (seg + 1) / seg) so texel centres sit exactly
  on vertices: the CPU `heightAt` then matches the drawn surface (edge fade included).
- Wave direction changes race far waves: `setWind` eases the direction at 0.06 rad/s.
- Wake blur is per texel: scale it by texel size or low quality grows a fat wake.
- Glints at a low sun cover the whole sea: tight reflection threshold, sparse dot cells.
- The sea's lit band reads as sand if it's large; keep it to the steepest sun-facing faces.
- `Material.clone()` drops `onBeforeCompile`: patch after cloning, chain patches (see `toonifyModel`).
- polyfork clones share geometry: clone geometry before `remapVertexColors` or every copy changes.
- Character bones that the Idle clip doesn't drive keep hand-posed rotations: reset them each frame
  before posing (Lantern Tide's `sailor.js`).
- An open boat shows the sea through its floor in waves: the hull mask (depth-only, drawn between the
  boat and the ocean) fixes it; never give the ocean renderOrder ≤ 1.
- Rock bump from derivatives aliases into pixel stairs on cliffs: use `wgRockNormal` (its step widens
  with distance) for the chalk faces, `wgBump` only for small pebbles and turf.

## 5. Check frames

Headless Chromium (`--use-angle=metal`), 1280×720, look at every frame: sea at day, sunset with
spray and wake, the squall mid-flash, night with beams, a low close-up of the hull in rough water and
a top-down one (no water inside), island and lighthouse close-ups. Lantern Tide exposes
`window.lanternTide` (`setFrac`, `light([...])`, `strike(x, z)`, `teleport`, `forcePhase`,
`forceStorm`, `hold`, `view.mode = 'free'` with `view.free = { pos, look }`, `census()`, `info()`).
Uncapped fps: `--disable-gpu-vsync --disable-frame-rate-limit`.
