# Gothic kit — Pendulum Lab taken apart for reuse

Pendulum Lab (`/pendulum-lab.html`, `src/shared/pendulum/`) is a near-verbatim
port of mrdoob's codevember-2026/18 "Pendulum" (MIT, `src/shared/pendulum/LICENSE`):
two Foucault pendulums in a procedural Notre-Dame d'Amiens on three r185
`WebGPURenderer` + TSL. This guide catalogues every component, says which are
standalone and which are bound to the lab, records the tuned numbers, and
points to the three reusable forms:

| form | where | renderer | use it for |
|---|---|---|---|
| **portable API** | `src/shared/gothic/index.js` | WebGL2 (or WebGPU with plain materials) | building a church/chapel/cathedral in any game page of this repo |
| **lab look API** | `src/shared/gothic/tsl.js` | WebGPU only | the lab's own light: radiosity bake, tinted sun, probe, mirror, GTAO, filmic grade |
| **ready assets** | `public/assets/gothic/*.glb` + `catalog.json`, `textures/` | anything with a stock GLTFLoader | drop-in buildings, modules, fittings, a swinging pendulum, glass PNGs |

Search first: `npm run kb -- gothic` (records `own.gothic.*`).
Proof pages (dev only, not in the build):
- `tools/gothic-export/demo.html`, WebGL2: a chapel from `index.js` alone.
- `tools/gothic-export/demo-webgpu.html`, WebGPU: the same chapel in the lab's light from `tsl.js`.
- `tools/gothic-export/view.html`: the GLBs in a stock viewer.

---

## 1. How to take a piece

- **Pure maths** (no three.js at all, node-safe):
  - `gothic/physics.js` — the pendulum, verbatim from `pendulum.js`, which now imports it back;
  - `gothic/settings.js` — the tuned numbers as data.
- **Three-core only** (node-safe):
  - `gothic/daylight.js` — sun, sky and black-body maths. `sky.js` and `furnishings.js` import it back.
  - `pendulum/arch.js`.
  - `pendulum/geometry.js` (MeshBuilder).
  - `pendulum/cathedral.js` (every builder now exported).
  - `pendulum/furnishings.js` (every builder exported).
  - `gothic/kit.js`, `gothic/glass.js`, `gothic/bake.js`.

  `geometry.js` and `cathedral.js` import their classes from `three/webgpu`.
  These are the same `three.core.js` classes as `three`'s, so the geometry is
  usable in a WebGL scene.
- **Standalone runtime pieces** (plain three objects):
  - `createFoucaultPendulum`;
  - `createLightShafts`;
  - `applyCathedralLook` (portable);
  - `createMirrorFloor` (WebGL `Reflector`);
  - `createCameraTour` / `createWalkViewer`;
  - `createOrganSoundscape` (Web Audio).
- **WebGPU/TSL-bound** (`tsl.js` re-exports them):
  - `materials.js` (procedural node materials, which read the baked noise volume);
  - `noise-volume.js` (a compute pass);
  - `vertexbake.js` + `addons/RayTracedRadiosity.js` / `LightMapper.js` (compute + three-mesh-bvh/webgpu);
  - `sky.js` (SkyMesh, compute measurement, glass atlas);
  - `post-processing.js` (RenderPipeline, GTAO, DenoiseNode, BloomNode);
  - `display-*.js` (HDR canvas).
- **Bound to the lab** (kept there, with the reasons):
  - `main.js` — orchestration with Amiens constants: the probe box, `BOUNDS`, two pendulum anchors, the bake staging. `tsl.js applyCathedralLook` is its generalisation.
  - `settings.js` — the lil-gui panel with the lab's actions.
  - `viewer.js`'s `TOUR` — Amiens stops. The machinery is now `createTourPath`.
  - `scripts/capture-sequence.js` — video cuts of the Amiens tour.
  - `style.css`.

---

## 2. The procedural cathedral (`pendulum/cathedral.js`)

The building is **Notre-Dame d'Amiens** (1220–1288) in metres. The nave runs
along +z from west (z = −51.1) to the crossing (z 0–14.6), with the floor at
y = 0. Everything is laid out on the **module M = 7.3 m**, the distance
between pier axes along the building:
- an aisle bay is one module square;
- a main vessel is two modules wide (14.6 m between pier axes).

`NAVE` holds the elevation numbers; `derived` the positions computed from them.

