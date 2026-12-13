---
name: bird-kit
description: Use when building anything with birds in this repo for any game or app. It covers birds and bird species (hummingbird, European robin, house sparrow, common kingfisher, blue jay, barn swallow, scarlet macaw / parrots, barn owl / owls, bald eagle / raptors, and new species from presets), feathers (flight feathers, primaries, secondaries, tertials, coverts, contour feathers, down, rectrices, rachis, vanes, barbs, feather patterns — bars, spots, edging, gradients, eye-spots, tip bands, streaks), plumage and markings, iridescence and structural colour (thin-film sheen, gorgets, glossy backs), beaks, eyes, eyelids and blinks, legs, feet and perching grip, owl facial discs, crests, wings (elliptical, high-aspect, slotted, pointed, hovering), wing folding, tails (forked, square, rounded, wedge, graduated, streamers), bird flight and realistic movement (wingbeat frequency by size, flapping with up/down-stroke asymmetry, bounding flight, flap-gliding, gliding, soaring with banking turns, hovering, figure-eight strokes, wing blur, take-off, landing with flare and feet forward), perching on swaying branches, hopping, perched idle behaviour (breathing, head-stabilised glances and saccades, blinks, preening, ruffle-and-shake, tail flicks, song), flocks and boids with species spacing, birdsong and calls (WebAudio), bird LOD and low-GPU quality, rigged bird GLB assets with animation clips, feather textures and atlases, a feather inspector, and Feather Lab's hero hummingbird. It draws on Feather Lab (src/shared/feather, after ttillberg's codevember-2026/12 "Feather", MIT), catalogued in knowledge/bird-kit.md, with the API in src/shared/birds/, ready GLBs in public/assets/birds/ and the Aviary demo (/aviary.html).
---

# Bird kit: Feather Lab's feathers and behaviour, for every bird

Feather Lab (`/feather-lab.html`, `src/shared/feather/`) is one hummingbird built feather by
feather. The bird kit (`src/shared/birds/`) turns what it knows into reusable functions: a
feather, a plumage, a generic avian rig with nine real species, and movement controllers
driven by real biomechanics. Don't model a bird, a wing or a flock again. Take these.

## 1. Find the piece (cheap)

```bash
npm run kb -- bird                        # every own.birds.* record
npm run kb -- feather pattern             # own.birds.feather
npm run kb -- flock boids                 # own.birds.flock
npm run kb -- --show own.birds.assets     # the GLB list
```

Then read only the section of `knowledge/bird-kit.md` you need:

| § | covers |
|---|---|
| 1 | the kit's API; what is pure (node), portable, or bound |
| 2–10 | Feather Lab: loft, feather builder, plumage shader, species table, rig and solver, behaviour layers, twig and sway, insects/seeds/ambience, post and settings, pitfalls |
| 11 | feathers: shape maths, patterns, painting, atlas, `createFeather` |
| 12 | the hero coat (loft, looks, contour rows, gorget, resting wing, tail coverts, fuzz, its material), the atlas cards, the keyed body outline, markings, body, bill, eyes, legs, owl disc |
| 13 | the generic rig, wing folding, head stabilisation, leg IK, the perched stance and neck carriage |
| 14 | the nine species, their shape and posture against field-guide numbers and photos; writing a new one |
| 15 | movement: wingbeat scaling, flight styles, flight controller, perched behaviour, flocks |
| 16 | LOD, quality, performance |
| 17 | ready assets and the exporter |
| 18 | the Aviary demo |
| 19 | checking; known issues |

## 2. Three ways to use it

**Ready GLBs: drop them in.** `public/assets/birds/<id>.glb` (`catalog.json`): one skinned bird
per species, perched rest pose (feet at the origin, bill toward +Z, metres), MeshStandardMaterial
(vertex colours × an alpha-tested feather atlas), clips `Perch`, `Fly`, `Glide`, `Hover`,
`TakeOff`, `Land`. Stock `GLTFLoader` + `AnimationMixer`. Feather atlases and showcase feathers
in `textures/`. Regenerate: `npm run bird:export` (dev server up). Check:
`tools/bird-export/view.html?ids=robin,eagle&clip=Fly`.

**Live kit (WebGL2): birds that fly, perch, flock.**

```js
import { createBird, createFlightController, createFlock, createFlockSim, resolveSpecies } from '../shared/birds/index.js';
const bird = createBird('robin', { lod: 'hero' });          // 'hero' | 'mid' | 'far'; lods: [...] to switch
scene.add(bird.root);
const fly = createFlightController(bird, { perch, onPush: (p, kg) => branch.kick(kg) });
fly.perchAt(perch, { facing: -1 });                          // perch.at(out) → { point, up, tangent, radius }
fly.update(dt);                                              // every frame
fly.takeOff(); fly.wander({ centre, radius, height }); fly.land(perch); fly.hover(point, faceTo); fly.hopBy(0.05);
fly.perchLayer.sing(1.5); fly.perchLayer.ruffle(); fly.perchLayer.preen(1); fly.perchLayer.setAttention(camera.position);
const sp = resolveSpecies('sparrow');
const flock = createFlock(() => createBird('sparrow', { lods: ['mid', 'far'], lod: 'mid' }), createFlockSim({ count: 30, spacing: sp.flight.spacing, minSpeed: 6, maxSpeed: 9 }));
scene.add(flock.group);  /* each frame */ flock.update(dt, camera);
```

