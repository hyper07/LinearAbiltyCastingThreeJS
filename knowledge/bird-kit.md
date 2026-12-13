# Bird kit: feathers, plumage, a generic avian rig, nine species and realistic movement

Feather Lab (`/feather-lab.html`, `src/shared/feather/`, TypeScript, WebGL2) is a port of
ttillberg's codevember-2026/12 "Feather" (MIT, `src/shared/feather/LICENSE`): one rigged
hummingbird on a swaying twig, every feather lofted procedurally and lit with a
structural-colour ("thin-film iridescence") lobe, a layered behaviour system, insects,
seeds, ambience, post and a settings panel. The **bird kit** (`src/shared/birds/`, plain
ES modules, three r185) takes what it teaches and makes it reusable for any bird in any
scene: `createFeather`, `createPlumage`, `createBird(species)`, nine `SPECIES` presets and
movement controllers driven by real biomechanics. Proof page: `/aviary.html`
(`src/shared/aviary/`). Ready GLBs: `public/assets/birds/` (`catalog.json`).

| § | covers |
|---|---|
| 1 | how to take a piece: the kit's API, what is pure / portable / bound |
| 2–10 | Feather Lab, component by component (loft, feathers, shader, species data, rig, behaviour, environment, extras, post/settings, pitfalls) |
| 11 | kit: feathers (`featherShape.js`, `feather.js`) |
| 12 | kit: plumage, body and bare parts (`plumage.js`, `body.js`, `iridescence.js`) |
| 13 | kit: the generic rig and pose (`rig.js`) |
| 14 | kit: species presets (`species.js`) — what makes each one read |
| 15 | kit: movement — biomechanics, flight controller, perched behaviour, flocks |
| 16 | kit: LOD, quality and performance |
| 17 | ready assets (GLB, atlases) and the exporter |
| 18 | the Aviary demo |
| 19 | checking your work; known issues |

## 1. How to take a piece

```js
import { createBird, createFlightController, createFlock, createFlockSim, createFeather, SPECIES, resolveSpecies } from '../shared/birds/index.js';
const bird = createBird('kingfisher', { lod: 'hero' });          // or a species object
scene.add(bird.root);
const perch = { at(out) { /* fill out.point (top of the perch), out.up, out.tangent, out.radius */ return out; } };
const fly = createFlightController(bird, { perch, onPush: (point, kg) => branch.kick(kg) });
fly.perchAt(perch, { facing: -1 });
// each frame: fly.update(dt)          — writes bird.pose and applies it
fly.takeOff({ toward }); fly.wander({ centre, radius, height }); fly.land(perch); fly.hover(point, faceTo);
fly.perchLayer.sing(1.5); fly.perchLayer.ruffle(); fly.perchLayer.preen(1); fly.hopBy(0.05);
// a real mating call (recording + calling pose in time with it; null → fall back to song.js)
const calls = createBirdCalls(audioCtx);
const c = await calls.get('robin');
if (c) { calls.play(c, audioCtx.destination); fly.perchLayer.call(c.env, { rate: c.rate, duration: c.duration }); }
```

| file | what | status |
|---|---|---|
| `math.js` | rng, damp, Spring, catmull, noise1 — **one source**: Feather Lab's `bird/util.ts` re-exports it | pure, node |
| `featherShape.js` | vane outline, rachis curve, barbs, colour patterns (bars, spots, edging, gradient, eye-spot, tip band, streak, outer vane, patch) | pure, node |
| `biomech.js` | wingbeat scaling, flap / hover cycles, burst schedules (bounding, flap-gliding), take-off / landing / hop profiles, bank, gait state machine, perched schedule, ruffle, tail flick, breath | pure, node |
| `flock.js` | boids with species spacing (`createFlockSim`) | pure, node |
| `species.js` | `SPECIES`, `WING_PLANFORMS`, `TAIL_SHAPES`, `resolveSpecies`, `lookAt`, `rectrixLengths`, `primaryLengths` | pure, node |
| `quality.js` | `BIRD_QUALITY`, `resolveBirdQuality`, `detectGpu` | pure + one browser read |
| `feather.js` | `createFeather(spec)`, `paintFeather`, `createFeatherAtlas`, `featherSurface` | three + canvas |
| `iridescence.js` | `applyPlumage(material)` (structural-colour lobe, ruffle hinge, downy rim, matte specular), `createPlumageMaterial`, `IRIDESCENCE_GLSL` — the cheap path (mid / far LODs, the body, GLB bake) | GLSL chunk for any MeshStandardMaterial |
| `loft.js` | `Loft(rig)`: Feather Lab's `loft.ts` over the kit's body profile — lab s ↔ kit s by landmarks, lab units (torso normalised), wing strip (`wingUV`, `wingAt`, bulge), `frontLength`, the kit's spine binding; `restWingDef` | three, bound to the rig |
| `coat.js` | `buildCoat(rig, { atlas, density, fuzz })`: Feather Lab's `plumageGeometry.ts` for every species — odometer contour rows, gorget arcs, resting wing on the body strip, real wing and tail from the atlas, fuzz shells, an owl's disc as feathers; `coatLooks`, `foldedWingTip` | three, bound to the rig (node-testable with an unpainted atlas) |
| `plumageMaterial.js` | `createCoatMaterial({ atlas, coverage, unit })`, `createCoatDepthMaterial`: Feather Lab's `plumageMaterial.ts` verbatim + an atlas (`aTuv`) and a unit scale | GLSL, the coat's attribute contract |
| `rig.js` | `createRig`, `createPose`, `applyPose`, `headAngles`, `bodyProfile`, `loftPoint`, `spineStations` (landmarks + joint `pivot`s), `NECK_SHARE`, `CARRIAGE`, `toeLayout`, `tarsusRadius`, `toeRadius` | three |
| `body.js`, `plumage.js` | skin loft, bill, eyes, lids, legs, wing leading edge, owl disc; every feather as one skinned geometry | three, bound to the rig |
| `bird.js` | `createBird(species, { lod, lods, quality, atlas, shadows, flash })` | three |
| `perch.js` | `createPerchBehaviour(bird)` (`.call(env, …)` the calling pose), `headYawLimit(species)`, `callStyle(species)` | three, bound to bird.pose |
| `flight.js` | `createFlightController(bird)`, `createFlock(makeBird, sim)`, `perchedOffset`, `perchFrame` | three |
| `song.js` | `createBirdSong(audioCtx)`: nine synthesised call types (the fallback) | WebAudio |
| `calls.js` | `createBirdCalls(audioCtx)` — each species' real recorded mating / advertising call (`public/assets/birds/calls/`, `calls.json`), `.get(id)`, `.play(call, dest)`; `callEnvelope(samples, sampleRate)` (pure), `envelopeAt` | WebAudio + fetch; envelope pure |
| `lab.js` | re-exports Feather Lab's own hero hummingbird (`createLabBird`, its plumage material and palettes) | Vite only (TypeScript) |

The Feather Lab hero bird is **bound** to its own species table, loft and pose solver
(§4–§6) and keeps its own behaviour (IK foraging, a tongue). Its plumage, though, is now
the kit's too: `createBird(id, { lod: 'hero' })` wears the lab's coat (§12) on every species —
per-barb glints, scallop gorget arcs, fuzz shells, barb-level alpha cutting, the folded wing
as feathers on the body. Use `lab.js` for the lab's own bird and behaviour; use the kit for
every species, for flight, flocks and GLB export.


<!-- §2–§10: Feather Lab (src/shared/feather/), as found -->

## 2. Feather lofting

Space for everything below: root-local, 1 unit = 10 cm, +Z forward, +Y up, +X is the bird's LEFT. The bird's origin is the grip point between the feet on top of the perch; feet to crown is about 1.1 units (`bird/types.ts`). All randomness is seeded: `mulberry32(species.seed)` (1207) for the plumage, `seed + 99` for the fuzz shells, `seed + 501` for the wing-blur streaks.

Naming note: `loft.ts` is the BODY loft (the surface feathers are planted on). The per-feather rachis / vane / barb shape lives in `plumageGeometry.ts` (`Builder.add`) and the barbs themselves are drawn in the fragment shader (§3), not modelled.

### 2.1 Body loft — `bird/loft.ts`, class `Loft`

What: one lofted tube from the tail root (s = 0) to the bill base (s = sections − 1 = 10), every scalar (y, z, axis angle a, half width w, dorsal radius rd, ventral radius rv) Catmull-Rom interpolated through `species.sections` (`util.catmull`, ends clamped). Loft space is `(s, angle)`: angle 0 = belly line, PI = back line, PI/2 = bird's left flank. `phi` elsewhere = angle/PI folded to 0 (belly) … 1 (back).

| Method | Does |
|---|---|
| `center(s)`, `axis(s)` | centre point; unit axis toward the head (`(0, sin a, cos a)`) |
| `point(s, ang)` | surface point. Cross-section is "slightly squared": `k = 1 + 0.06·sin²(2·ang)`, x = `sin(ang)·w·k`, depth `d = −cos(ang)·(rv if cos>0 else rd)·k`. Radii floored at 0.004. Then the folded-wing bulge pushes the point straight out from the axis by `wingBulge`. |
| `surface(s, ang, out)` | p, outward normal n, and t = unit tangent toward the TAIL orthogonal to n (the way feathers lie). Finite differences e = 0.01. |
| `wingUV(s, ang)` / `wingAt(u, v, sign)` | map to/from wing space: u 0 shoulder → 1 rump end of the wing strip, v −1 leading (belly side) → +1 trailing (back side). Strip runs `rest.from` [5.1, 93°] → `rest.to` [0.6, 147°]. Half width piecewise: w0→w1 over u 0…0.35 (smoothstep), w1→w2 over 0.35…1; as an angle = halfWidth / max(meanRadius, 0.03). |
| `wingBulge` | `rest.height · smoothstep(0,0.1,u) · (1−smoothstep(0.8,1,u)) · (1−v²)²` inside the strip |
| `frontLength(s)` / `frontAt(len)` | arc length along the belly line (20 samples per section, cached) and its inverse (binary search). Needed because sections crowd under the chin. |
| `weights(s)` | two spine bones by smoothstep between bone stations `species.spine` (order tail, hips, spine, chest, neck1, neck2, head) |
| `skin(s, ang)` | full 4-bone binding: spine pair + `sternum` (breath leaf; `st = 0.6·along·(0.35+0.65·belly)`, along = smoothstep(hips−0.4, spine, s)·(1−smoothstep(chest+0.2, neck1+0.3, s))) + the THROAT SHEET between `species.throat` [4.5, 7.3]: `throat` bone weight `(1−k)²`, `gular` `2k(1−k)`, `head` `k²` (a quadratic Bezier by belly-line distance k), front mask `smoothstep(0.25,0.85,belly)·smoothstep(t0−0.9, t0, s)`. Top 4 kept, renormalised, padded with `root`. |
| `bodyCoord(s)` | `1 − s/sMax`: 0 at the bill, 1 at the tail. The ruffle wave's coordinate. |

Status: BOUND to `Species` (sections, spine, throat, wing.rest). Port: copy `loft.ts` + `util.ts` + the `Species` type; feed it any sagittal section table. It is a reusable "superellipse-ish tube with a raised strip" for any bird or small furry animal.

### 2.2 Feather geometry builder — `bird/plumageGeometry.ts`, class `Builder` (internal)

Every feather is a small grid card (`cols × rows`) built in bind space from a `FeatherSpec` and merged into one buffer per mesh. Local frame: `S = normal × dir` (across the vane), `H = dir × normal` (hinge axis; +angle lifts the tip).

Row placement along the shaft `v`:
- short cards (rows = 4): `v = [0, 0.5, 0.82, 0.965]` (quill, widest point, tip shoulder, tip);
- blades: `v = (r/(rows−1))^0.9`;
- scallops: `v = r/(rows−1)`.

Outline (half-width profile `prof`):
- `pw = lerp(1.25, 2.1, round)`; `close = (1 − tipT^pw)^(1/pw)` with `tipT = clamp((v−0.5)/0.5)` (a superellipse closes the tip);
- cards: `prof = lerp(0.5, 1, smoothstep(0, 0.5, v)) · close`;
- blades: `lerp(0.4, 1, smoothstep(0, widen ?? 0.12, v)) · (last row ? 0.42 : (1 − clamp((v−0.8)/0.2)^2.2)^0.45)`;
- the tip row bows forward `vv = v + (1−v)(1−u²)` so outlines read round;
- vane asymmetry: x scaled by `1 − asym` on one side, `1 + asym` on the other;
- scallop (gorget only): lower half a waisted rectangle (`lerp(0.72, 1, v/0.5)`), upper half swept into a true semicircle (`x = sin(u·PI/2)·hw`, `along = 0.5L + cos(u·PI/2)·0.5L`), uv then carries the true shape (`x/hw, along/L`).

Shape: `drop = cup·hw·(u·prof)² + curl·L·vv²` pushed along −normal (transverse cup + longitudinal curl). Normal bent by `2·cup·u·prof` across and `2·curl·vv` along. Soft feathers lerp their normal toward the skin normal by `lerp(0.45, 0.8, min(loose·2, 1))` so the coat shades as one surface. Platelet normal `In` follows the dome: `iriNormal + S·0.3·cup·u·prof + dir·0.1·(vv−0.6)`.

Index: two triangles per cell, `(a, b, a+1, b, b+1, a+1)`. `build()` sets a fixed bounding sphere (centre (0, 0.4, −0.1), r 2.5) and box (−2…2, −2…3, −2…2); meshes are `frustumCulled = false` anyway.

### 2.3 Vertex attributes (all three plumage meshes share this layout)

| Attribute | Type | Holds |
|---|---|---|
| `position` | f32×3 | bind-space vertex |
| `normal` | i16 norm ×3 | shading normal (already pulled toward skin for soft feathers) |
| `uv` | f32×2 | cards: (u −1…1 across, vv 0 root…1 tip); scallops: true shape; fuzz: (column 0…560 round the body, arc distance from the bill) |
| `aRoot` | f32×3 | feather root point (hinge pivot). Fuzz: the vertex itself |
| `aHinge` | i16 norm ×3 | hinge axis. Fuzz: (1,0,0) unused |
| `aData` | f32×4 | x = per-feather rand 0…1; y = body coord `bodyCoord(s)·0.8` (0…0.8) OR wing id 2/3 (rest wing L/R), 4/5 (real blades L/R), 1 for tail; z = lift gain (look.lift, + 0.9·standing on the crown); w = channel 0 none, 1 gorget, 2 crown, 3 flight, 4 fuzz. Fuzz: x = shell fraction 0…1 |
| `aIriN` | i16 norm ×3 | platelet (structural-colour) normal |
| `aBase` | u16 norm ×4 | rgb base pigment, a = iriStrength/4 |
| `aTip` | u16 norm ×4 | rgb tip pigment, a = loose (0 crisp … 1 down). Fuzz: a = fuzz density |
| `aIri` | u16 norm ×4 | rgb head-on structural colour, a = iriPower/32 |
| `aIri2` | u16 norm ×4 | rgb grazing structural colour, a = cover (fraction of length hidden under the row above; for blades 0.2/0.8 = which edge leads). Fuzz: a = shell layer 0…1 |
| `skinIndex` / `skinWeight` | u16×4 / u16 norm ×4 | 4-bone binding (one bone at weight 1 for blades and arm coverts) |

Colours are stored as linear `THREE.Color` values (hex → `new Color(hex)`), clamped 0…1 by the u16 packing, so pigments must stay ≤ 1 per channel.

### 2.4 Contour feathers — `addContour(b, rig, rng)`

Rows are NOT loft rings. Pass 1, "odometers": walk s from `sMax − 0.015` down to 0.03 in steps of `FINE = 0.001` units of travel on the fastest side (`ds = FINE / maxSpeed`, speed sampled at `COARSE = 40` angles), with `BINS = 240` directions round the body. Each bin accumulates its own surface travel and starts row r when it has travelled one pitch `width · aspect · rowStep` of the look it is in (`acc = min(acc − pitch, pitch·0.5)` carry-over). Result: `rowS[r][bin]` = s where direction `bin` starts row r — lines of equal "feathers from the bill", evenly spaced on both sides of the neck bend, big body feathers coming round less often than face feathers.

Pass 2: walk each row sideways from the belly line both ways (`sign ±1`, `BINS/2` steps). A running phase `q` counts feather pitches; odd rows start half a pitch off (brick pattern); after a gap (NaN bin) the fragment starts on a random phase. Pitch across = `width · (look.spacing ?? 0.6)`. Jitter along s `(rng−0.5)·0.25·width·aspect·rowStep/0.11 · (1 + 2·loose)`; across `(rng−0.5)·lj·width/0.15` with `lj = lerp(0.12, 0.5, loose)` (×(1 + 1.8·smoothstep(6.0, 6.7, s)) on the crown/nape for non-fine looks).

`sizeAt(s, phi)`: plain contour feathers grade their width across tract borders: `(2w + w(s−0.45) + w(s+0.45))/4` (show scales keep theirs).

`plant(s, a)` per feather, in order:
1. skipped inside an eye (`< eyeR·1.02` of either eye centre);
2. skipped on the folded-wing strip (`u 0.04…0.97, |v| < 0.9`) except DRAPE: flank fluff spilling over the leading edge near the wrist (`v < −0.3, u < 0.5`, noise test `< 0.75·smoothstep(−0.3, −0.75, v)·(1 − smoothstep(0.32, 0.5, u))`), drawn with the `flank` look and +9° tilt;
3. look picked with jitter `(s ± 0.03, phi ± 0.006, rnd)`;
4. the HAIRCUT: `rise = (1 − smoothstep(7.1, 9.0, s))^1.4`, `hair = smoothstep(0.56, 0.86, phi)·rise·smoothstep(6.25, 7.0, s)`, `sleek = smoothstep(0.5, 0.8, phi)·smoothstep(8.5, 9.2, s)`; below s 8.5 half of would-be crown scales (`rng < 0.5·smoothstep(0.7, 0.9, phi)`) become dark `head` feathers standing up;
5. `unruly = smoothstep(6.0, 6.7, s)·smoothstep(0.35, 0.6, phi)·(0.35 + 0.65·rise)` (not for fine or stripe looks); clump noise `noise1(s·11 + phi·37, 51)`; gaps: skip if `clump > 0.45 && rng < 0.4·unruly`;
6. gorget-look points are skipped (laid out by `addGorget`); `beside` = 2 (skip) if the gorget is 0.035 phi away, 1 (lie flat) if 0.08 away, only for s 4.6…8.2, phi < 0.5; `under` = collar feathers under the gorget's lower rim (s 4.2…5.6, phi < 0.4, gorget at s+0.5) lie flat;
7. tone (§2.9) × `wingShadow`;
8. tousle: `size = 1 + (rng−0.5)·lerp(0.26, 0.65, loose)`; `len = width·aspect·size·(1 + standing·(0.3 + 1.3·rng²) + unruly·(rng−0.5)·0.5)`; strays `rng < 0.035·loose + 0.14·standing` get +8…18° tilt and ±0.45 rad yaw; `tilt = look.tilt + (rng−0.5)·lerp(6, 17, loose) + nB·7·loose + stray` degrees; `yaw = (rng−0.5)·lerp(0.17, 0.72, loose) + nA·0.4·loose + …`; `roll = ((rng−0.5)·0.7 + nB·0.3)·loose + …` (nA, nB = `noise1` seeds 21, 22). Beside/under → tilt ×0.35. Near the wing (`|v| < 1.7`) tilt ×(1 − 0.6·near). `tilt = tilt·(1 − 0.55·sleek) + standing·(14 + 30·rng² + 9·clump)°`; gain `look.lift + 0.9·standing`;
9. lay along the skin: direction aims at the surface point `0.85·len` back along s, raised by `len·sin(tilt)` (rides over bulges instead of cutting through); normal = average of the two surface normals, orthogonalised; then yaw about the normal and roll about the shaft;
10. card: `cols = fine ? 5 : 3`, `rows = 4`, `curl = lerp(0.1, 0.02 + rng·0.22, loose)`, `cover = clamp(1 − rowStep, 0.1, 0.9)`, coord `bodyCoord(s)·0.8`, `skinAt = sheetSkin(...)` on the throat sheet.

`sheetSkin(rig, s, a, root)`: for feathers on the throat (s ≥ throat[0] − 1.1, cos a ≥ −0.5) bind EVERY VERTEX where it lies on the skin (by the smaller of local-s offset and belly-line distance via `frontAt`), not the whole feather at its root, so rows close up over each other when the head comes down instead of scales lifting or sinking.

### 2.5 Gorget — `addGorget(b, rig, rng)`

Scales in concentric arcs about a centre on the midline 0.5 sections above the top of the gorget tract (`sC = min(sTop + 0.5, sMax − 0.3)`), measured on the throat UNROLLED (distance down the midline, distance round the neck; `DS = DA = 0.02`). Arc radius rho starts at `max(rhoMin, 0.3·width)`, steps `w·aspect·rowStep`. Per arc: `t = (rho − rhoMin)/(rhoMax − rhoMin)`, `w = width·lerp(0.6, 1.3, t)` (small at the chin, big at the rim), count `round(2π·rho/(w·spacing))`, odd arcs half-offset, angle jitter 0.12·w/rho. Sample miss > 0.03 = outside the tract. Scale points down the fall line, leaning outward `sign(th)·min(|th|·0.5, 0.6) ± 0.07` rad (never radial). Tilt `look.tilt ± 1.5°`. Hue by radius: `h = t ± 0.08`; h < 0.45 → lerp to indigo `0x3a34ff` by `(1 − h/0.45)·0.85`; else to magenta `0xd62cc8` by `((h−0.45)/0.55)·0.8`. Cards: 9 × 6 scallops, cup 0.16, curl 0.05, size ×(0.94…1.06); "exposed" top scales (nothing lies 0.7·len above) get `cover 0.25` (whole disc shows). Bound per vertex with `sheetSkin`.

### 2.6 Wings — real blades `addWing` vs resting strip `addRestWing`

Two wings coexist; the shader swaps them by `uWingSpread` (§3.1).

REAL wing (`addWing(b, rig, side, rng)`, ids `WING_REAL_L = 4` / `WING_REAL_R = 5`): blades on the primary/secondary bones in their folded rest pose, each bone +Z along the shaft, +Y out of the upper surface. Per blade: Z jitter ±0.01 rad about Y, Y jitter ±0.06 about Z; cards 3 × 9, round 0.75, cup 0.12, curl 0.012, widen 0.3, base `wing.color` × (0.7…1.3), tip ×0.8, iri = iri2 = `wing.sheen`, iriStrength 0.22, iriPower 2.5, channel `CH_FLIGHT`, cover 0.2/0.8 (leading edge flag). Primaries: length `lerp(0.34, 0.9, f^0.75)`, width `0.062·lerp(1.15, 0.8, f)`, asym `lerp(0.2, 0.5, f)`. Secondaries: length `lerp(0.27, 0.2, f)`, width 0.064, asym 0.15. Arm coverts on hand/forearm, four rows:

| off | len | w | lift | n |
|---|---|---|---|---|
| −0.02 | 0.075 | 0.034 | 0.006 | 15 |
| 0.0 | 0.1 | 0.04 | 0.008 | 14 |
| 0.024 | 0.13 | 0.046 | 0.01 | 14 |
| 0.05 | 0.17 | 0.05 | 0.012 | 13 |

(position a = lerp(−0.55, 0.9, …) elbow → wrist → hand; tilt 0.06…0.14 rad; yaw 0.1…0.4 (+0.25 on the forearm)).

RESTING wing (`addRestWing`, ids `WING_REST_L = 2` / `WING_REST_R = 3`): not on wing bones at all — feathers planted on the loft's wing strip and skinned to the spine like the coat, so the folded wing can never come away from the body from any angle. `lay(u, v, len, dv, lift, tiltDeg)` plants along the strip.
- Coverts: 7 rows, `u = lerp(0.03, 0.3, 0.4f² + 0.6f)`, `w = lerp(0.024, 0.05, f)`, `len = w·lerp(2.2, 3.4, f)`, count `max(3, round(2·halfWidth/(w·0.62)))`, lift 0.004 + 0.004f, tilt 7…12°, look `wingCovert`.
- Filler: u 0.42…0.98 step 0.04 at v ∈ {−0.82, −0.3, 0.3, 0.82}, 0.085 long, 0.05 wide, tilt 4°, so no skin shows near the rump.
- Remiges: secondaries (6) at `u lerp(0.2, 0.3)`, `v lerp(0.82, 0.3)`, w 0.066, len `lerp(0.19, 0.27)`, dv −0.3; primaries (10) at `u lerp(0.3, 0.42)`, `v lerp(0.25, −0.8)`, w `lerp(0.068, 0.05)`, reach `lerp(0.52, 1, f^0.8)`, all aimed at the MEET point over the tail: `tailRoot + tailDir·tail.length[1]·rest.cross[0] + tailUp·0.035`, x = `rest.cross[1]·sign` (left wingtip lies on top: +0.014 up). Lift `0.016 − k·0.0007` stacks inner over outer. CLEARANCE solve: each straight blade (curl 0.035) is tested at t = 0.25, 0.45, 0.65, 0.85, 1 against a 27 × 15 grid of strip points (`u = i/20`, v −2.2…2.2); needs `≥ 0.005 + 0.012·t − k·0.0003`; else the tip moves 0.005 out, up to 60 iterations. Gives the wingtip standing off the rump with a shadowed gap. Cards 3 × 9, cup 0.1, widen 0.2.

### 2.7 Tail — `addTail(b, rig, rng)`