| part | numbers |
|---|---|
| plan (`cell(i, j)`: H vessel, L aisle, `.` outside) | nave 7 bays with single aisles · crossing 2 × 2 M under a star vault · transepts 3 bays with aisles both sides (29.2 m wide, ~62 m end to end), a rose in each end wall · choir 4 bays, double aisles · apse 7 sides on a 1 M half circle round (0, 6 M), single ambulatory, 7 radiating chapels (the axial one 6.5 m deeper) |
| heights | arcade springs 14 (rise 5.4) · foliage frieze 21 · triforium sill 21.2, springing 23.6 (rise 1.8) · clerestory sill 26, springing 34 (rise 5.6) · high vault springs 30, rise 12.3 → **crown 42.3** · aisles spring 14, rise 5.7 → 19.7 · chapels 12.5 + 5.5 |
| walls | arcade wall 1.3 thick · outer walls 1.5 |
| piers | pilier cantonné: drum r 0.69 (1.38 across), four colonnettes r 0.235. The one towards the vessel rises to the vault; a shaft each side for the diagonal ribs. Attic base 32 cm (`ATTIC`), crocket capital 0.55 m (paint 3) on an octagonal plinth 0.45–0.6 m. Crossing pier: 8 shafts round a 1 m drum. Respond: a half drum and three shafts on a wall face |
| elevation (`elevation`) | arcade (roll + hood mouldings both faces), frieze (paint 3) and string course. Triforium: two units of three trefoiled arches per bay, blind in the nave, glazed in the choir and transepts. Clerestory: four lancets in two pairs under oculi, a big oculus. Narrow apse bays: one unit and a two-light window |
| outer walls (`outerWall`) | window over a string course. Aisles: the blind trefoiled dado arcade and a stone bench. Aisle windows: half 2.1, sill 6.8, spring 13.6, rise 3.6, two lights |
| end walls (`facade`) | rose (west r 5.4 at 31.5, transepts r 5.7 at 31) over five lancets. Portal (`PORTAL`): half 2.6, springing 6.5, rise 3.6, lintel 5.6. Trumeau, ultramarine tympanum with gilt stars and mandorla. The inner face is gridded 2 m (`gridPolygon`) so the bake does not streak |
| vaults (`vault`) | any convex polygon fanned to a boss. Webs follow their boundary arch scaled to meet the ribs; a gentle ridge. Rib profile: pear 0.34 × 0.42 with fillets (no fillets past ~25 m). The crossing adds tiercerons and liernes on the web surfaces (`surfaceRib`) with small gilt bosses |
| floor | flat polygons per region (one-sided, normal up); uv = world (x, z) |
| glass | per window a polygon tagged with its shape `[half, spring, rise, sill]` (a rose: `[r, centre, 0, −1]`). uv = local metres; a `window` index per vertex; `userData.windows` (origin, u, w, tag) for the sun tint |
| stalls (`stalls`) | two oak tiers each side of the choir, z 15.8–42.3 |
| outputs | `buildCathedral()` → stone in 45 chunks (a module of z × thirds of x, for culling), floor, glass, planks, panels, `piers` (collision circles), `walkable` (rects/circles/ring) |

**Level of detail** (`detail.js`): a curve is cut into chords sagging under
1 mrad × the distance from eye height (1.7 m). `?lod=<mrad>` overrides it. It
saves little: about 847k stone triangles at 1 mrad, 594k at 5, 546k at 8,
because the builders keep minimum segment counts.

### Kit plans (`gothic/kit.js`)

- **`buildPlan({ plan })`** builds the whole thing. Each plan reuses the lab's builders:
  - `'amiens'` — exactly `buildCathedral()`;
  - `'basilica'` — N bays of the Amiens elevation with aisles (or not), a rose front, a five-sided apse or a flat east wall;
  - `'chapel'` — one vessel, tall windows between responds, a rose front with oak doors, an apse. It follows Sainte-Chapelle's scheme: `CHAPEL` springing 12, rise 7.3 → crown 19.3, windows from 3.8 to 16.8 m.
- **`height` and `width`** scale the native building: the plan by `width / 14.6` and the heights by `height / crown`. Keep them within about ±30 % of the native ratio or the mouldings stretch visibly.
- **Pieces**:
  - `createArch` (archway / moulding / rib);
  - `createVault` (quadripartite / star, any width × length);
  - `createPier` (cantonne / aisle / crossing / respond / colonnette);
  - `createTracery` (two-light / four-light / lancet / rose, each with its glass);
  - `createElevation`, `createWindowWall`, `createRoseFront`;
  - `createNaveBay` — repeat it every 7.3 m along z, and close the row with `createPier`.
