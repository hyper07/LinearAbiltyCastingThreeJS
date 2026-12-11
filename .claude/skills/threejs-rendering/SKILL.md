---
name: threejs-rendering
description: Use when choosing three.js techniques for how a 3D scene is rendered in this repo — 3D objects and effects (geometry, instancing, LOD, clipping/cut-aways, decals, physics, volumes), lighting effects (physical lights, RectAreaLight, light probes, soft/PCSS/CSM shadows), realistic rendering (HDRI/PMREM image-based light, tone mapping, bloom/AO/SSR/DOF post), textures (PBR channels, colour spaces, KTX2, anisotropy), materials (MeshPhysicalMaterial: transmission glass, clearcoat paint, sheen, iridescence, anisotropy, SSS, toon) and refraction/water (transmission, Refractor, Water/Water2Mesh, ocean, caustics, mirrors). Draws on the studied ~300 official examples of threejs.org/examples in knowledge/threejs-examples-study.md.
---

# Three.js rendering: the official examples, studied

The user wants scenes that look like engine renders, built with three.js
(r0.185). The official examples site (<https://threejs.org/examples/>, ~300
examples, WebGL2 + WebGPU twins) is the reference library; this repo has already
studied it so the decision happens in a text file, not in a browser. Learn the
technique; never copy an example's scene, colours or UI.

## 1. Find the knowledge (cheap)

```bash
npm run kb -- refraction water        # refraction routes + water addons
npm run kb -- tonemapping bloom       # realistic rendering recipe
npm run kb -- shadow soft pcss        # which shadow technique
npm run kb -- clearcoat sheen glass   # material parameters per surface
npm run kb -- ktx2 anisotropy         # texture quality/format
npm run kb -- instancing lod          # objects at scale
```

Then read only the section a record names of `knowledge/threejs-examples-study.md`:
§1 how the examples site works (files.json/tags.json, screenshots at
`examples/screenshots/<name>.jpg`) · §2 3D objects and effects · §3 lighting
effects and shadows · §4 realistic rendering (IBL/PMREM, tone mapping, post) ·
§5 textures · §6 materials (the surface → parameter table) · §7 refraction and
water (three routes) · §8 example index by topic.

Companions: `knowledge/render-quality.md` (our tiers, budgets, the WebGL2 vs
WebGPU decision — read it first when starting a new game), the `game-visuals`
skill (HUD, effects, moods), `knowledge/assets-guide.md` (models and the 17
CC0 HDRIs in `library/`).

## 2. Open the example only for the snippet

When a section names an example and you need its exact code:
`https://threejs.org/examples/<name>.html` (one file, inline module script,
importmap to `three` + `three/addons/`). Check the screenshot first:
`https://threejs.org/examples/screenshots/<name>.jpg`. Prefer the `webgpu_*`
twin for new games, the `webgl_*` twin for the existing WebGL2 games.

## 3. Rules to apply

- **Realistic base, every scene:** HDRI environment through `PMREMGenerator` as
  `scene.environment` + **one** shadowed `DirectionalLight` sun + tone mapping
  set once (ACESFilmic filmic, AgX saturated, Neutral for kids' UI) + exposure
  tuned. Ambient-only light is what makes a scene look flat.
- **Pick the material by surface, not by taste** (§6 table): glass =
  transmission + ior + thickness (never opacity), car paint = clearcoat, plush
  and velvet = sheen, brushed metal = anisotropy, foliage = alphaHash.
- **Refraction: three routes** (§7) — transmission for glass objects,
  cube-map `refractionRatio` for cheap marbles, `Refractor`/dudv or TSL
  screen-space for flowing planes. Water always needs normal map + sun
  direction + environment; still mirrors use `Reflector`.
- **Shadows:** fit `shadow.camera` to the action; PCSS/contact for hero
  softness, CSM for outdoor scale; many lights → clustered (WebGPU) or
  lightmaps.
- **Post is a stack, in order of value** (§4): AO → fitted soft shadows → AA
  (SMAA/TRAA) → **selective** bloom (emissive only) → fog → 3DLUT grade.
- **Textures:** colour maps sRGB, data maps linear; max anisotropy on glancing
  ground; KTX2/Basis for mobile; mipmaps on, NearestFilter only for pixel art.
- **Scale:** InstancedMesh for repeated props, LOD for distance, logarithmic
  depth buffer for huge scenes, clipping planes + stencil caps for cut-aways.
- **Pipeline:** existing WebGL2 games keep GLSL/`onBeforeCompile`; new games
  start on `WebGPURenderer` + TSL (render-quality §1, §3).

## 4. Check the result

Open the page (dev server), take a screenshot with Playwright and compare it
with the example's screenshot named in the section you used: material response
to light, shadow softness, bloom selectivity, water/refraction readability.
Fix what doesn't match before reporting. Then `npm test` and `npm run build`
when the work lands in a game.

## 5. The proof page

`/pendulum-lab.html` + `src/shared/pendulum/` is this skill working end to end:
a codevember-style experiment (two chrome pendulums in a procedural Gothic
cathedral, after mrdoob's codevember 2026/18) that exercises the whole chain —
`SkyMesh` → PMREM environment, one shadow-casting sun on a shared `SUN_DIR`,
a TSL `reflector` mirror floor, canvas stained glass with `emissiveMap`,
additive light shafts, ACESFilmic + fog, tour/walk controls. Two traps it
taught, worth remembering:

- **The mirror floor needs its sky specular tamed.** A glossy node material
  (roughness ≤ 0.2) over a reflector turns the floor into a blue pool at
  grazing angles — the environment's Fresnel specular, not the reflection.
  Keep `envMapIntensity` ≈ 0.25 and roughness ≈ 0.3, and let the reflector
  node carry the reflection (`colorNode = mix(stone, reflector, 0.65)`).
- **`WebGPURenderer` needs the page's canvas.** Pass `{ canvas }` (or prepend
  `renderer.domElement`); otherwise it draws into a detached canvas and the
  page shows its background — the scene renders, the screenshot is black.

Its parts are catalogued for reuse in the `gothic-kit` skill
(`knowledge/gothic-kit.md`, `src/shared/gothic/`). On r185 the lab's vertex
bake never reaches its materials (`main.js` returns the raw node from
`setupLightMap`; wrap it in `IrradianceNode` — `gothic/tsl.js` does), so the
lab's interior is sun + probe + GTAO only. Kept as is so the page looks as
before; see the guide's known issues.

`window.pendulumLab` exposes renderer/scene/camera for probes; `?webgl=1`
forces the WebGL2 backend. Unit tests for the pure maths:
`tests/unit/pendulum.test.mjs`.