One blade per rectrix bone (5 per side): cards 5 × 14, round 1, cup 0.06, curl 0.01, width `tail.width` 0.13, length `lerp(0.61, 0.66, f^1.4)` (f = |k|−0.5 over count−1), asym `0.12·sign(k)`, widen 0.45, base `tail.color` × (0.85…1.15), tip ×0.8, sheen `0x46546c` (iriStrength 0.2); the central pair (f < 0.1) carries the back's green `0x1f6a58` at 0.13. iriPower 3, coord 1, `CH_FLIGHT`.

### 2.8 Fuzz shells — `buildFuzz(rig, layers = 3, rings = 120, segs = 80)`

Three loft-shaped shells drawn by the same material with channel `CH_FUZZ` (4): heights `lerp(0.008, 0.03, layerFrac)` × `(0.5 + 0.5·min(fuzz·2, 1)) · clamp(look.width/0.03, 0.4, 1)` (small head feathers get short fuzz: no halo). `COLUMNS = 560` hair columns; sTop = sMax − 0.12. Density per vertex `look.fuzz ?? min(0.55 + loose·0.6, 1)`, faded off near the eyes (`smoothstep(1.25R, 2.1R)`), the bill root (`1 − smoothstep(sMax − 0.7, sMax − 0.2, s)`) and the wing strip (`smoothstep(0.85, 1.15, |v|)`). Over show scales `aBase.a = 0` (fuzz stays dark; the scales shine). Vertex attributes reuse the layout (see §2.3). This is the "fur" read and the frayed silhouette.

### 2.9 Colour pattern (base → tip, tone, variation)

- Each feather has `base` (root) and `tip` pigment from its look, × a per-feather jitter `j = (0.8 + 0.4·rng)·shade` (`specFromLook`). Structural colour `iri = look.iri lerp look.iriGraze by rng²·0.45`, `iri2 = look.iriGraze`. Strength `look.iriStrength · lerp(0.75 + 0.5·rng, 2.6·rng^2.5, sparkle) · (1 + 1.5·gold) · glit`; power `look.iriPower·(0.8 + 0.5·rng)`.
- `toneAt(species, look, s, phi)`: `shade = 1 + patch·(0.6·noise1(s·2.7, 5) + 0.6·noise1(phi·8 + s·1.3, 6))`; glitter patches `glit = lerp(0.12, 1.7, smoothstep(−0.25, 0.45, …noise seeds 41, 42))` (fine looks: 1); gold wash on plain feathers with iri > 0 and s < 6: `smoothstep(0.05, 0.6, noise 31/32)·goldAmount`, tip lerps to `shading.gold`; flanks darker by `shading.flank` over `phi 0.2…0.95` up to s 4.6…5.6; underside darker by `shading.under` for s < 2.6, phi < 0.7.
- `wingShadow(loft, s, a)`: the coat under the folded wing's leading edge is darkened to `1 − 0.62` (under) or `1 − 0.25` (behind, v > 0.8).
- Fragment-side per-feather variation (soft feathers only): warm/cool tint `mix((1.05, 0.98, 0.93), (0.95, 0.98, 1.06), fract(rnd·17.13))`, value `mix(0.87 + 0.26·r2, 0.76 + 0.08·r2, plush)`, worn pale tip on 5% of feathers (`+20%` over v 0.6…1).
- Dust and lint (non-scale contour feathers, commoner on dark parts): white SPECK 0.6…2% of feathers, LINT thread 0.4…1.6%, pale down TUFT 0.1…0.4%, each faded out before it gets thinner than a pixel (`clamp(k/fwidth(v) − 0.4)`) so it never sparkles. Colours speck/lint `(0.5, 0.5, 0.48)`, tuft `(0.3, 0.27, 0.27)`.
- Palettes (`bird/palettes.ts`): `PALETTES` = 5 colour turns of the same plumage, each `[hue°, sat, val]` for gorget, crown, body pigment, body sheen. `turnMatrix(turn)` = value × saturation-about-Rec.709-luma × Rodrigues hue rotation about (1,1,1)/√3. `paletteMatrices(p)` → 4 `Matrix3` for `uPal` (applied per VERTEX, so free). Channel 1 uses `uPal[0]` on all four colours, channel 2 `uPal[1]`, everything else `uPal[2]` on base/tip and `uPal[3]` on iri/iri2.

| Palette | gorget | crown | body | sheen |
|---|---|---|---|---|
| Purple-throated mountain-gem | 0,1,1 | 0,1,1 | 0,1,1 | 0,1,1 |
| Ruby-throated | 102, 1.3, 0.78 | −45, 0.95, 0.9 | 170, 0.55, 1.05 | 0, 0.08, 1.9 |
| Anna's | 55, 1.05, 1.1 | 150, 1.05, 1.05 | 175, 0.5, 1.1 | 150, 0.4, 1.0 |
| Sapphire-throated | −28, 1.3, 0.6 | 105, 1, 1 | 150, 0.75, 1 | 32, 1.15, 1 |
| Fiery-throated | 116, 1.25, 0.82 | 55, 1, 0.95 | 185, 0.7, 0.95 | −92, 1.2, 1.15 |

STANDALONE: `palettes.ts` (any material with per-vertex or per-fragment colours can use `turnMatrix`). Palette blend in `main.ts changePalette/updatePalette`: 0.05 s delay, 0.55 s smoothstep lerp of the 9 matrix elements, plus `bird.ruffle('throat', 0.25)`.

### 2.10 Skin under the feathers — `buildSkinGeometry(rig, rings = 64, segs = 36, inset = 0.007)`

The loft pushed in 0.007 along −n, skinned with `Loft.skin`. Faces removed for s 4.3…9.0 where `cos(angle) > −0.25` (throat/front of neck): skin stretched chin to chest would stand in front of the sliding scales. Material: colour `skin 0x1c1616 × 0.5`, roughness 1, envMapIntensity 0.15, DoubleSide (a neck wrung round to preen shows its inside).

LOD: there is no geometry LOD. Level of detail is in the shader: barbs fade to their average by `fwidth` (§3.2); fuzz hairs average by `fwidth(uv.x)`; dust fades by pixel size. Phones only drop shadow casting of `feathers.contour` and halve DOF taps.

Entry: `buildPlumageGeometry(rig) → { contour, flight, fuzz }` (contour = coat + gorget; flight = real wings + resting wings + tail). BOUND to `Rig` + `Species` + `Loft`; the `Builder` card maths and the odometer row layout are portable ideas but the code reads `rig.loft`, `rig.eyes`, `rig.rest`, `species.looks/tracts`.

### 2.11 Port summary for §2

| Component | Status | How to port |
|---|---|---|
| `Loft` | BOUND (Species sections/spine/throat/wing.rest) | copy `loft.ts` + `util.ts` + types; supply your own section table; drop the wing strip by setting `rest.height = 0` |
| `Builder.add` (card/blade/scallop) | portable idea, internal class | lift the class out; it only needs a `FeatherSpec` and fills the §2.3 attributes; give `bones/weights` of your own skeleton or a single bone |
| `addContour` odometer rows | BOUND (Loft, lookAt, eyes, wing strip, hard-coded s ranges) | reuse the two-pass algorithm on any parametric (s, angle) surface; remove the haircut/gorget/drape special cases |
| `addGorget` arcs | BOUND (gorget look, throat) | reuse for any radiating scale patch (fish gill, dragon chin): sample the tract unrolled, step arcs by `w·aspect·rowStep` |
| `addRestWing` / `addWing` / `addTail` | BOUND (rig wing/tail bones, strip) | keep only if you also port the solver's wing logic and the shader's wing ids |
| `buildFuzz` | BOUND (Loft) | the shell + per-vertex density idea ports to any skinned body: offset copies along the normal, `aData.w = 4` |
| `palettes.ts` | STANDALONE | `turnMatrix([hue, sat, val])` → `Matrix3`; multiply colours per vertex in any shader |

---

## 3. The plumage material

### 3.1 Vertex hinge — `bird/plumageMaterial.ts`

`createPlumageMaterial() → { material: MeshStandardMaterial, uniforms: PlumageUniforms }`. Base: `color 0xffffff, roughness 0.6, metalness 0, side DoubleSide, alphaToCoverage: true`; `customProgramCacheKey = 'plumage-v47'`. Everything is injected with `onBeforeCompile` string replaces, so all three.js lighting, env map, shadows, fog and tone mapping still apply.

Uniforms (`PlumageUniforms`):

| Uniform | Meaning | Default |
|---|---|---|
| `uFluff` | global lift, radians | 0 |
| `uLift[8]` | lift profile along the body, [0] bill … [7] tail | zeros |
| `uGorget`, `uCrest` | extra lift on channels 1 and 2 | 0 |
| `uWingSpread` vec2 | per wing 0 folded … 1 spread; > 1.2…1.6 blades fade (blur takes over) | 0 |
| `uWingLift` vec2 | resting-wing feathers hinged off the body | 0 |
| `uWingOut` vec4 | resting wing swung off the flank as one piece [L out, L twist, R out, R twist] | 0 |
| `uWingPivot`, `uWingSpan`, `uWingChord` | pivot (strip at u 0.03, v 0.3) and axes, left wing, object space; set once by the solver | (0,0,0), (0,0,−1), (0,1,0) |
| `uFlash` | head-on structural lobe gain | 1 |
| `uGlint` | directional-light glint gain | 1 |
| `uPal[4]` | colour matrices (§2.9) | identity |

GLSL chunks (exported as consts in the file, shared with the depth material):
- `DEFORM_DECL`: attributes `aRoot, aHinge, aData`, uniforms, `rotAxis(v, k, c, s)` (Rodrigues), `wingSwing(v, right)` (twist about the span, then out about the chord, mirrored for the right wing).
- `DEFORM_BODY`: `fCoord = clamp(aData.y,0,1)·7`, linear sample of `uLift`; `fAng = aData.z·(uFluff + fWave)·(0.6 + 0.8·aData.x)` + `uGorget` on channel 1 / `uCrest` on channel 2; wing flags `fRest` (id 2/3), `fReal` (id ≥ 4), `fRight`; `fUnfold = smoothstep(0.03, 0.35, spread)`; `fBeat = 1 − smoothstep(1.2, 1.6, spread)`; resting wing adds `uWingLift·(0.5 + rand)`.
- `DEFORM_WING` (replaces `begin_vertex`): fuzz (channel > 3.5) moves along its normal `normal·max(fAng, −0.1)·0.05`; feathers rotate `aRoot + rotAxis(position − aRoot, aHinge, cos fAng, sin fAng)`; resting wing then swung about the pivot and, as the wing spreads, collapsed into the body (`mix(transformed, aRoot − normal·0.03, fUnfold)`); real blades grow out of their roots (`mix(aRoot, transformed, fUnfold·fBeat)`).

Normals and platelet normals are rotated by the same hinge (`beginnormal_vertex`), skinned (`skinnormal_vertex` also skins `fIriN`) and passed as `vIriN` in view space. Varyings: `vFUv, vFData (rand, channel, fAng), vBase, vTip, vIri, vIri2, vIriN`.

### 3.2 Fragment: barbs, shaft, scallops, fuzz hairs (`color_fragment`)

Channel decides the branch: `flight = channel > 2.5`, `scale = 0.5 < channel < 2.5` (gorget, crown), `scallop = channel 1`, `loose = vTip.a`, `plush = smoothstep(0.62, 0.85, loose)` on soft feathers.

- FUZZ (channel 4): hair columns from uv, two overlapping column sets (second at ×1.63, offset 17.3) with a slow sway `sin(v·11 + floor(u·0.07)·2.1)·1.3 + sin(v·4.3 + u·0.021)·2.2`; hair length `mix(0.018, 0.045, hash)`; width `1 − smoothstep(0.14, 0.36, |fx|)`; taper `smoothstep(0,0.12,fy)·(1 − smoothstep(0.5,1,fy))`; kept if `hash > 1 − density`, `density = vTip.a·mix(1, 0.55, layer)`. Far LOD `lodF = clamp(fwidth(u)·1.3)` → alpha `density·0.45`. Edge-on shells fade `smoothstep(0.34, 0.74, |N·V|)`. Colour `mix(base, tip, 0.75)` × tone. Interleaved-gradient screen noise ±0.15 on alpha to break coverage banding. Glints on hair dashes `step(0.62, pick)·dash·2.6`.
- BARBS: `outline = mix(0.5, 1, smoothstep(0, 0.5, v))·(1 − clamp((v−0.5)/0.5)^1.9)^0.53`; contour/scale fan `fanX = u·outline/(v + 0.4)·1.4`, frequency `scale ? 7 : mix(8.5, 6.5, loose)` barbs per unit; flight blades diagonal `arg = v·520 − |u|·38 + rnd·6.28`; scallops `sFan = u/(0.5 + 0.6v)` + per-scale bend and two sine wobbles, `mix(8, 12.5, hash)` ridges. `lod = smoothstep(1.2, 3.0, fwidth(arg))` (0 resolved, 1 sub-pixel). `strand = smoothstep(0.3, 0.78, 0.5 + 0.5cos arg)` (scallop: broad ridges with thin grooves). `fBarb = (2·ridge − 1)·(1 − lod)`.
- SHAFT: `1 − smoothstep(0, flight ? 0.07 : 0.09, |u|)`; darkens contour feathers to ×0.72 (×(0.7 − 0.5·plush)). Blades: pale quill `1 − smoothstep(0.012, 0.05, |u|)` fading over v 0.55…0.95, dark groove beside it (−30%), colour `base·2.6 + 0.004`.
- Pigment `mix(base, tip, flight ? 0.5 : mix(smoothstep(0.3, 1, v), 0.62 + 0.3v, plush))`.
- Overlap occlusion at the root: `cover = vIri2.a·(1 − clamp(fAng·1.6, 0, 0.8))` (a lifted feather shows more of itself), `bare = smoothstep(cover − 0.3, cover + 0.12, v + 0.1(1 − |u|))`, `occ = scale ? 0.42 : mix(0.74, 0.96, plush)` → 1 where bare. Blades `mix(0.5, 1, smoothstep(0, 0.25, v))`.
- Scales: pale fringe `−0.45·smoothstep(0.8, 1, edge)`; barb contrast `1 + 0.35·fBarb` (flight 0.26).
- Soft feathers: strands carry colour, gaps nearly dark: `mix(mix(0.3, 0.74, plush), mix(1.3, 1.08, plush), strand)` → 0.86 at LOD.
- Blades: stack strip shading (`lead = u·sign(cover − 0.5)·(front ? 1 : −1)`; `mix(0.42, 1.25, strip²)`), per-feather warm/cool `mix((1.12,0.96,0.9), (0.9,0.96,1.12), rnd)`, paler worn edge, underside ×2 (+tiny blue), translucent free edge `fEdge`.
- Alpha (only `#ifdef ALPHA_TO_COVERAGE`): every barb ends at its own length `cut = mix(scale ? 0.7 : mix(0.62, 0.45, loose), 1.03, h²)`, vane splits on `h2 < 0.05 + 0.1·loose` (−0.45); scallop rim is a comb `1 − 0.13·h2² (−0.12 on 7%)`; soft edges open between barbs; far LOD = soft outline `1 − smoothstep(mix(0.82, 0.5, loose), 1.06, edge)·mix(0.35, 0.8, loose)`. Blades: unzipped notches on 3.5% of barbs near the edge.

### 3.3 Structural-colour lobe (`aomap_fragment`, adds to `totalEmissiveRadiance`)

```
nI = normalize(vIriN); V = geometryViewDir
c = clamp(dot(nI, V) + (fBarbRand − 0.5)·fTilt, 0, 1)     // fTilt: soft 0.35, scallop 0.16, other scale 0
power = vIri.a·32; strength = vBase.a·4
colV = mix(iri2 /*grazing*/, iri /*head-on*/, smoothstep(0.3, 0.8, c))
gold strand:  colV → (g·1.15, g·1.05, b·0.25) by fSoft·clamp((0.4 − hue)/0.4)·0.85
teal strand:  colV → (r·0.5, g·0.95, g·0.95) by fSoft·clamp((hue − 0.68)/0.32)·0.6
flash = colV·c^power·(ambient·2.2 + 0.05)·uFlash      // ambient = (irradiance + iblIrradiance)/PI
per directional light: H = normalize(L + V); flash += colL·(N·H)^(power·8)·max(N·L,0)·lightColor·0.35·uGlint
fl = flash·strength;  fl *= 1/(1 + max(fl.rgb)/0.55)   // soft ceiling: saturates, never goes white
totalEmissive += fl·fIriMask
totalEmissive += (0.55, 0.6, 0.75)·fEdge·(ambient·0.22 + 0.003)   // blade edge picks up sky
indirectDiffuse += diffuse·ambient·pow(clamp(1 − N·V), 3)·mix(2.5, 1.6, fSoft)   // downy grazing light
directSpecular  *= blade 0.18 | soft 0.06 | scale 0.22
indirectSpecular *= blade 0.12 | soft 0.06 | scale 0.3
```
`fIriMask`: flight 1; scales `bare (scallop: mix(0.3, 1, bare)) × mix((0.3 + 0.95·strand)·(scallop ? 0.62 + 0.85h² : 1), 0.62 + 0.18·ridge, lod) × (1 − 0.3·shaft, not scallop) × (1 − 0.6·smoothstep(0.8, 1, edge))`; soft feathers `bare × streak`, `streak = mix(strand·(0.25 + 2.3h²), 0.55·(1 + 1.6·[10% of feathers]), lod)` so velvet still glints at distance.

Roughness (`roughnessmap_fragment`): fuzz 0.95, flight 0.8, scales 0.55, soft 0.92, each + 0.06·fBarb, clamped 0.08…1.

Note the "thin-film iridescence" is NOT three's `iridescence`: it is this custom emissive lobe around a per-feather platelet normal with a two-colour angle ramp.

### 3.4 Depth material and wing blur

`createPlumageDepthMaterial(uniforms)`: `MeshDepthMaterial({ side: DoubleSide })` with `DEFORM_DECL` + `DEFORM_BODY + DEFORM_WING` injected at `begin_vertex` (beginnormal does not run in the depth pass without a displacement map). Cache key `'plumage-depth-v5'`. Set as `customDepthMaterial` on `contour` and `flight` (not fuzz, which does not cast) so a ruffled bird casts a ruffled shadow.

`bird/wingBlur.ts`, `createWingBlur(rig) → { set(amount, tilt = 0.6), dispose }`: per side a shallow fan of 4 cones (`elev −24, −8, 8, 24°`), `NA = 28` angular × `NR = 6` radial, sweep `phi = −98° … +74°` (behind the back to in front of the breast), radius `R = hand + primaryLen[1]·0.92`, figure-eight vertical wobble `tan(elev)·r·R·(0.6 + 0.4cos(2π(a−0.5)))`. Vertex alpha envelope: thin at root and tip, heavy at both stroke ends `(0.5 + 0.9·|2a−1|^2.5)`, centre cones 0.5, outer 0.36. Alpha map: 64 × 4 `DataTexture` of radial streaks (12% sharp). `MeshBasicMaterial` colour `wing.color × 1.6`, transparent, depthWrite false, renderOrder 2, parented to the chest bone at the shoulder. `set()` re-randomises rotation (±0.08, ±0.1, ±0.06 rad), opacity `amount·(0.8…1.25)` and the streak offset every frame. STANDALONE in idea (any small fast wing); the code reads `rig.species.wing`, `rig.rest.chest/shoulder`, `rig.bones.chest`.

Status of §3: the vertex hinge is a GLSL CHUNK that depends only on the attribute contract (§2.3); the fragment is a GLSL CHUNK for `MeshStandardMaterial` that depends on the same attributes. Both are portable to any mesh that supplies `aRoot/aHinge/aData/aIriN/aBase/aTip/aIri/aIri2` (e.g. a feathered hat, a peacock, scales on a fish or dragon). The resting/real wing logic assumes ids 2…5 in `aData.y`.

---

## 4. Species data — `bird/species.ts`

### 4.1 Types

- `Section { y, z, a (axis deg, 90 up, 0 forward), w (half width X), rd, rv }`.
- `FeatherLook { width, aspect (length = width·aspect), rowStep (row pitch as fraction of length), tilt (deg), lift (gain on fluff/ruffle), cup, round (0 pointed … 1 round), base, tip (sRGB hex), iri, iriGraze, iriStrength, iriPower, iriAlign (0 skin … 1 iriAim), iriAim?, jitter (platelet noise), channel? 'gorget'|'crown', spacing? (default 0.6), loose? (0 crisp … 1 down), fuzz? (default from loose), sparkle? (0 all alike … 1 scattered), fine? (5 cols, no size grading) }`.
- `Region`: `band { s:[a,b], phi:[a,b], soft? (ragged edge in s) }` | `blob { at:[s,phi], r:[rs,rphi], pow? (superellipse, 2 = ellipse), soft? }` | `streak { from, to, r:[rs,rphi] }` (capsule). Tested by `inRegion`; `lookAt(species, s, phi, rnd)` returns the LAST matching tract's look (default `body`).
- `Tract { name, look, region }`.
- `WingDef { shoulder, upper, fore, hand, primaries, secondaries, primaryLen[inner,outer], secondaryLen, primaryWidth, secondaryWidth, rest { from:[s,deg], to:[s,deg], width:[shoulder, widest, rump], height, cross:[tailFrac, x] }, color, sheen }`.
- `TailDef { rectrices (per side), length[central, outer], width, droop (deg below horizontal), restFan, maxFan (deg per feather), color }`.
- `BehaviourDef { breathHz[rest, alert], holdCalm, holdAlert (fixation s), saccade [a, b] (dur = a + b·deg), neckShare [neck1, neck2], blinkEvery, ruffleEvery, tailEvery, wingEvery (s), billUp (deg) }`.
- `Species { name, seed, sections, throat [s0, s1], spine {tail, hips, spine, chest, neck1, neck2, head}, eye {s, phi, radius, inset}, bill {length, radius, droop, color}, looks, tracts, skin, shading {flank, under, patch, gold, goldAmount}, wing, tail, legs {spread, hip, toe, perchRadius, color}, behaviour }`.

### 4.2 `MOUNTAIN_GEM` (Lampornis calolaemus, male), seed 1207

Sections:

| # | y | z | a | w | rd | rv | role |
|---|---|---|---|---|---|---|---|
| 0 | −0.07 | −0.32 | 60 | 0.035 | 0.03 | 0.035 | vent / tail root |
| 1 | 0.04 | −0.245 | 60 | 0.15 | 0.105 | 0.13 | rump |
| 2 | 0.17 | −0.165 | 63 | 0.225 | 0.16 | 0.2 | hips |
| 3 | 0.34 | −0.09 | 68 | 0.262 | 0.185 | 0.25 | belly |
| 4 | 0.52 | −0.035 | 76 | 0.258 | 0.185 | 0.245 | chest |
| 5 | 0.67 | −0.005 | 84 | 0.236 | 0.185 | 0.212 | shoulders |
| 6 | 0.775 | 0.008 | 80 | 0.205 | 0.182 | 0.19 | neck |
| 7 | 0.887 | 0.052 | 62 | 0.15 | 0.17 | 0.17 | head |
| 8 | 0.926 | 0.116 | 38 | 0.117 | 0.14 | 0.14 | crown / chin |
| 9 | 0.925 | 0.195 | 18 | 0.066 | 0.09 | 0.07 | forehead / face |
| 10 | 0.905 | 0.245 | 8 | 0.03 | 0.032 | 0.028 | bill base |

Other scalars: throat [4.5, 7.3]; spine tail 0.3, hips 1.9, spine 3.0, chest 4.1, neck1 5.3, neck2 5.95, head 6.55; eye s 7.8, phi 0.535, radius 0.037, inset 0.84; bill length 0.44, radius 0.02, droop 0.022, colour `0x070707`; skin `0x1c1616`; shading flank 0.6, under 0.6, patch 0.3, gold `0x5a5a2c`, goldAmount 0.22.

Looks (`scale` preset = round 1, cup 0.5, fine true, spacing 0.8, fuzz 0):

