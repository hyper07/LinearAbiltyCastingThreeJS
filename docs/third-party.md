# Third-party services and assets

[← Back to the README](../README.md)

The game runs with **nothing paid**. Everything here is optional: some services are already wired
in and only need a key in `.env`, and the rest are options that could be added later.

Keys always stay on the dev server (or the Docker bridge) and are never sent to the browser.
Prices and plans change often, so check each provider's site before you buy.

## What the game uses today

| Service | Used for | Cost | How to turn it on |
| --- | --- | --- | --- |
| [LM Studio](https://lmstudio.ai) (or any OpenAI-compatible server) | The chat commander, NPC conversations, AI-built maps | Free, runs on your own computer | `LLM_PLATFORM_BASE_URL`, `LLM_MODEL1` — see [The AI commander](ai-commander.md#wiring-the-model) |
| [Tripo3D](https://developers.tripo3d.ai) | Picture → 3D model, auto-rigging and animation for characters | **Paid** per model: about $0.30 for an object, about $0.85 for a rigged character with three animations | `TRIPO_API_KEY` — see [Your own models](custom-models.md) |
| [Meshy](https://docs.meshy.ai) | Picture → 3D model, rigging | **Paid**, prepaid API credits: about 30 credits for an object, 45 for a character | `MESHY_API_KEY` |
| [KayKit](https://github.com/KayKit-Game-Assets) | The class characters and their animations; about 900 map models | Free (CC0) | Downloaded automatically |
| [Polygonal Mind](https://opensource3dassets.com) | About 1,000 map models, including 60 rigged creatures | Free (CC0) | Downloaded automatically |
| [Poly Haven](https://polyhaven.com/models) | About 520 photoscanned rocks, trees, plants and buildings; Breachline's barrels, gas bottles, cement sacks, roller doors, pipes and lamps | Free (CC0) | Downloaded automatically |
| [ambientCG](https://ambientcg.com) | Ground materials for terrain; Breachline's brick, concrete, asphalt, planks and corrugated steel | Free (CC0) | Downloaded automatically |
| [Car Concept](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept) by Eric Chadwick (Darmstadt Graphics Group) for the Khronos Group | The cars of Kickrani — racing, yours, parked and in traffic, in many paints | Free, CC BY 4.0 (credited in its Credits panel); the licence leaves out the Khronos logos, so the game hides the emblem and draws its own number plates | Downloaded automatically |
| [Ultimate Modular Men](https://quaternius.com/packs/ultimatemodularcharacters.html) and [Ultimate Modular Women](https://quaternius.com/packs/ultimatemodularwomen.html) by Quaternius | Formerly the riders of Kickrani's bike race (now Snowpuff's plush animals on scooters, our own); still in `library/inbox/`: posed on our own bikes and painted over in the game (`games/g_cv2yrhrpv2/riderbake.js`), from `library/inbox/` (never committed) | CC0 |
| [Microsoft Rocketbox Avatar Library](https://github.com/microsoft/Microsoft-Rocketbox) by Microsoft | Kickrani's people near you: twelve rigged, textured adults in everyday clothes (`Female_Adult_01, 02, 05, 08, 12, 14`, `Male_Adult_02, 07, 08, 09, 13, 16`) with motion-captured walk, idle, texting, looking-about and cheering clips (`games/g_cv2yrhrpv2/folk.js`); textures shrunk to 512 px and clips trimmed when fetched (`scripts/library/streetfolk.mjs`), into `library/rocketbox/` with Microsoft's licence beside them | Free ([MIT](https://github.com/microsoft/Microsoft-Rocketbox/blob/master/LICENSE.md)), credited in its Credits panel | Downloaded automatically |
| [Kiri '10 - Low poly model](https://sketchfab.com/3d-models/7fd6e15785fa4aa9bfd6e31eb7c97ba6) and [Ace '11 - Low Poly model](https://sketchfab.com/3d-models/055ff8a21b8d4d279debca089e2fafcd) by [Daniel Zhabotinsky](https://sketchfab.com/DanielZhabotinsky) | Kickrani's everyday saloons (and taxis, with our own roof sign) and hatchbacks (`games/g_cv2yrhrpv2/fleet.js`), repainted | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) (checked on each model's Sketchfab API page), credited in its Credits panel | Downloaded automatically from the [Objaverse](https://huggingface.co/datasets/allenai/objaverse) dataset's public mirror into `library/objaverse/` |
| [Generic passenger car pack](https://sketchfab.com/3d-models/20f9af9b8a404d5cb022ac6fe87f21f5) by [Comrade1280](https://sketchfab.com/comrade1280) | Kickrani's people carriers, small SUVs, compacts and estates — trademark-free designs, repainted | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), credited in its Credits panel | Downloaded automatically (Objaverse mirror) |
| [Hyundai - Pother II (Bongo III)](https://sketchfab.com/3d-models/3869c5bc8dff40ad97ee165ba31e0ee1) by [yunho98](https://sketchfab.com/yunho98122810) | Kickrani's one-tonne box trucks — no maker's badge or name in the game: the grille badge (its own decal) is left out and the badges in its textures (front, door, wheel caps) are painted over at load (`games/g_cv2yrhrpv2/fleet.js`); named "1-ton truck" with its author and licence in the Credits panel | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), credited in its Credits panel | Downloaded automatically (Objaverse mirror) |
| [Generic Town Bus](https://sketchfab.com/3d-models/14fe03d792914d51b6c6250b393c44fd) by [own.guest](https://sketchfab.com/own.guest) | Kickrani's city buses, its livery repainted in route blue and green with our own route boards, and (the same model at about 9 m, green) its town buses | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), credited in its Credits panel | Downloaded automatically (Objaverse mirror) |
| [세종대왕 (King Sejong)](https://sketchfab.com/3d-models/7878f0aa89e44057869457cced5391f6) by [totalitystudio.io](https://sketchfab.com/totalitystudio.io) | Kickrani's King Sejong on Gwanghwamun Square (`games/g_cv2yrhrpv2/sejongStatue.js`): the photo scan shrunk from 1,000,154 to about 45,000 triangles and cleaned of the scanned ground, a neighbouring structure and stray sky (`scripts/models/glb-simplify.mjs`, `glb-crop.mjs`) into `public/models/landmarks/king-sejong.glb` | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), credited in its Credits panel | Committed (reduced) |
| Admiral Yi Sun-sin statue (`Yi_Sun-sin_fixed.stl`), supplied by the project's owner | Kickrani's gilded statue on Gwanghwamun Square (`games/g_cv2yrhrpv2/yiStatue.js`), packed into `public/models/landmarks/yi-sun-sin.bin` by `scripts/models/statue-pack.mjs` | Supplied for this project | Committed (packed) |
| ambientCG [PavingStones152](https://ambientcg.com/view?id=PavingStones152) | Kickrani's brick-block pavements | Free (CC0) | Downloaded automatically |
| ambientCG [PavingStones138](https://ambientcg.com/view?id=PavingStones138) | Kickrani's granite retaining walls where a hill road stands over the drop | Free (CC0) | Downloaded automatically |
| [Delivery Moped](https://polyfork.dev/asset/delivery-moped-1aa2ce) from [polyfork](https://polyfork.dev) | Kickrani's delivery scooters in traffic (`games/g_cv2yrhrpv2/fleet.js`), fetched into `library/polyfork/` | CC BY 4.0 (credited in its Credits panel) |
| Deer, Bear, Fox, Rabbit, Duck and Owl base models from [polyfork](https://polyfork.dev) | Pocket Weather's animals (`public/models/animals/`, copied from `library/polyfork/*-base.glb`) | CC BY 4.0 (credited in the page's Credits panel) |
| [OpenStreetMap](https://www.openstreetmap.org/copyright) small streets | Kickrani's alleys and lanes round the bike courses (`scripts/geo/seoul-alleys.mjs` → `alleys.bin`, never committed) | ODbL, © OpenStreetMap contributors (credited in its Credits panel) |
| ambientCG [Bricks105](https://ambientcg.com/view?id=Bricks105), [Bricks101](https://ambientcg.com/view?id=Bricks101), [Granite002A](https://ambientcg.com/view?id=Granite002A), [Granite001A](https://ambientcg.com/view?id=Granite001A), [Tiles107](https://ambientcg.com/view?id=Tiles107), [Tiles133A](https://ambientcg.com/view?id=Tiles133A), [Plaster001](https://ambientcg.com/view?id=Plaster001), [Concrete034](https://ambientcg.com/view?id=Concrete034), [CorrugatedSteel005](https://ambientcg.com/view?id=CorrugatedSteel005) | Kickrani's buildings by the course (`games/g_cv2yrhrpv2/facades.js`): red and beige brick, grey and beige granite panels, white and small tiles, render, concrete, shop shutters; the alleys' garden walls | CC0 (credited in its Credits panel) |
| ambientCG [Bark004](https://ambientcg.com/view?id=Bark004) and [Bark009](https://ambientcg.com/view?id=Bark009) | The bark of Kickrani's street trees (`games/g_cv2yrhrpv2/trees.js`): a ginkgo's grey furrows, a plane tree's peeling camouflage; the trees themselves (branches, leaf cards, grates) are grown in our own code | CC0 (credited in its Credits panel) | Downloaded automatically |
| Michelle (made with Mixamo) and a Ready Player Me avatar, from the [three.js examples](https://github.com/mrdoob/three.js/tree/r170/examples/models/gltf) | Mina and Jun, the people you walk as in Seoul, and the people on its pavements | Free to use in a game; fetched into the library, never committed here | Downloaded automatically |
| Soldier from the [three.js examples](https://github.com/mrdoob/three.js/tree/r170/examples/models/gltf) (made with [Mixamo](https://www.mixamo.com)) | Breachline's players: an animated soldier (idle, walk, run) | Free to use in a game under Mixamo's terms; fetched into the library at a fixed three.js release, never committed here | Downloaded automatically |
| Robot Expressive from the [three.js examples](https://github.com/mrdoob/three.js/tree/r170/examples/models/gltf/RobotExpressive), by Tomás Laulhé (Quaternius), modified by Don McCurdy | Grave Purge's Paragon: a war robot (repainted, with our own shoulder cannons and team band) | CC0 1.0 | Downloaded automatically |
| [Kenney](https://kenney.nl), [Quaternius](https://quaternius.com) | More stylised packs | Free (CC0) | Download by hand into `library/inbox/` — they block automated downloads |
| [Mixamo](https://www.mixamo.com) | Rigging any humanoid mesh so the game's animations drive it | Free (Adobe account) | Rig on the site, download FBX, upload in **Create** |

## Options for 3D objects and characters

These are not wired in yet. A new picture-to-3D provider slots in beside Tripo and Meshy on the
dev server (the same `MODELGEN_PROVIDER` switch); a marketplace pack goes through
`library/inbox/` like Kenney.

| Option | What it gives | Cost |
| --- | --- | --- |
| [Hyper3D Rodin](https://hyper3d.ai) | High-detail image/text → 3D generation through an API | Paid, per generation |
| [Stability AI — Stable Fast 3D](https://stability.ai) | Fast single-image → 3D, through an API or open weights | Paid API; free to run the open model yourself (check its licence) |
| [Hunyuan3D](https://github.com/Tencent-Hunyuan) (Tencent), [TRELLIS](https://github.com/microsoft/TRELLIS) (Microsoft) | Open-source image → 3D you run on your own GPU | Free, needs a strong GPU |
| Meshy **text → 3D** | Describe an object in words instead of uploading a picture (Meshy is already wired for pictures) | Paid credits |
| [Synty Studios](https://syntystore.com) | Large, consistent low-poly packs (fantasy, dungeon, town) | Paid packs, game-use licence |
| [Fab](https://www.fab.com) (Epic, includes the old Sketchfab store), [CGTrader](https://www.cgtrader.com), [TurboSquid](https://www.turbosquid.com) | Marketplaces with free and paid models | Per model; read each model's licence |
| [itch.io](https://itch.io/game-assets) | Indie asset packs, many CC0 | Free to cheap |

## Options for animation and rigging

| Option | What it gives | Cost |
| --- | --- | --- |
| [AccuRIG](https://actorcore.reallusion.com/accurig) (Reallusion) | Auto-rigging that also handles fingers and odd proportions | Free |
| [Rokoko Video](https://www.rokoko.com), [DeepMotion](https://www.deepmotion.com) | Animation from an ordinary video of a person (new cast and attack moves) | Free tiers, paid for more |
| [Cascadeur](https://cascadeur.com) | Physics-assisted keyframe animation | Free tier, paid for commercial use |

## Options for AI (language models)

The commander, NPCs and map designer talk to **any OpenAI-compatible server**, so a hosted model
can replace LM Studio by changing `LLM_PLATFORM_BASE_URL`, `LLM_API_KEY` and `LLM_MODEL1`. Only
LM Studio has been tested; a hosted provider may need small changes if it handles JSON-only
answers differently.

| Option | Why | Cost |
| --- | --- | --- |
| [OpenRouter](https://openrouter.ai) | One key for many models — a larger model writes better class names in the [Class forge](class-forge.md) | Paid per token |
| [Groq](https://groq.com) | Very fast answers, good for orders in a fight | Paid per token, free tier |
| [Anthropic Claude](https://docs.anthropic.com) | Strong NPC dialogue and map planning (OpenAI-compatible endpoint) | Paid per token |
| [ElevenLabs](https://elevenlabs.io) | Spoken NPC voices from their text | Paid, free tier |
| LM model (planned) | Monster decisions for the planned hard mode — see [Adaptive monster AI](adaptive-ai.md) | Our own fine-tuned model |

## Options for spell effects

| Option | What it gives | Cost |
| --- | --- | --- |
| [three.quarks](https://github.com/Alchemist0823/three.quarks) | A full particle-system library for Three.js, with an online editor | Free (MIT) |
| [Kenney Particle Pack](https://kenney.nl/assets/particle-pack) | Sprite textures for smoke, sparks, flames and magic | Free (CC0) |

The ten spells use the game's own particles and shaders (see [Spells](spells.md)); these would
add more textures and an editor for new spells.

## Collected code and assets (the knowledge base)

Kept in `vendor/` with each licence beside it, and searched with `npm run kb` — see
[The knowledge base](knowledge-base.md).

| From | What we keep | Licence |
| --- | --- | --- |
| [pixelfx](https://github.com/patch-gg/pixelfx) | 244 pixel-art effects and their drawing core (not its font) | MIT |
| [3dviz-pro-max](https://github.com/viettranx/3dviz-pro-max) | 223 scene recipes, 440 knowledge records, 22 3D kits (with the kit proof harness and the Blender bake scripts), rigs, its method guides (`references/`), the visual-review and per-frame checklists and the design-system / scene-spec / validation-report templates. Our `3dviz` skill restates its workflow in our words, and `src/shared/viz3d/` wraps the kits, looks and rigs as callable functions (its post stack rebuilt on three's EffectComposer). AI Arcademia's creatures (and, through Arcademia's SDF sculptor, Kithvale's six species) start from its biped and quadruped walker kits, its terrace layout from the village layout kit and the fantasy-village-diorama recipe | MIT |
| [diorama](https://github.com/sloemo01/diorama) | Pixel-art and toon shader passes, procedural people, guides | MIT |
| [last-stand](https://github.com/VictorZakharov/last-stand) | Reference code: flow-field navigation, cloth, crowds, light pool, trails, sound guide | MIT |
| [polyfork](https://polyfork.dev) | 4,082 low-poly models in 64 kits, all fetched into `library/polyfork/` (never committed); credits written to `library/polyfork/CREDITS.md`. The index `knowledge/polyfork.json` comes from its public API and [polyfork-catalog](https://github.com/lucas-martinic/polyfork-catalog) (free to copy). Its `.mjs` model modules and `clips.mjs`/`walk.mjs` helpers are linked from polyfork.dev/cdn at runtime by `src/shared/polyfork/` and never copied here (its licence keeps hosting copies for a paid plan); the clips are CC0 (Quaternius' Universal Animation Library). Gloamreach's heroes, villagers, animals, armsmonger and monsters (40 models, fetched with the library's extras: among them Wolf, Thorn-Backed Boar, Tarantula, Star-Barked Tree Golem, Pit-Eyed Fungus Host, Root colossus, Ember-Cracked Troll, Red fire dragon and Dwarf knight) are named one by one, with links, in its Credits panel (`src/gloamreach/credits.js`). Its weapons, armour, shields and their textures are modelled in code (`src/gloamreach/gearModels.js`, `gearMaterials.js`), not taken from anyone. Wyldhunt's hunters and companions (Human warrior, Silver-Crested Order Knight, Dryad hunter, Orc hunter, Dwarf knight) and its velvetbucks (Deer) are named in its Credits panel (`src/wyldhunt/credits.js`). Kithvale's three looks (Kite kid, Halfling hunter, Village child) and the people of Lanternrest (Ashigaru Foot Soldier, Crossing Keeper, Porter, Townswoman, Merchant, Shopkeeper, Waving Child, Village gardener, Daimyo Lord, Farmer, Buddhist Monk, Male Villager) are named in its Credits panel (`src/kithvale/credits.js`) | CC BY 4.0 — credit the authors where the models are shown |
| [Quaternius](https://quaternius.com): [Universal Base Characters](https://quaternius.com/packs/universalbasecharacters.html), [Modular Character Outfits – Fantasy](https://quaternius.com/packs/modularcharacteroutfitsfantasy.html) (both the free Standard editions), [Universal Animation Library](https://quaternius.com/packs/universalanimationlibrary.html), Ultimate Modular Men and Women | Downloaded by hand into `library/inbox/` and indexed by `npm run library:fetch -- --sources inbox` (never committed). Gloamreach's heroes and all its villagers are put together from them (`src/gloamreach/folk.js`, `folkModels.js`): a base body's head, a hairstyle, an outfit and the animation library's walks, runs, idles, talking and sitting; without the packs they are polyfork's. Credited in Gloamreach's Credits panel | CC0 1.0 |
| [Homescape](https://github.com/muratozturkdev/homescape) | Rendering and simulation ideas for interiors, weather, people, pets and street life, studied, not copied — written in our own words in `knowledge/homescape-study.md` | — |
| [my-home](https://github.com/Jannchie/my-home) by Jianqi Pan, [blueprint-js](https://github.com/aalavandhaann/blueprint-js) by Srinivasan Ramachandran (a port of [furnishup/blueprint3d](https://github.com/furnishup/blueprint3d)), [react-planner](https://github.com/cvdlab/react-planner) by CVDLAB | Reference code for the apartment kit in `vendor/apartment/` (licences beside it): apartment generators, auto-furnishing, floor stacks and room-masked lamps; mitred wall half-edges; plan JSON and rooms from the wall graph. Explained in `knowledge/apartment-study.md`; our proof (`src/shared/apartment/`, `apartment-lab.html`) is written from scratch | MIT |
| [Swiss Dwellings](https://zenodo.org/records/7788422) v3.0.0 by Archilyse AG | 45,176 real apartment layouts (rooms, walls, doors, windows, fixtures) for the apartment kit, fetched on request (`npm run library:fetch -- --sources dwellings`) into `library/datasets/swiss-dwellings/` (never committed); proportions measured from it in `knowledge/apartment-study.md` §4.5. Credit "Swiss Dwellings (Archilyse AG), CC BY 4.0" wherever a layout from it is shown | CC BY 4.0 |
| polyfork "Open Plan" kit (63 home-interior parts) and ambientCG WoodFloor070, WoodFloor051, WoodFloor034, Tiles141, Marble012, Carpet016, PaintedPlaster017 | Furniture and interior materials for the apartment kit, downloaded automatically with the library's extras | CC BY 4.0 (polyfork, credit each model shown) / CC0 (ambientCG) |
| [zelda-project-public](https://github.com/Robpayot/zelda-project-public) by Robin Payot (and its TSL port [tslda](https://github.com/Robpayot/tslda)) | Ocean code techniques only — GPU heightmap shared by the sea and things riding it, a sea disc plus horizon plane, sine-warped foam, toon-banded light and shadow receive, sail billow, spray particles, painted clouds, lightning, light column/ring, wind streaks, the sea box that keeps the boat dry — reimplemented from scratch in `src/shared/toonsea/` (study: `knowledge/toonsea-study.md`) and used by Lantern Tide (`/lantern-tide.html`, credited on the page). None of its images, textures, models, sounds or fonts are used | MIT |
| polyfork models in Lantern Tide: Sea Stack, Large Coastal Boulder, Rock Outcrop, Palm Tree, Palm Sapling, Pier Deck Section, Pier Head Platform, Pier Rope Railing, Striped River Lighthouse, Mole Lighthouse, Old Lighthouse, Dive Marker Buoy, Painted Rowing Boat (the hull), Pirate Deckhand (the helmsman) | Loaded from `library/polyfork/` (CDN fallback), recoloured and toon-shaded at runtime (`src/shared/lanterntide/models.js`, `sailor.js`); each named with its link in the page's Credits | CC BY 4.0 |
| [red-horizon](https://github.com/islamdiaa/red-horizon), [three.ws](https://github.com/nirholas/three.ws), [estella](https://github.com/esengine/estella) | Techniques only, written in our own words — no code copied | GPL-3.0 / Apache-2.0 / Apache-2.0 |
| [Mesh2Motion](https://github.com/Mesh2Motion/mesh2motion-app), [Gobkit](https://github.com/Ariescar/gobkit-free-assets), [Kenney starter kits](https://github.com/KenneyNL), [Khronos Fox](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/Fox), [three.js example models](https://github.com/mrdoob/three.js/tree/r170/examples/models/gltf), [100Avatars](https://opensourceavatars.com), [Poly Haven HDRIs](https://polyhaven.com/hdris) | Rigged, animated characters and creatures (234 shared human clips), VRM avatars and HDRIs, fetched into `library/rigged/` (never committed), each with its licence file; see `knowledge/assets-guide.md`. Gloamreach retargets the human clips onto its heroes and humanoid monsters for every fight (sword combos, shield bash and block, bow draws, spells, rolls, hits, deaths, ground pounds). Kithvale borrows the human clips for its adventurer's jump, sprint, creep, throw, kneel and pick-up and its villagers' work. Wyldhunt rebuilds the horse as its Shagmane mount (fur shells, tack), the T-Rex as the Gnarlhorn (horns, plates, ruff, tail club) and the spider as its thornskitters, and borrows the human clips for greatblade swings, bow draws, riding, gathering, carving and drinking | CC0, except as noted per model in `library/CREDITS.md`: Khronos Fox rig, Jay, Sintel, Bunny and Carrot the cat (CC BY 4.0), Sophia (CC BY-SA 4.0), ro.me birds and horse (Apache-2.0), X Bot (Mixamo) |
| [CMU Graphics Lab Motion Capture Database](http://mocap.cs.cmu.edu) (`pirouette.bvh`, as converted for Daz by cgspeed and shipped with the [three.js BVHLoader example](https://github.com/mrdoob/three.js/tree/r170/examples/models/bvh)) | The motion study's demo (`motion-lab.html`, dev only): a ballet pirouette retargeted onto the Mesh2Motion human, 100Avatars' Teddy and a Kickrani plush rider, beside Mesh2Motion's CC0 dance clips; fetched into `library/extras/motion/` (never committed). Sources and licences for character motion: `knowledge/motion-study.md` | Free for all uses, including in commercial products; the data may not be resold, even converted. Credit: "The data used in this project was obtained from mocap.cs.cmu.edu" |
| [TRELLIS.2](https://github.com/microsoft/TRELLIS.2) via [trellis-mac](https://github.com/shivampkumar/trellis-mac), with [DINOv3](https://huggingface.co/facebook/dinov3-vitl16-pretrain-lvd1689m) and [BiRefNet](https://github.com/ZhengPeng7/BiRefNet) | Free local picture-to-3D on Apple silicon (`npm run modelgen:setup`, `npm run modelgen:local`), installed into `library/tools/trellis-mac/` (never committed); each generated model stores a `credit` line in `my-models/index.json`; parts listed in `library/CREDITS.md` | MIT (TRELLIS.2 code and weights, trellis-mac, BiRefNet, Metal backends); DINOv3 License — show "Built with DINOv3" |
| [codevember-2026 / 18 "Pendulum"](https://github.com/mrdoob/codevember-2026/tree/main/18) by mrdoob | Pendulum Lab (`pendulum-lab.html`, `src/shared/pendulum/`): a near-verbatim port of the upstream modules — the procedural Amiens cathedral, the Foucault pendulums, materials, post-processing, viewer and soundscape — adapted to the three r185 this repo pins; `addons/RayTracedRadiosity.js` and `addons/LightMapper.js` come from a newer three.js (MIT). Licence kept in `src/shared/pendulum/LICENSE` | MIT |
| [codevember-2026 / 18 "Pendulum"](https://github.com/mrdoob/codevember-2026/tree/main/18) by mrdoob (via Pendulum Lab) | The gothic kit (`src/shared/gothic/`): the pendulum physics and daylight maths moved verbatim out of `src/shared/pendulum/` (`physics.js`, `daylight.js`), the plans, pieces and materials built from its builders, the canvas stained glass redrawn from its `stainedGlass()` layout, `tsl.js` generalising its `main.js`; and the ready assets in `public/assets/gothic/` (GLB files and textures baked from it by `tools/gothic-export/`) | MIT (`src/shared/pendulum/LICENSE`; copyright 2026 mrdoob) |
| `RayTracedRadiosity.js` and `LightMapper.js` from a newer [three.js](https://github.com/mrdoob/three.js) (vendored in `src/shared/pendulum/addons/`) | Pendulum Lab's vertex bake and the gothic kit's `tsl.js bakeVertexLight` / the radiosity light in `public/assets/gothic/cathedral*.glb` | MIT (three.js authors) |
| [codevember-2026 / 12 "Feather"](https://github.com/ttillberg/codevember-2026) by ttillberg ([live](https://ttillberg.github.io/codevember-2026/12/)) | Feather Lab (`feather-lab.html`, `src/shared/feather/`): a port of the upstream rigged hummingbird — the lofted feathers, the structural-colour plumage shader, the rig, pose solver and behaviour layers, the swaying twig (`public/branch.glb`), insects, seeds, ambience, post and settings. Licence kept in `src/shared/feather/LICENSE` | MIT |
| [codevember-2026 / 12 "Feather"](https://github.com/ttillberg/codevember-2026) by ttillberg (via Feather Lab) | The bird kit (`src/shared/birds/`): the shared maths moved out of `src/shared/feather/bird/util.ts` (`math.js`, re-exported by the lab), the structural-colour lobe, the plumage layout over a loft, the hero coat — the lab's `loft.ts`, `plumageGeometry.ts` and `plumageMaterial.ts` ported into `loft.js`, `coat.js` and `plumageMaterial.js` and generalised to every species — the behaviour timings and head stabilisation, re-built for a generic avian rig with nine species and flight; the Aviary (`aviary.html`, `src/shared/aviary/`); and the ready assets in `public/assets/birds/` (GLB files and feather atlases baked by `tools/bird-export/`) | MIT (`src/shared/feather/LICENSE`; copyright 2026 ttillberg) |
| [Jonathon Jongsma, Anna's hummingbird male song (xeno-canto XC99550)](https://commons.wikimedia.org/wiki/File:Calypte_anna_-_Anna%27s_Hummingbird_XC99550.mp3) | Bird kit mating call: `public/assets/birds/calls/` (hummingbird (stands in for the purple-throated mountain-gem)), trimmed, high-passed and re-encoded as AAC; listed in `calls.json` and credited in the Aviary's corner | CC BY-SA 3.0 |
| [Benoît Van Hecke, European robin male song (XC542842)](https://commons.wikimedia.org/wiki/File:Erithacus_rubecula_-_European_Robin_XC542842.mp3) | Bird kit mating call: `public/assets/birds/calls/` (robin), trimmed, high-passed and re-encoded as AAC; listed in `calls.json` and credited in the Aviary's corner | CC BY-SA 4.0 |
| [Benoît Van Hecke, house sparrow male song (XC543237)](https://commons.wikimedia.org/wiki/File:Passer_domesticus_-_House_Sparrow_XC543237.mp3) | Bird kit mating call: `public/assets/birds/calls/` (sparrow), trimmed, high-passed and re-encoded as AAC; listed in `calls.json` and credited in the Aviary's corner | CC BY-SA 4.0 |
| [Marie-Lan Taÿ Pamart, common kingfisher flight call (XC476785)](https://commons.wikimedia.org/wiki/File:Alcedo_atthis_-_Common_Kingfisher_XC476785.mp3) | Bird kit mating call: `public/assets/birds/calls/` (kingfisher), trimmed, high-passed and re-encoded as AAC; listed in `calls.json` and credited in the Aviary's corner | CC BY-SA 4.0 |
| [Jonathon Jongsma, blue jay 'queedle' call (XC86756)](https://commons.wikimedia.org/wiki/File:Cyanocitta_cristata_-_Blue_Jay_XC86756.mp3) | Bird kit mating call: `public/assets/birds/calls/` (blue jay), trimmed, high-passed and re-encoded as AAC; listed in `calls.json` and credited in the Aviary's corner | CC BY-SA 3.0 |
| [Jonathon Jongsma, barn swallow twitter-warble song (XC83449)](https://commons.wikimedia.org/wiki/File:Hirundo_rustica_-_Barn_Swallow_XC83449.mp3) | Bird kit mating call: `public/assets/birds/calls/` (swallow), trimmed, high-passed and re-encoded as AAC; listed in `calls.json` and credited in the Aviary's corner | CC BY-SA 3.0 |
| [Ganesh Mohan T, scarlet macaw contact squawks](https://commons.wikimedia.org/wiki/File:Scarlet_macaw_01.wav) | Bird kit mating call: `public/assets/birds/calls/` (macaw), trimmed, high-passed and re-encoded as AAC; listed in `calls.json` and credited in the Aviary's corner | CC BY-SA 4.0 |
| [Victor C. Lewis / The British Library, barn owl screams (W1CDR0001419 BD20)](https://commons.wikimedia.org/wiki/File:Barn_Owl_(Tyto_alba)_(W_TYTO_ALBA_R1_C16).ogg) | Bird kit mating call: `public/assets/birds/calls/` (barn owl), trimmed, high-passed and re-encoded as AAC; listed in `calls.json` and credited in the Aviary's corner | CC BY 4.0 |
| [NPS & MSU Acoustic Atlas / Jennifer Jerrett, bald eagle call (Yellowstone sound library)](https://commons.wikimedia.org/wiki/File:Yellowstone_sound_library_-_Bald_Eagle_-_002.mp3) | Bird kit mating call: `public/assets/birds/calls/` (eagle), trimmed, high-passed and re-encoded as AAC; listed in `calls.json` and credited in the Aviary's corner | Public domain (US federal work) |

### Kindlewatch

| What | Used for | Licence |
| --- | --- | --- |
| [three.js](https://threejs.org) | The WebGL renderer and the bloom pass under Kindlewatch's lit, painted 2D picture | MIT |
| [Nunito](https://fonts.google.com/specimen/Nunito) via [Fontsource](https://fontsource.org/fonts/nunito) (`@fontsource-variable/nunito`) | The menus, HUD and painted damage numbers | SIL Open Font License 1.1 (font), MIT (package) |
| [Bagel Fat One](https://github.com/JAMO-TYPEFACE/BagelFat) by the Bagel Fat Project Authors (JAMO) via [Fontsource](https://fontsource.org/fonts/bagel-fat-one) (`@fontsource/bagel-fat-one`) | Kickrani's logo (Latin and Hangul) and its card | SIL Open Font License 1.1 (font), MIT (package) |

Every sprite, texture, effect and sound in Kindlewatch is made in code for it (`src/kindlewatch/art/`,
`paint.js`, `audio.js`); its colour ramps come from the platform's own pixel-art kit (`src/pixel/art.js`).
No pixelfx effects or library models are used. Its Credits panel reads `src/kindlewatch/credits.js`.

### Snowpuff Peaks

| What | Used for | Licence |
| --- | --- | --- |
| [three.js](https://threejs.org) | WebGPURenderer, TSL node materials, the render pipeline and its GTAO, TRAA, SMAA, FXAA and bloom nodes, the glTF and HDR loaders, RoomEnvironment | MIT |
| [polyfork](https://polyfork.dev) | The props on the mountains, each named with its page in the Credits panel: Snow-Laden Spruce, Young Pine, Front-Yard Fir Tree, Lift Pylon, Chairlift Chair, Gondola Cabin, Ski Lift Base Station, Lift Top Station, Alpine Chalet, Alpine Hay Barn, Mountain Refuge Hut, Race Start Hut, Snowman, Hay Bale, Snow Fence Run, Boulder Field Cluster, Rock Outcrop, Snow-Capped Log Pile, Dock Lantern Post, Snow Cannon, Bunting Run, Big Wrapped Present, and on the famous mountains Stone Lantern, Tiered Pagoda, Basalt Field Wall Run, Giraffe and Elephant (`src/snowpuff/assets.js`; fetched into `library/polyfork/`, never committed) | CC BY 4.0 |
| [Poly Haven HDRIs](https://polyhaven.com/hdris) | Image-based light: Kloofendal 48d Partly Cloudy (Pure Sky) at noon, Spruit Sunrise at sunset (from `library/rigged/hdri/`) | CC0 1.0 |
| [Nunito](https://fonts.google.com/specimen/Nunito) via [Fontsource](https://fontsource.org/fonts/nunito) | The menus and HUD | SIL Open Font License 1.1 (font), MIT (package) |
| ACE-Step 1.5 (see the soundtrack above) | The music: Paper Kites, Sunlit Meadow, Lantern Valley, Violet Hollow and the stingers | MIT |

The plush riders are original characters sculpted in code with the platform's own sculptor
(`src/arcademia/world/creatures/sculpt.js`); the snow, trails, kickers, fences, flags, poles, gates,
arches, sky, aurora, effects and every sound are made in code for the game (`src/snowpuff/`). Its
Credits panel reads `src/snowpuff/credits.js`.

### AI Arcademia

| What | Used for | Licence |
| --- | --- | --- |
| [Nunito](https://fonts.google.com/specimen/Nunito) via [Fontsource](https://fontsource.org/fonts/nunito) (`@fontsource-variable/nunito`) | AI Arcademia's round, friendly type (Korean, Japanese and Chinese fall back to the device's own fonts) | SIL Open Font License 1.1 (font), MIT (package) |
| [Qwen3-TTS](https://github.com/QwenLM/Qwen3-TTS) (Alibaba Qwen team): [Qwen3-TTS-12Hz-1.7B-VoiceDesign](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign) and [Qwen3-TTS-12Hz-1.7B-Base](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-Base), run on this Mac (`npm run voice:setup`, installed into `library/tools/qwen3-tts/`, never committed) | Generated the characters' voices in `public/audio/voice-gen/` (`npm run voice:gen`), each designed from a written description (no real person's voice cloned), in English, Korean, Spanish, Japanese and Chinese. Each line's credit is in `public/audio/voice-gen/manifest.json`; players see "Character voices generated with Qwen3-TTS (Apache-2.0)" with the link under **Voices** in the Credits panel. A person's recording always replaces a generated line | Apache-2.0 (code and weights); not gated, no restriction on the use of the output or by territory |
| [Whisper large-v3-turbo](https://huggingface.co/openai/whisper-large-v3-turbo) (OpenAI), local, in the same venv | Listens to every generated take to check its words against the script (it is not shipped) | MIT |
| [fugashi](https://github.com/polm/fugashi) with [unidic-lite](https://github.com/polm/unidic-lite) (UniDic 2.1.2), local, in the same venv | Reads Japanese into kana so a take is checked on pronunciation, not kana-or-kanji spelling (not shipped) | MIT; UniDic under its BSD licence |

AI Arcademia shows its credits (three.js, the 3dviz kits, Nunito, the music and the voices) in its
Credits panel, from `src/arcademia/credits.js`.

### Circuit Lab

Circuit Lab is its own app in `apps/circuitlab/` (licence and `NOTICE` beside it).

| What | Used for | Licence |
| --- | --- | --- |
| [ohmlet](https://github.com/JENW1N/ohmlet) | The base app: 3D breadboards and parts, wire routing, the three render modes, the MNA circuit solver, behavioural chips, the validator and its tests | MIT |
| [OpenCircuit 3D](https://github.com/gabrieleviolait/opencircuit) | Ported into ohmlet's chip bridge: the avr8js board runner, the fast Arduino runtime, the in-browser compile flow, the LCD / OLED / NeoPixel / servo / sensor helpers, the lesson presets | MIT |
| [avr8js](https://github.com/wokwi/avr8js) (Wokwi) | The ATmega328P emulator for the Uno and Nano in Compiled mode (bundled from npm) | MIT |
| [@horang-corp/avr-gcc-wasm](https://github.com/horang-corp/avr-gcc-wasm) 0.2.0 | AVR-GCC + binutils as WebAssembly with the Arduino core, Servo, Wire, DHT and Adafruit SSD1306 objects: compiles a sketch to HEX in the student's browser. Loaded from the jsDelivr CDN only when someone compiles, never copied into the repo | GPL-3.0 toolchain; the Arduino core and libraries under their own licences (LGPL-2.1 / MIT / BSD) — see the package's `THIRD_PARTY_NOTICES.md` |
| [three-gpu-pathtracer](https://github.com/gkjohnson/three-gpu-pathtracer), [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh) | The path-traced Studio render mode (with its own pinned three 0.170 inside the lab's bundle) | MIT |
| [React](https://react.dev), [zustand](https://github.com/pmndrs/zustand) | The lab's interface | MIT |
| [Studio Small 03](https://polyhaven.com/a/studio_small_03) (Poly Haven) | Studio lighting for the Enhanced and Studio modes | CC0 |
| [Chakra Petch](https://fonts.google.com/specimen/Chakra+Petch) via [Fontsource](https://fontsource.org/fonts/chakra-petch) (`@fontsource/chakra-petch`) | The lab's interface type and the labels printed on parts and boards | SIL Open Font License 1.1 (font), MIT (package) |
| [JetBrains Mono](https://www.jetbrains.com/lp/mono/) via [Fontsource](https://fontsource.org/fonts/jetbrains-mono) (`@fontsource/jetbrains-mono`) | Values, pin names, code and the scope grid | SIL Open Font License 1.1 (font), MIT (package) |
| [DSEG7 Classic](https://github.com/keshikan/DSEG) (`dseg` on npm) | Seven-segment LCD digits on the multimeters and the function generator | SIL Open Font License 1.1 |
| [ngspice](https://ngspice.sourceforge.io) / `@o.z/ngspice-wasm` | Not used yet: OpenCircuit loads it from a CDN for an optional SPICE check; planned the same way | BSD-3-Clause (ngspice); package terms apply |
| [Arduino Uno Rev3, Mega 2560 Rev3 and Nano 3.0 reference designs](https://www.arduino.cc/en/hardware) (Eagle files) | Inspect board: every part's position, rotation, side, package and net on these three boards, parsed from the `.brd` files into `knowledge/circuit-boards.json` (those board entries are shared under the same licence) | CC BY-SA 2.5 (Arduino) |
| [Raspberry Pi Pico R3 design files](https://datasheets.raspberrypi.com/pico/RPi-Pico-R3-PUBLIC-20200119.zip) and the [Pico datasheet](https://datasheets.raspberrypi.com/pico/pico-datasheet.pdf) | Inspect board: the Pico's designators, values, part numbers and power circuit (positions are our estimates) | Design files: Raspberry Pi open licence ("made available openly, with no limitations"); datasheet facts only |
| [Espressif ESP32-DevKitC V4 schematic](https://dl.espressif.com/dl/schematics/esp32_devkitc_v4_sch.pdf), ESP32 / ESP32-WROOM-32 datasheets | Inspect board: the DevKitC's designators and values and the reference circuit of the DevKit V1 (facts only; positions are our estimates) | © Espressif; facts only, nothing copied |
| Part datasheets (Microchip, onsemi, TI, FTDI, Silicon Labs, Richtek, Winbond, Bourns, Murata, AMS) | The specs shown for each on-board part; each part links its datasheet | Facts only |

The boards and parts are modelled in code (`apps/circuitlab/src/three/meshes/boards.ts`, `modules.ts`,
and the Inspect board meshes in `apps/circuitlab/src/inspect/part-meshes.ts`);
the 5×7 display font is the classic public-domain dot-matrix table. Players see all of this in the lab's
Credits panel (`apps/circuitlab/src/ui/lab/credits.ts`).

### Shared music

| What | Used for | Licence |
| --- | --- | --- |
| [ACE-Step 1.5](https://github.com/ace-step/ACE-Step-1.5) (ACE Studio and StepFun), with its [XL SFT](https://huggingface.co/ACE-Step/acestep-v15-xl-sft) model, run on this Mac (`npm run music:setup`, installed into `library/tools/ace-step/`, never committed) | Generated every track in `public/audio/bgm/` (battle, boss, meadow, night forest, village, lantern valley, jungle explore and hunt, frozen fortress, playful, city night, title, and four stingers; and Kickrani's ten orchestral tracks, made on the Mac Studio: Courtyard Overture, Pizzicato Market, Boulevard Sweep, Along the Han, Hilltop Gallop, Downhill Flight, Carousel Waltz, Workshop March, Paddock Prelude and Confetti Fanfare; Kickrani's night-drive Lamplit Avenue and the home page's Front Door Waltz, in the same gentle orchestral style), played by `src/shared/music.js`; see `docs/music.md`. Each track's credit is in `public/audio/bgm/manifest.json`; players see it in a "♪ title · Music: ACE-Step 1.5 (MIT)" toast and in each game's Credits panel (`musicCredits()`): "Music generated with ACE-Step 1.5 (MIT, https://github.com/ace-step/ACE-Step-1.5)" | MIT (code and weights); its model card says the output may be used commercially |
| [AST AudioSet classifier](https://huggingface.co/MIT/ast-finetuned-audioset-10-10-0.4593) (Yuan Gong, Yu-An Chung and James Glass, MIT CSAIL), run on the Mac Studio from `library/tools/ast/model` (never committed) | Analysis only: `scripts/music/master.py` listens to each generated take of a `gentle` track for vocals, synths and distortion when judging which take to keep; nothing of it ships in a game | BSD-3-Clause |
| [xatlas](https://github.com/jpcy/xatlas) (Jonathan Young) via [xatlas.js / xatlas-three](https://github.com/repalash/xatlas-three) (Palash Bansal), npm dev dependencies | UV-unwrapping Pocket Weather's procedural objects in the GLB baker `tools/nature-export/` (`npm run nature:export`); nothing of it ships in a page | MIT |
