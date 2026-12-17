# Painted animation: hand-painted cartoon shorts, acted characters, the review loop

Learnt from **ClaudeAnimationBase** by John Heibel (MIT, github.com/JohnHeibel/ClaudeAnimationBase),
a starter kit for 2D cartoons painted frame by frame in p5.js + p5.brush. Its code and guide are
kept in `vendor/claude-animation-base/` (its `ANIMATION_GUIDE.md` is the original text). It is
written here in our own words, with how each idea applies to this repo's games in 2D and 3D.

What we built from it:

| Piece | Where | Use |
| --- | --- | --- |
| The engine on Canvas 2D (no p5, no WebGL): wash, watercolour fill, hatch, tapered boiling ink, glow, paper, camera, shapes | `src/shared/painted/stage.js` | `createPaintedStage(canvas, { w, h, fps, bpm, scale, quality })`, then `stage.render(t, draw)` |
| Boil seeding (pure) | `src/shared/painted/boil.js` | `boilSeed(key)` inside a render; `seedFor`, `createBoil` for tests |
| Shots, holds, transitions | `src/shared/painted/timeline.js` | `createFilm`, `shotAt`, `holdAt`, `brushWipe`, `fadeFrom`, `iris`/`irisShape` (stage) |
| Painted emotes | `src/shared/painted/emotes.js` | `emote('!', x, y, s, k, age)` — `! ? !! !? zzz sweat spark heart hearts anger steam bulb dots scribble music swirl stars cloud` |
| Our character, Dumpling | `src/shared/painted/character.js` | `dumpling(x, y, u, o)`, `feel`, `emotions`, `move`, `dancer`, `stroll`; 31 emotions, 22 eyes, 17 mouths, 12 hats, 5 key views |
| Engine-agnostic acting (also for three.js) | `src/shared/motion/acting.js` | ease family, `kick`/`ring`, `arcPt`, `jump`, `take`, `anticipate`, `squash`, `lagged`/`drag`/`overlap`, `detwin`, `spinView`/`turn`, `actedTimeline` |
| Everything in one import | `src/shared/painted/index.js` | `import { … } from '/src/shared/painted/index.js'` (`spring` = `kick`, `sq` = `squash`) |
| Review tool | `scripts/painted/render.mjs` | contact sheets, fixed-step sheets, strips, crops, crop-at, stills, PNG sequences, MP4 when ffmpeg exists |
| Proof | `/painted-studio.html`, `src/shared/painted/studio/` | "The Lantern Seed" (12 s) with a scrubber; model sheets (`?loop=emotions`, `?loop=views`) |