| look | width | aspect | rowStep | tilt | lift | cup | round | loose | fuzz | base | tip | iri | iriGraze | iriStr | iriPow | align / aim | jitter | sparkle |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| body | 0.03 | 2.1 | 0.3 | 13 | 1 | 0.3 | 0.7 | 0.55 | 0.3 | 201c24 | 4f4656 | 4a8a2c | 8a6a1c | 0.12 | 6 | 0 | 0.5 | 0.6 |
| belly | 0.033 | 2.5 | 0.24 | 11 | 1.2 | 0.25 | 0.65 | 0.75 | – | 28222f | 6a5c75 | 6a8a2a | 8a6a2a | 0.10 | 5 | 0 | 0.5 | 0.6 |
| flank | 0.036 | 2.8 | 0.24 | 12 | 1.3 | 0.2 | 0.55 | 0.9 | – | 231d2a | 60546a | 5a6a3a | 6a4a2a | 0.06 | 4 | 0 | 0.5 | 0.7 |
| down | 0.04 | 2.6 | 0.24 | 26 | 1.4 | 0.15 | 0.5 | 1 | – | 1c1618 | 40353a | ffffff | ffffff | 0 | 2 | 0 | 0.3 | – |
| back | 0.03 | 2.0 | 0.31 | 11 | 0.9 | 0.35 | 0.75 | 0.45 | 0.3 | 1f1d26 | 4a4655 | 3a9a3a | 8a6a18 | 0.24 | 7 | 0 | 0.5 | 0.45 |
| scapular | 0.042 | 3.3 | 0.24 | 21 | 0.8 | 0.3 | 0.6 | 0.6 | 0.4 | 211e28 | 514c5c | 3a8a3a | 8a6a18 | 0.2 | 6 | 0 | 0.5 | 0.5 |
| collar | 0.027 | 1.45 | 0.36 | 12 | 0.8 | 0.35 | 1 | 0.3 | 0.12 | 121318 | 24282c | 1fa060 | 0a5a5a | 0.32 | 12 | 0.3 / [0, 0.1, 1] | 0.55 | 0.6 (spacing 0.7) |
| head | 0.017 | 1.8 | 0.34 | 12 | 0.45 | 0.35 | 0.9 | 0.4 | 0.22 | 121217 | 2a2a33 | 1c7a50 | 50501a | 0.28 | 7 | 0 | 0.45 | 0.4 |
| mask | 0.012 | 1.7 | 0.36 | 10 | 0.2 | 0.3 | 0.9 | 0.35 | 0.25 | 040405 | 0c0c0d | 101820 | 000000 | 0.04 | 4 | 0 | 0.2 | – |
| velvet | 0.015 | 1.6 | 0.28 | 6 | 0.15 | 0.2 | 0.7 | 0.8 | 0.7 | 040303 | 0f0b09 | 000000 | 000000 | 0 | 2 | 0 | 0.2 | – |
| stripe | 0.012 | 2.6 | 0.24 | 6 | 0.2 | 0.15 | 0.5 | 0.95 | 1 | b4b1aa | ecebe5 | ffffff | ffffff | 0 | 2 | 0 | 0.2 | – |
| covert | 0.046 | 2.6 | 0.33 | 9 | 0.7 | 0.3 | 0.7 | 0.4 | – | 211d27 | 4e4658 | 3a7a50 | 5a4a2a | 0.18 | 6 | 0 | 0.4 | 0.5 |
| undertail | 0.04 | 2.9 | 0.26 | 10 | 0.8 | 0.2 | 0.6 | 0.8 | – | 77706c | cfc8be | ffffff | ffffff | 0 | 2 | 0 | 0.3 | – |
| wingCovert | 0.03 | 2.3 | 0.4 | 7 | 0 | 0.3 | 0.8 | 0.22 | 0 | 17151c | 3d3848 | 4a5a78 | 5a4a3a | 0.06 | 6 | 0 | 0.4 | 0.6 |
| gorget (scale) | 0.052 | 1.0 | 0.3 | 8 | 0.5 | 0.5 | 1 | – | 0 | 1a0a0e | 45171c | 7a30ff | c0308a | 2.0 | 4.2 | 0.74 / [0, −0.5, 0.87] | 0.34 | – (spacing 0.6, channel gorget) |
| crown (scale) | 0.019 | 1.3 | 0.34 | 10 | 0.4 | 0.5 | 1 | 0.12 | 0.45 | 050b0b | 0a1c1a | 14e2c4 | 1a58d8 | 2.3 | 5 | 0.8 / [0, −0.24, 1] | 0.55 | 0.5 (channel crown) |

Tracts (later entries win):

| name | look | region |
|---|---|---|
| belly | belly | band s 0…3.7, phi 0…0.45, soft 0.6 |
| flank | flank | band s 1.2…4.2, phi 0.3…0.52, soft 0.5 |
| back | back | band s 0.9…6.2, phi 0.55…1 |
| scapular | scapular | band s 3.7…5.6, phi 0.56…0.84, soft 0.3 |
| wingPit | down | blob at (3.8, 0.44) r (0.3, 0.035), soft 0.5 |
| tailCoverts | covert | band s 0…1.15, phi 0…1 |
| undertail | undertail | band s 0…1.35, phi 0…0.4, soft 0.3 |
| collar | collar | blob at (4.5, 0) r (0.72, 0.44), soft 0.6 |
| head | head | band s 6.0…11, phi 0…1 |
| velvet | velvet | blob at (8.0, 0) r (2.25, 0.63), pow 3, soft 0.2 |
| mask | mask | blob at (8.3, 0.5) r (1.0, 0.11) |
| gorget | gorget | blob at (6.35, 0) r (1.4, 0.27), pow 3.0 |
| chin | gorget | blob at (7.7, 0) r (1.05, 0.17) |
| crown | crown | blob at (8.5, 1) r (1.3, 0.4) |
| postocular | stripe | streak (7.5, 0.57) → (6.3, 0.6), r (0.12, 0.025) |

Wing: shoulder [0.185, 0.64, −0.06]; upper 0.1, fore 0.13, hand 0.17; 10 primaries, 6 secondaries; primaryLen [0.34, 0.9]; secondaryLen [0.27, 0.2]; primaryWidth 0.062; secondaryWidth 0.064; rest from [5.1, 93], to [0.6, 147], width [0.05, 0.105, 0.04], height 0.034, cross [0.8, −0.02]; colour `0x3b2d31`, sheen `0x7a6672`. (`upper` and `fore` are declared but the rig derives elbow/wrist from the strip, see §5.1.)

Tail: 5 rectrices per side, length [0.61, 0.66], width 0.13, droop 62°, restFan 0.35°, maxFan 11°, colour `0x1d222c`.
Legs: spread 0.075, hip [0.085, 0.11, −0.05], toe 0.085, perchRadius 0.0405, colour `0x16110f`.
Behaviour: breathHz [3.4, 5.2]; holdCalm [0.4, 1.8]; holdAlert [0.22, 0.9]; saccade [0.038, 0.00042] (dur = 0.038 + 0.00042·deg, capped 0.095 s); neckShare [0.22, 0.3]; blinkEvery [1.8, 5.5]; ruffleEvery [60, 110]; tailEvery [3, 9]; wingEvery [9, 22]; billUp 14°.

### 4.3 Writing another species

`createBird({ species, seed })` accepts any `Species`. To make one: copy `MOUNTAIN_GEM`, reshape `sections` (keep 11 or change count — the loft adapts, but see the hard-coded s values below), re-place `spine` stations and `throat`, re-tune `eye.s/phi`, redo `looks` colours and the `tracts` regions in (s, phi), change `wing`/`tail` counts and lengths, and `behaviour` tempos. Iterate with `?skin`, `?bones`, `?wire`, `?pose=profile`.

Hummingbird-specific code that does NOT follow the data (would need editing for a different body):
- section-index constants in `plumageGeometry.ts`: haircut s 6.25…9.2, unruly s 6.0…6.7, gorget neighbours s 4.2…8.2, gorget search floor s 4.3, gold wash s < 6, flank shading s 4.6…5.6, under s < 2.6; `buildSkinGeometry` throat hole s 4.3…9.0; `preen.ts` coord `bodyCoord(3.4)`;
- the `crown`, `head`, `gorget`, `flank`, `stripe`, `covert`, `wingCovert` look NAMES are referenced directly in code (must exist);
- gorget hue ramp colours indigo `0x3a34ff` / magenta `0xd62cc8` and tail sheen `0x46546c` / central green `0x1f6a58` are hard-coded;
- `wingBlur` and `flee` assume a hovering, wing-blurring flier; `mouth.ts` (tongue flick, chatter song) and `forage.ts` (bill-tip IK strike) assume a long-billed nectar/insect bird; the tongue rig (`tongue.1…3` at 0.06/0.5/0.7 of the bill) is in `rig.ts`;
- `GRIP_X`, `PERCH_R` coupling in `env/branch.ts` imports `MOUNTAIN_GEM` directly.

STANDALONE as data; the type file is portable. The scale `1 unit = 10 cm` is assumed by the lights, DOF and camera in `main.ts`.

---

## 5. Rig and skinning

### 5.1 `bird/rig.ts` — `buildRig(species) → Rig`

Plain `THREE.Bone` hierarchy, all named, built from world positions (`add(name, parent, worldPos, worldQuat)` stores `rest[name] = { pos, quat, worldPos, worldQuat }`):

```
root
├─ hips ─ spine ─ chest ─ neck1 ─ neck2 ─ head ─ bill, jaw ─ tongue.1 ─ tongue.2 ─ tongue.3
│   │              │                       ├─ eye.L/R, lidUpper.L/R, lidLower.L/R, nict.L/R
│   │              ├─ throat, gular (the throat sheet), sternum (breath leaf)
│   │              └─ shoulder.L/R ─ forearm.L/R ─ hand.L/R ─ primary.L/R.1…10
│   │                                   └─ secondary.L/R.1…6
│   └─ tail ─ rectrix.L/R.1…5
└─ foot.L/R ─ tarsus.L/R, toe.L/R.1…4
```

- Spine bones at `loft.center(spine.*)`, root-aligned axes. `throat` at the head station (child of chest), `gular` at the belly-line point halfway along `throat`, `sternum` at `loft.point(spine + 0.4, 0)`.
- Bill: at `center(sMax)`, `basisQuat(axis(sMax), up)`; jaw offset (0, −0.012, −0.04). Tongue joints at 0.06, 0.5, 0.7 of the bill along `y = −0.004 − droop·k²`.
- Eyes: `surface(eye.s, eye.phi·PI)`, out = `0.7·n + (0.3, 0.02, 0.04)` normalised, centre sunk `radius·inset` (0.84). Lids and nict share the eye centre.
- Wings: folded pose built from the wing strip (`under(u, v, depth)` points below the strip): elbow E = `under(0.03, 0.4, 0.02)`, wrist = `under(0.2, −0.35, 0.014)`; primaries spaced along the hand `hand·(i + 0.4)/np`, each aimed at the tail meet point; secondaries along wrist→elbow, yaw 7…16°. Spread pose per bone `sDir` (shoulder `0.85X + 0.5·caudal`, forearm `0.9X − 0.35·caudal`, hand X, primaries X rotated about dorsal by `lerp(58, −4, f^0.62)°`, secondaries `lerp(82, 97, f)°`). `WingRig { bones, folded[], spread[] (local quats), primaries, secondaries }`; right side mirrored (`x → −x`).
- Tail: `tail` bone at `center(spine.tail)` aimed `droop` below horizontal toward −Z; rectrix k = ±0.5, ±1.5…; closed they lie stacked (`right·k·0.006`, `up·(−i·0.004 − 0.002 on L)`, `dir·0.02`), each yawed `k·restFan`°.
- Legs: `foot.L/R` at (±spread, 0, 0) as root children (planted), ankle = foot + (0, 0.014, −0.012), hip socket stored in hips space, `tarsus` aims at the hip; `tarsusLength` = hip→ankle distance. `toe.*.1…4` at the foot.
- Exports `SIDES`, `sideSign` (L = +1), `basisQuat(dir, up)` (STANDALONE helper: +Z = dir, +Y toward up).

### 5.2 `bird/parts.ts` — `buildParts(rig) → { meshes, dispose }`

`PartBuilder.add(geometry, bone, colour, pick?, tint?)` bakes a bone-space geometry to bind space, weight 1 on one bone (or `pick(p)` sends a vertex to another bone), vertex colours via `tint(p)`. All meshes `frustumCulled = false`, bound with identity bind matrix.

| Mesh | Built from | Material |
|---|---|---|
| `bird.skin` | `buildSkinGeometry` (§2.10) | Standard, `skin×0.5`, rough 1, env 0.15, DoubleSide, castShadow |
| `bird.bare` | eye surround + lids + legs/toes | Standard vertexColors, rough 0.9, env 0.4, DoubleSide, cast+receive |
| `bird.bill` | two mandible tubes + gape web | Standard vertexColors, rough 0.68, env 0.35, DoubleSide, cast+receive |
| `bird.tongue` | ribbon + two tip lobes on tongue.1…3 | Physical `f3d3d2`, rough 0.22, clearcoat 1 (0.12), sheen 0.4 `ffe4e0`, emissive `4a3634`, env 1.1 |
| `bird.eyes` | sphere r = eye.radius, 40×28, cornea bulge +2.8% over z 0.55…1 | Physical black, rough 0.35, clearcoat 1 (0.03), env 1.1, specularIntensity 0.12, ior 1.4, custom shader |
| `bird.nict` | lid shell about Y, r·1.045, ±100°, β 80° | Physical `8ea4c8`, rough 0.45, opacity 0.3, clearcoat 0.2, depthWrite false, renderOrder 2 |

Details:
- Eye surround: a "lemon" opening, superellipse exponent 1.3 toward the bill / 1.6 behind, half-angles 43° × 29°, outer 56°, `SEG = 96`, `RINGS = 7`; raised pale lip (`ringCol 0x77777c × (0.55 + 0.5·lip)`), 38 beads on the outer edge, fading to `beadCol 0x08080a`. Lids `lidCol 0x24262b`: upper shell 12…112°, lower −106…16°, both β 78°, r ×1.04 / ×1.036. `LID = { upperOpen 62°, lowerOpen −72°, nictOpen 150° }` (exported, used by the solver).
- Eye shader: iris ring `smoothstep(0.93, 0.86, cos)·smoothstep(0.55, 0.7, cos)` near-black umber `(0.003, 0.0035, 0.006)`, pupil `(0.0006, 0.0007, 0.0012)`; no painted catchlight — a procedural canopy of pale sky gaps in the reflection vector (`q = Rw.xz/(Rw.y + 0.45)·2.6 + (1.7, 0.4)`, 3×3 Voronoi-ish cells, 45% open, colour `(0.8, 0.95, 0.85)·0.55` above the horizon); `directSpecular ≤ 1.6`, clearcoat spec ≤ 2.2 (DOF NaN/flare guard).
- Legs: tarsus tube radius 0.011→0.017, 8 sides, length 1.15·tarsus. Toes wrap the perch (radius `perchRadius`), `rt = 0.0085`, 14 steps, claw hook 0.012 past t 0.78, pad bumps `1 + 0.12·sin(22t)`; toe 1 to 3 forward (`fwd·0.95/1.1/0.98`, x offsets −0.03, 0.002, 0.034), toe 4 (hallux) back (`−fwd·0.8`); alternate toes ×0.88 darker.
- Bill: upper mandible tube offset 0.4·radius, ry 0.58, length 1.0; lower on `jaw` offset −0.36, ry 0.5, rx 0.9, length 0.985; taper `lerp(1, 0.17, t^0.8)` with the last 5% to 0.05; mouth-facing faces tinted `mouthCol 0x260e10`; gape web quads `0x060203` split by y between bill and jaw.
- Tongue: z 0.04 → 0.8·bill, width 0.0036→0.0027, the last quarter sags 0.0028; split tip lobes.

STANDALONE pieces: `tube(points, radius(t), up, segs)`, `lidShell`, the eye material (any creature eye: copy its `onBeforeCompile`). BOUND: bone names and `rig.rest`.

### 5.3 `bird/pose.ts` — `Pose` channels and `createSolver(rig, uniforms) → Solver`

Layers never touch bones: they ADD to `Pose` channels; `pose.reset()` (every frame) restores all numeric channels to their defaults (via a snapshot `REST`), zeroes `headShift`, `bodyShift`, `lift`, both wings. `reachTarget`/`reachDir` persist (only read while `reachWeight > 0`).

Channels: `headYaw/Pitch/Roll`, `headShift`, `headStabil` (default 0.85), `reachTarget/Weight/Dir/Pin/Roll`, `bodyYaw/Pitch/Roll`, `bodyShift`, `chestPitch`, `breath` (−1…1), `fluff`, `lift[8]` (+ `addLift(c, width, amount)` adds a Gaussian bump `amount·exp(−((i/7 − c)/width)²)`), `gorget`, `crest`, `lidUpper/lidLower/nict` (0 open … 1 shut), `feetSlope`, `feetScale`, `grip` (1 gripping), `jaw` (0…1, ≈ 18°, clamp 1.1 × 0.31 rad), `tongueOut`, `tongueCurl`, `carryAt` (1 tip, 0 gape, > 1 out on the tongue), `tailPitch/Yaw/Roll/Fan`, `wing.L/R { spread, lift, droop, sweep, raise, out, twist }`.

Solver order (`applyPose(p)`):
1. Body: hips quaternion from Euler (pitch, yaw, roll, 'YXZ'), position `rest + bodyShift`; chest pitch about X.
2. Breath: sternum moves `breath·0.011` along its rest direction and scales (1 + 0.028b, 1, 1 + 0.012b).
3. Neck/head with HEAD STABILISATION: wanted head orientation is in ROOT space (world-stable gaze). Neck shares are slerps of the head-relative-to-chest rotation: neck1 gets 0.22, neck2 0.3 (`behaviour.neckShare`), head the rest exactly (`qC = (qA·qB)⁻¹·qRel`), so world orientation is exact whatever the body does. Position: FK with the body (`pFk`) vs FK with body at rest (`pStill`); offset `v = (pStill − pFk)·headStabil + headShift`.
4. Bill-tip IK (`reachWeight > 0`): head pivot slides along the line to the target so it ends one bill-length (`tipLen`, head pivot → tip) away, slide clamped `[−NECK_IN 0.24, +NECK_OUT 0.34]`; yaw clamp ±2.2 rad, pitch `asin(dir.y) − tipElev` clamped −1.1…1.25; with `reachPin > 0` the head lies along `reachDir` exactly (no limits, crown kept up, `reachRoll` about the bill) — used by preening. Blend by `w`.
5. Head translation distributed down the S-neck: neck1 0.22, neck2 0.3, head 0.48 of `v`, each in its parent frame.
6. THROAT SKIN: `throat` bone turns only with the head's yaw about the chest's up (`qT = (0, qRel.y, 0, qRel.w)` normalised); when the chin comes within half the rest span it slides down the breast (`slide = 0.5·(short + sqrt(short² + 1e−4))`, a soft max(0, short)); `gular` = slerp(qT, qRel, 0.5) placed halfway foot→head plus the rest mid offset, pouting `clamp(0.12·(span − len), −0.006, 0.03)` along its normal.
7. Bill tip `tip` (root space) and `carry` (where a held item sits along the bill by `carryAt`) exported on the solver.
8. Jaw: `rest · rotX(clamp(jaw, 0, 1.1)·0.31)`. Tongue: three bones ride the bill's centre curve `y = −droop·(z/L)²` (straight past the tip), travel `0.65·bill`, curl weights [0, 0.3, 0.7].
9. Lids: upper `lerp(62°, 0, smoothstep(lidUpper))`, lower `lerp(−72°, 0, …)`; nict yaws `−sign·150°·(1 − nict)` (parks toward the bill), scaled to 0.001 when parked; lids scale 0.93 → 1 as they close.
10. Tail: Euler on the tail bone; rectrix yaw `k·lerp(restFan, maxFan, clamp(tailFan, −0.5, 1))`°.
11. Wings: slerp folded → spread by `smoothstep(spread)`; spread wing stroke = sweep about Y, raise about Z on the shoulder bone; folded wing: forearm rotated `−lift·0.3·fold` about the hand X and `droop` about the hand Y.
12. Legs: feet rotated by `feetSlope` about Z, scaled `feetScale`; toes `open = (1 − grip)·0.6` (hallux the other way); tarsus aimed at the moving hip socket and stretched `len/tarsusLength/feetScale`.
13. Feather uniforms: `uFluff`, `uLift` (+ crest·0.9 on [0], crest·0.7 on [1]), `uGorget`, `uCrest`, `uWingSpread`, `uWingOut`, `uWingLift`.

`uWingPivot/Span/Chord` are computed once at solver creation from the strip (pivot u 0.03 v 0.3, span to u 0.95, normal at u 0.4).

### 5.4 `bird/index.ts` — `createBird(options?) → BirdHandle`

`createBird({ species = MOUNTAIN_GEM, seed = species.seed })`. Builds rig, plumage (contour, flight, fuzz as `SkinnedMesh` sharing ONE plumage material), depth material on contour + flight, parts, `Pose`, solver, `Mind`, and the layers in this fixed order: `posture, breath, gaze, blink, ruffle, tail, wings, forage, mouth, preen, hop, startle, flee`. Settles one `update(0)` so frame 0 is not the bind pose.

`BirdHandle` (extends `Bird` from `types.ts`):

| Member | Notes |
|---|---|
| `root` | `THREE.Group` named `bird`; add to scene, already at the grip point |
| `update(dt)` | caller clamps dt ≤ 1/20. Converts attention and food to root space, `mind.step`, `pose.reset`, layers, `onPose`, solve |
| `setAttention(v3 \| null)` | world point of interest (pointer, camera) |
| `startle(strength = 1)` | fires the startle layer; strength ≥ 0.9 and `rng < 0.22` also flees (not when `mind.quiet`) |
| `setFood(items: Food[])` | `{ id, position, velocity }` world, refreshed each frame; ignored while fleeing or preening |
| `onPick(id)`, `onSwallow(id)` | callbacks; scene carries the item on `billTip()` between them (give up after 3 s) |
| `billTip(out)` | world point of a carried item (`solve.carry`) |
| `setPerch(at(x, out) → PerchFrame \| null, range)` | perch query; calls `hop.reseat()` |
| `species, rig, pose, mind, layers, layer<T>(name)` | handles; push your own `Layer` |
| `plumage` | `PlumageUniforms` (uFlash, uGlint, uPal free to tune) |
| `feathers.{contour, flight, fuzz}` | meshes for quality / drawing switches |
| `headPosition(out)` | world head-bone position |
| `flee()`, `fleeing`, `away`, `perched` | flee layer |
| `preen(side?)`, `preening` | preen layer (auto preening is OFF by default: `PreenLayer.auto = false`) |
| `sing(seconds?)`, `singing`, `lick(amount?, count?)`, `hopTo(x)`, `hopBy(dx)` | return false while `busy` |
| `busy` | mouth blocked (flee, hop, preen) or forage not idle |
| `ruffle(kind, amount?)` | always runs (`'puff' \| 'shake' \| 'throat'`) |
| `onPose(pose, mind)` | last word on the pose before the solver |
| `dispose()` | geometries, materials, wing blur, parts, skeleton |

Wiring inside: `preen.onDone` → `wingLayer.shuffle` and 50% a `puff` ruffle at 0.35. Debug URL flags (`installDebug`): `?gaze=yaw,pitch,roll`, `?pose=front|profile|up|back|three` ([0,22,0], [88,16,0], [10,40,8], [−110,10,0], [38,20,−4]), `?quiet`, `?sing` (every ~4 s), `?arousal=`, `?fluff=`, `?spread=`, `?fan=`, `?blink=`, `?jaw=`, `?tongue=`, `?nofuzz`, `?noflash`, `?skin` (hide feathers), `?wire` (skin wireframe), `?bones` (SkeletonHelper); `window.__bird`.

Minimal use in another scene:

```ts
import { createBird } from '/src/shared/feather/bird';            // TypeScript, Vite strips types
const bird = createBird();                                       // MOUNTAIN_GEM, seed 1207
bird.root.position.set(x, perchTopY, z);                          // origin = grip point on the perch top
scene.add(bird.root);
bird.setPerch((wx, out) => { out.point.set(wx, perchTopY, z); out.up.set(0,1,0); out.tangent.set(1,0,0); out.radius = 0.0405; return out; }, [x - 0.4, x + 0.4]);
// per frame (dt ≤ 1/20):
bird.setAttention(camera.position); bird.setFood(foodList); bird.update(dt);
```
Scale the root to change size (1 unit = 10 cm assumed); give it an env map and a directional light; it casts shadows itself.

Status: `createBird` is the STANDALONE entry for any three.js scene (WebGL2, `MeshStandardMaterial` lights + an env map recommended; it expects a scene lit by at least one `DirectionalLight` for glints). It is TypeScript; plain-JS projects need Vite/tsc.

---

## 6. Behaviour

### 6.1 `motion/mind.ts` — `Mind` and `Layer`

`Layer { name; update(mind, pose) }`. `Mind` is shared state + a typed event bus (`on(type, fn)`, `emit(type, e)`); not a formal FSM — each layer owns its own small state machine and they coordinate through flags and events.

State: `t, dt, rng (mulberry32(seed))`, `arousal` (0 drowsy … 1 alert, start 0.3), `baseline` (0.32, settings "Calm · alert"), `attention` (root-local point or null), `attentionSpeed` (rad/s, damped λ 6 up / λ 4 to 0, capped 6), `freeze` (s of stillness after a fright), `saccading`, `food[]`, `focus` (outranks attention; gaze goes bill-on), `focusId`, `eating`, `gazeLock`, `pinGaze`, `quiet`.

`step(dt, headPos)`: `excite(max(attentionSpeed − 0.25, 0)·0.5·dt)` (things moving across its view keep it alert), then `arousal = damp(arousal, baseline, 0.14, dt)`.

Events: `saccade {amp, dur, dyaw, dpitch}`, `fixate {yaw, pitch}`, `startle {strength}`, `ruffle {kind}`, `strike {id}`, `ate {id}`, `perch {x, push, on, side}` (feet press on the twig; scene drives the sway).

Utility (`bird/util.ts`, STANDALONE): `mulberry32`, `clamp/saturate/lerp/smoothstep/DEG`, `catmull`, `damp(cur, target, λ, dt)` (`lerp(..., 1 − e^(−λdt))`), `dampAngle`, `noise1(x, seed)` (smooth value noise −1…1), `rand`, `randSkew(rng, min, max, power = 2)`, `Spring(freq Hz, zeta)` (semi-implicit, sub-stepped `ceil(dt·freq·8)`, `step(target, dt)`, `kick(impulse)`).

### 6.2 Layers (in run order)

**posture.ts — `PostureLayer`.** Smoothed arousal `a = damp(a, arousal, 2.5)`. Adds: fluff `lerp(0.2, −0.06, a)`; headShift.y `lerp(−0.032, 0.03, a)`, z `lerp(−0.014, 0.012, a)`; bodyPitch `lerp(−0.04, 0.05, a)`; bodyShift.y `lerp(−0.012, 0.008, a)`; crest `lerp(0, 0.22, a)`; wing droop `lerp(0.05, 0, a)`. Balance drift: bodyRoll `noise1(t·0.17)·0.022`, bodyShift.x `noise1(t·0.13)·0.006`, bodyPitch `noise1(t·0.21)·0.012`, bodyYaw `noise1(t·0.11)·0.025`. Body follows settled head yaw `damp(follow, headYaw·0.14, 0.9)`. Reaction to saccades: yaw `Spring(3.2, 0.5)` kicked `−dyaw·0.5`, chest pitch `Spring(5, 0.45)` kicked `−dpitch·0.4`.