- **Vault webs are one-sided**: they face down into the room. From above you see only the ribs, so you cannot look at the vaults from outside.

---

## 3. Furnishings (`pendulum/furnishings.js`)

Every builder is now exported. A builder takes `b`, a map of `MeshBuilder`s, one per material key:
- `gilt` is the stone material: paint 1 gilt, 4 carved stone;
- `oak`, `oakPanels`;
- `metal` (brass), `iron`, `rush`, `wax`, `flame`, `tin`, `crystal`, `cord`.

The fittings:
- `chair(b, x, z)`: a rush chair; `chairs()` lays the rows;
- `choirBenches(b)`;
- `pulpit(b, at)`: the Baroque pulpit facing −x;
- `pierAltar(b, side, candles)`;
- `choirGate(b)`;
- `sanctuary(b, candles)`: the high altar and the Gloire;
- `organ(b)`: the gallery at 11.2 m and the Flamboyant case;
- `chandelier(b, x, y, z)`: its cord runs to the vault;
- `candlestick(b, x, y, z, h, candles)` + `candle(b, …)`;
- `portalDoors(b)`, `portalSculpture(b)`: all three portals;
- `carvedFigure`, `statue`, `figure`, `blob`, `lump`: the sculpture primitives.

Other details:
- The candles are collected and built last: `for (const c of candles) candle(b, ...c)`.
- The flames are `MeshBasicNodeMaterial` at 1900 K (`kelvinToLinear`), 3000 cd/m², so they bloom.
- Cords use `thinLine`.
- `createFurnishings()` returns `{ group, meshes, baked: [gilt, oak, oakPanels], solid }`.

---

## 4. Geometry helpers (`pendulum/geometry.js`, `arch.js`, `detail.js`)

- **`MeshBuilder`** collects triangles with explicit normals. Faces are wound
  to agree with their normals, so you never track winding. Methods:
  - `vertex`, `face`, `quad`, `stitch`;
  - `surface(fn, nu, nv, towards)`: a parametric patch with central-difference normals;
  - `sweep(path, profile)`;
  - `lathe(points, cx, cz, segments, a0, a1)`;
  - `polygon(outer, holes, O, U, V, W)`;
  - `gridPolygon`: rows and columns instead of ear-clipped slivers;
  - `slab(outer, holes, O, U, V, W, thickness, exterior, { grid })`: both faces and every reveal;
  - `reveal`, `box`, `prism`.

  It also carries:
  - `painted(paint, fn)` and `tag`;
  - `outside(fn)`, which marks faces the bake skips (`userData.exterior`).
- **`profile(points)`** turns a 2-D polyline into vertices with normals and splits corners sharper than 32°.
- **Paths**: `archPath`, `linePath`, `circlePath` give frames `{ p, N, B }` for sweeps.
- **`arch(a, h)`** is a two-centred pointed arch of half-span a and rise h: radius ρ = (a² + h²)/2a, centres at ±(a − ρ). It returns:
  - `.y(x)`;
  - `.offset(o)` (concentric mouldings share the centres);
  - `.points(n)` with inward normals.

  `lancet()` and `circle()` give 2-D outlines.
- **`detail.js`**: `arcSegments(radius, angle, y, max, min)` and `tolerance(y)`.

---

## 5. Materials

**Lab (TSL, `pendulum/materials.js`, via `tsl.js createLabMaterials`).**
All of them are procedural in world space and read a baked tileable 128³ noise
volume (`noise-volume.js`). Its four channels:
- r: fBm, 6 octaves from 4;
- g: fBm, 4 octaves from 16;
- b: Worley, 12 cells;
- a: ridged, 5 octaves from 6.

The materials:
- **`createStone()` — the limestone of Amiens.**
  - 42 cm ashlar courses (running bond, blocks 0.6–1.2 m); drums with no upright joints where the curvature says "pier".
  - Recessed lime mortar; arrises softened and here and there broken back.
  - Fossil pits, cloudy stains, patina low down, rain streaks, candle soot rising into the vaults, dust on ledges, damp at the foot, hand polish at 0.55–2 m.
  - Paint 1: gold leaf in 8 cm squares, rubbed to red bole. Paint 2: ultramarine with gilt eight-pointed stars. Paint 3: carved foliage.
  - `weathering` 0…1 (albedo .72/.69/.63 → .44/.42/.39), roughness .85.
  - Its normal is a screen-space bump from a height field, plus exact arris tilts.