**The hero LOD wears Feather Lab's coat** (default `plumage: 'lab'`): the lab's own feather
layout and material on every species — odometer rows, gorget arcs (`arcs: true` looks), fuzz
shells, per-barb glints, barb-level alpha cutting, the folded wing as feathers on the body
(the real wing grows out of it as it opens), an owl's disc as radiating feathers. Its barbs are
cut by **alpha-to-coverage: render into a multisampled target** (`new WebGLRenderTarget(w, h, {
type: HalfFloatType, samples: 4 })` under an EffectComposer, or an antialiased canvas); with no
multisampling pass `coverage: false` (alpha-tested outlines). `mid`/`far` and the GLB bake use
the cheaper atlas cards (`plumage: 'atlas'` forces them). Tune a tract with `look.lab` (§12).

Mating calls: `public/assets/birds/calls/<id>.m4a` + `calls.json` (recordist, source, licence, what the call is); `createBirdCalls(ctx).get(id)` → `{ buffer, env, rate, duration }`, `fly.perchLayer.call(env, { rate, duration })` (head up, bill with the sound, throat puffing).

Pieces: `buildCoat(rig, { atlas })`, `createCoatMaterial`, `Loft` (the coat), `createFeather(spec)` (one feather mesh), `createFeatherAtlas`, `createPlumage(rig)`,
`applyPlumage(material)` (structural colour + ruffle + downy rim for any MeshStandardMaterial),
`createRig` / `applyPose` / `headAngles`, `createPerchBehaviour`, `createBirdSong(ctx)`,
`resolveBirdQuality`. Pure and node-importable: `biomech.js`, `flock.js`, `featherShape.js`,
`species.js`, `math.js`.