**breath.ts — `BreathLayer`.** Rate `lerp(3.4, 5.2, arousal)` Hz; waveform `sin(φ + 0.45·sin φ)` (quick in, slow out) × `lerp(0.75, 1.1, arousal)`. Adds breath b, `addLift(0.42, 0.2, 0.014b)`, tailPitch 0.011b, bodyShift.y 0.0012b, wing lift 0.005b.

**gaze.ts — `GazeLayer`.** Saccade-and-hold head. Tunables: `maxYaw 70°`, `interest 0.5` (+0.4·arousal), `billOn 0.46`, `pursuit 0…1`, `minPitch −45°`, `minPitchFood −50°`; start `{yaw 0.9, pitch billUp}`.
- Fixation choice `pick()`: (a) BURST of small corrections around the current fix: ±13° yaw, ±8° pitch, roll·0.5 ± 9°; (b) on the point of interest with probability `interest + 0.4·arousal`: BILL-ON (share `billOn`): yaw ±5°, pitch `attPitch·0.8 + billUp − 4…+14°`, roll ±18° (25%) else ±5°; ONE-EYE: yaw `attYaw ± 60…84°` (nearer side 60%, flipped if beyond maxYaw), pitch `0.6·billUp − 8…+12°`, roll toward the target `side·(attPitch·0.5 − 4…+10°)`; 35% start a burst of 1–2; (c) SCAN: yaw ±105° within ±140° of current, at least 22° away (else +30°), pitch `0.5·billUp − 14…+24°`, roll ±9°, 30% burst. Clamps: yaw ±70°, pitch −45…52°, roll ±26°.
- Saccade: duration `min(0.038 + 0.00042·amp°, 0.095)` s, amplitude `hypot(dyaw·cos(pitch), dpitch, droll·0.5)`; minimum-jerk easing `u³(10 − 15u + 6u²)`; bill dips on an arc `−sin(πu)·amp·0.09` and head drops `sin(πu)·min(amp,1.6)·0.012`. Emits `saccade` then `fixate`.
- Hold after arrival: burst `0.14…0.42` s; else `randSkew(h0, h1, 1.8)` with h = lerp(holdCalm, holdAlert, arousal) = [0.4…0.22, 1.8…0.9] s, ×1.15 when frontal (within 15°). Arrival overshoot ring `exp(−t/0.032)·cos(24·2πt)·0.04` of the step.
- Point of interest moved > 13° (after 0.22 s since last saccade): re-look with rate `dt·lerp(3, 9, arousal)`, 50% forced bill-on.
- FOOD FOCUS: fresh target after 0.09…0.24 s latency, then re-fixate when off > 6°, ≥ 0.16 s since last, rate `dt·9`; pitch limit −50…65°.
- PURSUIT (scene sets 1 while the pointer moves): within 28° glide with gain `1 − exp(−dt·3.2·pursuit·(0.75 + 0.35·noise))`, roll decays; error > 14° and > 0.3 s since last start snaps with rate `dt·5`; otherwise catch-up bill-on saccade with rate `dt·10`.
- STARTLE: next saccade in 0.04…0.08 s, forced frontal (`burst = −1`).
- Fixation stabilisation: tremor `noise1(t·11)·0.0028` yaw, `noise1(t·12)·0.0028` pitch, drift `noise1(t·0.6)·0.008` yaw, `noise1(t·0.5)·0.007` pitch, `noise1(t·0.7)·0.008` roll. Head leads with the bill: headShift.x `sin(yaw)·0.014`, z `(cos(yaw) − 1)·0.01 − max(pitch, 0)·0.018`. Neck share and world head stabilisation happen in the solver (§5.3, `headStabil` 0.85).
- `moveOn(m)`: drop the burst, next look in 0.12…0.4 s (scene calls it when the pointer stops).

**blink.ts — `BlinkLayer`.** Nictitating-membrane blinks: close 45 ms, hold 25 ms, open 95 ms (full blinks ×1.7 slower). Interval `rand(1.8, 5.5)·lerp(1.3, 0.8, arousal)`; full-lid blink chance `lerp(0.3, 0.08, arousal)`. Saccade-riding blink: amp > 0.6 rad, 45%, ≥ 0.5 s since last. Writes nict k, lidLower `k·(full ? 1 : 0.3)`, lidUpper `k·(full ? 0.75 : 0.08)`. Drowsy: `sleepy = smoothstep(0.3, 0.05, arousal)` adds lidUpper 0.22, lidLower 0.18. Startle postpones next blink 1.2…2.2 s.

**ruffle.ts — `RuffleLayer`, `RuffleKind = 'puff' | 'shake' | 'throat'`.** Spontaneous every `ruffleEvery` 60…110 s (first at 30…66 s), only if arousal < 0.7, not saccading/frozen (else retry in 1 s). Random kind: 45% puff, 25% shake, 30% throat; amp 0.45…0.75. `trigger(m, kind?, amp?)` emits `ruffle`.
- puff/shake: a wave down the body — station i (0 bill … 7 tail) starts `i/7·0.2` s later, rise `smoothstep(0, 0.13)`, fall `1 − smoothstep(0.62, 1.5)`, settle wobble `0.14·sin(13(x − 0.62))·e^(−3.5(x − 0.62))`, gain `lerp(0.75, 1, i/7)`; crest `0.25A` (0…0.1 rise, 0.5…1.1 fall). Shiver 14 Hz in a window `smoothstep(0.14, 0.24)·(1 − smoothstep(0.55, 0.85))`: bodyRoll 0.05A, bodyYaw 0.035A, tailYaw 0.16A, tailFan `0.55A·win + 0.25A` bump, wing lift `(0.11·win + 0.05|s|)A + 0.06A` bump, droop 0.07A, bodyShift.y 0.008·win.
- shake adds the head: roll `sin(1.15ph + 0.8)·0.3A`, yaw `cos(1.15ph)·0.16A` over 0.1…0.75 s, nict 1, lidLower 0.6, headStabil −0.5.
- throat: env `smoothstep(0, 0.12)·(1 − smoothstep(0.7, 1.25))`: gorget 0.42A, crest 0.38A, `addLift(0.12, 0.14, 0.25A)`, headShift.y 0.01.
- After a startle: a displacement shake-off at `t + 2.8…5 s` (but not before `last + 60 s`).

**tail.ts — `TailLayer`.** Springs: pitch `(6.5 Hz, ζ 0.28)`, fan `(4.5, 0.5)`, yaw `(5, 0.4)`. Flick every `tailEvery` 3…9 s (first 1.2…4.5 s): pitch kick `−3…5.5`, fan `+5…11`, yaw `±1.5`; 40% followed by 1–2 pumps at 0.16 s then 0.13…0.2 s apart at 0.7 strength. Startle: pitch −5s, fan +14s. Saccade amp > 0.9: yaw kick `−dyaw·0.5`. Fan floor −0.3. `flick(m, strength)` public (flee landing uses 1.2).

**wings.ts — `WingLayer`.** Re-fold shuffle every `wingEvery` 9…22 s (first 4.5…13.2 s), amp 0.7…1.2, one wing 0.07 s behind the other: env `smoothstep(0, 0.07)·(1 − smoothstep(0.22, 0.6))`, jiggle 12 Hz over 0.05…0.42 s; lift `(0.2·env + 0.06·jig)·amp`, droop `0.1·env·amp`; body hop 0.006 and `addLift(0.5, 0.25, 0.12·b)`. `shuffle(m)` public (after preening).

**forage.ts — `ForageLayer`.** States `idle → watch → windup → strike → hold → eat → swallow → idle` (+ `retract` after a miss). Tunables: `reachOut 0.3`, `reachIn 0.2`, `catchRadius 0.05`, still threshold `STILL = 0.06` u/s.
- Reachable test `slideFor(p)`: from the rest head, |yaw| ≤ 2.0, elevation −0.95…1.3 rad, p.y ≥ −0.12, slide = dist − billReach within [−0.2, 0.3]. In view: |yaw| < 2.2, dist < 2.2, y > −0.9.
- idle: nearest food in view (reachable ones preferred by 1 unit); out-of-reach still items are ignored (only motion catches the eye); ignored ids skipped unless now in reach. → watch for 0.7…1.5 s, sets `mind.focus`, `excite(0.25)`.
- watch out of reach: after 0.45…1.1 s try `hop.spotFor(...)` to sidestep into reach (re-try 0.5…0.9 s; a hop extends watch ≥ 3 s); a stopped item ends the watch in 0.25 s; at the end ignore it 25…45 s, ready again in 0.3…1 s.
- watch in reach: size it up 0.35…1.1 s, then `gazeLock`, windup 0.09…0.13 s (recoil `−0.03` head, −0.006 body), emits `strike`.
- strike: 0.13 + |slide|·0.2 clamped 0.12…0.2 s; target LEADS the item `pos + vel·(1 − u)·dur`; IK weight `1 − (1 − u)³`; jaw opens over u 0.2…0.7 to 0.95, snaps to 12% at the end. Hit if tip within 0.05 → `onPick`, `excite(0.1)`, hold 0.06…0.1 s (jaw 0.1). Miss: one quick second stab (0.1 s) if still reachable, else ignore 3…5 s and retract 0.22 s (min-jerk).
- eat: 2 licks, `dur = 2·0.13 + 0.04`; tongue runs out under the seed and draws it back half the bill each lick (`carryAt` 1 → 0.5 → 0.04), jaw chew `0.12 + 0.3·sin − 0.08`, head nod 0.03.
- swallow 0.36…0.44 s: head toss 0.26 rad, jaw 0.45, throat bob gorget 0.16 + `addLift(0.2, 0.12, 0.12)`; at u > 0.18 `onSwallow` + `ate` event; ready again 0.4…1.3 s.
- While reaching: bodyPitch `w·clamp(lean·0.75, −0.16, 0.24)`, bodyYaw `w·yaw·0.14`, bodyShift.y −0.008w, `headStabil *= 1 − w`. Startle drops everything (carried item counts as swallowed), not ready for 1.5 s.

**mouth.ts — `MouthLayer`.** Tongue flicks: `lickEvery [14, 36]` s (first 5…14 s), when calm (arousal < 0.6, no focus/eating/freeze/block); amount 0.56…0.68 of travel; count 1 (45%), 2 (33%), 3 (22%), 0.21…0.3 s apart; each flick 0.19 s, `amp·sin(π·smoothstep(x)^0.8)`, capped 0.7; tongueCurl 0.16, jaw 0.02. After eating 70% lick in 0.25…0.6 s. Song: `singEvery [30, 80]` s (first 14…34 s), only if arousal < 0.42 (else retry 4…9 s), length 1.1…2.4 s; bursts of 3–5 notes at 13…16.5 Hz, gape 0.26…0.4, gaps 0.1…0.22 s (25%: 0.32…0.5 s); burst edge 0.03 s. Throat pump `damp(pump, burst, 30 rising / 11 falling)`. Writes jaw `burst·amp·(0.1 + 0.9·note)`, gorget `0.2k + 0.05·burst·note`, `addLift(0.2, 0.07, 0.16k)`, crest −0.14k, `addLift(0, 0.07, −0.14k)`, `addLift(0.4, 0.09, −0.3k)`, breath −0.7k, headPitch `0.035k + 0.012·burst·note`, headShift (−0.004 y, −0.003 z)k, tailPitch −0.03k. Startle cancels song and flicks, next lick 8…16 s, next song ≥ 12…30 s. `blocked()` set by `createBird` (flee, hop, preen).

**preen.ts — `PreenLayer`.** Off by default (`auto = false`; `every [22, 55]` s when on, arousal < 0.5). `start(m, side?)` refused when busy/eating. Duration 4…5 s. Shape: `wingOut 0.44`, `wingTwist 0.42` rad, `billDir (0.12, −0.86, −0.5)` (under the wing), `billOut (0.3, −0.92, 0.05)` (approach line), `tipOff 0.03`, body yaw 0.22, roll 0.1, pitch 0.06, `headRoll 1.2` rad. Three work spots in wing space `[0.44, −0.5], [0.52, −0.25], [0.38, −0.65]` (order 0-1-2 or 2-0-1). Timeline (tOut = D − 1.3): wing out over 0…0.42 s, twist 0.12…0.7, head turn 0.22…0.8 (yaw → `sg·100° + bodyYaw`, pitch → −52°, headStabil → 0.3), reach 0.5…0.95, bill in at 0.95; one draw-back at `tB = lerp(1.25, tOut, 0.42…0.58)`, spot changes at tB and `lerp(tB, tOut, 0.55)`. Nibbling 9.5 Hz strokes (±0.014 along the bill) gated by bursts `smoothstep(−0.15, 0.35, sin(5.1t) + 0.6 sin(2.3t))`; jaw `0.1…0.26`; eyes nict 0.45, lidLower 0.3, lidUpper 0.15 while working; flank lift `addLift(bodyCoord(3.4), 0.09, …)`; fluff +0.04. Uses `reachPin = 1` IK. Startle ends it at once. `onDone` → wing shuffle, 50% puff.

**hop.ts — `HopLayer`, `Ground { root, at, range, restRadius }`.** Owns the bird root's position on the perch. `maxHop 0.35`, `homeAfter [14, 30]` s, `home` (scene sets `GRIP_X`). Phases: crouch 0.07…0.11 s (body −0.022, pitch +0.07, wing lift 0.1) → air `clamp(0.12 + dist·0.38, 0.12, 0.25)` s, parabola apex `clamp(0.035 + dist·0.13, 0.04, 0.08)`, toes open over u 0…0.2 / close 0.75…1, roll into the hop 0.07, wings lift `0.1 + 0.3·sin(πu)`, droop 0.12, tail fan 0.5, fluff −0.05 → land 0.28 s (legs `Spring(5.5, 0.4)` kicked −0.75; wing/tail settle, `addLift(0.55, 0.3, 0.14)`). Emits `perch` push 0.45 at take-off, 0.55 on landing. Head lag: an anchor damped toward the root (λ 9 in the air, 16 otherwise), lag clamped 0.16 → headShift (it keeps looking where it was). Feet follow the perch: `feetSlope = atan2(tangent.y, tangent.x)`, `feetScale = radius/restRadius`, bodyRoll += slope·0.12. Homing: when away from home > 0.12, no food for 4 s, hops 70% of the way back. Startle: 0.55·strength chance of a 0.1…0.2 sidestep. API: `go(m, x, crouch?)`, `spotFor(ok)` (search 0.1 steps of 0.05 both ways, returns one hop toward it), `place(x, out)`, `landed()` (legs kick −1.1), `follow()`, `reseat()`, `busy`, `hold`, `x`.

**startle.ts — `StartleLayer`.** `fire(strength)`: arousal ≥ 0.6 + 0.4s, freeze 0.45…1.0 s, crouch `Spring(4.2, 0.42)` kicked −0.9s, emits `startle`. Writes crouch to bodyShift.y, bodyPitch −2.2c, headShift.y 0.6c; sleek `exp(−τ/1.6)` → fluff −0.13s, head up 0.02s, lids −0.2 (eyes wide); wing flick `exp(−τ/0.09)` → wing lift 0.42s. Active 8 s.

**flee.ts — `FleeLayer`, phases `idle | ready | takeoff | away | approach | brake | land`.** `awayFor [2, 5]` s, own-accord every `[70, 200]` s (spontaneous unless `quiet`). `start()` (refused while hopping): holds the hop layer, emits a strength-1 startle, arousal 1. ready 0.3…0.48 s (crouch −0.04, pitch +0.34, fluff −0.12, wings spread 0.42 with 23 Hz tremble) → takeoff 0.27 s along `(side·0.55, 1, 0.12)` with `0.35u + 7.5u³` units, spread = `BLUR` (2), blur on over 0.12 → away (root hidden) → approach 0.42…0.55 s from 3.2…4.4 sideways, 1.8…3 up, −1.2…−0.3 z of a hover point 0.2 above the landing spot (near home ±0.12), ease-out cubic, pitch 0.5 → −0.32 → brake 0.45…0.62 s (hover jitter 31/23 Hz, lets down over u 0.6…1, tail fan 1) → land 0.5 s (blades visible from u 0.12, wings fold by 0.75, grip closes) → idle, shake ruffle in 0.25…0.6 s, freeze 0.3. 30% of full-blur frames show the real wing sharp at one stroke end (`sweep 0.7…1.0` forward or `−0.9…−1.25` back, `raise`). Wing-blur tilt 0.6 default, 0.95 takeoff, 0.9 → 0.35 approach, 0.35 brake. Emits `perch` push 1 (side 0.4) at take-off, 0.85 on landing; tail flick 1.2.

Status of §6: `Mind`, `Spring`, `util` are STANDALONE. Gaze, blink, breath, posture, tail, wings, ruffle, startle only write `Pose` channels — portable to any creature that adopts `Pose` + a solver; their numbers are bird-generic. Forage, mouth, preen, hop, flee are BOUND to the solver's reach IK, the bill/tongue rig, the wing strip and the `Ground` perch contract.

---

## 7. Environment

### 7.1 `env/branch.ts`

