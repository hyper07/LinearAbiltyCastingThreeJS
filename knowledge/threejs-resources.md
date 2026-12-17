# The three.js resources list, studied and kept

[Fasani/three-js-resources](https://github.com/Fasani/three-js-resources) (MIT, 484 stars,
last updated October 2021) is a link list: assets, shaders, sounds, textures, books,
browser plugins, communities, free software, online tools and three.js plugins. Every
entry was checked on 2026-12-16: whether the link is alive, where it moved, its licence,
whether it has an official API, whether this repo already has it, and how to use it from
here. The useful parts are kept as code, assets and records:

| Kept | Where | Use |
| --- | --- | --- |
| 641 matcaps + our procedural matcaps | `library/matcaps/256/` (27 MB, fetched), `knowledge/matcaps.json`, `src/shared/matcap/` | `matcapMaterial('plush')`, `await matcapMaterial({ tag: 'metal', color: '#c9a050' })` (§2) |
| camera-controls (smooth fly-to, fit, limits) | npm `camera-controls`, `src/shared/cameracontrols/` | `createCameraRig(camera, canvas).flyTo(mesh)` (§3) |
| Bad TV / VHS / CRT pass | `src/shared/retro/badtv.js`, `vendor/bad-tv-shader/` | `composer.addPass(createBadTVPass('crt'))` after OutputPass (§4.1) |
| GPU particle emitter | `src/shared/particles/`, `vendor/shader-particle-engine/` | `createGpuEmitter({ ...PARTICLE_PRESETS.fire, map })` (§4.2) |
| Procedural VFX textures | `src/shared/vfxtex/` | `vfxTexture('flare', { points: 6 })` (§5) |
| Spector.js frame capture, shader-comment GUI | `src/shared/debug/` | `spectorHook(canvas)` + `?spector`; `shaderGui(material, gui)` (§4.5, §10) |
| 5 museum scans (gothic sculpture) | `library/threedscans/*.glb` (3.3 MB, fetched) | statues for the gothic kit, ~40k triangles each (§6) |
| Freesound fetcher (CC0 / CC BY only) | `scripts/library/freesound.mjs` | needs `FREESOUND_API_KEY` in `.env` (§8) |

Proof page: **`/resources-lab.html`** (`src/shared/resourceslab/`) runs all of it together.
Skill: `threejs-resources`. Search: `npm run kb -- matcap`, `npm run kb -- crt vhs`,
`npm run kb -- gpu particles`, `npm run kb -- fly to camera`, `npm run kb -- freesound`.

**Fetching.** `npm run dev` (predev, in the background) and `npm run build` (prebuild)
run `scripts/library/resources-ensure.mjs`, which fetches any source that is missing or
older than its version in `scripts/library/resource-versions.mjs` (matcaps, threedscans,
and freesound only when a key is set). By hand: `npm run library:fetch -- --sources
matcaps,threedscans` or `npm run library:resources -- matcaps`. Nothing under `library/`
is committed; `knowledge/matcaps.json` is (the catalogue, so search and pickers work
before a fetch).

## Contents

