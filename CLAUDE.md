# Working in this repo

## Look before you build

A lot is already here to reuse: 244 pixel effects, 22 ready 3D kits, 223 scene
recipes, shader and rig templates, 41 techniques from other games, our own
modules, and 3,422 low-poly models to fetch. **Search first — it costs a few
lines, not a file read:**

```bash
npm run kb -- pixel explosion          # anything (not models)
npm run kb -- tank --models            # 3D models
npm run kb -- fog --kind technique     # one kind (npm run kb -- --kinds lists them)
npm run kb -- --show tech.flowfield    # the full record, with its file path
```

Open only the file the chosen record points to. Details: [docs/knowledge-base.md](docs/knowledge-base.md).

- How a game looks (HUD, skill bars, effects, menus, scene mood, render quality, cute kids' characters): the `game-visuals` skill — `knowledge/visual-study.md` (295 studied screenshots in `images/`, never committed) and `knowledge/render-quality.md`.
- Three.js rendering techniques from the ~300 official examples at threejs.org/examples (3D objects and effects, lighting and shadows, realistic rendering / IBL / tone mapping / post, textures, materials, refraction and water): the `threejs-rendering` skill — `knowledge/threejs-examples-study.md`. Its proof page: `/pendulum-lab.html` + `src/shared/pendulum/` — a near-verbatim port of codevember 2026 / 18 "Pendulum" (mrdoob): two Foucault pendulums (exact elliptic-function solution, precessing swing planes) in a procedural Notre-Dame d'Amiens, ray-traced-radiosity light baked into the vertices, mirror floor, GTAO, a ~4-minute camera tour, an organ soundscape; WebGPU + TSL on three r185 (RayTracedRadiosity/LightMapper vendored under `addons/`; `denoise()` and the light-map feed adapted to r185's APIs).
- Ambient first-person games (a rainy-woods walk with a seven-wisp hunt, synthesised rain/wind/thunder, pointer-lock walking, a win state where the rain stops): `/rainy-woods.html` + `src/shared/woods/`, after rainyworlds.com — the platform hosting a whole little game: seeded forest layout, instanced rain curtains (the WebGPU backend ignores `PointsMaterial` size, so rain is instanced cylinders), WebAudio rain/wind/thunder, quality menu.
- Codevember-style experiment (a rigged hummingbird perched on a swaying branch, every feather lofted procedurally and shaded with thin-film iridescence, plus a behaviour state machine — preen, forage, ruffle, blink, gaze, flee — and a settings panel): `/feather-lab.html` + `src/shared/feather/`, after ttillberg's codevember 2026 / 12 "Feather". The one `src/shared` scene in TypeScript (Vite strips the types) on the WebGL2 renderer, not WebGPU.
- Cozy third-person exploration game (a straw-hat boy walking a procedural low-poly seaside suburb — jump, orbit camera, five postcards to find): `/summer-afternoon.html` + `src/shared/summer/`, after vlucendo's summer-afternoon.vlucendo.com. WebGL2 with the examples' bloom + bokeh post chain; every mesh, animation and sound is procedural (no asset files).
- Scroll-driven story (Lusion's "My Little Storybook": a bird family crossing the river through a stylised watercolour nature — hills, a river with white stones, 22k wind-swayed instanced grass blades, flower meadows; the wheel drives one progress value that both the camera keyframes and the bird family read): `/storybook.html` + `src/shared/storybook/`, after exp-my-little-storybook.lusion.co. WebGL2, procedural meshes and synthesised sound.
- Voxel town tour (haru-ni.net's Kagoshima game-factory corporate site: their draco-compressed `world.glb` + `sakura.glb` in `public/haruni/`, a pastel sky, 700 instanced falling petals with click bursts, and a scroll-driven camera flying the town by fractions of its bounding box): `/haruni.html` + `src/shared/haruni/`. The one `src/shared` scene that loads GLB assets; DRACOLoader from the three examples.
- Voxel office with speech-bubble hotspots (haru-ni.net/recruit: the factory's office floor inside their `world.glb` — desks, monitors, the chart whiteboard, the sofa, the voxel crew — seen from the reference's dollhouse corner; four projected bubbles fly the camera and open bilingual section cards; drag-look and wheel-dolly about a damped base pose; office soundscape of room tone, keyboard clacks and paper): `/recruit.html` + `src/shared/recruit/`. Reuses `public/haruni/` and `src/shared/haruni/world.js`'s sky/lights; the room's world coordinates came from probing the GLB (28 merged meshes, the office at x 16–25, z −16…−8, floor y 12.6).
- Open-island driving game (Bayline: one hub with open road / races / missions / challenges and a persistent achievements panel, and an island behind it — a heightfield with a bay, a city plateau and a closed road spline draped over it, a coral car with the racing kit's arcade drift maths, gems on the road, tinted skies per drive — day / dusk / sunset / night / canyon): `/bayline.html` + `src/shared/bayline/`. The hub's card art is canvas-painted; the achievements persist in localStorage.
- Clay platformer (Clay Canyon: a side-view platformer of modelling clay — run and jump the canyon mesas, ride a pendulum rope-swing over the chasm, hold E by a mound to knead the clay into a ramp that stays, gather beads and secret flowers to the goal flag): `/claycanyon.html` + `src/shared/claycanyon/`. One procedural clay texture (mottling + fingerprint dents) on rounded boxes and hand-rolled blobs carries the whole look; WebGL2, synthesised audio, hint cards and a clay-heart HUD.
- Weather diorama (Pocket Weather, `official:pocket-weather`: a 62×44 island standing open on a table (the brass-and-glass case and the plinth are built but hidden: case.js setOpen / base) — jagged stepped peaks, a waterfall — one sheet on a projectile arc in a worn hollow (world.js FALL), glassy tongue, white water, fraying strands, a plunge-foam ring, freezing to fluted ice with growing 3-D icicles; lake ice of cracked plates, black ice and drifts, the boat held fast, a river to a lake cut open at the front glass, a log cabin of grained logs with ringed, split ends (cabin.js wood shading from each part's own uv), jetty and rowboat; the hand grabs, flings, squeezes (rain) and shakes (lightning) clouds and drags the sun or moon; tools for wind (a local 2-D air fluid, air.js: strokes push the air only where they go, with white wind wisps; plants, rain, snow, clouds and leaves read it), condensing clouds and brushing fog; the hand rustles, shakes (snow/rime, leaves, petals or dust fall) and bends trees; a season ring, thermometer and day clock drive a climate with a wet/snow/mist field, freezing water, aurora and rainbow; rain above 0 °C on the thermometer, snow below, which settles lightly and melts when it warms; polyfork animals wander, shelter and flee; fish, birds, butterflies, fireflies, falling leaves): `/weatherglass.html` + `src/shared/weatherglass/` (world, terrain, water, vegetation, cabin, case, sky, climate, clouds + cloudvol (ray-marched volume clouds), precip (rain/snow/hail with a melting layer, sheets, splashes), fog, air, life, camera (whole-case fit, views, move pad), render, ui, game). Every surface is procedural GLSL noise on MeshStandardMaterial; only the animals are models (`public/models/animals/`, CC BY 4.0, credited in the page).
- Endless drive (slowroads.io: a seeded procedural road in a rolling window — ribbon, undulating shoulders with per-biome vertex colours, recycled instanced scenery — an arcade car, a chase/hood camera, a day-night sky and biomes every 900 m; the URL hash works as a share seed): `/slowroads.html` + `src/shared/slowroads/`. WebGL2, procedural, synthesised engine/wind audio.
- Ocean fan game (wind-waker-threejs.com, Robin Payot's Wind Waker ocean: a custom cel-banded sea shader with patchwork cells, a drifting foam web and a boat wake, palm isles and rocky isles with huts and watchtowers, collectible rupees, a red-hulled skiff — swirl sail, Link and the bow bird — that rides the same wave function on the CPU, a compass HUD and the site's two modes — Explore / a timed Rupee's Game): `/windwaker.html` + `src/shared/windwaker/`. WebGL2 with a ShaderMaterial sea; the only custom GLSL sea in the repo.
- Brand story (Kokuyo's 120th anniversary "Curiosity is Life": a scroll-driven flight over a paper world — five brand-coloured isles, a hexagonal-pencil forest, 240 curled instanced notebook pages, an origami flock — whose colour chips recolour the whole world, as the site's own chips tint its scene): `/curiosity.html` + `src/shared/curiosity/`. WebGL2, procedural, synthesised marimba audio.
- Character movement (dances, celebrations, emotes, idles, retargeting onto plush/chibi bodies, beat-synced routines): the `character-motion` skill — `knowledge/motion-study.md`, `src/shared/motion/`.
- Apartments and units with real layouts (floor plans, cut-away floors, level switcher, unit pins and cards, m²/평 and 전용/공급 areas, furniture placement, plan pictures → vectors): the `apartment-builder` skill — `knowledge/apartment-study.md`, `src/shared/apartment/`.
- Electronics (3D components, circuit simulation, breadboard builder, EE lessons): the `circuit-lab` skill — `knowledge/circuit-lab.md` and 125 parts in `knowledge/circuit-components.json`.
- Pixel art: `src/pixel/art.js` (ramps, `shadeSprite` — use `scale: 4` for quality, dither, pixel-perfect canvas), `src/pixel/fx.js` (`playFx(id)`), `src/pixel/post.js` (`pixelPass` for 3D scenes), rules in `knowledge/pixel-art-guide.md`.
- `vendor/` is other people's code with its licence beside it: read and adapt it, keep the LICENSE files, credit in `docs/third-party.md`.
- `library/` (downloaded models), `data/`, `source/` and `.env` are never committed.

## Checks

`npm test` (unit), `npm run build`, `BASE_URL=http://127.0.0.1:5173/ npm run test:e2e` with the dev server up.

Server code is hot in `npm run dev`: a save under server/ swaps the API routes in place (server/dev/hotServer.js,
routes in server/dev/routes.js) — no restart, sockets kept. Live sockets (realtime, fps, mmo) and server/db wait
for a restart (`r` in the dev server). Never import server modules into vite.config.js statically — that brings
back a full restart on every server save.

Game packages (`games/<shortcode>/`, Kickrani = `g_cv2yrhrpv2`; each has a README file map — read it
first): work on one game with `npm run game:dev -- <game>` (straight into its draft),
`npm run game:test -- <game>` (its unit tests only) and `npm run game:smoke -- <game>` (one short
headless load). New game: `npm run game:create -- --title "…"`. Players get the production release
until an admin deploys (`npm run game:changes` / `game:deploy` / `game:rollback`;
docs/platform-architecture.md "Game packages, draft and production"). The platform never imports a
game. A fresh worktree: `npm run wt:setup` (links node_modules, library/, data/geo — never data/postgres).