Constants: `PERCH_R = MOUNTAIN_GEM.legs.perchRadius` (0.0405); `GRIP_X = 0.2` (bird sits a little right of the twig's middle); `perchRadiusAt(x) = PERCH_R·min(1 − 0.18x, 2.2)` (thicker to the left); `PERCH_RANGE = [GRIP_X − 0.45, GRIP_X + 0.45]` = [−0.25, 0.65].

`createBranch() → { group }` (procedural fallback, also the first frame while the GLB loads):
- Perch `CatmullRomCurve3` through (−6.0, −1.414, −0.927), (−3.2, −0.709, −0.364), (−1.4, −0.312, −0.11), (−0.7, −0.199, −0.039), (0, −0.041, 0), (0.5, 0.059, 0.072), (0.9, 0.142, 0.113), (1.3, 0.193, 0.077), (1.8, 0.24, 0.04) — measured from the GLB so nothing jumps on swap. Tube 320 × 28, radius `perchRadiusAt(x)`, tapered over the last 3%; bark ridges `1 + 0.035 sin(7a + 40u) + 0.02 sin(13a − 90u)` and 6 knots. Mesh name `perch`, receiveShadow only (self-shadow banded at the frustum edge).
- `barkMaterial(length)`: fbm-5 streaks along the twig, bark `(0.16, 0.085, 0.05)`→`(0.36, 0.2, 0.11)`, moss on up-facing sides `(0.10, 0.17, 0.02)`→`(0.30, 0.42, 0.05)`, lichen speckle `(0.55, 0.58, 0.45)`. Roughness 0.92. GLSL CHUNK (world-space fbm; portable to any branch).
- Side shoot curve (1.07, 0.11, 0.26) → (1.41, 0.7, 0.09), radius `0.022·(1 − 0.6u)`, colour `0x4f7a18`; 9 stems (0.06…0.14 long) with 2–4 lime buds each (r 0.018…0.036, `MeshPhysicalMaterial 0x7fc21a`, sheen 0.5 `0xc8f050`, emissive `0x223a00`).

`loadBranch(url, onProgress) → { group, fuzz }`: GLTFLoader on `public/branch.glb` (Blender `model/branch.blend`, ~50k triangles, 6.2 MB; colour/AO/root-to-tip darkening baked). All meshes receive shadows; meshes matching `/perch|hairs/` do not cast; `envMapIntensity 0.8`. Adds:
- `fuzzShells(perch)`: felt/moss shells, `SHELLS = 14` (phone 7), `FUZZ_H = 0.03`; uses only triangles right of `FELT_X0 = −3.25` (`feltGeometry`, shared vertex buffers, shorter index). Per shell `MeshStandardMaterial` with the bark's map/normalMap, `alphaTest 0.5`, `alphaToCoverage`, env 0.6, renderOrder i. Vertex: offset `normal·h·FUZZ_H·vGrip`, `vGrip = mix(0.22, 1, smoothstep(0.14, 0.24, |x − GRIP_X|))·(1 − smoothstep(−2.6, −3.2, x))` (no felt under the toes, gone on the old left end). Fragment: 3D cell strands at 520/unit, curl displacement from noise at 90/unit × 3·h, radius `mix(0.42, 0.12, h)`, clump heights; moss cushions where the baked colour is green (`smoothstep(0.004, 0.03, g − max(r, b)·0.9)`), dense underlayer below h 0.22; root ×0.45 → paler warmer tips, moss tips yellow-green. GLSL CHUNK, portable to any mesh as shell fur.
- `fineHairs(perch, flowerHairsMaterial)`: 16000 (phone 7000) single-triangle hairs via `MeshSurfaceSampler`, none within 0.17 of the grip or left of x −2.8, 70% culled underneath, lean 0.45…0.95, length `0.005 + 0.014·rng²`, width 0.00045…0.00075, reusing the GLB's `hairs` material (gradient texture root v 0 → tip v 1). Mesh `twig.hairs`.

`perchFrames(root, range = PERCH_RANGE) → (x, out: PerchFrame) → PerchFrame | null`: finds `perch`, crops it to `range ± 0.1` (`cropPerch`, never drawn), casts a ray straight down from y 2 at the twig's mid-z at x (vertices within 0.006 of x), tangent from hits at x ± 0.03, up = Y made orthogonal to the tangent, radius `perchRadiusAt(x)`; results cached per millimetre (`round(x·1000)`). `PerchFrame { point, up, tangent, radius }` (`types.ts`). STANDALONE for any rod-like perch mesh named `perch`.

### 7.2 `env/sway.ts` — `createSway() → Sway`

The twig as one cantilever mode held at `XA = −3`, tip `XT = 1.8`: `phi(x) = ((x − XA)/(XT − XA))²` (0 at the hold, 1 at the tip), `dphi` its slope. Two springs on the tip: vertical `Spring(3.4 Hz, ζ 0.2)`, sideways `Spring(2.9, 0.22)`. Bird load sag `SAG = 0.005` at the grip (`sagTarget = −SAG·give·phi(loadX)/phi(GRIP_X)²`), push kick `KICK = 1.0·phi(x)·strength·give` (side kick ×0.35·side). Shoot: carried rigidly at its root (turned by the slope), stem lag `Lag(4.5, 0.45)`, flower heads `Lag(2.6, 0.3)`, only `SHOOT = 0.5` of their lag shows; pointer brush `Lag(4.2, 0.38)`, `BRUSH = 20`, `BRUSH_MAX = 0.4`, `REACH = 0.11`.

API: `uniforms { uSway (vec2 up, side), uShootRoot, uShootAxis, uShootMove, uShootBend, uBudBend }`; `give` (0 rigid, 1 default, settings "Twig give" 0…3); `at(x, out)` (displacement at x: `(0, up·phi, side·phi)`); `load(x | null)`; `settle()`; `push(x, strength, side?)`; `use(root)` (patch every material under root; meshes named `shoot`, `buds`, `hairs` get attribute `aShoot` 1 (stem) / 2 (flowers); shoot root/axis measured from the `shoot` mesh's lowest/highest vertices); `patch(mat)` (chains any existing `onBeforeCompile`, extends `customProgramCacheKey` with `|sway`); `reach(ray, out)` (is the ray within 0.11 of the upper 85% of the stem); `brush(at, velocity, dt)` (impulse across the stem, more near the tip, speed clamp 0.3…2); `update(dt)`.

Vertex chunk (`CHUNK` + `VERT`, after `begin_vertex`): `transformed.yz += sx²·uSway` with sx measured at the vertex (twig) or at the shoot root (shoot); shoot vertices add `cross(uShootMove, r) + (uShootBend + [flowers]·uBudBend)·u²`. GLSL CHUNK, STANDALONE: works on any world-space branch meshes (they must sit untransformed in world space). The bird rides it via a `rider` group in `main.ts` (`sway.at(bird x)` × ride factor, damped λ 25, 0 while airborne). Scene wiring: `mind.on('perch', e => { sway.push(e.x, e.push, e.side); sway.load(e.on ? e.x : null) })`, initial `sway.load(GRIP_X); sway.settle()`.

### 7.3 `env/backdrop.ts` — `createBackdrop() → { mesh, material }`

A 50-unit `SphereGeometry(50, 64, 32)` around the camera (main.ts copies the camera position into it each frame), `BackSide`, depthWrite false, vertex shader writes `p.xyww` (always on the far plane), `renderOrder 1000` (last opaque: early-z skips what bird and twig cover). Per-direction colour: two-octave value noise (`d·2.2` drifting `uTime·0.01`, `d·4.7`), ramp deep `(0.05, 0.12, 0.055)` → mid `(0.13, 0.32, 0.125)` → lite `(0.26, 0.48, 0.23)`, ×`mix(0.55, 1.15, smoothstep(−0.6, 0.7, y))`. 48 bokeh discs (`mulberry32(7)`, mostly behind the bird: azimuth full circle, elevation `(rng − 0.35)·1.2`, radius 0.06…0.2 rad, brightness 0.15…0.75) with a soft rim; early-out by `uBlobCos`. `uEnv = 1` (env bake mode): ×(1 + 1.6·smoothstep(0.2, 1, y)) sky through the canopy, + `(0.5, 0.55, 0.45)·y⁶`, saturation 0.45 (so plumage keeps its own colour); otherwise ±0.5/255 grain against banding. Includes `tonemapping_fragment` + `colorspace_fragment`.

Env map bake (in `main.ts`): a second backdrop with `uEnv = 1` in its own scene → `PMREMGenerator.fromScene(envScene, 0.02)` → `scene.environment`, `scene.environmentIntensity = 1.6`. STANDALONE: drop-in "out-of-focus forest" sky + matching IBL for any small-subject macro scene.

---

## 8. Insects, seeds, ambient

### 8.1 `insects.ts` — `createInsects(scene, around: () => Vector3)`

Gnats as `Food` with ids from `ID0 = 1_000_000` (`owns(id)` tells them from seeds). Body sphere scaled (0.004, 0.004, 0.011), `0x1a1612`; wings 0.016 × 0.007 planes, `MeshBasic 0xdde4dc`, opacity 0.2, depthWrite false, beating `sin(190t)·0.9` rad. One at a time: first at 10…13 s, then every 20…40 s. Spawn home = `around() + (±0.45, 0.05…0.35, 0.45…0.8)`, enters from 2.2 to one side, 0.6 up, −0.4 back; life 6…14 s (tame 16). Hover: new goal around home every 0.6…2.4 s (±0.2, ±0.125, ±0.15; tame ×0.15), velocity `lerp(jitter·0.08 + toGoal·6 (leave 2.5), 1 − e^(−8dt))`, jitter sines 5.1/11.7, 6.3/13.1, 4.7. Leaves after life toward +-3 x, +1.2 y, −0.5 z; removed beyond 2.5 from home. Yaw damped λ 4, pitch `clamp(−vy·0.6, ±0.35)`. DODGE: on the bird's `strike` event, a non-tame gnat within 0.7 of the bill escapes with 75% chance — leaves the food list 1.5 s, +2.2 velocity away, new goal 0.45 away. Carried: follows `billTip`, wings hidden, shrinks ×10/s after the swallow, removed after 3 s max. API: `spawn(at?, tame?)`, `warm`, `owns`, `strike()`, `pick(id)`, `swallowed(id)`, `food()`, `update(dt, t, billTip?)`. STANDALONE (any `Food` consumer).

### 8.2 `seeds.ts` — `createSeeds(scene)`

Dandelion-type seeds: `MAX = 6` drifting (oldest removed), `PAPPUS_R = 0.038`, `FIBERS = 44` fibres from a crown at y 0.03 lifting `0.35 + 0.12·sin(3.1i)`, each with 3 pairs of side hairs at 0.6/0.78/0.92 (`LineSegments`, `0xf2f0e6`, opacity 0.75, depthWrite false); beak cylinder 0.0008/0.0011 × 0.03 (`0xcfc8b4`); body ellipsoid (0.0035, 0.01, 0.0035) `0x3a2a1c`. Drift: target velocity `(sin(0.9k)·0.05 + sin(2.3k)·0.02, sin(1.7k)·0.02 − 0.035, cos(0.7k)·0.03)` (+ wind for passing seeds), lerp rate 1.5/s, spin ±0.4 rad/s, wobble ±0.12, grows in at 4/s. Removed below y −1.4, |x| > 3.2, or after 45 s (wind seeds 90 s). Carried: aligns its axis to the head at rate 30, parachute folds (`1 − 0.85·fold` across, `1 + 0.6·fold` along over 0.07 s), shrinks `max(0.2, 1 − 1.6·carryT)`; after the swallow shrinks to 0 in 0.1 s; 3 s timeout. API: `spawn(at, wind?)`, `warm`, `pick`, `swallowed`, `food()`, `update(dt, t, billTip, headPos?)`. Scene: a click (< 250 ms, < 6 px) drops one on a camera-facing plane 0.6 in front of the bird; `seedAhead()` places one in reach for the menu. STANDALONE.

### 8.3 `ambient.ts` — `createAmbient({ scene, camera, renderer, center, dof?, passSeed? })`

- MOTES: pool `MOTES = 40`, ambient floor `AMBIENT = 17` kept alive (respawn rate 2/s), life 8…26 s, region `center ± (1.8, −0.9…1.1)`, z `−1.7…+1.4`. Size 85% 0.0025…0.0055, 15% 0.006…0.011. Breeze `(sin(0.07t)·0.025 + sin(0.19t + 1)·0.01, sin(0.11t)·0.006, cos(0.05t)·0.015)` plus own wander, lerp rate 0.8. Fade by size `min(1, 6u, 6(1 − u))`. Drawn as additive `Points` whose `gl_PointSize` is the LENS's blur disc: `coc = lensCoc(1/z, uFocus, uAperture, uMaxCoc)·dpr`, `d = max(max(px, uMinPx), 1.6·coc)`, coverage `clamp(px/uMinPx)·clamp((sharp/d)²·1.2, 0.07, 1)` (same light over a bigger disc); glint `0.35 + 0.65·(…)³`; colour `(1, 0.97, 0.9)·0.9`. `uScale = drawingBufferHeight/(2·tan(fov/2))`, `uMinPx = 1.3·dpr`. Imports `lensGlsl` from `post.ts`.
- DOWN: `shed(at, out, feather)` spawns 2–3 motes thrown off a flank and, if `feather`, a wisp of down: 0.04 × 0.06 plane with a 64 × 96 canvas texture (curved shaft + 70 barbs), `MeshStandardMaterial 0xc4bec8`, alphaToCoverage, alphaTest 0.04; life 16…26 s, fall 0.045…0.075, leaf-like sway (x `sin(1.4k)·0.05`, y wobble `sin(2.8k)·0.012`), initial throw decays `e^(−0.25·age)`. Scene wires it to `mind.on('ruffle')` (not `throat`), 45% with a feather, thrown sideways to the camera (±0.9…1.5 rad off the view axis).
- FLY: body (0.008, 0.0075, 0.02) `0x15120f`, round wings r 0.014 opacity 0.22 beating `sin(210t)·0.7`. Fly-by on a 6-point Catmull-Rom across ±2.6 in x, depth bands (40% behind −0.7…−0.2, 40% near −0.15…0.4, 20% in front 0.8…1.4; `close` = 0.25…0.45 at head height + 0.45), 2.2…3.6 s, with a mid-path hover (`t + 0.8·sin(2πt)/2π`) and 37/29 Hz jitter. First after 25…65 s, then every 50…120 s. `flyNear(p, r)` lets the gaze notice it.
- PASSING SEEDS: every 35…80 s (first 15…40 s) via `passSeed(at, wind)` from 2.3 to one side, wind `±(0.07…0.12), 0.012, ±0.01`.
- API: `group`, `warm`, `shed`, `flyBy(close?)`, `flyNear`, `update(dt)`. Mostly STANDALONE; the mote shader needs `lensGlsl` and the post's DOF uniforms to look right (without `dof` it uses focus 3.3, aperture 0, i.e. sharp points).

### 8.4 Port summary for §8

| Component | Status | How to port |
|---|---|---|
| `createInsects` | STANDALONE | pass `scene` and a function returning where to hover; feed `food()` to any consumer with the `Food` shape; call `strike()` when a predator lunges for the dodge |
| `createSeeds` | STANDALONE | spawn at a click or with a wind vector; `pick/swallowed` + `billTip` callback for any carrier |
| motes | STANDALONE + `lensGlsl` | keep the `Points` shader; without a DOF pass set `uAperture 0` and they draw as sharp additive specks |
| down wisp, fly-by | STANDALONE | `shed(at, out, true)` from any event (hit, shake); `flyBy()` for a passing insect |

---

## 9. Post, settings, actions, main

### 9.1 `post.ts` — `createPost(renderer, { samples }) → Post`

Pipeline: scene → `sceneRT` (HalfFloat, `samples` MSAA = 4 in main, `DepthTexture` UnsignedInt, linear colour space) → PACK (colour + 1/z in one HalfFloat texel; sky (depth ≥ 0.99999) gets the 1/z whose CoC is `uFarCoc = 6` px; NaNs passed through) → TILE (max CoC per `TILE = 8` CSS-px tile, `uTile = ceil(8·dpr)` device px) → DILATE (3 × 3 max) → DOF gather at HALF size (`dofRT`, CoC in alpha) → GRADE full-screen (gathers at full size where CoC < 4 px, pure full size ≤ 2 px (`NEAR = 2`, `FAR = 4`), blends with the half-size result picked by CoC similarity) → screen.

Lens (`lensGlsl`, exported): `lensCoc(invZ, focus, aperture, maxCoc) = min(aperture·|1/focus − invZ|·(focus/3.3), maxCoc)` (CSS px; scaled so macro distances do not smear). Uniforms `uFocus 3.3`, `uAperture 85` (settings "Depth of field" 0…260, 0 = lens shut, DOF passes skipped), `uMaxCoc 14`.

Gather: golden-angle spiral `TAPS = 48` (phone 24), `MIN_TAPS 8`, density normalised to the look set with 48 (`FULL`), reach limited by the dilated tile (`R = min(max(c0, maxCoc/2), tile + 1)`, taps scaled by area); per-pixel spiral rotation and radial jitter; tap weight `smoothstep(r − 1, r + 1, ci)`, a tap behind can't blur over us further than our own CoC (`p.a·1.02 < p0.a`); NaN/Inf taps dropped, colours clamped to 32, bright taps weighted `1 + 0.25·smoothstep(0.6, 1.6, luma)` (bokeh bloom).

Grade (`post.grade` uniforms; main.ts values in brackets): `uExposure` 1.0 [settings 1.15], `uWhite` (1,1,1) [(1.0, 1.0, 1.04)], `uLift` (0,0,0) [(0.015, 0.005, 0.022): plum shadows], `uGamma` (1,1,1) [(1.0, 1.04, 1.0)], `uGain` (1,1,1), `uSat` 1 [0.97], `uContrast` 1 [0.87], `uVignette` 0.2 [0.22], `uGrain` 0.025, `uReveal`, `uDpr`, `uRes`, `tWire`. Order: exposure × white → three's `toneMapping()` (the material keeps `toneMapped: true` so three defines it; `setToneMapping(t)` sets `renderer.toneMapping` and recompiles) → `linearToOutputTexel` → lift/gamma/gain in display space (`gain·(c + lift·(1 − c))`, `pow(c, 1/gamma)`) → contrast about 0.5 → saturation about Rec.709 luma → vignette `1 − v·smoothstep(0.35, 1.05, r)` → luminance-weighted grain → clamp.

Drawing / reveal: while loading (or W), `wire()` draws the scene with a white wireframe `overrideMaterial` (hiding backdrop, ambient and all feathers: skin, bill, eyes and twig only) into `wireRT`; the grade composites it on millimetre paper — lines every 5/25/50 CSS px at alpha 0.12/0.22/0.35, paper `(0.945, 0.941, 0.910)`, line colour `(0.435, 0.561, 0.416)`, ink `(0.17, 0.23, 0.17)`·0.85 — then mixes to the picture by `uReveal` (main: smoothstep, 1.6 s fade). When `uReveal = 0` the picture is not rendered at all. `endDrawing()` frees `wireRT`.

Focus: `focusOn(worldPoint)`; per frame the view-space distance is eased `focus += (d − focus)·0.15` so saccades do not pump focus. Main focuses on the head, holds it on the twig while the bird is off (`updateFocus`, λ 8).

Warm-up: `compile(jobs)` binds `sceneRT` first (three compiles linear, untone-mapped programs for float targets — compiling against the screen would build the wrong variants), runs `jobs()` (main passes `renderer.compileAsync(scene, camera)`), then compiles each DOF pass into its own target; `prerender(scene, camera)` draws one unseen frame (catches the shadow pass). `setSize(w, h, dpr)`. STANDALONE: a complete DOF + grade post for any WebGL2 three.js scene (no EffectComposer).

### 9.2 `settings.ts` — `createSettings(items, overrides?)`

Frosted card behind a round button top right; items `toggle | range | select | action | heading`; values persisted in `localStorage['codevember-12-settings']` (best effort), `overrides` (URL flags) win for the visit without being saved; "Reset to defaults" clears and reloads; Esc closes; clicks inside do not reach the scene. Settings in `main.ts`:

| Section | key | label | default | min | max | step | drives |
|---|---|---|---|---|---|---|---|
| Camera | `shake` | Handheld | 2.05 | 0 | 3.5 | 0.05 | handheld shake (degrees scale) |
| Camera | `dof` | Depth of field | 85 | 0 | 260 | 5 | `post.dof.uAperture` |
| Camera | `exposure` | Exposure | 1.15 | 0.8 | 2.4 | 0.05 | `post.grade.uExposure` |
| Look | `tonemap` | Tone mapping | Neutral | Neutral / AgX / ACES / Reinhard / None | | | `post.setToneMapping` |
| Look | `contrast` | Contrast | 0.87 | 0.6 | 1.4 | 0.01 | `uContrast` |
| Look | `sat` | Saturation | 0.97 | 0.3 | 1.4 | 0.01 | `uSat` |
| Bird | `follow` | Follows the pointer | true | | | | pursuit / attention |
| Bird | `mood` | Calm · alert | 0.32 | 0 | 1 | 0.01 | `mind.baseline` |
| Bird | `flash` | Gorget flash | 1 | 0 | 2 | 0.05 | `uFlash`, `uGlint` (× defaults) |
| Bird | `fuzz` | Down and felt | true | | | | bird fuzz + twig felt visibility |
| Bird | `give` | Twig give | 1 | 0 | 3 | 0.05 | `sway.give` |
| Workbench | actions | Demo (D), Pause (P), Drawing (W), Head wire (H) | | | | | |

`?still` overrides `shake: 0`. STANDALONE UI component.

### 9.3 `actions.ts` — `createActionMenu(actions)` and `ICONS`

One round bottom-right button (hummingbird icon); tap toggles a frosted column of icons (stays open); press-and-hold `HOLD_MS = 220` ms opens it for a slide-and-release pick (vibrates 8 ms); keyboard click toggles; outside press closes and is swallowed (`swallows(e)` so the scene does not take it as a tap). Icons (22 px stroke SVGs): `bird, food, gnat, sing, ruffle, fly, palette, settings`. Menu in main: Drop a seed; Let a bug in (G); Sing (2.2 s); Ruffle (R, shake); Fly off (F); Color (C). STANDALONE UI component (style in `style.css`: `.actions`, `.act-main`, `.act-menu`, `.act-item`).

### 9.4 `main.ts` — the scene

Renderer: `WebGLRenderer({ antialias: !usePost, powerPreference 'high-performance' })`, pixel ratio ≤ 2 (phone 1.5), sRGB output, `toneMappingExposure 1.0`, `PCFShadowMap`, `localClippingEnabled` (for H).

Camera: `PerspectiveCamera(30°, aspect, 0.02, 120)` at (1.55, 0.85, 3.0); portrait fov `30/max(aspect, 0.55)`. OrbitControls target `(GRIP_X − 0.04, 0.5, 0)` = (0.16, 0.5, 0), damping 0.06, distance 1.4…4.4, polar 1.2…1.78 rad, azimuth −0.45…0.85 (front), no pan, rotateSpeed 0.6, one-finger touch disabled (finger = pointer). Phone settings sheet lifts the picture with `setViewOffset` by half the panel height (damped λ 9).

Lights:

| Light | Colour | Intensity | Position / target | Shadow |
|---|---|---|---|---|
| Hemisphere | sky `0xeef2e6`, ground `0x3a3826` | 0.6 | – | – |
| Key directional | `0xfff4e6` | 2.2 | (−1.3, 3.6, 1.5) → (0, 0.5, 0) | 2048² (phone 1024²), ortho ±1.2 (phone L −0.85 R 1.42 B −1.0 T 1.15), near 0.5 far 8, bias −0.0015, normalBias 0.025, radius 4 |
| Rim directional | `0xf2fae8` | 1.4 | (1.5, 1.8, −2.5) → (0, 0.5, 0) | none |
| Environment | baked backdrop PMREM (sigma 0.02) | `environmentIntensity 1.6` | | |

Bird placement: `bird.root.position.x = GRIP_X`, `hop.home = GRIP_X`, inside a `rider` group moved by the sway. Phones: `feathers.contour.castShadow = false`.

Attention: pointer on a camera-facing plane 0.8 ahead of the head while it moved within 300 ms (`gaze.interest 0.95`, `billOn 0.8`, `pursuit 1`), else the camera (`interest 0.35`, `billOn 0.46`, `pursuit 0`); a fly within 1.1 of the head moving > 0.1/s gets attention for 0.8 s. Pointer near the head (ray within 0.4, leave at 0.46, centred 0.05 below the head) → sings 1.6 s once. Pointer at the feet (segment ±0.06, within 0.07) → hop 0.12…0.22 the other way, at most every `FEET_EVERY = 3` s. Pointer over the flowers → `sway.brush`. Phone tap on the bird (capsule r 0.22 belly→head) → palette change; otherwise tap drops a seed.

Keys: `F` flee, `R` ruffle shake, `B` turn round to the back / front (1.6 s smootherstep orbit to theta `PI + 0.35` or 0.41, always round the side where the twig runs on; limits then `BACK [PI − 0.6, −PI + 0.55]` / `FRONT [−0.45, 0.85]`), `C` next palette, `G` gnat or fly (50/50), `D` demo, `H` head wire, `P` pause (scene clock stops; turn, lift and orbit still work), `W` drawing; `Space` startle(1). Letters ignored with Cmd/Ctrl.

Handheld shake (`shakeAngles`, `wobble(t, f, seed)` = 3 sines at f, 2.31f, 5.13f weighted 0.6/0.3/0.1): yaw `(wobble(0.35)·0.16 + wobble(7.3)·0.018 + bump.x)·k`, pitch `(wobble(0.27)·0.12 + wobble(8.1)·0.016 + bump.y)·k`, roll `wobble(0.22)·0.1·k`, k = shake·DEG2RAD; bumps every 4…13 s of ±0.06 / ±0.045, decaying e^(−5t). Applied to the camera quaternion for the render only and removed after, so OrbitControls never see it. Tilt parallax (phones, `.gyro` button, iOS permission): device orientation → yaw `clamp(Δx·0.5, ±12°)`, pitch `clamp(Δy·0.4, ±8°)`, damped rate 6, orbiting the camera about the target for the render only.

Demo (D, scene clock, 35 s; a step returning false retries for up to 4 s):

| t (s) | step |
|---|---|
| 0.4 | ruffle shake |
| 3 | tame gnat in reach (0.24 toward camera, 0.06 below the head) |
| 10.5 | sing 2.2 |
| 13.5 | lick 0.65 × 3 |
| 15 | hopBy +0.26 |
| 17.5 | sing 1.6 |
| 20 | fly-by close |
| 22.5 | hopTo GRIP_X |
| 24.5 | seed ahead |
| 30 | puff 0.6 if not busy |
| 32 | sing 1.4 |

Head wire (H): a clipping plane across the neck (35% from neck2 to head, normal neck→head); above it feathers are clipped and skin/bare/bill/eyes/nict switch to a `MeshBasic 0xeef3e8` wireframe (opacity 0.8); below everything is normal. Uses `material.clippingPlanes` on the shared plumage material.

Palette change: §2.9. Loading: procedural twig + drawing until `branch.glb` loads (progress % in `.loading-label`), then `ready()`; picture fades in over 1.6 s.

Edge colour sampling: once the picture is up (and 400 ms after a resize) the bottom pixel row is read ASYNC (`PIXEL_PACK_BUFFER` + `fenceSync`, polled every 8 ms), 9 samples averaged into `document.documentElement.style.background` and `<meta name="theme-color">` so phone browser bars blend into the scene.

Debug globals: `window.__scene, __camera, __renderer, __controls, __post, __frame, __seeds, __insects, __ambient, __sway` (main.ts) and `window.__bird` (bird/index.ts).

URL flags: `?nopost` (no post pass: canvas MSAA, no DOF/grade/drawing, instant reveal), `?procbranch` (skip `branch.glb`, procedural twig), `?drawing` (start in the ink drawing), `?clean` (no title/hint/buttons), `?still` (handheld 0 for the visit), plus the bird's `?nofuzz`, `?skin`, `?noflash`, `?quiet`, `?gaze=`, `?pose=`, `?arousal=`, `?fluff=`, `?spread=`, `?fan=`, `?blink=`, `?jaw=`, `?tongue=`, `?sing`, `?wire`, `?bones` (§5.4). `?nofuzz`/`?skin` also stop the "Down and felt" setting from turning the bird's fuzz back on.

### 9.5 Port summary for §9

| Component | Status | How to port |
|---|---|---|
| `createPost` | STANDALONE (WebGL2) | `post = createPost(renderer, { samples: 4 })`; `post.setSize(w, h, dpr)` on resize; per frame `post.focusOn(p)`, `post.render(scene, camera, t, null)`; set `post.grade.uReveal.value = 1` if you skip the drawing; canvas `antialias: false` |
| drawing reveal | STANDALONE inside post | pass a `wire()` callback that renders an override wireframe; animate `uReveal` 0 → 1 |
| `createSettings` / `createActionMenu` | STANDALONE DOM | need the `.set-btn/.settings/.actions` rules from `style.css`; change `STORE` key per app |
| handheld shake, tilt parallax, edge sampling, compile warm-up | STANDALONE snippets in `main.ts` | copy the functions (`shakeAngles`, `onTilt`, `sampleEdge`, `ready`) |
| lights / camera / env bake | recipe | copy the table above; the env bake needs `createBackdrop` |

Page: `/feather-lab.html` (`<canvas id="c" class="pending">`, `.plate` title linking to ttillberg's codevember 2026 index and @theo_t, `.fs` full-screen/clean button, `.gyro` tilt button) imports `/src/shared/feather/main.ts`; body classes used by `style.css`: `loading, drawing, snap, clean, fullscreen, near, touch, demo, paused`.

---

## 10. Pitfalls and tricks worth knowing

1. NaN guards everywhere DOF can see. A single NaN pixel becomes a dotted disc after the gather. The plumage clamps `1 − dot(N, V)` before `pow` (a dot a hair over 1 gives `pow` a negative base); the eye caps `directSpecular` at 1.6 and clearcoat at 2.2 (a mirror sun highlight is thousands of nits on one pixel); the gather drops NaN/Inf taps and clamps colours to 32; with the lens shut the grade replaces NaN/Inf itself; the pack pass passes NaN through on purpose so the gather can drop it.
2. Alpha-to-coverage needs MSAA samples: that is why the scene renders into a 4× MSAA HalfFloat target and the canvas has `antialias: false` when post is on. All barb-level alpha cutting in the plumage is inside `#ifdef ALPHA_TO_COVERAGE`; without it feathers are solid cards. The fuzz adds ±0.15 screen-space noise to alpha to hide coverage banding.
3. The shadow pass shares the hinge: `createPlumageDepthMaterial` injects the same `DEFORM_*` chunks so ruffles, wing swing and spread match their shadows. It must inject at `begin_vertex` (not `beginnormal_vertex`, which only runs in the depth pass with a displacement map). The fuzz mesh does not cast (no custom depth material).
4. Compile warm-up (`ready()` in main.ts): compile the scene into the post's float target (`post.compile`), then a `warm` group of objects that only appear later (seed, gnat, down wisp — never added to the scene), then call `getUniforms()` on every program (avoids a ~100 ms GPU round trip on first draw, e.g. the hidden wing blur, which `FleeLayer` creates up front for exactly this reason), then `initTexture` one per frame, then one unseen `prerender` (the only place the shadow pass meets the feathers, since the drawing hides them). Compiling against the canvas instead of the float target produces the wrong (tone-mapped sRGB) program variants.
5. `customProgramCacheKey` must change when injected GLSL changes (`plumage-v47`, `plumage-depth-v5`); `sway.patch` appends `|sway` and chains the previous `onBeforeCompile` so it can wrap materials that are already patched.
6. One material for three meshes: `contour`, `flight`, `fuzz` share the plumage material and uniforms, so H's `clippingPlanes` and palette changes hit all of them; channel ids in `aData.w` and wing ids in `aData.y` select behaviour in the shader. `aData.y > 1` doubles as a wing id — do not feed body coords above 1.
7. `frustumCulled = false` on every skinned bird mesh (skinning moves vertices outside the bind bounds; fixed bounds are set anyway).
8. Two wings: the folded wing you see is body feathers on the loft strip (skinned to the spine), the real wing is hidden inside the body until `spread > 0.03`; past `spread 1.2…1.6` the real blades fade and `wingBlur` stands in. Flight uses `spread = BLUR = 2`. Animating the bone wing alone at rest shows nothing.
9. The throat sheet: feathers on the throat are skinned per vertex (`sheetSkin`) and the skin mesh has a hole there; binding them per root made scales lift off or sink under the next tract when the head nods. The throat bone slides down the breast with a soft max so the sheet never has less than half its length.
10. Head stabilisation is in the solver, not in the gaze layer: layers write head angles in ROOT space; `headStabil` (0.85) removes body motion from the head position. Things that must move the head with the body (shake ruffle, preen, forage reach) lower it.
11. `dt` is clamped by the caller to ≤ 1/20 s; `Spring` and the sway `Lag` sub-step `ceil(dt·freq·8)` times for stability at 20 fps. Pause sets dt 0 but still drains the timer so resuming does not jump.
12. Pigments are packed into Uint16-normalised attributes: anything above 1 per channel (e.g. `scale·j` > 1) clamps. Structural strength is stored /4 and power /32 for the same reason.
13. Self-shadowing of the twig banded at the shadow frustum edge: the perch receives but does not cast; only small parts (shoot, buds) cast.
14. Raycasts on the 50k-triangle GLB twig are made against a cropped copy of the hop range (`cropPerch`), cached per millimetre of x, because a hop search casts ~100 rays at once.
15. Motes are too small for the DOF gather (it averages them away), so they draw their own lens disc using the exported `lensGlsl` — keep their `uFocus/uAperture/uMaxCoc` synced from `post.dof` every frame.
16. The edge-colour readback uses a PBO + fence; a plain `readPixels` stalls the frame the moment the picture appears.
17. The handheld shake and tilt are applied around `render()` and undone after, so OrbitControls' state never includes them (otherwise damping fights the shake).
18. Food positions are converted into root-local space each frame including velocity (`transformDirection` × length); food is hidden from the bird while fleeing or preening. Items carried on the bill must be removed by the scene on `onSwallow` or after a 3 s timeout (the bird will not report a startle-dropped item except as a swallow).
19. `PreenLayer.auto` is false: the bird never preens on its own in the lab (only via `bird.preen()` / `window.__bird`); nothing in the menu or keys calls it.
20. Repo hygiene: at the time of reading, `src/shared/feather/`, `feather-lab.html` and `public/branch.glb` (6.2 MB) are untracked in git, and `docs/third-party.md` has no entry for ttillberg's MIT original — add the credit before committing. The canvas `aria-label` says "number keys play actions" but the keys are letters (F R B C G D H P W, Space).
21. TypeScript in a JS repo: Vite strips the types; Node unit tests or non-Vite tooling need a TS loader. WebGL2 only (`texelFetch`, `textureSize`, `fenceSync`); not WebGPU/TSL.

## 11. Kit: feathers — `featherShape.js`, `feather.js`

A feather in its own frame: v 0 root → 1 tip along the rachis, u −1 inner-vane edge … +1
outer-vane edge; +Z is the upper surface. `featherSpec(spec)` fills defaults per type:

| type | width (× length) | curvature | sweep | asymmetry | barbs/cm | barb angle | tip | calamus | loose | cup |
|---|---|---|---|---|---|---|---|---|---|---|
| flight | .22 | .06 | .04 | .45 | 10 | 28° | round | .10 | 0 | .06 |
| tail | .24 | .02 | 0 | .15 | 9 | 30° | round | .08 | 0 | .04 |
| covert | .38 | .04 | .02 | .15 | 8 | 38° | round | .06 | .1 | .08 |
| contour | .62 | .08 | 0 | 0 | 5 | 50° | round | .04 | .35 | .15 |
| down | .90 | .05 | 0 | 0 | 3 | 60° | round | .02 | 1 | .10 |

- `vaneHalfWidths(spec, v)`: zero on the calamus and at the tip; rise (contour: smoothstep 0–.35, blades: 0–.18), the tip shape (`round` quarter-ellipse past 62 %, `pointed` linear from 45 %, `square`, `notched`, `scale` round from 45 %), contour feathers widest at ~60 %; outer share `0.5·(1 − 0.72·asymmetry)`; `emargination` steps the outer vane in by 75 % past 50–62 % (eagle "fingers").
- `rachisPoint`: x = −sweep·L·v², z = −curvature·L·v² (blades bow down and back).
- `barbPhase`: a barb leaves the rachis at `barbAngle`, so its v grows with |u|; `barbCount = L·100·density`.
- `patternAt(spec, u, v)` (sRGB 0–1) applies `base` → `tipColour` (smoothstep .25–1) then the pattern layers in order: `gradient`, `bars` (count, width, start/end, slant), `spots` (paired or centred, optional ring), `edging` (margin + tip), `tipBand`, `eyespot` (ring, pupil), `streak` (dark shaft streak), `outerVane`, `patch` (a band on one vane). `meanColour` averages the exposed tip half (far LOD and body colours).
- `paintFeather(ctx, …)` paints a tile pixel by pixel: colour everywhere (no dark mip bleed), alpha = outline × frayed barb ends (`loose`: each barb its own cut `1 − .35·loose·rnd`, gaps open toward the edge), solid quill (`.03–.04 W`, tapering), shading: blades `0.88 + 0.2·ridge`, contour `0.86 + 0.16·ridge` (low contrast — a strong comb reads as weave at body scale), contour root shadow 0.82 → 1 over v .04–.45, pale quill line, a few unzipped barbs; down = 18 soft barbs spraying from a short shaft with barbule fuzz.
- `createFeatherAtlas(tiles)`: 128 × 512 tiles, eight to a row (power-of-two canvas), sRGB, mipmapped, anisotropy 4; returns uv rects and each tile's `xMax`.
- `featherSurface(spec, { along, across })`: the vane grid, 12 % wider than the outline (alpha draws the edge), cupped `−cup·W·u²·(0.5 + 0.5 sin πv)`; uv from the flat position, so the painting and the mesh always agree.
- `createFeather(spec, { resolution, lod })`: one feather Mesh (its own 256 × 1024 tile, 24 × 8 grid, a tapered rachis tube) with the plumage material — the inspector, a quill on a desk, a falling feather.

## 12. Kit: plumage, body and bare parts — `coat.js`, `plumageMaterial.js`, `plumage.js`, `body.js`, `iridescence.js`

**Two plumages.** The hero LOD wears **the coat** (`coat.js` + `plumageMaterial.js`, the default,
`createBird(…, { plumage: 'lab' })`): Feather Lab's own layout and material, ported and
generalised to every species. `mid` and `far` (flocks, distant birds) and the GLB bake keep the
cheaper **atlas cards** (`plumage.js` + `iridescence.js`, `plumage: 'atlas'` forces them at the hero
LOD too). Bird meshes: hero `{ body, feathers, fuzz, eyes }`, mid/far `{ body, feathers, eyes }`;
`bird.coatUniforms` (hero) and `bird.uniforms` (atlas) both follow the pose.

**The coat** (lab units: `Loft.unit` per metre, the mid torso's mean radius = the lab's 0.239; the
geometry comes back in metres; `uUnit` carries the scale to the shader's built-in offsets):
- *Loft* (`loft.js`): the lab's `(s, ang)` space over the kit's own body profile. Lab s 0…10 maps
  to kit s through landmarks — tail .3, hips 1.9, chest 4.1, neck1 5.3, neck2 5.95, head 6.55,
  eye 7.8 → the kit's spine stations and eye — so every s range the lab names (crown 6.25–9.2,
  nape 6–6.7, throat 4.2–8.2, flanks < 5.6, vent < 2.6) lands on the same part of any bird.
  Skinning: the kit's spine binding (`spineSkin`); per vertex by where it lies (`sOfPoint`, the
  kit loft runs straight along z) — the lab's throat sheet becomes this.
- *Looks* (`coatLooks`): each `species.plumage.looks` spec → a lab FeatherLook. Soft looks
  (by `loose`): aspect 1.9→2.7, rowStep .33→.24, tilt 10→12°, lift .8→1.3, cup .35→.18, round
  .8→.55, fuzz from loose; their root is dark (`base` = 0.36 × the base/tip mix, as the lab's
  grey-down roots), the tip is the look's tip colour. `tip: 'scale'` looks are the lab's show
  scales (fine, round 1, cup .5, crown channel, platelets aimed); `arcs: true` lays a look in
  arcs about the chin (gorget channel; `arcHue: [inner, outer]` the hummingbird's indigo →
  magenta). Structural strength ×.28 (soft) / ×.95 (scales) of the kit's. Width = `size` ×
  0.1255 × the local mean radius (the lab's ratio), ≥ 0.011; tail coverts ×1.45 longer,
  scapulars ×1.35 and +8° over the shoulder. Patterned looks (streaks, spots, edging) carry
  their atlas tile (`aTuv`). Any field can be set per look in `look.lab` (the hummingbird
  takes the lab's own colours there; aims are in the lab's upright frame, turned by the
  species' perch pitch).
- *Contour* (`addContour`, the lab's): odometer rows (BINS 240, FINE 0.001, a pitch per row
  of the tract it is in), the brick walk from the belly line, widths graded ±0.45 s across tract
  borders, each feather aimed at the surface under its tip plus its tilt, tousle (size, length,
  yaw, roll by looseness and slow noise), clumps, strays; the haircut only where
  `plumage.tousle.crown` (hummingbird 1, `crownMix` the dark feathers among its crown scales),
  unruly heads by `tousle.head` (default .3, eagle .08). Kit additions: the look is taken under
  the feather's **tip** (a marking's edge lies where the region puts it); bare faces
  (`isBare`) and an owl's disc (`inDisc`, the dish's heart outline) carry none. Round 5:
  `facialDisc.tilt` (the barn owl's .22) leans the dish's lower half forward (z += −tilt × y), so
  the face stands upright instead of looking down its bill (the chin's deeper wrap had tilted it
  back); the disc feathers' roots are pale (`lab.base` 0xe4e0da), not grey; the ruff over the
  crown is shorter and flatter (it stood up in a tuft).
- *Gorget* (`addGorget`): the lab's arcs, scale size from the throat's girth.
- *Owl disc* (`addFacialDisc`, rebuilt for close-ups): no smooth surface shows. The dish (rig.js
  `discFrame` / `discPoint` / `discPolar` / `discHeart`, shared by body.js and the coat) is drawn a
  shadowed grey-white, and the loft's face is pressed back behind it (it poked through the dish).
  On it: **disc feathers** — ~2,600 fine, narrow (width .2–.32 × length), very loose (.9: the barbs
  stand apart, hair-like) feathers in rings round each eye, each half belonging to its own eye,
  short by the eye and longer toward the rim, a rusty shadow in front of each eye's inner corner;
  a **ridge** of buff-white feathers down the middle from between the eyes, lying down over the
  bill's base so only its pale hooked tip shows; a **ruff** of four staggered rows of short, stiff
  (loose .22) feathers, buff with a dark tip band (the `rim` look's `tipBand` tile), lying out over
  the rim and curled forward. The eyes sit `EYE_DEPTH` radii behind the dish in its hollows
  (rig.js), so only a dark cap shows.
- *Tousle per species and region* (`tousleAt`, `TOUSLE_SLEEK`): the lab's unruly crown, strays,
  clumps and per-feather jitter were tuned for its hummingbird; every species now starts sleek
  (`crown 0, head 0, stray .15, jitter .45, clump .35, scapular .35`) and names in
  `plumage.tousle` where it is ruffled (`regions: [{ band | blob, …keys }]`, later wins). The
  hummingbird takes the lab's own (all 1); the robin, sparrow and owl fluff their underparts; the
  kingfisher, swallow and eagle lie tight (jitter .25–.3, scapular 0–.15). `jitter` scales the
  tilt, yaw, roll and size noise; `stray` the lab's 3.5 % strays; `scapular` the scapulars' lift.
- *Borders lie flat*: a feather whose root and tip lie in different tracts, or whose neighbours
  across it do, lies at its look's tilt, with a third of the jitter, no strays, and its root
  coloured like its tip (dark down between pale tips made a toothed edge). A feather's look is
  taken where its tip really lies (0.92 of its length, was 0.6: hood feathers carried their
  white over the brown). A feather never rises more than its tilt + 9° off the skin at its root
  (where the body swells under the tip — the neck into the breast — the aim stood them up in a
  ruff), and it widens with the girth it lies on (`spreadK`, ≤ 1.7), so a row running from a
  neck onto a breast leaves no dark gaps between its tips.
- *The eyes stay clear*: roots come within .92 eye radii of the centre (the eye sits deep), and a
  feather whose shaft would cross the eye stops at its rim (`clipShaft`: first approach within
  `.98 R + .12 w`; a stub under .2 of its length is dropped). Fuzz fades 1.0–1.6 R from the eye.
- *Underparts and vent*: belly and lower flanks are softer than their tract (loose → ≥ .82 by
  60 %), the vent downy (loose .9, fuzz .9): frayed tips and a furry outline.
- *Tips are found by walking the surface* (round 5, `backAlong`): a feather's look ("under its tip")
  and its aim are taken where its tip really lies, found by walking its length back over the loft.
  The lab s is not even along a kit body — an eagle's head packs the lab's neck-to-eye landmarks
  into a few cm — so the old step (length ÷ the root's local speed) overshot down the neck: hood
  feathers behind the eye took the brown look under the hood's edge (dark marks in the white) and
  were aimed at the wrong surface.
- *Overhanging tracts* (`look.lab.overhang`, round 5; the eagle's hood 1.12): where a look's
  feathers reach over the next tract they keep their own colour and grow `overhang` × longer, so
  the edge is the hood's own pointed white hackles lying out over the brown, not the brown
  feathers rooted under it.
- *Soft bare skin* (`face.soft`, `face.bristles`, round 5; the eagle's lores): the coat fades out
  over `soft` (in patch radii) round a bare patch — shorter (.45→1) and thinner (55→100 %)
  feathers — and inside it `bristles` (0…1) of the skin carry hair-fine stubs (a quarter to half
  length, half width, loose .6–.9), denser toward the rim; the skin's own colour pales toward the
  feathers over the outer third (`bodyColourAt`). Without `soft` a bare patch is a clean ellipse
  (the macaw's face).
- *The bill rim* (`beak.rim: { rows, length, lift, loose }`, round 5, `addBillRim`): a raptor's face
  ends on its cere in short, soft, bristly feathers rooted just behind the bill and lying FORWARD
  over the cere's edge (forehead, upper cheek, chin; not over the bare lores or across the gape),
  so the bill grows out from under them.
- *A brow* (`eye.brow`, the eagle): feathers over and a little in front of the eye are raised
  `brow × .55 R` and tilted 10° more, a ridge that shades it.
- *Resting wing* (`addRestWing`, §10 note 8): on a strip of the body loft (`restWingDef`: from
  lab s ≈ 5.1 / 93° to 0.6 / 147°, half-widths [.05, .105, .04] × `wide` = secondaries ÷
  girth, clamped .85–1.45), skinned to the spine. Seven covert rows (lesser ×3 — a species
  without `wing.lesser` shows its median coverts' ground colour there, so a sparrow has one
  white bar — median ×2, greater ×2) reaching a little past the leading edge, filler, then the
  kit's own remiges from the atlas (secondaries, primaries, tertials on top), straight, aimed
  at the meet point over the tail (`foldedWingTip`: wrist by the shoulder, hand + longest
  primary back from it, never short of the tail root; or the species' `wing.foldTip`, the
  field guide's primary projection as a fraction of the tail), straight. A blade that cuts the
  flank near its root is moved out (its tip lies beside the other wing's over the tail instead of
  crossing inside the body); one that cuts the rump further back swings up over it — so the
  folded wing lies along the flank and back down to the tail, not lifted off it as a plank.
- *Tail coverts* (`addTailCoverts`): on the tail bone (they move with it), four layered rows of
  soft undertail coverts from the vent under the rectrices (`tail.under`, × tail length,
  default .42) in the vent's look, and three rows of uppertail coverts over the tail's base
  (`tail.over`, default .24) in the rump's look — the closed tail is bedded in the body.
- *Real wing, tail, crest* (`addWing`, `addTail`, `addCrest`): the kit's bone feathers and
  coverts as atlas surfaces with the lab's attributes; the real wing (ids 4/5) and the arm's
  leading edge collapse to their bones' roots while folded.
- *Fuzz* (`buildFuzz`): the lab's three shells (120 × 80; low quality 2 × 80 × 56), none over
  the eyes, the bill root, a bare face, a disc, the folded wing.
- The hero body loses the arm tubes (the coat carries them) and, as the lab's skin, its throat
  front (`throatHole`, lab s 4.3–9, cos ang > .35): a head brought down would push it through
  the throat feathers.

**Resting wing per species** (`plumage.restWing: { from: [lab s, °], to, width: [3], height }`):
the strip the folded wing lies on. Round 5: the barn owl's runs higher up the side (`from [5.1,
102°]`, `to [0.5, 142°]`, width [.055, .112, .05] × wide) — at the default it wrapped round the
front and its blades met under the breast, so the folded wings hung over the white belly as
barred planks; now the white underparts show from the chin to the legs and the wing lies along
the side to the tail. Flight-feather specs may carry `shaft` (0…1, how pale the quill is painted
in the atlas; the owl's .2) and the coat shader caps a blade's quill, worn edge and underside a
shade above the vane (`min(vBase × 2.6, vBase × 1.5 + .03)`, edge ≤ .06, underside ≤ +.035), so a
pale blade seen edge-on no longer draws a white line down the wing.

**The coat material** (`plumageMaterial.js`): the lab's GLSL verbatim (§3) with `uUnit`, the
atlas (`aTuv`: tile u, v, tint; the pigment un-premultiplied, the tile's alpha cutting blades and
coverts, sharpened by `fwidth`), fuzz pigment nearer the tip (0.9, pale coats show no veil),
and `coverage: false` → `BIRD_CUT_TEST` (alpha-tested soft outlines, `alphaTest` .5) for
scenes without multisampling. **Coverage needs MSAA**: render into a target with `samples: 4`
(HalfFloat, as the lab's post) or an antialiased canvas; without either the barbs come out as
solid cards. `coatPose(u, pose)`: `uFluff = fluff × .35`; per wing `uWingSpread = clamp((.98 −
fold) / .2)` (folded: the resting wing; by fold .91 the real one has grown out of the body),
`uWingLift = lift`, `uWingOut = lift × .6` (flick, ruffle, preen).

**The atlas cards** (mid / far, GLB):

**Body loft — keyed outlines** (`rig.js bodyProfile` → `keyedProfile`, round 3): every preset
carries `body.outline`, its own sagittal outline keyed by hand the way the lab keys its
hummingbird's sections (§2.1): stations `s` (0 vent … 1 bill base) and per station `y` (centre
line), `rd` (back radius), `rv` (belly radius), `w` (half width), all × `body.length`, plus `n`
(the section's superellipse exponent: 2 an ellipse, 2.3 default, 2.6–2.7 a raptor's flat crown or
an owl's flat face) and the landmarks `bodyEnd`, `neck`, `headStart` (the spine stations hang on
them), `eye: [s, phi]`, `cm` (centre of mass, default 47 % of the torso). The outline is drawn
with the bird stretched straight (bind = level flight, the neck in line); the perched carriage
raises the neck (§13). Channels are joined by a monotone cubic (`math.js pchip`: through every
key, never overshooting between two — a keyed outline never bulges past its keys) and resampled to
65 even keys, Catmull-Rom; `outlineCurves(outline)` gives the curves. How the keys are shaped:
- the back line runs straight into the tail: the vent end's centre rises (the tail leaves the top
  of the rump, `tail` bone at .8 of the vent's back radius), the rump sits a little below the
  back (the folded wings form the back line over it, as on a real bird) and is narrower than the
  flanks (the wings add the width), the belly curves up to the vent;
- the throat runs smoothly into the breast (no notch under the chin) — a robin's orange front is
  one convex curve from bill to belly;
- the neck's girth is the species': none shows on a robin, kingfisher or owl (head straight on the
  shoulders), a short full neck on the jay and macaw, the eagle's carries the breast's girth up
  so the white hood ends on a smooth surface;
- the head's size against the body's is the species' (head half-size / torso half-width: robin,
  kingfisher and owl big, eagle small), the bill base never narrower than the bill.
Species without an outline keep the old generic profile (`width`, `depth`, `neck`, `head`,
`belly`, `headLength`, `crown`, `neckFill`). The editing loop used for the presets: a node
preview of the posed loft (side and front, the perch, legs, wingtip, tail), then the browser
silhouettes against traced reference photos (§19).

**Markings** (`species.plumage`): `looks` (feather tiles) and `regions` in loft space (s, phi
0 belly line … 1 back line): `{ look, band: [s0, s1, phi0, phi1], soft }` or `{ look, blob:
[s, phi, rs, rphi], soft }`, later wins (`lookAt`). Soft edges dither feather by feather
(±35 % of `soft`). The skin under the feathers takes each look's mean colour × 0.9.

**Contour feathers** (`createPlumage`, hero / mid): rows marched along s, each feather's
length ∝ the local girth (`perimeter × 0.07` hero, `× 0.15` mid, clamped .025–.3 L; ×1.6 over
the rump/vent to cover the tail base), around-count `perimeter / (0.62·len × .52)`. Rows are
staggered (half a step every other row, ±.225 jitter round, ±15 % of a length along s) so tips
never line up into bands. Each feather is **aimed at the surface where its tip will lie**
(`s − .85·len/L`, lifted 5–9 % of its length by its looseness) — it follows the body's curve and
never stands off a belly or a throat like a ruff. Skipped: bare skin (`species.face`), round
the eyes (1.35 × eye radius), an owl's face (the disc). Skinned like the loft at its root;
`aLift` = body normal × (.55·len·along) for the ruffle.

**Wings**: one bone per flight feather (§13). Primaries `wing.primary` / `wing.primaryOuter`
(outer four: asymmetry .68, the planform's emargination), secondaries (asymmetry .22, square
or notched tip), tertials and humerals; each blade's width from the planform (`high` .17,
`broad` .25, else .21 of its length). **Coverts ride their flight feather's bone**: greater
(primaries: .28 L at 4 %; secondaries .42 L at 6 %), median (.66 of that at 16–20 %), lesser
(.46 at 31 %) — so they swing with the feathers as the wing folds. Stacking: P10 lowest … P1, then
S1 … Sn, tertials, humerals, coverts on top, 0.0011 × secondary length per rank (folded: rank =
outward). Alula: three small feathers on its own bone.

**Tail**: one bone per rectrix, central on top, `tail.width` × length wide, `tail.outer` tile
for the outer two pairs. **Crest**: `crest.count` cards on the crest bone, fanned ±25°.

**A raptor's bill** (shape `hook`, round 5, `buildHookBill`) grows out of the face instead of
being a tube pushed into it (it had a flat cut base, a step and a seam):
- the upper mandible is drawn from its side profile: the **culmen** (a cubic from the cere arcing
  continuously down into the hook: `[0, .5, 1.12, tipZ] × len` forward, `[ringTop, 1.04 hc, .7 hc,
  tipY]` up, `tipZ = 1 − .3 hook`, `tipY = −1.12 hook`, `hc` = the deeper of the face's front and
  .66 × depth) and the **tomium** (the cutting edge: forward in a gentle S, `y [0, −.075, −.02,
  tipY]`, then up the inside of the hook to the tip); between them an arched section, flat-sided
  and narrower than deep (exponents 2.7 across, 2.1 up, narrowing 40 % toward the culmen; half
  width `bw (.92 − .3u)`, the last 30 % tapering to the point);
- its first 30 % is the **cere**: at the base the section IS the face loft's front ring (its upper
  half above the gape line), carried forward with the face's own slope and levelling out over
  ~16 % of the length (`carried`), then blended into the horn's section — a smooth saddle round the
  base, with no step, no seam and no crease of light; its colour is the skin's for the first few
  mm (white under the forehead's feathers, the lores' yellow on the side), then the cere's waxy
  yellow, a faint line at its front edge, the horn deepening to the tip; a slit nostril high on the
  cere near its front edge;
- the lower mandible takes the ring's lower half at its base, sits inside the upper's tomium and
  rises to a blunt tip under the hook (72 % of the hook's reach);
- the **gape** (`beak.gape`, the crease colour) is a fleshy yellow rictal flange from the bill's
  corner back along the lores to below the front of the eye, nearly level (a gentle S, 2.05 eye
  radii under the eye's centre), its top edge in the lores' colour, a thin darker crease under it —
  not a drawn smile;
- for a hook the face's front sits high on the bill (`billBase` .05 × rv below the ring's centre,
  `rv` ≥ .3 × depth): the deep upper mandible takes most of the face's front.

**Bare parts** (`body.js`, one skinned geometry with the loft): the bill (upper on the head,
lower on the jaw; shapes `needle`, `thin`, `cone`, `dagger`, `gape`, `hook` (eagle: upper tip
curls `hook·depth·.75` below, lower 74 % long, cere colour on the base 22 %), `parrot` (lower 62 %
long, black edges), `owl`; horn paler toward the tip ×0.85→1.12; a dark tomium strip closes each
mandible); the eye surround and upper lid (below); legs and feet (round 4, `buildLegs`): built straight in the bind pose and bent by the rig —
the **drumstick** (tibiotarsus) hidden in the belly feathers, feathered in the belly's colour (aFeath
rows) and, on bare-legged birds, bare over its last stretch so the bent **heel** (intertarsal joint)
reads where the leg leaves the feathers; raptors wear **feathered trousers** to below the heel (r ×
3.4 × `legs.trousers` down `legs.trousersDown` of the tarsus, default .45, with rows of hanging
feather tips and a ragged hem — round 5: the eagle's are 1.5 × full, down .62, seven rows from .3
of the leg, so they read from the front as thick brown thighs over the upper tarsus, the white
undertail coverts behind and below them; an owl's bristly white stockings to the toes); the **tarsus** a flattened oval (`r = 0.0045·mass^0.42`: robin
0.8 mm, eagle 8.5 mm; 0.86 r wide × 1.12 r deep) with a knob at the heel, swelling into the foot,
scutes down the front and little round scales behind; a **padded sole**; four **toes** of three
phalanges each (bones `toe{S}{k}`, `toe{S}{k}_1`, `_2`; `TOE_SEGMENTS` .42/.33/.25), `toeRadius` (0.7 r,
raptors 0.85 r), a pad under each phalanx, scutes on top, each ending in a **claw** that curves
70° (raptors 105°) and tapers to a point, flattened side to side (`toeLayout`: anisodactyl
−24/0/24/180° with a long hind claw; zygodactyl −14/12/158/−162°; owl −22/0/118/180°, the outer toe
reversed; kingfisher (syndactyl) −30/4/14/180°, the middle and outer toes together; raptors' toes
thick with long black talons, the hallux's the longest); the wing's leading edge (a tapered tube on
humerus/ulna/manus); the barn owl's facial disc (a heart-shaped dish: notch over the bill, point at
the chin, a dish round each eye, a ridge down the middle, a raised buff ruff at the rim, wrapping
round the head's sides; drawn in shadow under its feathers). Eyes: below.

**Eyes (close-up)**, after Feather Lab's (`body.js createEyeMaterial`, `buildEyeGeometry`,
`buildEyeSurround`, `eyeSpec`): the eyeball sits `EYE_DEPTH` (.6) radii under the skin, so only a
cap shows, flush with the face feathers. A sphere with a 2.8 % cornea bulge; uv is a polar map
round the gaze. The material is a wet bead: `MeshPhysicalMaterial` (rough .35 near-black base,
clearcoat 1 at .03, env .45), the iris and pupil drawn from uv in the shader (pupil black, the
iris the species' colour with radial fibres, a paler collarette and a dark limbus; pale-eyed
species — eagle, macaw — show a pale ring round a small pupil: `eye.pupil`, `eye.iris` in
radians), **one sharp catch-light** (a small window mirrored by the cornea, `uCatchDir` in view
space, up-left of the camera, so every close-up has it), glints capped as the lab's. The canvas
iris stays as the map for the GLB. Round the eye, the lab's **lemon-shaped surround**: the
opening `eye.opening` ([43°, 29°] front-back × up-down, owls [40, 36], eagle [40, 24]) in a
shell of bare skin at 1.05 R whose thin lip is the only part that shows — the species' ring
colour if it has one (`eye.ring`, `ringWidth`: the robin's faint buff at .15), else dark slate
(`eye.lid`) — darkening outside the lip to the shadowed feather bases and sinking to the skin,
so the face feathers overlap it; no flat ring. The upper lid is a cap under the lip whose edge
sits 2° inside the opening (a hair-thin lid line); a blink rolls it down over the eye.

**Bare-part shading** (`iridescence.js BARE_GLSL`, the body material with `bare: true`, per-vertex
`aBare` = kind, a, b, c from body.js): bills — a gloss gradient (roughness .55 at the base → .22 at
the tip, specular up), a dark gape line along the cutting edge, faint horn striations; tarsi — rows
of transverse scutes down the front, small round scales behind; toes — scutes across the top;
claws — glossy dark horn; the eye skin a soft sheen. Every pattern fades to its average before its
cells are a couple of pixels. The loft is closed at the vent and round the bill base (a shallow
shadowed cone: an open end showed as a black hole beside big bills), and the skin under the coat
takes the colour of the feathers rooted a little nearer the head (what lies over a gap). The body
material is double-sided, as the lab's skin: through the throat hole the inside of the neck shows
plumage colour, not black.

**Plumage material** (`iridescence.js applyPlumage`): MeshStandard + per-vertex `aIri`
(head-on rgb, strength), `aIri2` (grazing rgb, per-feather random): lobe `pow(N·V, uPower = 7)`,
hue mix smoothstep(.3, .8, N·V), × (ambient·2.2 + .05); each directional light adds a glint
`pow(N·H, 6·power)·(N·L)·0.3`; ×3 × strength, soft ceiling `fl / (1 + max/0.55)` (saturated, never
white) → emissive. Plus the downy rim `pow(clamp(1 − |N·V|), 3)·ambient·uRim(1.4)`, specular ×.35,
and the ruffle hinge `position + aLift.xyz·aLift.w·uFluff` before skinning. The lab's fuller lobe
(§3) adds per-barb tilt, gold/teal strand shifts and scallop ridges.

## 13. Kit: the generic rig — `rig.js`

Bones (root-local metres, +Z bill, +Y up, +X the bird's left; bind = level flight, wings
spread flat, tail closed, legs hanging): `root – hips – chest – neck1 – neck2 – head – jaw,
crest, lidL/R`; `hips – tail – rect{L,R}0…n`; `hips – leg – ankle – foot – toe0…3` per side;
`chest – humerus – ulna – manus – primary0…9 (+ alula)`, `ulna – secondary0…n, tertial0…k`,
`humerus – humeral0…2`. 80–100 bones per bird (the robin 95).

- Spine stations (s): tail .03, hips .3·bodyEnd, chest .78·bodyEnd, neck1 .98·bodyEnd, neck2 between neck and head, head 62 % into the head — the **coat's landmarks** (loft.js maps the lab's s onto them). The **joints** sit elsewhere (round 4, `stations.pivot`): neck1 at .93·bodyEnd low in the shoulders, the head on the atlas at the back of the skull (`headStart + .3 × (eye − headStart)`, `HEAD_PIVOT_LOW` .35 throat radii below the axis), neck2 midway. Skin weights are a quadratic B-spline over hips–chest–neck1–neck2–head (each ring follows two or three bones), with the throat's binding lagging toward the neck (`spineSkin(rig, s, v)`, v −1 belly … 1 back, `THROAT_SKEW` .9 joints between neck1 and just past the atlas): a head bent down on an upright body tucks its chin over full throat feathers instead of folding the throat in. The face in front of the atlas is rigid with the head. The vent follows the tail up to 60 %.
- **Why (round 4)**: the head bone pivoted mid-skull and took ~48 % of every turn; holding the head level on a body pitched 38–72° bent the skull itself ~40° at one joint, which creased the throat, pinched the nape into a stalk under an eagle's hood and stood the coat's feathers up there in a ruff (a robin's grey border), and a big yaw twisted the head off the neck like a knob.
- Wing lengths: half span past the shoulder (`span/2 − .78 × chest width`) × the planform's arm fractions (§14); primaries P1 at the wrist … Pn at the tip, spread angles from `fan[0]` (P1, toward the trailing edge) to `fan[1]` (Pn, nearly along the span).
- **Folding** (`applyPose`, per wing, fold f 0…1): the shoulder rolls the wing down against the flank by `foldRoll = 90° − atan((W − shoulderX) / .8 secondary) − 2°` (≈ 76–84°: it leans out with the body), then the arm folds in its own plane — humerus 12° → 78°, elbow −26° → −156°, wrist 12° → 166° (the hand lags: smoothstep .15–1) — a Z: humerus back, forearm forward to the wrist at the breast, hand back. Each flight feather turns about its root from its spread angle to its fold angle (secondaries 160–168° to the forearm, tertials 170°+, humerals 8–18°, primaries 3–11° to the hand) — what the follicle ligaments do in a real wing. `fan` 0…1 closes/opens the primaries (closed = 72 % of the spread), > 1 spreads the fingers further (soaring).
- **The folded wing you see (hero coat)** is not this bone wing: as in Feather Lab (§10 note 8) it is feathers on a strip of the body loft (coat.js `addRestWing`), skinned to the spine, so a perched bird's wing lies flush in its coat from every side. The bone wing (its feathers, coverts and the arm's leading edge, aData ids 4/5) is collapsed onto its bones' roots while folded; `coatPose` sets `uWingSpread` from `fold` (0 at fold ≥ .98, 1 by fold .78), the shader sinks the resting wing into the body and grows the real one out as the wing opens — take-off, flapping, landing and the bounding glide (fold .97: shut, the resting wing) need nothing else. The flight controller and perched behaviour are unchanged: they pose the bone wing; a flick, ruffle or preen (`wing.lift`) lifts the resting wing's feathers and swings it off the flank.
- Shoulder order: roll (body axis, + up) · in-plane (sweep) · twist (span axis, + pronation); hover strokes turn about a given `strokeAxis` (the world vertical in body space). Right side = the left quaternion mirrored `(x, −y, −z, w)`.
- Head: `pose.head` yaw / pitch / roll shared over neck1/neck2/head by `NECK_SHARE` (yaw 30/38/32 %, pitch 30/36/34 %, roll 25/35/40 %: a turn is spread over the whole neck, the shoulders and body stay still), `pose.neck.pitch` 30/30/40 %. **`headAngles(dir, up)`** gives the exact angles for a bill direction and an up seen from the body — head stabilisation.
- Legs: `mode` `'ik'` (two-bone, the intertarsal joint bending back, feet at `pose.legs.footL/R` root-local, toes level on `pose.legs.up`), `'tuck'`, `'hang'`; `grip` wraps the toes round the perch: each phalanx bends by the arc its segments make round a cylinder of `pose.legs.radius` + the toe's radius, whose curvature along the toe is cos² of the toe's angle to the perch (capped 1.1 rad a joint; open −0.18/−0.06); `spread` fans them for a landing. The flight controller seats each foot ON the perch (`FOOT_LIFT` 1.25 toe radii + 10 % of the perch radius over its top, so the sole and toes lie on the bark) and sets `pose.legs.radius` from the perch frame.
- **Perched stance** (`perchStance(species, profile)`, pure; `rig.stance`, `perchedOffset` reads it): the body pitched `body.perchPitch` nose-up about the centre of mass, the feet `legs.footZ` × L ahead of it (default 0: under the centre of mass), the lowest belly feathers `legs.show` tarsi above the grip (kingfisher .15 and swallow .25 sit on their bellies, robin .75, owl .7, eagle .7 under its trousers), the heel tucked just inside the belly feathers and the tarsus leaning down and forward to the toes. The hip socket sits mid-body (`legs.hipS`, default .42 of the torso) and the drumstick (tibiotarsus) is sized so the default perched IK puts the heel exactly there: only the tarsus shows (bare legs: the drumstick's last third is leg-coloured, no pale "stick").
- **Neck carriage** (`pose.neck.carriage`, radians; `CARRIAGE` = [.6, .4, −1] over neck1, neck2, head — it sums to 0, so the head keeps its angle and only its place moves): the perched S of the neck, the head raised over the breast and drawn back toward the shoulders. The flight controller damps it to the species' `body.carriage` (degrees) on the perch, on the ground, hopping, at the end of a landing and in the take-off crouch, and to 0 in the air (the neck in line, streamlined). Head-level angles stay right without any correction.
- Folded wing lean (atlas LODs, GLB): `foldRoll` leans the bone wing out from the flank by min(30°, atan(½ W / secondary length)) — a short-armed passerine as before, an eagle's long arm only ~8° (leaned 30° it hung beside the body like a cape).
- Tail: `pitch` (+ up), `yaw`, `fan` (0 → max 6–9° per rectrix by shape), `lift`.
  Closed (fan 0) the rectrices still fan `tail.closedFan` (default 1.5°; eagle 2.6) per step and each outer one rolls down under its
  neighbour (up to 16°, less as the tail fans): a shallow roof of stepped feathers from above and
  below, not one board.
- Head and neck shape: from the keyed outline (§12); for the generic profile `body.headLength`
  (/ L, default `head`) makes a long head, `body.crown` (< 1) flattens the crown, `body.neckFill`
  (0…1) carries the body's girth up the neck. Eyes: centre `EYE_DEPTH` radii under the loft at
  `outline.eye`; owls' set into the facial disc's hollows (`rig.disc`, `discDepthAt`), `eye.apart`
  (m) apart. The owl's dish bends back round the sides and (round 3) over the forehead and under
  the chin (`discPoint` wrap), so in profile its rim runs into the crown and throat instead of
  standing off the face as a plate; the ruff lies nearly flat on the rim.

## 14. Kit: species — `species.js`

| id | species | L / span / mass | wingbeat (model) | planform · tail | flight | what makes it read |
|---|---|---|---|---|---|---|
| hummingbird | purple-throated mountain-gem | 10.5 cm / 12.5 cm / 6 g | 42 Hz (26) | hover · rounded | hover | needle bill 2.2 cm, violet scale gorget (lobe 2.2), teal crown, bronze-green iridescent back, white post-ocular spot, dark rounded tail, tiny feet; wings a blur |
| robin | European robin | 14 / 22 cm / 18 g | 18 (13.6) | elliptical · notched | bounding | round, upright 38°, orange face and breast edged blue-grey, olive back, white belly, big dark eye with a buff ring, thin bill, long legs; bobs and flicks |
| sparrow | house sparrow ♂ | 16 / 24 cm / 30 g | 15 (14) | elliptical · notched | bounding | grey crown, chestnut nape, black bib, pale cheeks, streaked back, white wing bar (median coverts), stout cone bill |
| kingfisher | common kingfisher | 17 / 26 cm / 40 g | 19 (19) | elliptical · rounded | direct + hover | big head, 4 cm black dagger bill, electric-cyan back stripe (lobe 2.2), blue-green crown and coverts with pale spots, orange cheeks and underparts, white throat and neck patch, tiny red feet |
| bluejay | blue jay | 28 / 40 cm / 85 g | 8.5 (8.6) | elliptical · rounded | flap-glide | blue crest (raised when alert), black necklace and eye line, white face and belly, wings and tail barred black with white tips |
| swallow | barn swallow | 18 / 33 cm / 19 g | 8.5 (8.3) | high-aspect · forked | flap-glide | steel-blue iridescent back, rust forehead and throat, dark breast band, cream belly, long pointed wings, deep fork with streamers and white spots |
| macaw | scarlet macaw | 84 cm / 1 m / 1 kg | 5 (5) | pointed · graduated | direct | scarlet body, yellow coverts tipped green, blue flight feathers and rump, 48 cm pointed red tail tipped blue, bare white face, ivory-and-black hook bill, zygodactyl feet |
| barnowl | barn owl | 34 / 90 cm / 350 g | 3.2 (4) | owl · square | buoyant | heart-shaped white disc with a buff ruff, black forward eyes, golden-buff and grey back with ringed white spots, white underparts, feathered legs, broad barred wings |
| eagle | bald eagle | 85 cm / 2 m / 4.5 kg | 2.6 (3.1) | slotted · wedge | soar | dark chocolate body, white head and tail, 6 cm deep hooked yellow bill with cere, pale eye, yellow feet with black talons, brown trousers, slotted fingers |

Planforms (fractions of the half span past the shoulder): `elliptical` arm .16/.22/.14,
primaries .52 (P8 longest), secondaries .38; `highAspect` .10/.15/.13, .70 (P9), .22; `slotted`
.21/.25/.12, .46, .42, emargination .85; `pointed` .17/.22/.14, .55 (P9), .34; `owl`
.19/.23/.13, .50, .44; `hover` .07/.09/.16, .72 (P10), .20. Tails: `square`, `notched`,
`rounded`, `wedge`, `graduated` (central longest), `forked`, `streamers`.

**Shape and posture (round 3; round 4 re-posed every species against side photos — the current pitch, carriage and tail angles are in §19 item 9, the table below keeps round 3's).** What each preset's keyed outline and perched pose carry, and the
field-guide numbers they were checked against (total length, wing chord, tail, bill, tarsus, mass;
Svensson's *Collins Bird Guide*, Cramp's *Birds of the Western Palearctic*, Pyle's *Identification
Guide to North American Birds* and *Birds of the World* species accounts — typical adults,
rounded):

| id | field guide (L · wing · tail · bill · tarsus · mass) | perch pitch · carriage | legs.show | folded wingtip (× tail) | outline: what reads |
|---|---|---|---|---|---|
| hummingbird | 10.5 cm · 60 mm · 36 · 22 · 5 · 6 g | 62° · 16° | .35 | (from the wing: ~.6) | Feather Lab's own sections by arc length: slim, upright, small head |
| robin | 14 cm · 72 · 60 · 13 · 26 · 18 g | 38° · 24° | .75 | .32 | a ball: deep round breast, big round head straight on it, throat flowing into breast, long legs |
| sparrow | 15 cm · 77 · 58 · 14 · 19 · 30 g | 37° · 12° | .6 | .30 | stocky, full breast, short thick neck, deep cone bill |
| kingfisher | 16.5 cm · 77 · 35 · 40 · 10 · 40 g | 50° · 8° | .15 | .72 | big head as deep as the body, no neck, compact body, stub tail under long wings, sits on its belly |
| bluejay | 28 cm · 133 · 125 · 25 · 34 · 85 g | 48° · 16° | .7 | .30 | long body, short visible neck, crest, long tail hanging |
| swallow | 17–19 cm · 125 · 45 (inner) – 100 (outer) · 7 · 11 · 19 g | 18° · 6° | .25 | .68 | slim, nearly level, flat broad head, long wings past the fork, streamers past the wingtips |
| macaw | 85 cm · 400 · 480 · 60 (depth 58) · 32 · 1 kg | 68° · 12° | .35 | .22 | upright long body, short thick neck, big deep head, broad-based hook, very long graduated tail |
| barnowl | 34 cm · 290 · 115 · 20 · 60 · 350 g | 72° · 8° | .7 | 1.04 | upright, head nearly body-wide sunk on the shoulders, flat facial disc front, long feathered legs, wingtips past the tail |
| eagle | 85 cm · 600 · 300 · 60 (depth 50) · 95 · 4.5 kg | 60° · 18° | .7 | .88 | upright long deep chest, full neck under a white hood, long flat-crowned head, heavy hooked bill, shallow wedge tail fanned 2.6°/step when closed |

Reference photos used for study only (never in the repo; Wikimedia Commons, each under its own
licence): robin `File:Erithacus_rubecula_with_cocked_head.jpg`, sparrow
`File:House_sparrow_male_in_Prospect_Park_(53532).jpg`, kingfisher
`File:Alcedo_atthis_-England-8_(cropped).jpg`, blue jay `File:Blue_jay_in_PP_(30960).jpg`, swallow
`File:Rauchschwalbe_Hirundo_rustica.jpg`, macaw `File:Scarlet_macaw.jpg` (CC0) and
`File:Scarlet_macaw_(Ara_macao_cyanopterus)_Copan.jpg`, barn owl `File:Barn_Owl,_Lancashire.jpg`
and `File:Common_Barn-owl_(Tyto_alba)_-_Nonnetjie-uil.jpg`, bald eagle
`File:Bald_eagle_perched_on_a_branch.jpg` and `File:Bald_eagle_about_to_fly_in_Alaska_(2016).jpg`
(all at https://commons.wikimedia.org/wiki/File:…). Their outlines were traced by hand and laid
over the kit's silhouettes, scaled crown-to-perch (three-quarter views: approximate).

**Round 5 changes to the presets** (the user's photo of a bald eagle's head, a three-quarter barn
owl, the side photos of §19 item 9): the eagle's eye is bigger (R 14.5 mm) and its bill shorter and
deeper (5.8 × 5.8 cm, hook .6), its face front deep and high on the bill (the outline's last keys:
`y` .05, `rd` .075, `rv` .03 — the gape sits level with the tomium 2 eye radii under the eye, as in
the photo), the head fuller in front (forehead and throat: `rd`/`rv` at s .77–.965 up 5–20 %), the
lores soft-edged bare skin with bristles (`face: { at: [.972, .52], r: [.058, .12], soft: .35,
bristles: .7 }`), `beak.rim` feathers over the cere, `eye.shadow` .5 (no dark goggles round the
pale eye); the hood's feathers long, soft and silky (`lab` aspect 4.3, size 1.12, loose .42, fuzz
.32, point .95) ending in hackles over the brown (`overhang` 1.12, the hood from s .68), the crown
calmer (`tousle.crown` .15), the throat's feathers flaring (a tousle band); the vent's white only
under the tail (s < .03, phi < .22), `tail.under` .32, `legs.trousers` 1.5 / `trousersDown` .62,
`legs.show` .78. The barn owl: a resting wing along the side (`plumage.restWing`), faint bars and
grey-frosted tips on its remiges, pale shafts (`shaft` .2), tiny ringed dots instead of eye-like
rings, pale-rooted white underparts (`lab.base`), a narrow rim band, `facialDisc.tilt` .22,
`tail.over` .14. The macaw: a broad graduated tail (`tail.width` .19, `closedFan` 2.8). New
per-species knobs: `tail.roof` (the closed tail's roof angle, default `TAIL_ROOF` 24°) and
`tail.stack` (the rectrices' vertical step × tail length, default `TAIL_STACK` .009) — a deeper
closed tail in profile.

Write a species by copying one: `size` (m, kg, m²), `body` (`length`, `perchPitch`, `carriage`,
`outline` — key the outline from a side photo of the perched bird: its back line, belly, throat,
head and neck girth; then set the pitch and carriage until the side silhouette matches), `beak`,
`eye` (`forward` 0 side … 1 owl, `apart` for owls), `legs` (`feet`, `feathered`, `show`, `footZ?`),
`wing` (`foldTip`: the primary projection), `tail` (`perch`: its angle to the body when perched,
`closedFan`, `under`/`over`: covert reach), `crest?`, `facialDisc?`, `face?` (bare skin),
`plumage` (looks, regions, wing, tail), `flight` (`style`, `hz?` — the Pennycuick model if omitted,
`cruise`, `hover?`, `glideRatio`, `spacing`, `agility`), `behaviour` (§15), `song`.

## 15. Kit: movement

**Wingbeat** (`wingbeatHz`): Pennycuick 1996 `f = m^(3/8) g^(1/2) b^(−23/24) S^(−1/3) ρ^(−3/8)`
— robin 13.6 Hz, eagle 3.1 Hz; hummingbirds beat about twice the model (measured 42–53 Hz).
Above 26 Hz a frame can't show the stroke: the blades strobe at 7 Hz and a **blur fan** covers
the stroke, densest at the ends where the wing slows (`dwell = 1/√(1 − x²)`, alpha ≤ .55).

**Flight styles** (`FLIGHT_STYLES`, degrees): amp / bias / downstroke share / upstroke fold /
sweep-back / twist —
hover 62/0/.5/0/0/55 (figure-eight: sweep ±62° about the vertical, two ±9° lobes per beat, the
wing inverts on the backstroke), bounding 58/8/.56/.72/25/14 (3–6 beats, then the wings shut for
.12–.3 s, a ballistic dip), direct 52/6/.55/.45/18/12, flapGlide 50/10/.57/.5/24/12 (2–5 beats, glide
.4–1.2 s with wings swept 22°), soar 38/10/.6/.22/12/8 (2–4 beats, glide 3–7 s, fingers spread fan
1.15, 6° dihedral), buoyant 48/12/.6/.35/15/10 (3–6, glide .8–2 s). `flapCycle(phase)`: top at 0,
the slower downstroke extended and pronated, the upstroke folds the hand and sweeps it back.

**Flight controller** (`createFlightController`): gait states perched → takeoff → flying ↔
hovering → landing → perched (and ground / hopping; `GAIT` lists the legal moves).
- Steering: turn rate capped by a coordinated bank of `45° + 10°·agility` (`ω = g tanφ / v`), bank `atan(vω/g)` up to 70°, climb ≤ .38 v, descent ≤ .45 v; flap when climbing (> .12) or slow (< .6 cruise) whatever the schedule says; glides sink `cruise / glideRatio`.
- Take-off (`takeoffProfile`, duration `.22 + .16·log10(grams + 1)` s: robin .43, eagle .8): crouch .0–.3 (body dips .6 tarsus, leans), leap at .3 (2–4.5 m/s, the legs give the lift), wings up from .1, deep first beats ×1.3 amplitude, tail fanned, legs tucked by 1.
- Landing (`landingProfile`): from `max(2.5 m, 4 sizes + .7 cruise)` out a Hermite curve that leaves with the current velocity and arrives at rest on the live perch frame (it follows the sway), dropping in from above; flare .45–.82 (pitch up to perched + 25°), braking beats with the wings swung forward 28° and supinated 22°, tail fanned and down, feet reaching ahead then gripping at .9–1; on touch the branch is pushed (`onPush(point, kg)`) and the wings fold over ~.4 s.
- Hover: holds a point on a soft spring with ±15 % body-length drift; body pitched 42° (hummingbird) / 32° (kingfisher); the head held level.
- Perched: the root sits so the hips are over the feet with the legs half bent and the belly clear of the perch (`perchedOffset`), body pitch = `perchPitch`, the body leans half as much as the perch; feet by IK on the perch's top either side.
- Hop (`hopProfile`): crouch .0–.2, airborne .2–.8 (a parabola, a quarter body length high along the perch), wing flick, settle.

**Perched behaviour** (`createPerchBehaviour`, schedule `createPerchSchedule`, Feather Lab's
timings): fixations held `holdCalm` .4–1.8 s / `holdAlert` .22–.9 s (skewed short), saccades `.038 s +
.42 ms/°`, a blink with ~50 % of turns over 25°, blinks every 1.8–5.5 s (15 % doubles), tail flicks
every 3–9 s (robin 1.6–4.5 s with a body bob and a wing flick), ruffle-and-shake every 40–90 s (lift,
a 9 Hz shake, settle over ~1.5 s), preening every 14–40 s (head 150° round to the wing or down to
the breast, bill nibbling at 22 rad/s), breathing (`breathHz` calm…alert; hummingbird 3.4–5.2 Hz,
eagle .4–.8), the jay's crest with alertness, song (bill open and quivering, head up, throat
swelling). Attention: now and then (interest .3) the glance goes to a point (the camera), bill-on or
one eye (±55°). **Head stabilisation**: glances are world angles; `headAngles` takes out the body's
pitch, roll and the branch's sway, so the head stays put while the body moves.

**Head turns** (round 4): `headYawLimit(species)` — `behaviour.headYaw`, else songbirds 120°, parrots
130°, owls 135° (their 270° in all), raptors 150°; idle glances stay inside 0.8 of it, only a
deliberate look (attention: the camera) reaches the limit; pitch −40…35°, roll ±11°.

**Calling** (`layer.call(env, { rate, duration })`, round 4): a real recording's loudness envelope
(`calls.js callEnvelope`: RMS per 10 ms, fast attack, 45 ms release, normalised to the 95th percentile,
gated) drives the calling pose — `callStyle(species)` by song kind (`song.pose` overrides): head
raised (`raise`°: robin 30, eagle 42 thrown back, owl 6, macaw 12, jay 10 with a bob), the bill
opening `open × (0.06 + 0.94 e)` with the sound, the throat feathers puffing (`pose.throat` → the
coat's `uLift` wave over the throat and the front of the neck), a wing quiver (sparrow, swallow) or
lift (macaw, eagle), a tail flick on loud notes, a jay's crest up.

**Flocks** (`createFlockSim`, `createFlock`): separation within `spacing` (∝ 1/d), alignment and
cohesion within `view = max(4.5 m, 4 × spacing)`, soft bounds (box, floor, ceiling), private wander,
speed clamped to [min, max], vertical speed ≤ .45 × horizontal. Species spacing: sparrow .6 m,
robin .8, hummingbird 1.2, jay 1.6, kingfisher 2, macaw 2.2, swallow 2.6, owl 6, eagle 18.
`createFlock` poses each boid with a light driver (own phase and burst schedule, bank from turn
rate, head level) — no per-bird controller — and switches LOD by distance.

## 16. Kit: LOD, quality and performance

| LOD | contour feathers | blades | body rings | robin verts / tris |
|---|---|---|---|---|
| hero (coat, default) | the lab's rows: robin ≈ 4.8 k cards, hummingbird 6.3 k + 710 gorget scales, + ~130 resting-wing feathers | atlas surfaces 10 × 4 | 56 × 40 (no throat front) | ≈ 120 k / 200 k incl. 29 k fuzz verts |
| hero (`plumage: 'atlas'`, GLB) | every one (~700–1100) | 10 × 4 grid, coverts 4 × 2 | 56 × 40 | ≈ 28 k / 33 k |
| mid | a quarter, bigger cards | 4 × 2 | 34 × 24 | ≈ 6 k |
| far | none (painted loft) | flat quads | 18 × 12 | ≈ 2 k |

Round 5 (the eagle's bill and head, the owl, silhouettes; 2026-12): rAF rate with the frame cap off,
1280 × 720 — robin high 561 fps, eagle low 645–658, the 31-bird flock 665–668 high / 700–703 low
(the machine under other load: load average 3–4.5; the robin's geometry is a little smaller than
round 4's, 87.7 k feather + body triangles against 88.2 k); no errors. The eagle's hook bill is
28 × 18 segments a mandible (≈ 1.2 k vertices with the nostrils and the gape), its coat a little
lighter (54.9 k feather vertices, was 59.5 k).

Round 4 (neck, legs, calls, posture; 2026-12): rAF rate with the frame cap off, 1280 × 720 — robin
high 612 fps, eagle low 683, the 31-bird flock 716 high / 1216 low; no errors. The legs add ~1.7 k
vertices a bird (toes of three phalanges, sole, trousers' feather tips) and 16 bones (robin 111).

Shape pass (round 3, 2026-12): the same measure after the keyed outlines and tail coverts — one
hero robin 1.7 ms high (median; p95 3.4) / 2.6 ms low, eagle 1.6 ms high, the 31-bird flock 1.9 ms
high / 2.8 ms low (scene render with a 1-pixel read after each frame, no post); rAF rate with the
frame cap off: robin 609 fps high / 708 low, eagle 608, flock 729 high / 758 low; no errors.

Close-up pass (2026-12): GPU-synced frame times in the Aviary at 1280 × 720 (headless Chromium,
Metal, M-series; a 1-pixel read after every frame): one hero robin 2.2 ms high (Lab look, the
lab's post) / 2.1 ms low, meadow light 2.2 ms; eagle 2.1 / 2.1 ms; the 31-bird flock 1.9 ms high,
1.7 ms low. The barn owl's coat is ~3,400 contour + ~2,600 disc feathers; coats build in
0.15–0.3 s (node).

Coat cost (M-series, 1280 × 720, scene render timed with a sync): a perched robin's coat + fuzz
≈ 1.9 ms of GPU; a coat builds in ≈ 0.35–0.5 s per species (cached per species × quality),
so a mixed flock that can come near the camera builds six (page ready ≈ 3.4 s high, 0.8 s
low). Low quality: density .75 (bigger feathers), fuzz 2 × 80 × 56.

`BIRD_QUALITY`: high = hero bird `hero`, flocks `hero/mid/far` by distance (7 / 26 body sizes),
128 × 512 tiles, shadows 2048, pixel ratio 2, bokeh on the close-up; low = hero bird `hero` (the
coat at density .75, two fuzz shells), flocks `far`, 64 × 256 tiles, shadows 1024, pixel ratio 1. Geometry is cached per
species × LOD and shared by every bird of a flock; the atlas per species × tile size. One bird = 3
draw calls (skin, feathers, eyes) + shadows. Bounding spheres are fixed (no per-frame skinned bounds).

## 17. Ready assets — `public/assets/birds/`

**Calls** (round 4): `calls/<id>.m4a` — one real recording per species (2–6.4 s, 18–50 KB each,
≈ 350 KB in all; 56 kbit/s mono AAC at 32 kHz, high-passed against wind and traffic, normalised,
60 ms fades; trimmed adaptations under the source's licence), fetched through the Wikimedia Commons API
(CC BY / CC BY-SA / public domain only, no NC). `calls.json`: species, file, what was recorded,
`call` and `context` (named honestly: the owl's scream, the eagle's peal/chatter, the macaw's contact
squawks, the kingfisher's flight whistle and the jay's queedle are calls, not songs), recordist,
source URL, licence, the clip's window in the original. The hummingbird's is Anna's hummingbird (male
perched song): no freely licensed purple-throated mountain-gem recording exists on Commons.

| id | call | recordist | licence | source (commons.wikimedia.org/wiki/…) |
|---|---|---|---|---|
| hummingbird | male song (Anna's hummingbird stands in) | Jonathon Jongsma | CC BY-SA 3.0 | File:Calypte_anna_-_Anna's_Hummingbird_XC99550.mp3 |
| robin | male song | Benoît Van Hecke | CC BY-SA 4.0 | File:Erithacus_rubecula_-_European_Robin_XC542842.mp3 |
| sparrow | male song (nest-site chirrup) | Benoît Van Hecke | CC BY-SA 4.0 | File:Passer_domesticus_-_House_Sparrow_XC543237.mp3 |
| kingfisher | flight call (shrill whistle) | Marie-Lan Taÿ Pamart | CC BY-SA 4.0 | File:Alcedo_atthis_-_Common_Kingfisher_XC476785.mp3 |
| bluejay | 'queedle' call | Jonathon Jongsma | CC BY-SA 3.0 | File:Cyanocitta_cristata_-_Blue_Jay_XC86756.mp3 |
| swallow | male twitter-warble song | Jonathon Jongsma | CC BY-SA 3.0 | File:Hirundo_rustica_-_Barn_Swallow_XC83449.mp3 |
| macaw | contact squawks | Ganesh Mohan T | CC BY-SA 4.0 | File:Scarlet_macaw_01.wav |
| barnowl | scream (male advertising call) | Victor C. Lewis, British Library | CC BY 4.0 | File:Barn_Owl_(Tyto_alba)_(W_TYTO_ALBA_R1_C16).ogg |
| eagle | peal / chatter call | NPS & MSU Acoustic Atlas / Jennifer Jerrett | public domain | File:Yellowstone_sound_library_-_Bald_Eagle_-_002.mp3 |

`npm run bird:export` (dev server up; `scripts/bird-export.mjs` drives
`tools/bird-export/index.html`, `BIRD_QUERY='?lod=hero&tile=low'` the default) writes one GLB per
species (≈ 2.7–3.2 MB, hero LOD, 64 × 256-px tiles inside), `textures/<id>-atlas.png` (the 128 ×
512-tile atlas, alpha) and two showcase feathers per species, and `catalog.json` (sizes, triangles,
bones, clips, tile uv rects, perch radius). Total ≈ 31 MB. Each GLB: a skinned bird, perched rest
pose with the feet at the origin and the bill toward +Z; MeshStandardMaterial only (vertex colours ×
the alpha-tested, double-sided feather atlas; glossy eyes); clips **Perch** (6 s), **Fly** (in place,
a burst and a bound for bounding birds), **Glide** (gliders), **Hover** (hummingbird, kingfisher),
**TakeOff** and **Land** (root motion on the `root` bone). Structural colour is baked as a colour
shift toward the head-on hue (a stock material can't do the lobe). Trimmed: the hero atlas tiles
(128 → 64 px inside the GLBs; the full atlases are separate PNGs), the blur fans, the live ruffle
attributes. Check them in `tools/bird-export/view.html?ids=robin,eagle&clip=Fly` (stock
GLTFLoader) and `tools/bird-export/demo.html?species=…&pose=live|fly|spread` (the live kit).

## 18. The Aviary — `/aviary.html`, `src/shared/aviary/`

**Mating call** (round 4; button, key **0**, or click the bird — a click, not a drag): plays the
species' real recording (`audio.call` → `createBirdCalls`) and the bird calls with it (`perchLayer.call`
with the decoded envelope); no file or a decode failure → the synthesised song. It also calls on its
own every 14–30 s, softer; far-off birds of other species play their recordings quietly through a
low-pass (synthesised if missing). Muted, the bird still calls, silently. The corner credit shows
the hero's call (recordist, Commons link, licence) and a list of all nine.

**Lab look** (default on the branch; `?look=lab|meadow`, key K, the Light button, saved;
`labLook.js`): Feather Lab's own light, backdrop and lens, imported from `src/shared/feather`
(not copied): the misty out-of-focus forest sphere with bokeh discs (`env/backdrop.ts`) and the
same sphere, brighter from above, baked into the environment (intensity 1.6); hemisphere fill
(0xeef2e6 / 0x3a3826, .6), a warm key (0xfff4e6, 2.2) from high front-left with soft shadows
fitted round the bird, a cool rim (0xf2fae8, 1.4) from behind — the lab's directions, scaled to the
bird's size; and the lab's post (`post.ts`): 4× MSAA HalfFloat target, the depth-of-field gather
focused on the head (aperture 85; `?nopost` shuts the lens only), Neutral tone mapping, the lab's
grade (exposure 1.15, contrast .87, saturation .97, cool white, plum lift, vignette .22, grain).
The leafy side twigs hide (the lab's twig is bare). Low quality keeps the light and backdrop and
draws straight to the antialiased canvas. Flights (the tracking shot) and the flock are filmed
over the meadow; the look switches back as the camera returns to the tripod. `aviary.setLook()`,
`aviary.lab`.

Rendering: high quality draws the scene into a 4× MSAA HalfFloat `WebGLRenderTarget`
(`EffectComposer`: RenderPass → BokehPass on the branch scene → OutputPass; the canvas without
antialiasing), so the coat's alpha-to-coverage cuts barbs and fuzz; `?nopost` drops only the
lens. Low quality (the low-GPU path) draws straight to an antialiased canvas, whose
multisampling serves the cut. The tier is chosen from a throwaway context before the renderer
is made.

Branch scene: the chosen bird on a procedural mossy branch sized to its feet (`scale = toe × 32`)
that sags under it and springs back when it lands or leaves (`world.js createBranch`, perch frame
by arc length), a meadow with a lake and a tree line under a painted sky, a long-lens camera on a
tripod (bokeh on the bird at high quality), a tracking shot while it flies (held distance, a
slowly turning heading) and the tripod again for hovers. Actions: Flush (a lap at a comfortable
bank — soarers 32°, owls 38°, others 48° — then landing back), Hover, Land, Sing, Ruffle, Preen,
Hop, slow motion ¼×. Flock scene: 31 birds in six flocks (12 sparrows, 10 swallows over the lake,
4 jays, 3 macaws, an owl quartering, an eagle soaring), overview or follow a flock (C). Feather
inspector: every tile of the bird plus down, sliders for length, curvature, asymmetry, barbs,
barb angle, downiness, iridescence and a pattern override, and the bird's whole atlas. Sound:
synthesised calls per species, a breeze, water by the lake, far-off birds. `window.aviary`
exposes state, fps, the bird, its controller, the flocks and every action.

## 19. Checking your work; known issues

1. Unit: `node --test tests/unit/birds.test.mjs` (wingbeat scaling, flap/hover cycles, bounding schedule, gait machine, hop/take-off/landing profiles, perched schedule, flock rules, feather shape and pattern maths, species presets).
2. Look: `tools/bird-export/demo.html?species=robin,eagle&pose=live` (perched), `&pose=fly&slow=0.25` (flight), `/aviary.html?nohelp&clean&species=…` with `aviary.flush()` / `aviary.hover()`.
3. GLBs: `tools/bird-export/view.html`.
4. Feather Lab must look as it did: `/feather-lab.html?still` before/after.
5. Coverage: look at every species from the front, back, above and below with the feathers hidden
   (`bird.meshes.hero.feathers.visible = false`) and with the body hidden. The body loft must face
   outward (from behind you must see the back, not the inside of the breast) and the feathers must
   cover it with nothing smooth showing. Rules that keep it so:
   - the loft quads are wound outward (`geo.quad(a, a + 1, a + nT + 1, a + nT + 2)`); wound the
     other way the body is an empty shell that shows through every gap;
   - under the coat the loft sits ~14 % of a feather's length inside, fading to none on the face;
   - each contour feather rides `dip` (its cup × width) above the loft, its tip is raised by twice
     the depth its straight chord sinks below the round body halfway, and every vertex is skinned
     by where it lies along the body (it bends with the neck instead of cutting through it);
   - a feather's colour is looked up under its tip (the part that shows), not at its root;
   - the body material draws overlapping feather rows from `aFeath` (s, around, weight, rows), so a
     gap shows feathers, never plastic; the owl's facial disc uses it radially;
   - the folded wing leans 30° out from the flank (`rig.foldRoll`), else it stands edge-on from behind
     (the atlas LODs; the hero coat shows its resting wing instead);
   - hero coat: hide `feathers` / `fuzz` / `body` by mesh key; render with `material.side =
     FrontSide` to tell a hole (background shows) from a dark card; region borders must not
     dither past phi 0 or 1 (`lookAt` clamps); the atlas canvas is premultiplied — never take a
     tile's rgb where its alpha is 0 (black bleeds in through the mips);
   - markings to check: robin's orange breast with its blue-grey border, the sparrow's bib and
     single white wing bar, the kingfisher's back stripe, the owl's disc of radiating feathers,
     the eagle's white hood with a clean edge.
6. Shot scripts used for the coat port: a 6-view close-up per species (front, side, back, other
   side, above, below), a three-angle grid of all nine, flight strips (flush, hover, ruffle, hop,
   flock) and `/feather-lab.html?still` before/after (mean pixel difference 2.2/255 against 3.1
   between two "before" frames of the live bird).

7. Close-up pass (2026-12): per species the lab's framing (front, profile, back, three-quarter
   at fov 30, ~2.3 body lengths, Lab look) beside `lab-poses.png`; the 8-view close-up (front,
   side, back, other side, above, below, two head zooms) high and low; a head zoom with the
   feathers / body hidden in turn (the eye must sit in the feathers, nothing smooth on an owl's
   face); flight strips (flush, hover, land, hop, ruffle, flock); a mid-distance back view at
   3 / 6 / 10 lengths for coverage crawl (fractional alpha is dithered by alpha-to-coverage: the
   fuzz's average now fades out past its LOD and far feathers get a crisp antialiased outline);
   Feather Lab before/after (mean |difference| 1.96 / 2.01 against 3.15 between two "before"
   frames of the live bird).

8. Shape pass (round 3): flat silhouettes per species, side and front, in the controller's own
   perched pose (head held level, no glances): render the bird alone over black and over white and
   difference the two (the bird is what doesn't change), then lay the hand-traced outline of a
   reference photo over the side view, scaled crown-to-perch and aligned at the bill tip; iterate
   the outline keys, pitch, carriage and stance first in a node preview of the posed loft (fast),
   then in the browser. Then the Lab-look close-ups beside the lab's hummingbird, flight strips
   (flush, hover, land, hop, flock), Feather Lab before/after (mean |difference| 2.18 / 3.10 against
   3.06 between two "before" frames of the live bird) and the GLBs in `view.html`.

9. Round 4 (neck, legs, calls, silhouettes by numbers):
   - **Neck**: side, front, back and three-quarter close-ups with the head held at fixed world angles
     (0°, 60°, 110°, the species' limit) and the body loft shown with the feathers hidden: no waist
     under the head, no ruff of feathers standing at the head–body junction, the crown flowing into
     the mantle and the chin into the breast; a head zoom per species in the reference photo's angle.
   - **Feet**: per species a close-up of the feet on the branch from the front, the side and below
     (`aviary.controls.minDistance = 0`; the orbit follows `bird.headPosition`, so pin it while
     filming): the sole on the bark, every toe and claw countable, three forward and the hallux
     behind (macaw two and two, the owl's outer toe turned back), nothing inside the branch.
   - **Silhouettes by numbers**: side-profile perched photos from Wikimedia Commons (study only,
     never in the repo) cut out with OpenCV grabCut seeded by a box and hand polygons (perch and
     background marked off by hand); our bird rendered in the controller's perched pose with the head
     held level, black on white, from the exact side at 30 lengths with a narrow lens (orthographic
     enough); both masks scaled bill tip to tail tip (±8 % fitted for tip detection), shifted to the
     best overlap; scored by IoU and by the mean outline distance in seven regions (head, nape, back,
     wings, breast/belly, tail, legs; in % of the bird's length, both directions, the worse one).
     Per-species posture (`body.perchPitch`, `body.carriage`, `tail.perch`) was swept and the outline
     keys adjusted where a region stayed off (the eagle's head: shorter face, rounder skull, bigger
     bill; the closed tail stacked deeper, `TAIL_STACK` / `TAIL_ROOF`). The posture moved most: every
     bird now stands with its head on top and the back running down to the tail (round 3 read as a
     vulture hunch: the head low and forward of a shoulder hump).

     | species | perch pitch · carriage · tail.perch (round 3 → 4) | side IoU (round-3 posture → round 4) | worst region (% of length) |
     |---|---|---|---|
     | hummingbird | 62·16·4 → 78·8·−23 | 0.46 → 0.63 | tail 10.1 (the photo is three-quarter: its tail is foreshortened), back 8.7 |
     | robin | 38·24·4 → 40·8·−4 | 0.74 → 0.74 | legs 3.6 |
     | sparrow | 37·12·2 → 40·30·10 | 0.70 → 0.73 | legs 5.2 (the photo bird stands on the ground) |
     | kingfisher | 50·8·0 → 78·4·2 | 0.60 → 0.78 | back 7.4 (the photo's wings hang lower) |
     | bluejay | 48·16·4 → 56·24·16 | 0.65 → 0.68 | legs 4.3 |
     | swallow | 18·6·2 → 42·4·−15 | 0.39 → 0.64 | tail 4.7, nape 4.5 (its head is still small) |
     | macaw | 68·12·6 → 86·12·−15 | 0.36 → 0.72 | nape 4.7 |
     | barnowl | 72·8·4 → 86·22·−20 | 0.68 → 0.78 | breast 3.7 |
     | eagle | 60·18·6 → 82·9·16 | 0.59 → 0.80 | nape 2.8 |

     Front (three-quarter photos, so approximate): macaw 0.63 → 0.59, barn owl 0.71 → 0.65 (head
     4–7 %). The ≥ 0.85 IoU target is not reached: the photos are single individuals in their own
     moment (heads turned, three-quarter bodies, a sparrow on the ground), the masks are grabCut cut-outs,
     and our tails stay slimmer than a real tail with its coverts. The pitch numbers are the loft
     axis's (bill line to vent), steeper than the visual back line.

     Reference photos (study only, never in the repo; https://commons.wikimedia.org/wiki/…):
     side — `File:Erithacus_rubecula_with_cocked_head.jpg`, `File:Male_passer_domesticus_in_Donetsk.jpg`,
     `File:Common_kingfisher_on_a_branch_01.jpg`, `File:Cyanocitta_cristata_CT.jpg`,
     `File:Barn_Swallow_-_Perched_on_a_stub_near_Mangalajodi,_Odisha,_India.jpeg`,
     `File:Lampornis_calolaemus_Santa_Elena.JPG`, `File:Ara_Macao_-_Samara,_Costa_Rica_-_2025-07-13.jpg`,
     `File:Barn_Owl_Perched_(16874567748).jpg`, `File:Bald_Eagle_(32571989651).jpg`; front —
     `File:Scarlet_macaw.jpg`, `File:Eastern_Barn_Owl_in_the_night,_Rollapadu,_Andhra_Pradesh_(51549348179).jpg`;
     legs and posture — `File:Bald_eagle_perched_in_a_cottonwood_tree_(54035385148).jpg`,
     `File:Barn_Owl,_Lancashire.jpg`, `File:Scarlet_macaw_(Ara_macao_cyanopterus)_Copan.jpg`,
     `File:Haliaeetus_leucocephalus_-Wilson_Lake,_Minnesota,_USA-8.jpg`. The eagle's head (lanceolate
     hood with spiky nape hackles and a jagged fringe, brow shelf, pale eye with a yellow ring, deep
     hooked bill with cere, slit nostril and a gape to under the eye, bare lores) was checked against a
     close-up portrait the user supplied (not stored).

10. Round 5 (the eagle's head, the barn owl, the eagle's legs, silhouettes):
    - **Eagle head**: an exact right profile at head height (the user's portrait's angle) beside the
      photo, plus three-quarter, front and the body loft alone, zoomed to the bill base, iterated
      until the bill grew out of the face: no step, seam or crease in the body-only view; cere,
      lores and gape in one yellow skin; the hood soft and long, ending in hackles over the brown.
      The dark marks that had sat in the white behind the eye were brown-look feathers (the tip
      lookup's overshoot, §12): a unit test now counts dark feathers rooted on the head (0).
    - **Barn owl**: whole-bird front, three-quarter, side and back against a three-quarter Commons
      photo (`File:Barn_Owl_Perched_(16874567748).jpg`): the folded wings were lying round the front
      of the body (their leading edges drew white lines down the belly), now along the side;
      faint bars, grey-frosted tips, tiny dots; the white underparts clean to the legs; the face
      upright.
    - **Eagle legs**: front, three-quarter, side and below: brown trousers over the upper tarsus,
      the white undertail coverts behind and below them.
    - **Silhouettes**: the round-4 tools (copied, scratchpad r5) — with one fix: the page builds its
      first species before the overrides are set and the coat geometry is cached per species id,
      so the first species of every round-4 sweep kept its old outline (only its posture moved);
      the sweep now renames the species for a fresh build. A coordinate-descent sweep over posture
      (pitch, carriage, tail angle), legs.show, head / back / belly scale of the outline, covert
      reach and the closed tail's roof and stack (`tail.roof`, `tail.stack`), then hand checks of
      every species perched and in flight:

      | species | side IoU round 4 → 5 | what changed |
      |---|---|---|
      | hummingbird | 0.63 → 0.68 | pitch 82, carriage 3, fuller body, tail 34 mm, a flatter closed tail |
      | robin | 0.74 → 0.77 | `legs.show` .5 (less bare tarsus), pitch 36, carriage 3, head +5 %, belly −5 % |
      | sparrow | 0.73 → 0.77 | pitch 36, carriage 35, a deeper closed tail, back and belly −5 % |
      | kingfisher | 0.78 → 0.82 | pitch 82, carriage −1, belly +5 % |
      | bluejay | 0.68 → 0.74 | pitch 60, tail.perch 28, a deeper closed tail, back +15 %, belly +8 % |
      | swallow | 0.64 → 0.69 | head +25 %, back / belly +5–11 %, a deeper closed tail, `tail.under` .52 |
      | macaw | 0.72 → 0.74 | broad graduated tail (width .19, closedFan 2.8, roof 16, `tail.over` .32) |
      | barnowl | 0.78 → 0.79 | carriage 27, `legs.show` .6, head −5 %, the wing along the side |
      | eagle | 0.80 → 0.79 | the fuller head and the shorter, deeper bill |

      The ≥ 0.80 target is met by the kingfisher only. What limits the rest is the scale fit: the
      score aligns the photo to our bill-to-tail-tip span within ±11 %, and five species pin at the
      bound (0.89) — our tails reach further from the bill than the photos' (foreshortened in
      three-quarter photos, hidden behind a branch for the hummingbird). With the scale free
      (0.76–1.17) the same renders score bluejay 0.81, kingfisher 0.82, eagle 0.80, barn owl 0.79,
      robin 0.77, sparrow 0.77, macaw 0.74, swallow 0.73, hummingbird 0.68.

Known issues: side silhouettes score IoU 0.68–0.82 against the photos (target 0.80 met by the
kingfisher only; §19 item 10); the hummingbird and swallow are the weakest (a three-quarter photo
with the tail hidden; a slimmer swallow than the photo's fluffed bird); closed tails are still slimmer
than real tails with their coverts; the eagle's neck under the hood is slimmer than the portrait's
voluminous ruff, its eye a little goggle-like (the lid's dark lip), the lores' bristles read as
small chips close up, and the gape flange as a drawn line at a distance; the barn owl is still
dumpier than a real one (a big head on a short body; its disc greyer than the photo's); the toes wrap a perch of the radius the perch frame gives (a perch
without a radius gets half a toe); the calling pose's throat puff lifts the whole front of the neck;
the hummingbird's call is Anna's hummingbird's (no free mountain-gem recording); AAC (.m4a) decodes in
Chromium and Safari, other browsers fall back to the synthesised song if they can't; the owl's disc reads well from the front and three-quarter but its
cheek is a little lumpy in exact profile; head shapes are smoother than life (no eagle brow
shelf beyond the brow feathers, no robin forehead angle); the macaw's bill is broader now but its
lower mandible is still small; atlas-LOD / GLB birds keep the bone wing folded beside the body
(narrower now on long-armed birds) rather than the hero's resting wing; the tail coverts exist on
the hero coat only; the swallow's folded primaries show a little at its sides from the front; the
three-quarter reference photos make the traced overlays approximate; the folded primaries of short-winged birds still show a little from below; frames
that cut back to the Lab look after a flight are soft until the lens refocuses; pale coats at
small sizes keep a faint alpha-to-coverage dither (Apple GPUs dither coverage); coats build in
≈ 0.15–0.3 s per species; atlas LODs: contour cards still show faint row structure on big flat
tracts; the blur fan is a flat envelope (no per-phase density); flocks don't avoid trees; the
GLB's iridescence is a baked tint and its eyes a stock glossy material over the painted iris.