1. [How to use this file](#1-how-to-use-this-file)
2. [Matcaps](#2-matcaps)
3. [camera-controls](#3-camera-controls)
4. [Shaders](#4-shaders)
5. [VFX textures (EffectTextureMaker)](#5-vfx-textures-effecttexturemaker)
6. [Models](#6-models)
7. [Textures, materials and HDRI](#7-textures-materials-and-hdri)
8. [Sounds](#8-sounds)
9. [Fonts and images](#9-fonts-and-images)
10. [Browser plugins and debug tools](#10-browser-plugins-and-debug-tools)
11. [three.js plugins](#11-threejs-plugins)
12. [Books, communities, free software, online tools](#12-books-communities-free-software-online-tools)
13. [Every entry at a glance](#13-every-entry-at-a-glance)

---

## 1. How to use this file

Start from `npm run kb -- <words>`; a record names the section here. The rules that
carry over from the rest of the repo apply: free assets only, credited visibly with
site and licence; nothing that needs a login is fetched by script; no bot-block
workarounds; vendored code keeps its LICENSE beside it and a line in
`docs/third-party.md`. When a resource has no licence, it is **learnt only**: the idea
is written up and reimplemented in our own code, nothing is copied.

## 2. Matcaps

**What.** A matcap ("material capture", LitSphere) is a picture of a lit sphere; the
shader looks the colour up by the view-space normal. Lighting, reflections and material
are baked into one texture: one texture fetch per pixel, no lights, no shadows. Three's
`MeshMatcapMaterial` does it (plus `normalMap`, `bumpMap`, `flatShading`, `color` tint).

**When to use.** Low-GPU tiers (it is cheaper than `MeshLambertMaterial` with one
light), sculpt/clay looks, kids' plush and toy props, thumbnails and inventory icons,
editor/debug views, stylised characters seen from a mostly fixed camera. Limits: the
highlight follows the camera, not a light, so a matcap never shows a sun direction,
cast shadows or environment changes; combine with a baked AO map or vertex colours if
crevices must darken; avoid on big flat floors (it reads as one flat colour).

**Library — github.com/nidorx/matcaps.** 641 matcaps at 64–1024 px, each file named
after its four main colours. **Licence: none.** The repository has no LICENSE file; its
README says the maps were gathered from the ZBrushCentral matcap thread, Pixologic's free
library and BadKing, and that the original authors are not recorded (`package.json`'s
ISC covers only its build scripts). So: fetched into `library/` for prototyping and
look-development, credited as "MatCaps by nidorx", and **not shipped**: a shipped game
uses our procedural looks or a matcap painted for it. The fetcher pins commit
`1b1e43a3`, downloads the 256 px set from raw.githubusercontent (27 MB), measures every
PNG and writes `knowledge/matcaps.json`:

- `id` (the colour stem, e.g. `3B3C3F_DAD9D5_929290_ABACA8`), `colors` (dominant first),
  `words` (red/blue/gold/grey/dark…), `hue`, `sat`, `lum`, preview
  `library/matcaps/256/<id>-256px.png`;
- `tag`, a rough material class from pixel statistics inside the disc
  (`src/shared/matcap/catalog.js` `classifyMatcap`): **toon** (flat bands + hard edges;
  upstream has none, so use our `toon` look), **textured** (stone, leather, cloth, noise
  baked in), **metal** (strong highlights and dark reflections), **glass-ish** (bright
  rim, dark centre), **plastic** (near-white specular highlight), **skin** (warm
  orange-red, soft), **clay** (the soft default). Counts today: clay 388, plastic 97,
  skin 95, textured 33, glass-ish 16, metal 12. Treat tags as a first filter, then look.

**Our procedural matcaps** (`MATCAP_LOOKS`, `matcapPixels(size, look)`): clay, plush,
plastic, toy, chrome, gold, toon (3 bands + hard rim), skin (wrapped light, warm rim),
jelly (dark centre, glowing rim), ceramic, rubber — any colour, painted on a canvas in
~10 ms at 256 px, licence-free. Options: `base`, `shadow`, `highlight`, `rim`,
`rimColor`, `rimPower`, `spec`, `shininess`, `wrap`, `toonSteps`, `metal`,
`centreDark`, `light` (view-space direction).

```js
import { matcapMaterial, findMatcaps, loadMatcap, generateMatcap } from '/src/shared/matcap/index.js';
mesh.material = matcapMaterial('plush');                                  // sync, ours
mesh.material = matcapMaterial({ look: 'toon', base: '#7cc46b' });        // sync, ours, recoloured
mesh.material = await matcapMaterial({ tag: 'metal', color: '#c9a050' }); // library, closest colour
const rows = await findMatcaps({ tag: 'skin', bright: 0.6 });             // picker rows (row.url)
```

If the PNG is missing (library not fetched) `loadMatcap` falls back to a procedural
matcap painted from the row's own colours, so pages never show black.

## 3. camera-controls

[yomotsu/camera-controls](https://github.com/yomotsu/camera-controls) — MIT, v3.1.2,
peer `three >= 0.126.1` (fine with our r185), actively maintained (pushed 2026-10).
Installed as a dependency; wrapper `src/shared/cameracontrols/index.js`:

```js
const rig = createCameraRig(camera, renderer.domElement, {
  limits: { minDistance: 2, maxDistance: 30, minPolarDeg: 10, maxPolarDeg: 85 }, smoothTime: 0.35,
  boundary: new THREE.Box3(min, max)          // the target never leaves this box
});
await rig.flyTo(mesh);                        // fitToBox with padding, animated, resolves on arrival
rig.flyTo([px, py, pz], [tx, ty, tz]);        // exact pose
rig.orbitTo(45, 60);                          // azimuth / polar in degrees
rig.tour([{ pos, target, hold: 2 }, …]);      // user input cancels it
if (rig.update(dt)) render();                 // true while moving: render on demand
```

**Prefer it over OrbitControls** for viewers, galleries, dioramas, unit/apartment
pickers, map overviews and tools: animated `setLookAt` / `fitToBox` / `fitToSphere` with
promises, `setBoundary`, smooth dolly-to-cursor, truck/dolly/rotate callable from code
without snapping, `rest`/`sleep` events and `update()`'s return value for render on
demand, `infinityDolly`, collider meshes. **Keep OrbitControls** (or our own rigs —
`vendor/3dviz/rigs/camera-orbit-follow.js`, the games' third-person cameras,
`src/shared/cameraAssist.js`) for game cameras that follow a character every frame. Do
not convert existing games; use it in new viewers and tools.

## 4. Shaders

### 4.1 felixturner/bad-tv-shader — kept

MIT (Felix Turner). Horizontal row wobble from Ashima 2-D simplex noise in two octaves,
pushed through a cubic so it bursts, travelling up the screen, plus vertical roll; a
companion StaticShader adds blocky digital snow. Originals in `vendor/bad-tv-shader/`.
Our `src/shared/retro/badtv.js` is one r185 `ShaderPass` that keeps that maths and adds
VHS chroma bleed (R and B sampled apart), CRT barrel curvature with a black bezel,
scanlines, an RGB aperture mask, grain, flicker, vignette and a decaying `glitch()`
burst. Presets: `off`, `crt`, `vhs`, `arcade`, `broken`.

- Put it **after `OutputPass`**: it should act on the display image, as a screen does.
  Before the sRGB encode, grain and snow get multiplied up in the shadows.
- `pass.tick(dt)` each frame; `pass.glitch(0.6)` on hits, damage, channel changes,
  rewinds; `setPreset('crt')` for menus, retro mini-games, security-camera views.
- `createFelixChain()` rebuilds Felix's demo chain (Film + BadTV + RGBShift + Static) on
  r185's `FilmPass` / `RGBShiftShader`, for comparison.

### 4.2 squarefeet/ShaderParticleEngine — learnt and rebuilt

MIT (Luke Moody), last release 2016, for old three (`THREE.Geometry`-era globals). The
technique: each particle is a few attributes written once at birth (position, velocity,
acceleration, colour/size/opacity/angle over life as 4 packed keys) and the vertex
shader computes everything from age — one draw call, branch-free GLSL
(`when_gt`, `when_eq`…). SPE still wrote every particle's age on the CPU each frame and
drew `gl.POINTS` (size capped by the GPU, ignored by three's WebGPU backend).

`src/shared/particles/` is a fresh modern version (reference copy of SPE's shaders in
`vendor/shader-particle-engine/`):

- birth time per particle, age = `uTime − birth` in the shader: **no per-frame upload**;
  only newly written slots go up (`addUpdateRange`, one or two runs of a ring buffer);
- values over life (size, opacity, colour) are 4-key **uniforms per emitter**;
- **instanced camera-facing quads** (`InstancedBufferGeometry`): world-unit sizes, no
  point-size cap, rotation/spin, sprite-sheet frames, wiggle, fog;
- drag as exponential decay of the launch velocity, `p = p0 + v·(1−e^(−k·t))/k + ½·a·t²`
  — the CPU mirror `positionAt` in `maths.js` is unit-tested against integration;
- shapes: point, sphere (volume/surface), box, disc (with lift), cone; `burst(n, { at,
  speed, tint, stagger })`, continuous `rate`; presets fire, smoke, sparks, magic, snow,
  fountain.

Compare with what the repo already had: `tech.gpu-particles` (ping-pong float textures,
for simulation with collisions — use that when particles must interact),
`tech.particle-pool` (CPU pool), `tech.precip-gpu` (rain/snow in a box). The emitter is
the right default for effects: fire, smoke, sparks, magic, hits, pickups, fountains.

### 4.3 jbouny/ocean — learnt, not ported

MIT. A planar mirror (Slayvin's FlatMirror) distorted by four scrolling samples of one
normal map, sun specular and diffuse, after Jonas Wagner's WebGL water slides. three's
own `Water.js` (`three/addons/objects/Water.js`) **is this shader**, grown up — same
`getNoise` with four normal samples, `distortionScale`, `sunDirection`. Nothing to add.
Choose instead: `Water.js` for a realistic sea or lake with a reflected sky (one extra
scene render), `Water2.js` (Reflector + Refractor + flow map) for rivers and pools, our
**toon sea** (`src/shared/toonsea/`, the `toon-sea` skill) for stylised oceans with
boats riding a CPU-matched heightmap, Pocket Weather's lake (`nature-kit`) for diorama
water, and `knowledge/threejs-examples-study.md` §7 for the decision.

### 4.4 lo-th/Shader.lab — learnt only

No licence. A gallery of Shadertoy shaders (iq, Shane, Dave_Hoskins, P_Malin…) ported to
three ShaderMaterials with a live editor. Shadertoy shaders default to **CC BY-NC-SA
3.0** unless their author says otherwise — non-commercial, so never paste one into a
game. What to learn: the porting recipe (map `iResolution`, `iTime`, `iMouse`,
`iChannel0..3` to uniforms; `mainImage(out vec4, in vec2)` called from `main` with
`gl_FragCoord.xy`; render on a full-screen triangle or as a material on a mesh with
`vUv * resolution`). Write the effect again from the idea, or find an MIT/CC0 one.

### 4.5 luruke/magicshader — learnt, idea rebuilt

No licence; last tested by its author on r114. The idea: write `// ms({ value, min,
max })` after a uniform in GLSL and get the uniform plus a dat.gui control for free. Ours,
written fresh on lil-gui: `src/shared/debug/shaderGui.js` —
`uniform float uGlow; // ui({ value: 0.5, min: 0, max: 2 })`, then
`shaderGui(material, gui)`; vec3 with a `'#hex'` value becomes a colour picker, vec2/3/4
get per-axis sliders, bool a checkbox. For tuning, not for shipping.

### 4.6 zz85/crayon.js — learnt only

MIT, 2014–2020. A node graph for post-processing: `SceneNode → EdgeFilterNode →
MultiplyNode → RenderToScreenNode`, each node owning its render target, an executor
working out the order. Today three has two better routes: `EffectComposer` passes
(WebGL2, what our games use) and **TSL node post-processing** on WebGPU
(`pass(scene, camera)`, `bloom()`, `ao()`… composed as expressions — see
`knowledge/render-quality.md`). Its sketchy/NPR examples (Sobel edges × scene) are
already covered by the toon/outline passes in `vendor/diorama/` and three's
`OutlinePass`. Nothing to port.

### 4.7 Sites

- **glslsandbox.com** — did not answer (timed out, 2026-12-16). Treat as gone; its
  shaders were licence-less anyway.
- **shadertoy.com** — alive (refuses scripts). The reference for SDF/ray-marching
  ideas; default licence CC BY-NC-SA 3.0 → learn only. Has an official API
  (`shadertoy.com/api/v1/…?key=`) that returns only shaders their authors marked
  "public + API".
- **webgl2fundamentals.org** — alive, BSD-3-Clause. The best explanation of what three
  does underneath (textures, framebuffers, instancing, UBOs, precision); read it when a
  shader or render-target bug needs understanding, not three's docs.
- **spector.babylonjs.com** — see §10.

## 5. VFX textures (EffectTextureMaker)

[EffectTextureMaker](https://mebiusbox.github.io/contents/EffectTextureMaker/) (alive) is
mebiusbox's online generator built on [pixy.js](https://github.com/mebiusbox/pixy.js)
(MIT): ~90 shader "chunks" that bake a texture — flare, flare2/3, lens flare, light,
ring, wave ring, cross, spark, spark noise, particle, smoke, cloud, fire, flame,
explosion, lightning, laser, energy, magic circle, mandala, caustics, voronoi/cell,
perlin/fbm/turbulent/seamless noise, checker, gradation, brush stroke, ink splat, wood,
toon, height→normal, polar conversion, tiling. Many chunks are adapted from
glslsandbox/Shadertoy pieces, so we did not port code.

`src/shared/vfxtex/` paints the everyday ones from the maths, on a canvas (pure pixel
functions in `pixels.js`, unit-tested): **glow, flare** (n spikes), **star** (cross
streaks, optional diagonals), **ring, shockwave** (ring + inner trail), **spark** (random
rays), **smoke** (fbm puff), **noise** and **cells** (tileable fbm and Voronoi borders —
dissolve masks, caustics, shields), **beam** (lasers, trails, slashes), **dot**, and a
4×4 **smokeSheet** flipbook for the emitter's `frames`. Colour lives in rgb (white, or a
tint burning to white at hot centres), the shape in alpha — additive and normal blending
both read right. `vfxTexture('flare', { points: 6, color: '#ffd080', size: 256 })` is
cached; `vfxCanvas()` for HUD/2D.

Before adding more, check `npm run kb -- <effect> --kind pixel-effect` (244 pixel-art
effects in `vendor/pixelfx/`, `playFx(id).texture(THREE)`) — those are animated pixel
sprites; these are smooth textures for 3D particles and light cards.

## 6. Models

| Entry | Now | Licence / API | This repo |
| --- | --- | --- | --- |
| 3dmodelhaven.com | redirects to **polyhaven.com** | CC0; official API `api.polyhaven.com` | `library/polyhaven/` (~520 models, fetched by `scripts/library/sources.mjs`) |
| kenney.nl | alive | CC0; blocks scripts | download by hand into `library/inbox/`; Kenney starter kits in the rigged set |
| mixamo.com | alive | free with an Adobe login; not for redistribution as standalone assets | 235 FBX in `library/mixamo/` (fetched by hand), retargeting in `character-motion` |
| poly.google.com | **dead** (shut down 2021, 502) | — | successors: [Icosa Gallery](https://icosa.gallery) (open source, Apache-2.0, hosts re-uploaded Poly models with their CC BY credits) and Poly Pizza (refuses scripts) |
| sketchfab.com/tags/free | alive | per model (CC BY, CC0, CC BY-SA, NC…); Data API v3, downloads need an account token (OAuth or API token) | CC BY models reached through the public **Objaverse** mirror (`library/objaverse/`, see `docs/third-party.md`); never fetched by login |
| threedscans.com | alive (http → https) | no copyright claimed by Oliver Laric's project; the objects are public domain; plain zip links, robots.txt allows them; credit the scan and the institution | **kept**: 5 scans (below) |
| turbosquid.com free | alive, refuses scripts | TurboSquid Royalty Free licence; login to download | document only |
| KhronosGroup/glTF | alive | spec (Khronos) | our format; `GLTFLoader`, `GLTFExporter`, sample models in the extras |
| google/draco | alive | Apache-2.0 | `DRACOLoader` + decoder from three's addons (Haruni's `world.glb`); prefer Meshopt for new files |
| openctm.sourceforge.net | moved to SourceForge, dormant | zlib | three removed `CTMLoader`; use glTF + Draco/Meshopt |
| gltf-viewer.donmccurdy.com | alive | MIT (three-gltf-viewer) | drag-and-drop check of any GLB we make |
| gltf-vscode | alive | Apache-2.0 | VS Code extension: validate and preview glTF |

**Three D Scans, kept.** `scripts/library/resources.mjs` `threedscans` downloads five
medieval church sculptures for the gothic kit, parses STL/OBJ, welds, simplifies with
**meshoptimizer** (MIT, devDependency) to ~40k triangles, turns them Y-up, scales them to
real size from the page's dimensions, bases them on y = 0 and writes a one-material GLB
(position + normal, ~0.7 MB each). They are catalogued as library models (category
`structure`, source `threedscans`) and credited in `library/CREDITS.md`:

| File | Scan | Size |
| --- | --- | --- |
| `queen-margaret.glb` | Queen Margaret bust, The Collection, Lincoln | 0.9 m wide |
| `saint-hugh.glb` | Saint Hugh, St Hugh's, Lincoln | 0.72 m tall |
| `grantham-tomb.glb` | Grantham Tomb, St Mary le Wigford, Lincoln | 1.81 m long |
| `head-of-saint-john.glb` | Head of St John the Baptist on a platter, Bode Museum | 0.36 m |
| `seated-lion.glb` | Seated Lion, The Collection, Lincoln | 0.32 m |

Matcap them (`clay`, `ceramic`, a stone matcap) or give them `MeshStandardMaterial`
with the gothic kit's stone. More: add an entry to `SCANS` (page, zip link, size, up axis
checked on silhouettes) and bump `RESOURCE_VERSIONS.threedscans`.

## 7. Textures, materials and HDRI

- **hdrihaven.com, texturehaven.com** → **polyhaven.com** (CC0, official API). We
  fetch Poly Haven HDRIs (`library/rigged/hdri/` and the extras; `npm run kb -- hdri`) and use ambientCG
  (CC0, API) for PBR ground/building materials (`library/ambientcg/`, 138 sets).
  Poly Haven textures are fetchable the same way (`api.polyhaven.com/assets?t=textures`,
  `/files/<id>`) when a set is missing from ambientCG.
- **freepbr.com** — alive, refuses scripts (403); its own free licence, terms not
  verifiable by script — read them on the site before use, download by hand into
  `library/inbox/` if a material is needed; prefer ambientCG/Poly Haven (CC0, API).
- **nidorx/matcaps** — §2.

## 8. Sounds

- **freesound.org** — alive. Sounds under CC0, CC BY, CC BY-NC (and the old Sampling+).
  Official **API v2** with a free key (`https://freesound.org/apiv2/apply`), token
  auth header `Authorization: Token <key>`, search `GET /apiv2/search/?query=&filter=`
  (older deployments `/search/text/`), mp3/ogg **previews** without OAuth (originals need
  OAuth2). `scripts/library/freesound.mjs` (`npm run library:freesound -- "door creak"
  "coin" --per 8`): reads `FREESOUND_API_KEY` from the environment or `.env`, exits
  quietly without one, filters `license:("Creative Commons 0" OR "Attribution")` and
  re-checks every result (`classifyLicence`: NC and Sampling+ rejected), downloads the HQ
  mp3 previews to `library/sounds/freesound/<query>/` and writes `credits.json` +
  `CREDITS.md` (name, author, page, licence, credit line). CC BY sounds must appear in
  the game's credits. Not run in this repo yet — there is no key.
- **zapsplat.com** — alive, refuses scripts; downloads need an account; the free
  "standard" licence asks for attribution. Document only: pick by hand, note the credit.
- Prefer our synthesised audio (most `src/shared/*` scenes synthesise everything with
  WebAudio) and the local generators (`npm run music:*`, `voice:*`).

## 9. Fonts and images

- **fontesk.com** — alive; curated free fonts, each with its own licence (OFL, GPL,
  "free for commercial use"); check the font's page. Prefer **OFL** fonts and bundle them
  through `@fontsource/*` (as `@fontsource/bagel-fat-one`, `@fontsource-variable/nunito`
  are) so the licence travels with the package.
- **fontspace.com** — alive; filter "commercial use"; licences vary per font (many are
  personal-use only — avoid those).
- **rostype.com** — alive; Rostype's fonts are free for personal and commercial use
  under its own terms; check each family's page.
- **flaticon.com, freepik.com** — alive, refuse scripts; free tier requires attribution
  ("Designed by Freepik") and forbids redistribution of the files as such; premium needs
  an account. Use only by hand, credited; prefer drawing our own SVG/canvas icons or
  CC0 sets (Kenney's game icons, game-icons.net is CC BY 3.0).

## 10. Browser plugins and debug tools

- **Spector.js** (BabylonJS, MIT, alive, v0.9.33) — records one WebGL frame: every draw
  call, shader source, uniforms, bound textures, render targets, state. Installed as a
  devDependency and wired by `src/shared/debug/spector.js`: call `spectorHook(canvas)`
  once, open any page with `?spector` (capture menu) or `?spector=auto` (captures the
  next frame). The 1.4 MB library loads only with the query. WebGL only — for WebGPU use
  the browser's own tools. The browser extension is the alternative with no code.
- **three-devtools** — archived (2022, MIT); the Chrome/Firefox extension still lists
  scenes/objects/materials for pages that use three. No code needed: three dispatches
  `observe` events to `__THREE_DEVTOOLS__` for every Scene and Renderer by itself.
  Document only.
- **WebXR emulator** (MozillaReality, MPL-2.0) — archived; its successor, Meta's
  Immersive Web Emulator (MIT), is archived too (2026). Use Chrome DevTools' built-in
  WebXR panel or a headset over USB.
- **spite/ShaderEditorExtension** — MIT, maintained; live-edit any page's GLSL in
  DevTools. For quick shader tuning in our own code, `shaderGui` (§4.5).

## 11. three.js plugins

- **SolalDR/three-dat.gui** — no licence; dat.gui itself is unmaintained. We use
  **lil-gui** (dat.gui's successor, already a dependency) and `shaderGui` for uniforms.
- **vanruesc/postprocessing** → now **pmndrs/postprocessing** — Zlib licence, v6.39,
  peer `three >= 0.168 < 0.188` (so r185 works). Merges effects into few passes
  (`EffectPass`), good SMAA/bloom/SSAO/tone mapping. Our games use three's own
  `EffectComposer` (WebGL2) and TSL post on WebGPU; reach for pmndrs/postprocessing only
  in a new WebGL2 page that needs many stacked effects cheaply. Not installed.
- **yomotsu/camera-controls** — §3, kept.

## 12. Books, communities, free software, online tools

- **Books** (all 2013–2018: Isaac Sukin's *Game Development with Three.js*, Jordi Josa,
  Jos Dirksen's *Learn Three.js* 3rd ed., *Three.js Cookbook*, *Three.js Essentials*):
  their APIs predate r100 (`THREE.Geometry`, `Face3`, `JSONLoader`, old shader chunks).
  Useful for concepts (scene graph, game loop, collision ideas), not code. Current free
  reading: the three.js manual (threejs.org/manual), discoverthreejs.com (alive), and
  `knowledge/threejs-examples-study.md`.
- **Communities** — Discord (alive), forum discourse.threejs.org (alive, the best place
  to search past answers), Twitter → x.com/threejs_org, StackOverflow `[three.js]`
  (alive, refuses scripts). The Slack link needs a login and the community moved to
  Discord.
- **Free software** — Blender (GPL; our bakes, `vendor/3dviz/` bake scripts, glTF
  export), Audacity (GPL-3.0; trim and normalise sounds before they go into
  `public/audio/`).
- **Online tools** — EffectTextureMaker (§5); photopea.com (alive, free with ads,
  proprietary — edit PSD/XCF by hand); **threejs.org/editor** (alive, MIT — open any GLB
  we make, inspect the scene graph, export); ThreeNodes.js (GitHub Pages still up, but a
  2014 project on an ancient three — historical; TSL nodes replaced the idea).

## 13. Every entry at a glance

Status: **kept** (code or assets in this repo), **learnt** (written up / reimplemented,
nothing copied), **documented** (how to use, no code), **dead**.

| Entry | Status | Why |
| --- | --- | --- |
| fontesk.com | documented | per-font licences; bundle OFL fonts via @fontsource |
| fontspace.com | documented | per-font licences, many personal-only |
| rostype.com | documented | free fonts under its own terms |
| hdrihaven.com | documented (have it) | now Poly Haven, CC0; HDRIs already fetched (`npm run kb -- hdri`) |
| flaticon.com | documented | attribution, no redistribution, refuses scripts |
| freepik.com | documented | same as Flaticon |
| 3dmodelhaven.com | documented (have it) | now Poly Haven; ~520 models already fetched |
| kenney.nl | documented (have it) | CC0, refuses scripts → `library/inbox/` |
| mixamo.com | documented (have it) | Adobe login; 235 clips in `library/mixamo/` |
| poly.google.com | dead | shut down 2021; Icosa Gallery is the open successor |
| sketchfab.com | documented | API token needed; CC BY models via the Objaverse mirror |
| threedscans.com | **kept** | no copyright claimed, plain links; 5 gothic scans as GLB |
| turbosquid.com | documented | login, refuses scripts |
| KhronosGroup/glTF | documented (have it) | our format, three's loaders |
| google/draco | documented (have it) | three's DRACOLoader |
| openctm | dead (for three) | loader removed from three; use glTF |
| gltf-viewer.donmccurdy.com | documented | alive, MIT, checking GLBs |
| gltf-vscode | documented | Apache-2.0 editor extension |
| felixturner/bad-tv-shader | **kept** | MIT; vendored + `src/shared/retro/badtv.js` |
| glslsandbox.com | dead | no answer; licence-less shaders |
| jbouny/ocean | learnt | = three's Water.js; nothing to port |
| lo-th/Shader.lab | learnt | no licence; Shadertoy NC licences |
| luruke/magicshader | learnt | no licence; idea rebuilt as `shaderGui` |
| squarefeet/ShaderParticleEngine | **kept** | MIT; shaders vendored, modern `src/shared/particles/` |
| shadertoy.com | documented | NC by default; learn only |
| spector.babylonjs.com | **kept** | MIT devDependency, `?spector` hook |
| webgl2fundamentals.org | documented | BSD-3, the WebGL2 explainer |
| zz85/crayon.js | learnt | MIT; EffectComposer/TSL cover it |
| freesound.org | **kept** (script) | official API + key; CC0/CC BY fetcher |
| zapsplat.com | documented | login, attribution |
| freepbr.com | documented | refuses scripts; own terms; prefer ambientCG |
| nidorx/matcaps | **kept** (library) | no licence → prototyping only; procedural looks ship |
| texturehaven.com | documented (have it) | now Poly Haven; ambientCG covers PBR |
| the five books | documented | pre-r100 APIs; concepts only |
| WebXR-emulator-extension | documented | archived; successor archived too |
| three-devtools | documented | archived; works with no code |
| ShaderEditorExtension | documented | MIT DevTools extension |
| Discord / forum / Slack / Twitter / StackOverflow | documented | Slack needs login; the rest alive |
| audacityteam.org, blender.org | documented | GPL tools, both alive |
| EffectTextureMaker | learnt → **kept** | `src/shared/vfxtex/`, written from the maths |
| photopea.com | documented | proprietary web editor |
| threejs.org/editor | documented | MIT, alive |
| ThreeNodes.js | documented | 2014, historical |
| SolalDR/three-dat.gui | documented | no licence; we use lil-gui |
| vanruesc/postprocessing | documented | now pmndrs, Zlib, r185-compatible; not installed |
| yomotsu/camera-controls | **kept** | MIT dependency + `src/shared/cameracontrols/` |
