# Three.js examples study: objects, effects, lighting, rendering, textures, materials, refraction

What the ~300 official examples at <https://threejs.org/examples/> teach, studied
for this repo (three r0.185, ES modules, WebGL2 games + WebGPU/TSL for new ones —
see [render-quality.md](render-quality.md) for the pipeline decision). Every
example lives at `https://threejs.org/examples/<name>.html` with a screenshot at
`https://threejs.org/examples/screenshots/<name>.jpg` — open the screenshot first,
it is cheaper than the code.

- **Search:** `npm run kb -- refraction`, `npm run kb -- tonemapping`, `npm run kb -- shadow soft`.
- **Companions:** [render-quality.md](render-quality.md) (our tiers, budgets, recipes),
  [visual-study.md](visual-study.md) (HUDs, effects, scene moods), the `game-visuals` skill.

## Contents

1. [How the examples site works](#1-how-the-examples-site-works)
2. [3D objects and effects](#2-3d-objects-and-effects)
3. [Lighting effects](#3-lighting-effects)
4. [Realistic rendering: IBL, tone mapping, post](#4-realistic-rendering-ibl-tone-mapping-post)
5. [Textures](#5-textures)
6. [Materials](#6-materials)
7. [Refraction and water](#7-refraction-and-water)
8. [Example index by topic](#8-example-index-by-topic)

---

## 1. How the examples site works

- The sidebar is generated from `examples/files.json` (categories → example names)
  and `examples/tags.json` (per-example tags: `transmission`, `envmap`, `water`,
  `global illumination`, `anti-aliasing`, …). Filter the site by typing a tag.
- Each example is a single `.html` with an inline `<script type="module">` and an
  importmap to `three` + `three/addons/`. "View source" on the site opens it on
  GitHub (`mrdoob/three.js/blob/master/examples/<name>.html`).
- Names encode the topic: `webgl_*` = WebGL2, `webgpu_*` = WebGPU/TSL, then
  `<topic>_<detail>` (`materials_physical_transmission`, `shadowmap_pcss`,
  `postprocessing_unreal_bloom_selective`). The webgpu twin of most webgl
  examples exists — when a technique matters, compare both.
- **Do:** when a visual problem appears, search the site for the *material or
  effect name* (e.g. "clearcoat", "godrays"), not the look you want. Then read
  §2–§7 below for the decision, and open the example only for the exact snippet.

## 2. 3D objects and effects

**Geometry and shapes** — `webgl_geometries` (every built-in primitive with its
parameters), `webgl_geometry_shapes` / `_extrude_shapes` / `_extrude_splines`
(Shape → ExtrudeGeometry, holes, bevels), `webgl_geometry_nurbs` (NURBS surfaces
from control points), `webgl_geometry_teapot` (Utah teapot, the benchmark mesh),
`webgl_geometry_terrain` (+`_raycast`: heightmap terrain, raycast onto it),
`webgl_geometry_csg` (constructive solid geometry via three-bvh-csg),
`webgl_geometry_convex` (ConvexGeometry from points), `webgl_geometry_text*`
(TextGeometry from fonts), `webgl_geometry_minecraft` (voxel world, merged faces).

**Instancing and batching** — `webgl_instancing_performance` (InstancedMesh vs
merged geometry vs many meshes; the batching/merging lesson),
`webgl_instancing_dynamic` (move instances per frame), `webgl_instancing_morph`
(instanced + morph targets), `webgl_instancing_scatter` (scatter props on
terrain), `webgl_instancing_raycast` (pick instances). WebGPU: `webgpu_meshlets*`
(Nanite-style meshlets: GPU-driven, IBL variant `webgpu_meshlets_ibl`).

**LOD** — `webgl_lod` (THREE.Lod by distance), `webgl_loader_gltf_progressive_lod`
(decimated glTF LODs), `webgl_batch_lod_bvh` (community: batch + LOD + BVH).

**Clipping and cut-aways** — `webgl_clipping` (renderer.localClippingEnabled +
material.clippingPlanes), `_advanced`, `_intersection` (two planes),
`_stencil` (stencil caps so cut walls show a solid section — the apartment
cut-away technique). `webgl_decals` (DecalGeometry: bullet holes, signs,
graffiti projected onto a surface; needs a normal map on the target).

**Lines** — `webgl_lines_fat` (Line2/LineMaterial: width in pixels, the only
correct fat lines), `_raycasting`, `_wireframe`, `webgl_lines_dashed`.

**Animation** — `webgl_animation_keyframes` (clip player, crossfade),
`webgl_animation_skinning_blending` / `_additive_blending` / `_ik` / `_morph`,
`webgl_animation_multiple`, `webgl_animation_walk`. (Full character knowledge:
the `character-motion` skill.)

**Interaction and picking** — `webgl_interactive_cubes*` (raycast + highlight),
`webgl_interactive_lines` / `_points` / `_buffergeometry` / `_voxelpainter`,
`webgl_raycasting_points`, `misc_boxselection`, `misc_controls_*` (orbit, map,
transform gizmo, fly, pointerlock, arcball, trackball).

**Physics and volumes** — `physics_ammo_break` (fracture), `_cloth`, `_rope`,
`_terrain`, `_volume`, `physics_rapier_character_controller` /
`_vehicle_controller` / `_joints`; `webgl_volume_cloud` / `_perlin` /
`_instancing` (raymarched volumes), `webgpu_volume_fire` / `_caustics` /
`_cloud`; `webgpu_particles` (fire), `webgpu_sprites`.

**Do:**
- Repeated props → one `InstancedMesh` (set matrices once, `instanceMatrix.needsUpdate`
  only when moving); static merge only when nothing ever moves.
- Big scenes → `LOD` or glTF progressive LOD; terrain → heightmap + raycast;
  cut-aways → clipping planes + stencil caps (apartment-study §5).
- Surface marks → `DecalGeometry`, not extra meshes. Fat lines → `Line2`.
- Many dynamic lights → WebGPU `webgpu_lights_clustered` pattern (§3).

## 3. Lighting effects

**Physical lights and units** — `webgl_lights_physical` is the reference: light
intensity in **lux** with presets (400 lx sunrise/sunset … 50000 lx direct sun),
`PointLight(color, intensity, distance, decay = 2)` (physical inverse-square
decay), `HemisphereLight` at 0.02 as fill, `ReinhardToneMapping` with
`toneMappingExposure = pow(exposure, 5)` for very bright scenes, texture
`anisotropy = 4` on floor maps. `webgl_lights_sunlight` (DirectionalLight sun +
Sky), `webgl_lights_spotlight(s)` (SpotLight target, penumbra, decay),
`webgl_lights_rectarealight` (RectAreaLight + `RectAreaLightUniformsLib.init()` —
soft window/softbox light, Standard/Physical materials only),
`webgl_lights_hemisphere` (sky/ground gradient fill).

**Global illumination via probes** — `webgl_lightprobe(s)`, `_complex`,
`_sponza`: `LightProbe` with spherical-harmonic coefficients carries indirect
diffuse light so interiors get bounce without re-rendering GI. WebGPU twins
exist; `webgpu_lights_ies_spotlight` adds IES profile textures (real lamp
photometry), `webgpu_lights_projector` projects a texture like a slide,
`webgpu_lights_selective` lights subsets, `webgpu_volume_lighting*` does
volumetric shafts (+`_rectarea`, `_traa`). `webxr_ar_lighting` estimates light
from the camera in AR.

**Shadows** — the family worth knowing:
- `webgl_shadowmap` — basic PCFSoftShadowMap setup, `shadow.mapSize`,
  `shadow.camera` frustum fitting, `bias` / `normalBias`.
- `webgl_shadowmap_pcss` — **percent-closer soft shadows**: custom depth material
  + shader that searches for blockers (Poisson disk) and widens the filter
  radius with blocker distance → penumbra grows away from the contact. The
  quality step up from PCF.
- `webgl_shadowmap_vsm` — variance shadows, blur-able, few artifacts at distance.
- `webgl_shadowmap_csm` — **cascaded** shadow maps: one DirectionalLight, N
  frustums, near cascades dense — the outdoor terrain answer.
- `webgl_shadow_contact` — contact hardening look; `webgl_shadowmap_pointlight`
  (cube shadows), `_performance`, `_progressive`, `_viewer`;
  `webgpu_shadowmap_array` (tiled array shadows for many lights).
- Scene lighting recipe used across examples: `AmbientLight(0xaaaaaa, 3)` or
  hemisphere fill + one `DirectionalLight(0xf0f6ff, 4.5)` with a tight fitted
  shadow camera (`shadow.camera.far = 20` in PCSS).

**Do:**
- One shadowed sun + IBL environment (§4) is the base; ambient-only looks flat
  (render-quality §2.1). Physical lights: `decay = 2`, intensity in candela/lux
  scale, exposure tuned — not intensity 1 everywhere.
- Soft interiors → RectAreaLight; many small lights → clustered (WebGPU) or
  bake lightmaps (`webgpu_materials_lightmap`).
- Outdoor scale → CSM; hero softness → PCSS or contact shadows; fit
  `shadow.camera` to the action or everything blinks.
- Interiors with bounce → LightProbe SH, or SSGI on WebGPU.

## 4. Realistic rendering: IBL, tone mapping, post

**Image-based lighting** — `webgl_materials_envmaps_hdr`: `HDRLoader` →
`PMREMGenerator.fromEquirectangular()` → `scene.environment`; PMREM pre-filters
the map into a roughness mip chain so every roughness reflects correctly.
Variants: `_exr` (EXR float), `_groundprojected` (project env onto a ground
plane so the horizon matches), `_fasthdr` (KTX2/Basis compressed HDR),
`webgl_materials_cubemap_dynamic` / `_render_to_mipmaps` (render the scene to a
cube target as its own environment), `webgl_pmrem_equirectangular` /
`_cubemap` / `_test`, `webgpu_pmrem_scene` (scene → env map). The ocean example
does it live: `Sky` addon → `pmremGenerator.fromScene(sceneEnv)` →
`scene.environment`, and the same sun vector drives sky + water + light.
17 CC0 HDRIs are already in `library/` (`npm run kb -- hdri`).

**Tone mapping** — `webgl_tonemapping` compares all six: `Linear`, `Reinhard`,
`Cineon`, `ACESFilmic`, `AgX`, `Neutral`, with an exposure slider. Choice per
mood (render-quality §2.2): ACESFilmic for filmic cinematic scenes (car,
clearcoat, transmission examples all use it, exposure 0.85–1.25), AgX for
saturated colour that must not go neon, Neutral for UI-true kids' games.
Set it **once** on the renderer; `outputColorSpace` is sRGB by default.

**Post-processing, WebGL2** — `webgl_postprocessing` (EffectComposer basics),
`unreal_bloom` (threshold/strength/radius) and **`unreal_bloom_selective`**
(the important recipe: a bloom **layer**, non-bloom materials swapped to black,
bloom rendered to a `HalfFloatType` target, then a custom shader adds
`base + bloomTexture * strength` — bloom only on what should glow),
`gtao` / `sao` / `ssao` (ambient occlusion), `ssr` (screen-space reflections),
`dof` / `dof2` (BokehPass depth of field), `fxaa` / `smaa` / `ssaa` / `taa`
(anti-aliasing), `3dlut` (colour-grading LUT), `godrays`, `outline`,
`masking`, `glitch`, `pixel`, `transition`, `afterimage`, `backgrounds`,
`procedural`, `rgb_halftone`, `sobel`. Note `webgl_shaders_ocean` uses the newer
`renderer.setEffects([bloomPass])` shortcut instead of a manual composer.

**Post-processing, WebGPU/TSL** — `RenderPipeline` + display nodes:
`postprocessing_bloom` / `_emissive` / `_selective`, `ao` (GTAO), `ssgi`
(screen-space GI, +`_ballpool`), `dof`, `motion_blur`, `ca` (chromatic
aberration), `anamorphic`, `lensflare`, `godrays`, `traa` / `taa` /
`upscaling_taau` / `upscaling_fsr1`, `fog` (volumetric raymarched), `3dlut`,
`sss` (contact shadows), `retro`, `difference`, `radial_blur`, `masking`.

**Do:**
- Realism order of value (render-quality §2): IBL + one sun → tone mapping +
  exposure → AO → fitted soft shadows → AA → selective bloom → fog/grade.
- Bloom only on emissive/bright things: selective layer (WebGL2) or emissive
  MRT (WebGPU). Whole-scene bloom washes the frame.
- Huge scenes (terrain, ocean at 10000 units) → logarithmic depth buffer
  (`webgl_camera_logarithmicdepthbuffer`) or z-fighting wins.
- Grade with a 3DLUT once the look is right; do not fight it in materials.

## 5. Textures

**Channels and maps** — `webgl_materials_channels` (normal + depth + RGBA
packing in one texture), `normalmap` (+`_object_space`), `bumpmap`,
`displacementmap` (needs segments), `matcap`, roughness/metalness/ao/emissive
maps (`webgl_lights_physical` loads `hardwood2_roughness.jpg` etc. — the PBR
channel set). `webgl_decals` needs the target's normal map.

**Filtering and quality** — `webgl_materials_texture_filters` (min/mag filter,
Linear vs Nearest — the pixel-art switch), `texture_anisotropy`
(`texture.anisotropy = renderer.capabilities.getMaxAnisotropy()` for ground
planes seen at a glancing angle), `texture_manualmipmap`,
`texture_partialupdate` (update one region — dynamic textures),
`texture_rotation`, `texture_canvas` / `_html` (Texture from canvas/DOM),
`materialx_noise` (procedural noise textures), `webgpu_procedural_texture`.

**Formats** — HDR: `webgl_loader_texture_hdr` (RGBE), `_exr` (float),
`_ultrahdr` (jpg_ultrahdr). Compressed/GPU: `webgl_loader_texture_ktx` /
`_ktx2` (Basis — the mobile answer; `envmaps_fasthdr` shows KTX2 HDR env),
`_dds`, `_pvrtc`, plus `webgl_loader_texture_tga` / `_tiff` / `gltf_avif` /
`texture_lottie`. `misc_uv_tests`, `webgl_texture2darray*` (array textures,
layer update), `webgl_texture3d*` (3D/volume textures). Video:
`webgl_materials_video` / `_webcam`.

**Do:**
- Colour maps (`map`, `emissiveMap`) → `SRGBColorSpace`; data maps (roughness,
  metalness, normal, ao) stay linear (default). One of the classic wrong-look bugs.
- Ground/floor at a glancing angle → anisotropy max; pixel art → NearestFilter,
  everything else Linear + mipmaps (auto).
- Mobile/many textures → KTX2/Basis; huge dynamic textures → partial update,
  never re-upload whole.
- Tiling → `RepeatWrapping` + `repeat.set(u, v)`; clamp edges otherwise.

## 6. Materials

**MeshPhysicalMaterial — the realistic surface kit.** Each example isolates one
extension (all exist as glTF `KHR_materials_*` too):

| Look | Example | Key parameters |
| --- | --- | --- |
| Glass, gems, water volume | `webgl_materials_physical_transmission` (+`_alpha`), `webgpu_materials_transmission` | `transmission: 1`, `ior: 1.5`, `thickness`, `attenuationColor/Distance`, `specularIntensity/Color`; `renderer.transmissionResolutionScale` trades quality for speed |
| Car paint | `webgl_materials_car`, `webgl_materials_physical_clearcoat` | paint: `metalness 1, roughness 0.5, clearcoat 1, clearcoatRoughness 0.03`; chrome: `metalness 1, roughness 0.5` white; glass: `transmission 1`; + `clearcoatNormalMap/Scale` for scratches |
| Brushed metal, hair | `webgl_loader_gltf_anisotropy` | `anisotropy`, `anisotropyRotation`, `anisotropyMap` |
| Fabric, velvet, plush | `webgl_loader_gltf_sheen` | `sheen`, `sheenColor`, `sheenRoughness`, `sheenRoughnessMap` |
| Soap bubble, oil slick | `webgl_loader_gltf_iridescence` | `iridescence`, `iridescenceIOR`, `iridescenceThicknessRange/Map` |
| Rainbow fire in glass | `webgl_loader_gltf_dispersion` | `dispersion` (with transmission) |
| Skin, wax, marble | `webgl_materials_subsurface_scattering`, `webgpu_materials_sss` | SSS approximation (translucency + derivatives) |
| Toon / cel | `webgl_materials_toon`, `webgpu_materials_toon` | `MeshToonMaterial` + gradient map |
| Stylized pre-lit | `webgl_materials_matcap` | `MeshMatcapMaterial` — lighting baked in the matcap |

**The car example is the realistic-rendering checklist**: HDR environment
(`venice_sunset_1k.hdr`, `EquirectangularReflectionMapping`), ACESFilmic at
exposure 0.85, the three material recipes above, ground with env reflections.

**Blending and cut-outs** — `webgl_materials_blending` (+`_custom`: transparent
sort-order pitfalls), `alphahash` (alpha-hashed dithered cut-out — foliage and
fences with **no** transparency sorting problems; also `webgpu_materials_alphahash`),
`wireframe`. `webgl_materials_modified` — `onBeforeCompile` injection into a
standard material (the WebGL2 way to customise PBR without writing a shader).

**Loaders and node materials** — `webgl_loader_gltf` (+`_variants`,
`_instancing`, `_compressed` Draco/Meshopt, `_animation_pointer`),
`webgl_loader_3mf_materials`, `_usdz`. WebGPU: `webgpu_materials` (TSL node
materials), `node_instance` (shared uniforms across instances), `arrays`
(material groups), `retroreflection`, `lightmap`, `envmaps_bpcem`,
`loader_materialx` (Adobe MaterialX). `DebugEnvironment`
(`three/addons/environments/DebugEnvironment.js`) is the quick studio env for
material tests.

**Do:**
- Pick the surface first (§6 table), then its parameters — glass is
  transmission + ior + thickness, **not** opacity; paint is clearcoat, not
  low roughness.
- Transmission needs something behind the glass and an environment to refract;
  pair it with `thickness`/`attenuationColor` for tinted depth.
- Foliage, fences, chain-link → alphaHash (or alphaTest), never transparent
  sorting. Plush/cloth characters → sheen (render-quality §6).
- Custom tweaks to PBR → `onBeforeCompile` (WebGL2) or TSL node material
  (WebGPU), not a full `ShaderMaterial` rewrite.

## 7. Refraction and water

**Three refraction routes, pick by need:**

1. **Physical transmission** (`webgl_materials_physical_transmission`,
   `webgpu_materials_transmission`, `webgl_loader_gltf_dispersion`): real
   refraction through a volume — `transmission: 1`, `ior` (1.5 glass, 1.33
   water, 2.4 diamond), `thickness` + `attenuationColor` for tint, `dispersion`
   for rainbow edges. Renders the scene to a transmission target
   (`transmissionResolutionScale` to tune cost). Use for glass objects, gems,
   bottles, bubbles.
2. **Cube-map refraction** (`webgl_materials_cubemap_refraction`): Phong/Basic
   material with `envMap` + `refractionRatio` (0.98–0.985) + `reflectivity` —
   cheap fake refraction of a static environment; `_cubemap_dynamic` /
   `_render_to_mipmaps` refresh it live. Use for marbles, crystals, cheap glass.
3. **Refractor / screen-space** (`webgl_refraction`, `webgpu_refraction`):
   the `Refractor` addon (`three/addons/objects/Refractor.js` +
   `WaterRefractionShader`) renders the scene below a plane into a target and
   distorts it with a **dudv map** (`waterdudv.jpg`, RepeatWrapping) — planar
   water/glass refraction with flow. WebGPU does it in TSL with
   `viewportSharedTexture` + `screenUV` + `texture()` sampling the frame behind.

**Water surfaces:**
- `webgl_shaders_ocean` — the `Water` addon (`three/addons/objects/Water.js`):
  `waternormals.jpg` (two scrolling normal maps), `sunDirection`, `waterColor`,
  `distortionScale`, `size`; combined with the `Sky` addon (rayleigh 2,
  mieCoefficient 0.025, mieDirectionalG 0.8, cloudCoverage/Density/Elevation),
  PMREM `fromScene` for the environment, `UnrealBloomPass(threshold 0,
  strength 0.1, radius 0)` for sun glint, ACESFilmic exposure **0.1** (the sky
  is HDR-bright).
- `webgpu_water` — `Water2Mesh` (`three/addons/objects/Water2Mesh.js`):
  `color`, `scale`, `flowDirection` (Vector2), `normalMap0/1` (RepeatWrapping);
  `renderOrder = Infinity`; RenderPipeline + `bloom()` node; exposure 0.5.
- `webgpu_ocean` — TSL ocean + bloom; `webgpu_compute_water` — GPGPU
  ping-pong wave simulation; `webgpu_backdrop_water`; `webgpu_caustics` /
  `webgpu_volume_caustics` — caustic light patterns (pools, seabed).
- Still mirrors: `webgl_mirror` / `webgpu_mirror` (`Reflector` — planar
  reflection, no refraction).

**Do:**
- Glass **object** → transmission (route 1). Water **plane** → Water/Water2Mesh
  with two scrolling normal maps + sun direction + env from PMREM. Static
  mirror → Reflector. Marble → cube-map refractionRatio (route 2).
- Water always needs: normal map (RepeatWrapping), a sun/light direction, and an
  environment to reflect — three ingredients, never one.
- Bright sky scenes → low exposure (0.1–0.5) + ACESFilmic, or everything
  blows out; bloom threshold 0 with tiny strength for sun glint only.
- Caustics under water surfaces → `webgpu_caustics` pattern (projected
  animated caustic texture), not per-pixel ray tracing.

## 8. Example index by topic

Fast lookup — name → what it teaches (all under
`https://threejs.org/examples/<name>.html`):

- **Objects/effects:** `webgl_geometries`, `webgl_geometry_csg`,
  `webgl_geometry_terrain`, `webgl_instancing_performance`, `webgl_lod`,
  `webgl_clipping_stencil`, `webgl_decals`, `webgl_lines_fat`,
  `webgl_animation_skinning_blending`, `webgl_animation_keyframes`,
  `physics_rapier_character_controller`, `physics_ammo_cloth`,
  `webgpu_meshlets_ibl`, `webgl_volume_cloud`.
- **Lighting:** `webgl_lights_physical` (lux), `webgl_lights_rectarealight`,
  `webgl_lights_spotlight`, `webgl_lights_hemisphere`, `webgl_lightprobes_sponza`
  (GI), `webgpu_lights_clustered_city` (many lights), `webgpu_lights_ies_spotlight`,
  `webgl_shadowmap_pcss` (soft), `webgl_shadowmap_csm` (outdoor),
  `webgl_shadowmap_vsm`, `webgl_shadow_contact`, `webgpu_shadowmap_array`.
- **Realistic rendering:** `webgl_materials_envmaps_hdr` (IBL/PMREM),
  `webgl_materials_envmaps_groundprojected`, `webgl_pmrem_equirectangular`,
  `webgl_tonemapping` (all six), `webgl_postprocessing_unreal_bloom_selective`,
  `webgl_postprocessing_gtao`, `webgl_postprocessing_ssr`,
  `webgl_postprocessing_dof2`, `webgl_postprocessing_3dlut`,
  `webgl_postprocessing_godrays`, `webgpu_postprocessing_ssgi`,
  `webgpu_postprocessing_traa`, `webgpu_postprocessing_bloom_emissive`,
  `webgl_camera_logarithmicdepthbuffer`.
- **Textures:** `webgl_materials_channels`, `webgl_materials_normalmap`,
  `webgl_materials_texture_anisotropy`, `webgl_materials_texture_filters`,
  `webgl_materials_texture_partialupdate`, `webgl_loader_texture_ktx2`,
  `webgl_loader_texture_hdr`, `webgl_loader_texture_exr`,
  `webgl_materials_video`, `webgl_texture3d`, `webgpu_procedural_texture`.
- **Materials:** `webgl_materials_car` (the checklist),
  `webgl_materials_physical_transmission`, `webgl_materials_physical_clearcoat`,
  `webgl_loader_gltf_sheen`, `webgl_loader_gltf_iridescence`,
  `webgl_loader_gltf_anisotropy`, `webgl_loader_gltf_dispersion`,
  `webgl_materials_subsurface_scattering`, `webgl_materials_toon`,
  `webgl_materials_matcap`, `webgl_materials_alphahash`,
  `webgl_materials_blending_custom`, `webgl_materials_modified`
  (onBeforeCompile), `webgpu_materials` (TSL).
- **Refraction/water:** `webgl_materials_physical_transmission`,
  `webgl_materials_cubemap_refraction`, `webgl_refraction` (Refractor + dudv),
  `webgpu_refraction` (TSL screen-space), `webgl_shaders_ocean` (Water + Sky +
  PMREM + bloom), `webgpu_water` (Water2Mesh), `webgpu_ocean`,
  `webgpu_compute_water`, `webgpu_caustics`, `webgl_mirror`.