Clawd (Anthropic's mascot) stays in `vendor/` as the reference we learnt from. Never ship it as a
character here; Dumpling (an apricot plush with one tall ear and one floppy ear) is ours. Never
recreate another brand's or game's characters.

## 1. The three goals

Every rule serves one of three goals; under all three, the viewer must be able to follow it.

- **Handmade** — it looks painted by hand, frame by frame: brush strokes, ink that boils, flat 2D, no lettering.
- **Alive** — something always moves and something always happens; faces act instead of snapping; characters are big enough to feel.
- **One piece** — one short film, not a pile of clips: planned before it is drawn, every scene linked to the next.

## 2. The seven rules

1. **The medium is solid.** Paint everything with `paint()` and `inkLine()`: characters get a flat `wash`
   plus an ink outline, backgrounds get soft watercolour `fill`s with no or thin outlines. No plain
   canvas shapes, gradients or digital effects mixed in. The linework **boils** (reseeded 12×/s).
   **Flat 2D, never projected 3D**: turns go through drawn key views (front → 3/4 → side → 3/4 back → back);
   depth comes from overlap, scale and colour (farther = smaller, bluer, paler). **Light is the one
   exception**: `glow()` adds light (paint mixes like pigment — yellow over blue turns green). Soft
   palette, no pure black or white (`PAL.ink`, `PAL.cream`, `PAL.paper`).
2. **No text.** Show, don't write: no captions, titles, labels, signs, word bubbles or typed "ZZZ".
   Reactions are painted marks (`emote()`). A sign that repeats the story is the classic failure.
3. **Something happens in every scene.** Every shot has an event (wants, finds, tries, fails, reacts,
   gets it); one focal action at a time with a clear silhouette; cause, then reaction (often the
   funniest part — give it time); pay off whatever is set up.
4. **Timing: model the viewer** (the rule generated animation breaks most — see §3).
5. **Alive.** Nothing is ever still: every emotion has its own idle (`feel()`), cameras drift or push,
   grass sways, stars twinkle. Faces act through `emotions()`, never by swapping eyes/mouth between two
   frames. Characters are big: medium u 20–28, close-up 40–70; tiny (u < 12) only for wide establishing
   shots. Everything moves on one beat (`bpm`; `pulse`, `beatN`), even with no music.
6. **Transitions always.** Into the first shot, between every pair, out of the last: brush wipe, iris or
   shaped iris, whip pan with smear, match cut, cut on action, a camera move that carries over, a fade
   from paper or ink. A plain cut only on action or as a deliberate smash cut. Changes inside a shot are
   transitions too (emotions, turns); props arrive and leave on arcs, never popping in.
7. **One piece: a vision before code.** Storyboard first (format in §5). One world with a colour arc
   (e.g. cold night → warm dawn as the mood lifts); one thread with the emotion keys planned across the
   whole film; the ending rhymes with the opening; motion and screen direction continue across cuts.

## 3. Timing, the viewer's way

You know what happens because you wrote it; the viewer sees it once, at full speed. For every moment
ask what they must understand and how long that takes.

- **Write the reads.** For each shot list, in order, what the viewer must understand. Each read needs
  time for the eye to find it, time to understand it and a beat to register. Small, distant, fast or
  subtle things take longer.
- **One read at a time.** Two things at once → the viewer sees one. Cause and reaction go in sequence.
- **Fast actions, slow meanings.** A motion can be quick if it is anticipated; its meaning needs held
  time. The contrast of quick and held gives rhythm — one constant speed is flat.
- **Lead the eye.** People look at what moves, is bright, is big or is being looked at. Before an
  important read, get the eye there (a character looks at it, the camera moves, it lights up first).
- **Let the reads set the length**, including the last shot's final read.

The guide's worked example: the first cut of its ending packed a throw, a flight, an arrival, a
reaction, a wave and an answer into ~1.3 s; spread to ~4 s (each read on its own, the reaction only
after the cause) it reads. Our film's storyboard (`studio/film.js`) shows the same: in shot B the
landing, the look back up at the seed and the sad reaction first came within 0.15 s; the review strip
caught it and they were spread over 0.45 s.

## 4. The animation principles → the helpers

| Principle | What it fixes | Helper |
| --- | --- | --- |
| Anticipation | the viewer misses the action | `jump()` (crouch), `take()` (squash before), `anticipate(t, t0, dur)`, `actedTimeline` (squint + squash before a change) |
| Squash and stretch | rigid bodies | `sq` in every pose (sq > 0 squashes), `squash(sq, 2|3)` keeps area/volume |
| Slow in, slow out | mechanical lerps | `ease`, `easeIn`, `easeOut`, `easeInOut`, `kf(t, keys, easeFn)` |
| Overshoot / settle | dead stops | `backOut`, `elasticOut`, `kick(t, t0)` (closed-form damped spring), `ring(t, events)` |
| Weight | everything moves the same | heavy: long ease-in, little bounce (`kick` with high damping); light: snap, bounce, flutter |
| Arcs | straight-line motion | `arcPt(p0, p1, h, k)`, `jump`'s parabola |
| Overlapping action, follow-through | every part moving at once | `lagged(fn, lag)`, `overlap(fn, t, { eyes: -.08, body: 0, armL: .05, ear: .14 })`, `drag(fn, t, lag)` (ears trail a hop), `actedTimeline`'s per-field `lags` |
| Avoid twinning | mirrored arms, blinks together, crowds in unison | `detwin(seed)` / `detwinAll(n)` (phase, delay, amp, rate), a `seed` per character, paws on different curves (`move()`) |
| Exaggeration | subtle reads as nothing | push the take sizes (`take` per emotion), poses, leans; pull back only if the sheet says too much |
| Strong key poses | motion can't fix weak poses | block poses first and check them as stills (`--sheet` at key times) |
| Show the thought | the choice comes out of nowhere | the eyes move first: `actedTimeline`'s `lead` moves the gaze before the face changes |
| Secondary action | life that doesn't compete | ear flicks (`kick` on `earR`), emotes, grass sway — never on top of the main read |
| Held drawings | too smooth to feel drawn | `onTwos(t)`, the 12 fps boil |

## 5. The loop: storyboard → build → review

**Storyboard** (before any scene code; we keep it as the header comment of the film file):

```
Logline: <character> wants ___, but ___, so ___.
World: setting, a small palette, light, the colour arc.     Motif: what recurs and pays off.
Arc: the emotion keys across the whole film.
Shots:
  A  start–end  [transition in]  what's seen · the EVENT · the reaction · camera
     reads: start–end the first thing the viewer must understand (where is the eye?) …
  [transition out]
```
Check: an event in every shot; every read has time before the next; a transition at every seam; no text; the ending rhymes with the opening.

**Build** one shot at a time; inside a shot block the key poses and check them as stills, then add the motion between them. A shot is `fn(t, lt, dur)` and paints the whole frame.

**Review** — you can't see motion by reading code. With the dev server up:

```bash
node scripts/painted/render.mjs --sheet=0.1,0.8,1.6 --cols=3 --w=640 --out=out/painted/sheet.jpg      # the shape of the piece
node scripts/painted/render.mjs --every=0.15 --range=3.9:7.9 --cols=9 --w=213 --out=…                 # timing, read like a viewer
node scripts/painted/render.mjs --strip=5.35:6.4 --cols=9 --w=213 --out=…                             # every frame of a motion
node scripts/painted/render.mjs --sheet=8.3 --crop=760,300,500,400 --w=500 --out=…                     # a face, a paw, a contact
node scripts/painted/render.mjs --strip=5.3:6.4 --crop-at=880,700,700,520 --out=…                     # follow a WORLD point through the camera
node scripts/painted/render.mjs --loop=emotions --sheet=1 --cols=1 --w=1920 --out=…                   # model sheets
node scripts/painted/render.mjs --png --out=out/painted/frames  |  --clip --out=out/painted/film.mp4   # PNGs; MP4 when ffmpeg exists
```

Open each image and look: is each shot's event clear from its sheet alone; is the character big enough
and separate from the ground; count frames per read (24 = 1 s); in strips, does every move anticipate
and follow through, any pops, anything at constant speed or mirrored; do still things re-boil every frame
(missing `boilSeed`); do feet touch the ground and held things touch the paws; does every seam have a
transition; any text, 3D, dead stretch, muddy glow, pure black or white? Fix and look again. Budget: a
sheet per shot, a strip per key motion and transition, a crop per story-carrying face. Frames cost
~30–60 ms here (Canvas 2D), so this is cheap.

## 6. Common failures (the checklist)

- signs, captions, labels or speech bubbles with words
- a character standing still and smiling while nothing happens
- everything at one brisk speed, events stacked, no holds
- moments over before the viewer understands them
- a tiny character in a big empty landscape for the whole film
- faces that snap from one expression to another
- mechanical motion: linear moves, every part at once, both arms or several characters in sync
- timid poses and takes that barely read
- jittery linework: still things re-boiling because something moving before them shifted the random stream
- hard cuts everywhere, or a film that just starts and stops
- 3D rotation, perspective boxes or projected turns
- plain shapes, gradients or digital glows mixed into the paint
- muddy green-grey glows from painting yellow over blue
- props floating near a hand instead of touching it
- every shot a different world with nothing linking them

## 7. The engine design

- **Frames are pure functions of time.** A shot draws the same frame for the same `t`, every time: no
  state between frames, no counters, no `Math.random()`, no frame-by-frame physics. Everything is closed
  form in `t` (the helpers already are). Frames can render in parallel, out of order, scrubbed.
- **The boil.** The random stream is reseeded from the boil frame 12× a second, so each drawing holds two
  frames at 24 fps and the line wobbles like hand-drawn animation.
- **`boilSeed(key)` per element.** A moving thing uses a different amount of randomness each frame and
  shifts the stream for everything after it — then still things re-boil every frame (jitter). Restarting
  the stream from (key, boil frame) before each element makes each independent. `dumpling()` seeds itself
  and each part, then reseeds when done; give `boilKey` when characters come and go mid-shot.
- **`hash(i)` for stable things** — star positions, tuft heights, which clock sways how — never boil.
- **`glow()` is additive light** under the paper grain (`lighter` compositing here): strong on dark grounds,
  barely there on light ones. Draw it before what sits in front of the light. Don't overdo it on a light
  body (our first close-up washed the belly white; the seed's glow is scaled down there).
- **No 3D projection.** Turns step through drawn key views (`spinView(a)` snaps a heading to the nearest
  eighth; `turn()` smears the in-betweens). Depth is overlap, scale and colour.
- **The emotion timeline acts its changes** (`actedTimeline`, wrapped as `emotions()` for Dumpling): around
  each key the eyes lead to the new look → the eyes squint shut and the body squashes (anticipation) →
  the face swaps under the squint → a take sized to the new emotion → the body settles with `backOut`
  overshoot while paws and ears lag (`lags`) → the colour cross-fades → the new emote pops in (one-offs fade).
- **Each shot paints the whole frame**; the paper is under everything and the grain is multiplied on top.
- **Our Canvas 2D port** (instead of p5.brush, which needs WebGL and is slow on integrated GPUs):
  wash = filled path with a pooled darker rim; watercolour = an evenly resampled outline deformed by
  midpoint displacement (bounded by edge length), 9 (high) or 4 (draft) translucent layers on a scratch
  layer, speckle lifted out (`tex`), a dried rim (`border`); ink = a filled ribbon along the resampled
  path whose width wanders and tapers and whose edge boils (`dry` and `charcoal` brushes are bristled).
  Outline weight is in world units (it grows with the camera's zoom — thin `sw` for small shapes in close-ups).

## 8. Using it in this repo's games

- **2D painted or pixel cutscenes, intros and story beats**: a shot list on a `createPaintedStage` canvas
  overlaid on the game (or full screen between zones). Keep shots short, readable, transition at every
  seam; skip with a key. For a pixel game, render the stage small (`scale`) and upscale with
  `image-rendering: pixelated`, or run `src/pixel/post.js` over a 3D scene instead — don't mix looks.
- **HUD emotes and reactions**: paint an emote into a small stage (e.g. 256²) and use the canvas as a
  sprite or a `THREE.CanvasTexture` over a character's head; re-render on twos (12 fps). `!` for
  noticing, `?` for confusion, `zzz` for idle, hearts for a gift — never words.
- **Kids' plush characters acting** (the plush direction in memory): the plush rules are the same as the
  guide's — big heads, readable silhouettes, ears and tails on springs, exaggerated takes. Dumpling is a
  2D plush; for 3D plush riders use `actedTimeline` with the rig's channels.
- **3D (three.js)** — the principles carry over unchanged; only the drawing differs:
  - *Acted emotion timelines*: `actedTimeline(TABLE, { base, lags })` with fields like `{ lookX, lookY,
    headTilt, earDroop, mouthOpen, armL, armR, stretch }`; feed the result to bones, blend shapes and a
    `squash(sq, 3)` scale every frame. The eyes lead (gaze first), the face swaps under a blink, a take
    fires, paws and ears overlap.
  - *Anticipation / overlap / follow-through*: `jump`/`take`/`anticipate` for the body,
    `overlap(fn, t, lags)` or `drag(fn, t, lag)` for ears, tails, antennae and props; `kick` for settles
    after impacts. These are closed form, so they replay identically (good for replays and networked games).
  - *Avoid twinning*: `detwin(seed)` per NPC (phase, delay, amplitude, rate) — crowds, flocks, dancers,
    idle breathing, blinks. The plush dances in `src/shared/motion/dance.js` already use `LAG`.
  - *Billboards*: `spinView(heading)` picks one of eight drawn views for a sprite in a 3D world.
  - *Review sheets for three.js scenes*: the same loop — a fixed-step contact sheet of a cutscene, strips
    of every key motion, crops of faces and contacts — via Playwright screenshots at set times (make the
    scene time-driven, `scene.setTime(t)`), then go through §6.
- **Writing the storyboard first** applies to any cutscene, trailer or tutorial animation in a game.

## 9. Licences

- ClaudeAnimationBase: MIT, © 2026 John Heibel — `vendor/claude-animation-base/LICENSE`, credited in
  `docs/third-party.md`. Its 6.7 MB `docs/emotions.webp` is not kept; the two model-sheet JPGs are.
- p5.js (LGPL-2.1) and p5.brush (MIT) are what the original runs on. We do not depend on them: our
  stage is Canvas 2D. The vendored `studio.html`/`render.mjs` need `npm install` inside that folder
  (p5, p5.brush, puppeteer-core) if you ever want to run the original.