- **`createFloor(centre, reflection)` — diagonal 72 cm Carrara/Nero marble.**
  - A black runner down the aisle (|x| < 1.29).
  - **The labyrinth** of 1288: an octagon 12.1 m across, 11 circuits, the turns on the axes. Plus the brass meridian, graduated every metre.
  - Polish, roughness .11–.23 where walked; scratches in three rotated cell layers, box-filtered.
  - The planar mirror goes in as specular radiance (`PlanarReflectionNode`), blurred by roughness on a 16-tap golden-angle spiral from the right mip.
- **`createGlass(glow, sky)` + `stainedGlass(local, tag)`** — a 13th-century medallion window laid out on each window's own shape:
  - a ruby border band, a pearl fillet, a blue band;
  - medallions up the axis with voronoi pieces and figure colours;
  - the Chartres diagonal mosaic, leads filtered over the pixel, saddle bars every 72 cm;
  - a rose of 16 folded sectors.

  `grisailleGlass` runs 0 (full colour) … 1 (pale aqua); the lab uses .7. The glass glows with the sky cube along the view ray at `glassGlow`.
- **`createOak('x' | 'y')`**: quarter-sawn oak .06/.035/.018 with ray flecks and pores under a clearcoat .8 (roughness .12), worn on seats and rails.
- **`createBrass()`**: .82/.6/.3, roughness .28, tarnished.
- **`createChrome()`**: a mirror of the box-projected probe with Schlick F0 .55.
- **`createSteel()`**: .2/.2/.21, roughness .45.
- **`thinLine()`**: wires and cords never thinner than 1.5 px, faded by coverage.
- **`withProbe(m)`**: specular only, from the box-projected PMREM probe.

**Portable (`gothic/materials.js`, plain three + canvas textures).** These
keep the lab's colours, roughness and metalness:
- `createStoneMaterial` with `ashlarTexture()`: a 2.1 m tileable running bond on the builder's metre uv;
- `createGiltMaterial`;
- `createUltramarineMaterial` (gilt stars);
- `createMarbleMaterial` with `marbleTexture()`: the diagonal chequer, a 1.018 m tile;
- `createOakMaterial`, `createBrassMaterial`, `createChromeMaterial`, `createSteelMaterial`, `createIronMaterial`;
- `createGlassMaterial(map)`: emissive window;
- `createPaintMaterials()`: an array indexed by paint, for `splitByPaint` groups.

Convention: **vertex colours carry the light, the material the albedo**, the
way glTF multiplies them.

**Stained glass as a texture (`gothic/glass.js`).** It is the lab's layout
redrawn per pixel in JS: `glassAt(x, y, tag, { palette, seed, grisaille, px })`.
Use it through:
- `renderStainedGlass(shape, opts)` → RGBA;
- `createStainedGlass(palette, seed, { shape })` → a CanvasTexture.

