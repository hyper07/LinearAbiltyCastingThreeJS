---
name: gothic-kit
description: Use when building anything Gothic, medieval-religious or cathedral-like in this repo for any game or app. It covers cathedrals, churches, chapels, abbeys, basilicas and medieval stone interiors (naves, aisles, piers and columns, pointed arches, rib and star vaults, triforium, clerestory, tracery, rose windows, portals with sculpture, labyrinth floors), stained glass (medallion windows, roses, palettes, glass as textures or emissive maps, coloured sunlight through glass), light shafts and god rays through windows, baked light (vertex baking, ray-traced radiosity, light maps, ambient occlusion in vertex colours), mirror and polished marble floors, chrome and brass, Foucault pendulums, swinging pendulums and clock-like exact pendulum physics, church furnishings (pews, chairs, pulpit, altars, organ, chandeliers, candles, choir gate, doors), organ music and stone-church reverb, camera tours and walk-through viewers, and the physical daylight / AgX look of Pendulum Lab. It draws on Pendulum Lab (src/shared/pendulum, after mrdoob's codevember-2026/18, MIT), catalogued in knowledge/gothic-kit.md, with the API in src/shared/gothic/ and ready GLBs in public/assets/gothic/.
---

# Gothic kit: reuse Pendulum Lab's cathedral, light and pendulum

Pendulum Lab (`/pendulum-lab.html`, `src/shared/pendulum/`) builds Notre-Dame
d'Amiens procedurally, lights it with a ray-traced radiosity bake, and swings
two Foucault pendulums in it. Don't model a cathedral, a vault, a rose window,
stained glass or a pendulum again. Take these.

## 1. Find the piece (cheap)

```bash
npm run kb -- gothic                       # every own.gothic.* record
npm run kb -- stained glass                # own.gothic.glass
npm run kb -- pendulum physics             # own.gothic.physics
npm run kb -- --show own.gothic.assets     # the GLB list
```

Then read only the section of `knowledge/gothic-kit.md` you need:

| § | covers |
|---|---|
| 1 | which modules are pure, portable, WebGPU-bound, or bound to the lab |
| 2 | the cathedral and the kit's plans |
| 3 | furnishings |
| 4 | geometry helpers |
| 5 | materials and stained glass |
| 6 | light: vertex bake, radiosity, sun, sky, probe, mirror, shafts |
| 7 | the pendulum |
| 8 | display transform and post |
| 9 | tour and walker |
| 10 | organ sound |
| 11 | settings |
| 12 | ready assets |
| 13 | checking your work |
| 14 | known issues |

## 2. Three ways to use it

**Ready GLBs: drop them in.** They are in `public/assets/gothic/` (`catalog.json`):
- the whole Amiens cathedral (`cathedral.glb`, 16 MB), with its radiosity bake in the vertex colours;
- every fitting in place (`cathedral-furnishings.glb`);
- a complete small `chapel.glb`;
- a repeatable `nave-bay.glb`;
- wall modules, vaults, piers, tracery and an archway;
- furnishings: organ, high altar, pulpit, portal sculpture and doors, choir gate, chandelier, chairs and more;
- `pendulum.glb`, with a looping "Swing" clip;
- `textures/`: the lab's stained glass as PNGs, its labyrinth floor, tileable ashlar and marble.

Load them with the stock `GLTFLoader` (or `loadGothicAsset(id)`). Light them
with `AmbientLight(catalog.look.ambient)`; add a sun with shadows for warm
patches. Regenerate after changing a builder: `npm run gothic:export` (dev
server up). Pass `GOTHIC_QUERY='?edge=5&lod=5'` for the sizes shipped.

**Portable API (WebGL2): build your own.** Import `src/shared/gothic/index.js`:

```js
import { createCathedral, applyCathedralLook, createFoucaultPendulum, createMirrorFloor, createLightShafts, createCameraTour, cathedralWaypoints, createWalkViewer, createOrganSoundscape } from '../shared/gothic/index.js';
const church = createCathedral({ plan: 'chapel', bays: 3, seed: 2, palette: 'royal' });   // or 'basilica' | 'amiens'
scene.add(church.group);
const look = applyCathedralLook(renderer, scene, { preset: 'daylight', bounds: church.bounds });
scene.add(createMirrorFloor(renderer, { floor: church.meshes.floor, bounds: church.bounds }).mirror);
scene.add(createLightShafts(church.windows, look.toSun).group);
const pendulum = createFoucaultPendulum({ anchor: church.anchors[1], radius: .35, amplitude: 2.6, reflect: true });
scene.add(pendulum.group);   // each frame: pendulum.update(t)
```

The pieces:
- `createArch`, `createVault`, `createPier`, `createTracery`, `createElevation`, `createWindowWall`, `createRoseFront`, `createNaveBay` (geometry);
- `createStainedGlass(palette, seed, { shape })` (CanvasTexture);
- the materials;
- `bakeVertexAO` (CPU light in the vertex colours);
- the pure `physics.js` (`pendulumState`, `foucaultState`, `loopTimingFor`);
- `daylight.js`;
- `SETTINGS`: `LAB`, `LAB_SETTINGS`, `PORTABLE_LOOKS`.

**The lab look (WebGPU): Pendulum Lab's own light on your building.** Import
`src/shared/gothic/tsl.js`:
- `createLabRenderer`;
- `createSky`;
- `createLabFloor` (TSL mirror);
- `createLabMaterials` (the procedural TSL stone, labyrinth marble, glass, oak, brass, chrome);
- `applyCathedralLook(renderer, scene, camera, { sky, baked, glass, materials, bounds, hide })`: radiosity bake, glass-tinted sun shadow, box-projected probe, GTAO, bloom, AgX grade. Call `look.render()` each frame;
- `bakeVertexLight`;
- the lab's `createPendulum`.

Proof: `tools/gothic-export/demo-webgpu.html`.

## 3. Rules

- **The lab must keep looking as it does.** Do not edit `src/shared/pendulum/` to fix things. Add to `src/shared/gothic/` instead. The lab's bake never reaches its materials on r185 (§14): `tsl.js` feeds it correctly through `IrradianceNode`. Use EV100 ≈ 11 there for a bright chapel.
- **Vertex colours carry the light; materials carry the albedo** (glTF multiplies them).
- **The mirror floor.** Keep the overlay's environment reflection low (≈ .25) and its roughness ≥ .3, or it becomes a blue pool. Put the mirror 2 mm under the floor.
- **Vault webs are one-sided** (interior). Building exteriors are plain wall backs.
- **Credit.** Pendulum Lab is mrdoob's codevember-2026/18 "Pendulum", MIT; keep `src/shared/pendulum/LICENSE`. The vendored `RayTracedRadiosity` / `LightMapper` are three.js (MIT). Both are already in `docs/third-party.md`.

## 4. Check the result

1. Screenshot with Playwright (`--use-angle=metal`, plus `--enable-unsafe-webgpu` for WebGPU):
   - `tools/gothic-export/demo.html` (WebGL2);
   - `demo-webgpu.html`;
   - `view.html?ids=…` (the GLBs in a stock viewer).
2. Look at the frames.
3. Run `npm test`; it includes `tests/unit/gothic.test.mjs`.
4. Run `npm run build`.