**Close-ups at the lab's quality.** Every species has the lab's eye (a deep-set clearcoat bead
with one sharp catch-light, a lemon-shaped opening whose thin lip is the only ring — a robin's
faint buff, else dark), sleek per-species tousle (`plumage.tousle`, `tousleAt`: ruffled only
where a species is), clean colour borders, soft frayed underparts, scuted legs and glossy bills
with a gape line, and a barn owl whose disc is all feathers (radiating hair-like disc feathers,
a ridge over the bill, a buff ruff with dark tips). To show a bird as the lab does, light it as
the lab does: the Aviary's **Lab look** (`src/shared/aviary/labLook.js`, `createLabLook(renderer,
{ post })`) imports the lab's misty backdrop, its env map, hemi/key/rim lights and its post
(DOF on the head, Neutral tone mapping, grade, grain) — call `update(dt, camera, birdCentre,
birdLength, headPos)` and `render(scene, camera)`. Flat light on low-poly hills makes the same
coat look plastic.

**Feather Lab's hero hummingbird.** `import { createLabBird } from '../shared/birds/lab.js'`
(Vite only): the lab's own bird with per-barb glints, scallop gorget, fuzz shells, foraging IK.

## 3. Rules

- **A bird's shape is keyed, not generated**: a species gets `body.outline` — its sagittal
  outline as keys (`s`, `y`, `rd` back, `rv` belly, `w` half width, `n` squareness, landmarks
  `bodyEnd`/`neck`/`headStart`/`eye`), drawn stretched straight (level flight), traced from a side
  photo of the perched bird and checked against field-guide numbers (§12, §14). Keep the back line
  running straight into the tail (the vent end high, the rump a little below the back: the folded
  wings form the back line), the throat flowing into the breast, the neck as full as the species'.
- **Posture is data**: `body.perchPitch` (body axis), `body.carriage` (the neck's perched S — a
  zero-sum `pose.neck.carriage`, so the head keeps its level angle; 0 in flight), `legs.show`
  (tarsi of leg below the belly: kingfisher .15 … robin .75), `wing.foldTip` (primary projection,
  × tail), `tail.perch`, `tail.closedFan`, `tail.under` / `tail.over` (covert reach), `legs.trousers` /
  `legs.trousersDown` (a raptor's feathered thighs), `plumage.restWing` (where the folded wing lies:
  an owl's along the side, not round the front). Judge it by silhouette: render the bird flat black side
  and front in its perched pose and compare with a photo before looking at the feathers (§19 item 8).

- **Necks are hidden S-curves, not hinges** (round 4): a head turn or a held-level head is spread over neck1/neck2/head (`NECK_SHARE`), the head pivots on the atlas at the back of the skull, and the skin binds two or three spine bones with the throat lagging toward the neck (`spineSkin(rig, s, v)`). Don't move the bend back onto one joint, and keep yaw inside the species' range (`headYawLimit`: songbirds 120°, parrots 130°, owls 135°, raptors 150° only in a deliberate look).
- **Feet sit on the perch, toes wrap it**: give the perch frame a true `radius`; the controller seats the sole on top and `pose.legs.radius` curls the three phalanges of each toe round it (`toeLayout` per foot type). Check a feet close-up from the front, the side and below: count the toes and see the claws.
- **Calls are real recordings**: `createBirdCalls(ctx)` + `perchLayer.call(env, …)`; free licences only (no NC), credited (recordist, source, licence) wherever they play; `song.js` is the fallback.
- **Judge the silhouette against photos by numbers** (round 4): side-profile Commons photos cut out as masks, our perched silhouette at the same scale (bill-to-tail), IoU and a contour error per region (head, nape, back, wings, breast, tail, legs, % of length) — the scratchpad tools are described in `knowledge/bird-kit.md` §19.
- **A bill grows out of the face** (round 5): a raptor's `hook` bill starts as the face's own front ring and blends over its cere into the horn's section, with face feathers lying forward over the cere's edge (`beak.rim`) and bare lores that fade into the feathers (`face.soft`, `face.bristles`); its side profile is a culmen arcing continuously into the hook over an S-shaped tomium, and the gape a fleshy flange, not a drawn line. Check a head close-up in exact profile beside a photo, with the feathers hidden too: no step, seam or crease where skin meets bill.
- **Tract edges belong to one side**: an eagle's hood ends in its own white hackles lying over the brown (`look.lab.overhang`); a feather's look and aim come from where its tip really lies, found by walking the surface (`backAlong`), never from a linear step in lab s.
- **A new species starts sleek**: give `plumage.tousle` only where it is ruffled (a robin's breast, an owl's belly); the lab's numbers (all 1) are for its hummingbird's ragged crown.
- **Eyes sit deep** (`EYE_DEPTH` radii under the skin): change the look with `eye.opening`, `eye.pupil`, `eye.ring` / `ringWidth`, `eye.lid`, `eye.brow` — never by pushing the eyeball out.
- **Feather Lab must keep looking and behaving as it does.** Don't edit `src/shared/feather/` to change the kit; `bird/util.ts` only re-exports `birds/math.js` (one source). Before/after shots: `/feather-lab.html?still`.
- **Units are metres and kilograms**; the root is the centre of mass, +Z is the bill, +X the bird's left.
- **Real numbers first**: give a new species its real length, span, mass and wing area; the wingbeat comes from the Pennycuick model unless you set a measured `flight.hz`.
- **The coat needs MSAA** (alpha-to-coverage): a `samples: 4` HalfFloat target or an antialiased canvas, else `coverage: false`.
- **Pose through `bird.pose`**, then `bird.applyPose()` (controllers do it in `update`). Head angles are body-relative: use `headAngles(dir, up)` for anything that should look at the world.
- **Over ~26 Hz a 60 fps frame can't show a wingbeat**: the controller strobes the blades and shows the blur fan. Use slow motion (`fly.timeScale = 0.25`) to show strokes.
- **Flocks share** geometry (per species × LOD) and the atlas (per species × tile size): build birds through `createBird` with the same options.
- **Credit**: Feather Lab is ttillberg's codevember-2026/12 "Feather", MIT; keep `src/shared/feather/LICENSE`; both are in `docs/third-party.md`.

## 4. Check the result

1. `node --test tests/unit/birds.test.mjs` (in `npm test`).
1b. Silhouettes (§19 item 8): side and front, flat black, in the controller's perched pose, beside
   a traced reference photo — the shape must read as the species before the feathers do.
2. Coverage (§19 rule 5): every species from the front, side, back, above and below, with `feathers` / `fuzz` / `body` hidden in turn; markings clean; compare with `/feather-lab.html?still` in the lab's framing (front, profile, back, three-quarter, fov 30) under the Lab look (`/aviary.html?look=lab`); a head zoom per species (the eye a dark bead in the feathers, no smooth ring); a back view at 3–10 body lengths for coverage crawl.
3. Look at frames (Playwright, `--use-angle=metal`): `tools/bird-export/demo.html?species=…&pose=live|fly|spread`, `/aviary.html?nohelp&clean&species=…` with `aviary.flush()`, `aviary.hover()`, `aviary.setScene('flock')`. Watch several frames of a flight, not one; check landings land on the branch and no NaN black squares.
4. Feet on the branch (front, side, below) and a calling pose (`aviary.matingCall()`, key 0) per species.
5. `npm run build`.