The pieces:
- Palettes: `medieval` (the lab's), `royal` (Sainte-Chapelle), `amber`, `emerald`.
- `WINDOW_SHAPES`: clerestory, aisle, apse, lancet, chapel, rose.
- `meanTransmission()` measures what a window lets through.

---

## 6. Light

### Vertex bake (`pendulum/vertexbake.js`, WebGPU)

It follows *Least Squares Vertex Baking* (Kavan, Bargteil, Sloan 2011): no
unwrap, no atlas, no seams.

1. Long edges of inside faces are split, round after round (`maxEdge`, default 2 m; `?edge=`).
2. Vertices are welded by position (1 mm) and normal into **records**: about 1.24 M at Amiens, with 1.7 M triangles after the split.
3. Points are spread over the triangles each sample, half by area and half by vertex.
4. Each point gathers rays through RayTracedRadiosity's BVH and sky table, plus shadow rays to the sky (power-sampled, MIS) and to the sun.
5. Each record takes b / w of its triangles' points.
6. The result is smoothed by damped Jacobi on (W + λK)x = b, with K the cotangent Laplacian, λ = `smooth`², smooth = .15 m, 16 iterations.

Passes:
- the direct light;
- three bounces, the cache being the records themselves;
- a refinement of 8 samples at a quarter of the points;
- a final gather at `bakeRays` (16) per point, **without the sun**, which is lit live.

Other numbers:
- The bake sees the daylight at **BAKE_SCALE = 1/16**, to stay inside half floats.
- Surface colour rides in `uv1.y` (8-bit RGB, negative when double-sided), because a compute stage may bind only 8 storage buffers.
- It is fast here: about 4 s for all of Amiens in headless Chromium on this Mac.
- `bake.lightAttribute` (new) is the vec4 per record × BAKE_SCALE. Records are in `uv1.x`. The exporter reads it back with `renderer.getArrayBufferAsync`.

**`tsl.js bakeVertexLight(renderer, scene, { meshes, sky, settings, hide })`**
runs it with the lab's staging:
- the glass and the pendulums are hidden;
- the sky is the background at BAKE_SCALE × the glass's mean transmission;
- the sun is dimmed the same way;
- the tint is off.

`bake.feed(materials)` puts it into materials. **`bakeVertexAO(meshes)`** in
`gothic/bake.js` is the CPU stand-in for WebGL apps and node. It uses the same
edge splitting, then cosine rays through a three-mesh-bvh BVH; occlusion
within `radius` (3 m) gives `floor + (1 − floor)·AO^γ`, × (1 + `up`·nᵧ). It
handles about 100k vertices × 16 rays in about 4 s.

### Ray-traced radiosity and the light mapper (`pendulum/addons/`)

These are vendored from a newer three (MIT): `RayTracedRadiosity` (a
BVH-traced radiosity cache, a sky table sampled by power, emitters) and
`LightMapper` (a UV-space accumulating light-map baker). The lab uses only the
radiosity's BVH, trace/visibility functions and sky table. The light mapper
is there because RayTracedRadiosity imports it. `r185-compat.js` patches
`CubeTextureNode.setupUV` so `cubeTexture()` works inside compute. Both are
re-exported by `tsl.js` for light-mapped scenes that have uv1 unwraps (xatlas;
see `tools/nature-export/`).

### Sun, sky, PMREM (`pendulum/sky.js` + `gothic/daylight.js`)

- **The sun**: 128,000 lux at 5778 K, dimmed per channel by Rayleigh, aerosol (β .06, α 1.3) and ozone (.3 cm) over the Kasten–Young air mass. That gives `sunlight(24)` ≈ 69,000 lux, warm (82,000 at 35°).
- **The sky**: three's `SkyMesh` (no sun disc, still clouds) drawn into a 128² half-float cube whenever the sun moves. It is measured on the GPU (4096 directions) and scaled until it lights level ground at Krochmann–Seidl's clear-sky illuminance (12,500 lux at 35°).
- **Angles**: azimuth is clockwise from north; +x is north, +z east. The lab's sun is at 24° elevation, azimuth 189°.
- **The sun's shadow**: a static 8192² map fitted round `BOUNDS`, both sides of everything, bias −.0002, normalBias .05. A two-frame `needsUpdate` hold, because the view, the mirror and the probe each keep their own copy.
- **`createSunTint`** tints the sun's colour by the glass on its way. A map of the glass seen from the sun holds each window's index. The glass is drawn flat once per shape into a mipmapped atlas at 1 cm a texel. The lookup is blurred by the sun's disc (.0093 rad) × the distance from the glass.
- **The probe**: a 256 half-float cube at the nave centre, 3 m up, PMREM-filtered. It is box-projected inside the nave and is `scene.environment`.

### Noise volume and light shafts

`noise-volume.js` is described in §5. **The lab has no fog and no volumetric
shafts.** The coloured patches on the floor are the tinted shadow map. The
kit adds **`createLightShafts(windows, toSun, { length, opacity, tint })`**:
each window's outline is swept along the sunlight into the room as an
additive mesh that fades with distance. It uses plain materials, so it works
in WebGL and WebGPU. Opacity .03–.08 reads as dusty air.

### Mirror floor

- **Lab (WebGPU)**: `reflector({ resolutionScale: 1, generateMipmaps: true, bounces: false })` placed **2 mm under the floor**, so the undersides of benches are drawn rather than cut. Its `updateBefore` is gated by `settings.reflections`. The probe sees a copy of the floor without the mirror. `tsl.js createLabFloor`.
- **Portable (WebGL)**: `createMirrorFloor(renderer, { floor, bounds, strength })` is three's `Reflector` under the marble made partly transparent.
- **The trap**: a glossy floor over a mirror becomes a blue pool at grazing angles from the sky's Fresnel. Keep envMapIntensity ≈ .25 and roughness ≥ .3 on the overlay.

---

## 7. Foucault pendulum (`gothic/physics.js`, `pendulum.js`, `gothic/foucault.js`)

- **The swing**: the exact large-swing solution of θ'' = −(g/L) sin θ. With k = sin(θ₀/2), sin(θ/2) = k·sn(K(k) − ω₀t, k), period T = 4K(k)/ω₀, ω₀ = √(g/L). It starts at the far end.
  - `ellipticK` uses the AGM.
  - `jacobiSn` uses descending Landen (A&S 16.4).
- **The plane** turns clockwise seen from above, at 2π sin φ per sidereal day (86,164.1 s) × `earth`.
  - Paris is φ = 48.85°: a turn in 31.8 h.
  - The lab's earth = 2000 turns it in about a minute.
- **`reach(plane, halfWidth, halfLength)`** caps the half swing to what fits between the piers in the plane's current direction.
- **`loopTimingFor(period, …)`** makes the tour and the pendulums loop together. It picks n half-swings with m half-turns, n + m even, nudging `earth` and the tour speed.
- **`foucaultState(t, opts)`** is the lab's per-frame update as pure maths.
- **The lab's numbers**:
  - anchor 0.55 m under the boss (crown 42.3);
  - ball radius 1 m, 0.2 m above the floor, half swing 5 m;
  - wire r 4 mm;
  - `NAVE_CLEAR` between the shafts' faces;
  - the crossing's pendulum starts along the transepts (azimuth 0), 2.8 s ahead.
- **Portable `createFoucaultPendulum({ anchor, height, radius, amplitude, earth, clear, reflect })`**: chrome ball, brass plate, chuck and a 1-px line wire. With `reflect`, a cube camera feeds the ball's mirror (`updateReflection`).
- **The lab's TSL version** is `tsl.js createPendulum(anchor, settings, { azimuth, clear, delay })`.
- **The GLB `pendulum.glb`** has a "Swing" clip of the exact solution: 12 m, ball 0.4, half swing 2.5 m.

---

## 8. Display transform and output

- **Exposure**: `1/(1.2·2^EV100)`, ISO 12232; the lab uses EV100 **9.5** (= 1.15e-3).
- **The grade** (`display-transform.js filmicHDR`):
  - AgX (`agxToneMapping`);
  - then saturation **1.5** and contrast **1.5** about 0.18 in display space;
  - clipped at SDR white;
  - on an HDR display, × one gain per pixel from the exposed luminance (KNEE .5, SPAN 6 stops, to `peak` ≤ 8).
- **The post chain** (`post-processing.js`):
  - 4× MSAA pass (not stored);
  - GTAO from a normal/depth pre-pass, radius 1.5 m, 16 samples, half resolution, à-trous denoised, fed through `builtinAOContext`;
  - a cool cast (.86/.98/1.1 × `cool`);
  - bloom on `exposed.min(24)` (strength .15, radius .6, threshold 1.5);
  - a vignette (from .3 to .85, × 2·.3);
  - `renderOutput`.
- **The canvas**: `display-output.js` gives an rgba16float extended canvas on HDR displays (`?hdr` forces it).
- **Renderer setup**: the renderer's own tone mapping is **NoToneMapping**, and `outputColorTransform` is false.

The portable `applyCathedralLook` uses AgX + `toneMappingExposure`, with no
grade. Presets are in `settings.js PORTABLE_LOOKS`:

| preset | exposure | sun (elevation, azimuth) | hemisphere | environment | shafts |
|---|---|---|---|---|---|
| `daylight` | .85 | 3.4 at (24°, 189°) | .28 | .3 | .035 |
| `golden` | 1.25 | (9°, 250°) | — | — | — |
| `overcast` | — | .4 | .9 | — | — |
| `candlelit` | — | 0 | — | — | — (candles at 1900 K) |
| `physical` | 1.15e-3 | lux, as the lab's | — | — | — |

## 9. Camera tour and walk viewer (`pendulum/viewer.js`, `gothic/tour.js`)

- **The tour**: a closed **centripetal Catmull-Rom** through the stops, at **1.05 m/s** (Amiens: about 4 minutes).
  - The look direction is averaged over ±4 s, 17 taps with Gaussian σ 1.6 s, so the camera starts and stops its turns gently.
  - `createTourPath(stops, { speed })` → `{ period, pose(t), nearestTime(p) }`. This is new; Amiens's own tour uses it.
  - `createCameraTour(waypoints)` adds `apply(camera, t)`.
  - `cathedralWaypoints(church)` gives a default route through a kit building.
- **The walker** (`createViewer` / `createWalkViewer`):
  - drag to look; touch drags the view;
  - WASD or arrows walk at 2 m/s (Shift 6), with exponential velocity smoothing;
  - Q/E rise and sink; pinch zooms (fov 18–80);
  - it stays on `walkable` and out of the `piers` (r + .5) below `pierHeight`;
  - R rejoins the tour where it passes nearest, easing in over 3 s.

## 10. Organ soundscape (`pendulum/soundscape.js`, `gothic/sound.js`)

It is Web Audio only:
- **Reverb**: 7 s decay, from decorrelated noise under a decay to −60 dB. A one-pole cut-off falls from 9 kHz to 700 Hz, after a few early reflections, with the two channels' energies balanced.
- **Organ**:
  - an 8' principal in two ranks 1.4 cents apart (harmonics 1, .42, .24, .13, .08, .05, .03, .02);
  - a 4' flute, and a 16' under the bass;
  - a 4.8 Hz tremulant at depth .035;
  - an HRTF panner at the case (west gallery, 16.5 m up), wet .55.
- **Chords**: thirteen in D Dorian, one every three half-swings, so the music loops with the picture.
- **Air**: band-passed noise round each ball, gain ∝ speed^2.5.
- **Room tone**: brown noise under 110 Hz at .05.
- **Output**: a 30 Hz high-pass and a limiter.
- **`createOrganSoundscape({ organ, chords, reverb, level })`**: the options are new and default to Amiens. Call `start()` after a gesture; `update(camera, clock, halfSwing, balls)` each frame.

## 11. Settings

`gothic/settings.js` holds them as data:
- **`LAB_SETTINGS`**: the panel's defaults.
- **`LAB`**: every other tuned constant, by subsystem, with its file:
  - camera, exposure, tone curve, post, sun and shadow, sky, glass, probe, mirror;
  - bake, noise, materials, pendulum, sound;
  - fog: none.
- **`PORTABLE_LOOKS`**.

The lab's panel is `pendulum/settings.js createSettingsPanel`, with lil-gui
folders: Pendulum, Light, Materials, Colour grading, Display, Rendering.

## 12. Ready-made assets (`public/assets/gothic/`, `npm run gothic:export`)

`catalog.json` lists every file with its kind, light, about, bytes, triangles,
vertices, materials and bounds. All files use metres, y up, floors at y = 0.
They are 38.4 MiB in all.

Geometry:
- Quantised (KHR_mesh_quantization): int16 positions per mesh, int8 normals, int16 uv.
- 16-bit indices, split under 65,536 vertices.
- The stock GLTFLoader reads it.

The light is in **COLOR_0**, as a factor. The material keeps the albedo:
MeshStandard / MeshPhysical, no custom shaders.

| file | KB | triangles | light | what |
|---|---|---|---|---|
| `cathedral.glb` | 16,410 | 750k | radiosity | Amiens: stone, floor (lab marble + labyrinth texture), all glass (the lab's own glass atlas), choir stalls |
| `cathedral-furnishings.glb` | 6,660 | 337k | radiosity | every fitting in place (same frame) |
| `chapel.glb` | 2,633 | 125k | AO | the kit chapel: 3 bays, apse, rose front |
| `nave-bay.glb` | 1,438 | 65k | AO | repeatable 7.3 m bay with aisles |
| `elevation-bay`, `aisle-window-wall`, `lancet-window-wall`, `rose-front` | 230–410 | 8–14k | AO | wall modules with glass |
| `rose-window`, `tracery-four-light` | 115–150 | 2k | AO | tracery + glass |
| `vault-quadripartite`, `vault-star`, `vault-aisle` | 56–190 | 2–9k | AO | vaults, y as built (springing 30 / 14 m) |
| `pier-cantonne`, `pier-aisle`, `pier-crossing`, `respond`, `archway` | 70–350 | 2–19k | AO | supports and an archway |
| `organ` | 2,099 | 135k | AO | case, pipes, gallery at 11.2 m |
| `high-altar` | 976 | 61k | AO | altar and the Gloire |
| `portal-sculpture`, `portal-doors`, `choir-gate` | 520–770 | 26–46k | AO | the west portal's sculpture and doors; the iron gate |
| `pulpit`, `pier-altar`, `chandelier`, `candlestick`, `choir-bench`, `chair` | 8–180 | <10k | AO | fittings |
| `pendulum.glb` | 155 | 6k | none | animated "Swing" clip, period in the catalog |

**Textures (`textures/`).**
- **The lab's glass**, read back from its atlas:
  - six shapes: nave clerestory, apse clerestory, aisle, west lancet, transept lancet, west rose;
  - each × two palettes: `lab` (grisaille .7) and `medieval` (grisaille 0);
  - PNG with alpha outside the outline, at most 512 px.
- **`floor-amiens.jpg`**: the lab's floor top-down, 1536 × 3072 over the floor bounds in the catalog.
- **Tiles**: `ashlar.jpg`, `marble.jpg`, `ultramarine-stars.jpg`.

**Lighting the files.**
- The radiosity files hold E / `light.referenceLux`. `referenceLux` is the 98th percentile, 3,309 lux, rolled off smoothly above 0.75; exterior faces are .45.
- `AmbientLight(look.ambient = 3.7)` alone reproduces the lab's exposure: ambient = referenceLux × 1/(1.2·2^9.5).
- Three's ambient irradiance gives albedo × A/π, the same as the lab's albedo × E/π × exposure.
- That light is the sky and three bounces, cool. **The direct sun is not in it**, because the lab lights it live. Add a shadow-casting sun for warm patches.
- The AO files read well at ambient 1.5–3 plus a sun.

**What a GLB loses** against the code: procedural detail finer than a vertex
(joints, stains, scratches, gilt stars). The ashlar and marble survive as
tiling maps on the kit pieces. The floor and glass survive as textures.

**What I trimmed to stay under 40 MiB.**
- The cathedral was exported with `?edge=5&lod=5`: bake splits up to 5 m and 5 mrad curves. That is 750k triangles instead of 1.45M at the defaults, which would be 36 MB alone.
- Colour is 8-bit.
- The glass atlas is 2048 px, the floor 1536 × 3072.
- PNGs are 512 px; the transept rose and the chapel/triforium window variants are left out.
- The choir stalls are not a separate piece (their 26 m boards cannot be cropped); they are in `cathedral.glb`.

**Why the cathedral is exported from the lab, not rebuilt.** The radiosity
bake is WebGPU compute (three-mesh-bvh/webgpu), and the lab's materials are
TSL. The exporter (`tools/gothic-export/export.js`) therefore runs the lab
itself in headless Chromium (`startExperiment`). Then it:
1. reads the bake back;
2. renders the floor's TSL material top-down into a half-float target;
3. reads the glass atlas;
4. re-materialises everything as plain MeshStandard.

WebGPU readbacks pad rows to 256 bytes, all but the last: the exporter's
`unpad()`. The kit pieces are built from the kit's own builders with CPU AO,
because they have no cathedral round them to bake in.

## 13. Checking your work

- The demos and the viewer are listed at the top of this guide.
- Screenshot with Playwright: `--enable-gpu --ignore-gpu-blocklist --use-angle=metal`, plus `--enable-unsafe-webgpu` for WebGPU.
- `tests/unit/gothic.test.mjs` covers:
  - the elliptic functions and the swing;
  - precession and the loop;
  - arches and daylight;
  - the glass layout;
  - the plans, pieces and CPU bake;
  - the tour.
- Pendulum Lab's own probes: `window.cathedral` with `manual`, `advance(dt)` and `render()`; `?view=light` shows the bake alone.

## 14. Known issues

- **Pendulum Lab's bake never reaches its materials on r185.** `main.js` feeds it as `setupLightMap = () => bake.node` with `bake.node.isLightingNode = true`. r185's `LightsNode` builds that node but never adds it to the irradiance.
  - Verified with `renderer.debug.getShaderAsync`: the stone shader has no `uv1` or storage reads.
  - An A/B render with and without the feed is pixel-identical.
  - So the lab's interior is sun, probe and GTAO only; the bake shows only in `&view=light`.
  - The fix is `setupLightMap = () => new IrradianceNode(bake.node)`, which `tsl.js` uses. It is **not applied to the lab**, so the lab looks as it did.
  - With the fix, the lab's EV100 9.5 is about 1.5 stops too bright for a building with large windows. The WebGPU demo uses 11.
- The kit's portable bake is ambient occlusion, not radiosity. Coloured bounce and window light come only from `tsl.js`.
- The portable mirror (`Reflector`) works only on `WebGLRenderer`.
- Non-uniform `height`/`width` stretch mouldings. Vault webs are one-sided.
- `index.js` and `tour.js` import the lab's modules, which import classes from `three/webgpu`. A WebGL page therefore loads `three.webgpu.js` in dev; the classes are shared with `three`. Whether a production bundle keeps the WebGPU renderer depends on tree-shaking; for a lean WebGL page import `physics.js`, `daylight.js`, `glass.js`, `materials.js`, `bake.js`, `look.js` and `foucault.js` directly.
