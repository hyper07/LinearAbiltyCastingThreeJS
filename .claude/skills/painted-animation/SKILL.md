---
name: painted-animation
description: Use when making hand-painted 2D cartoon animation in this repo — short painted films and shorts, cutscenes, intros and story beats, title-card-free openings and endings, emote animations (! ? zzz sweat hearts bulb rain cloud as painted marks), HUD reactions painted onto a canvas texture, character acting (emotions that act their changes, takes, anticipation, squash and stretch, overlap and follow-through, avoiding twinning, eyes leading), drawn turns through key views, beat-locked dances, brush-wipe and iris transitions, watercolour and boiling ink-line looks on Canvas 2D, a storyboard with timed reads, and the review loop (contact sheets, fixed-step timing sheets, strips, crops, crop-at, PNG sequences); also when applying those animation principles to three.js characters (acted emotion timelines, anticipation/overlap helpers, detwinning, review sheets for 3D cutscenes). Draws on knowledge/painted-animation.md (learnt from ClaudeAnimationBase, MIT), src/shared/painted/ and src/shared/motion/acting.js.
---

# Painted animation: shorts, cutscenes, emotes, acting

Hand-painted cartoon frames as pure functions of time, learnt from John Heibel's
ClaudeAnimationBase (MIT, `vendor/claude-animation-base/`) and rebuilt on Canvas 2D (no p5, no
WebGL). The rules, the timing method and the review loop are in `knowledge/painted-animation.md`;
read it before drawing anything.

## 1. Find what exists (cheap)

```bash
npm run kb -- painted animation          # the kit, the guide, the proof page
npm run kb -- --show own.painted         # the API
npm run kb -- acting emotion timeline    # the engine-agnostic helpers (three.js too)
```

Read only the section you need of `knowledge/painted-animation.md`: §1 goals · §2 the seven rules ·
§3 timing (write the reads) · §4 principles → helpers · §5 storyboard → build → review commands ·
§6 common failures · §7 engine design · §8 using it in games and in 3D.

## 2. Where things are

- `src/shared/painted/index.js` — one import for everything:
  - stage (`stage.js`): `createPaintedStage(canvas, { w, h, fps, bpm, scale, quality })`, `stage.render(t, draw)`,
    `stage.renderSheet(times, draw, { cols, cellW, crop, at })`; `paint(pts, { wash, fill, bleed, tex, border, hatch, ink, sw, curv })`,
    `inkLine(pts, sw, col, brush, curv)` (brushes ink, inkfine, dry, pencil, charcoal, marker), `glow`,
    `boilSeed`, `jit`, `random`, `camBegin/camEnd/toScreen`, `shakeXY`, `flash`, `iris`, `irisShape`,
    shapes `rectPts ellPts rrPts starPts heartPts through ribbon`, `PAL`, `mixCol`, rhythm `bpOf beatN pulse pulse2`.
  - timeline (`timeline.js`): `createFilm({ duration, shots })`, `shotAt`, `holdAt`, `brushWipe(p, WIPES.night)`, `fadeFrom`.
  - emotes (`emotes.js`): `emote(kind, x, y, s, k, age)`.
  - Dumpling (`character.js`), our plush: `dumpling(x, y, u, o)` with views front/q/side/qback/back, 31 emotions
    (`feel`, `emotions(t, keys)`), 22 eyes, 17 mouths, 12 hats, ears (`earL/earR/earUp/earDroop`), `puff`,
    hooks `draw/armL/armR/hold`; `move(style, t, seed)` dances, `dancer`, `stroll`.
- `src/shared/motion/acting.js` — pure, engine-agnostic: `ease/easeIn/easeOut/easeInOut/backOut/elasticOut`, `kf`, `seg`,
  `kick`/`ring` (closed-form springs; `spring` in the painted index), `arcPt`, `jump`, `take`, `anticipate`,
  `squash(sq, 2|3)`, `lagged`, `drag`, `overlap`, `detwin`, `detwinAll`, `onTwos`, `spinView`, `turn`,
  `actedTimeline(table, { base, lags })`. Use it from three.js too.
- `scripts/painted/render.mjs` — the review tool (Playwright Chromium against the dev server):
  `--sheet`, `--every --range`, `--strip`, `--crop`, `--crop-at`, `--stills`, `--png`, `--clip` (MP4 only if
  ffmpeg is installed — it is not on this Mac; PNG sequences always work), `--loop=emotions|views`, `--url`.
- Proof: `/painted-studio.html` + `src/shared/painted/studio/` ("The Lantern Seed", 12 s; scrubber; model
  sheets with keys 1/2/3, H for how to use). `window.paintedStudio.renderAt(t)` / `renderSheet(…)`.

## 3. Rules

- **Storyboard first** (logline, world + colour arc, motif, emotion arc, shots with timed reads, a
  transition at every seam) — as the header comment of the film file, before scene code.
- The seven rules: solid medium (paint/inkLine, boil, flat 2D, `glow` for light, no pure black/white) ·
  **no text** (painted emotes only) · an event in every shot · timing for the viewer (one read at a
  time, fast actions / slow meanings, lead the eye) · alive (idles, drifting camera, characters big:
  u 20–28 medium, 40–70 close-up) · transitions always · one piece (rhyme the ending with the opening).
- **Frames are pure functions of t**: no state, no `Math.random()`, no integrated physics; `hash(i)` for
  stable things; `boilSeed(key)` before each separate element.
- Faces change only through `emotions()` / `actedTimeline`; turns only through `turn()`; props move on arcs.
- Avoid twinning: a `seed` per character, paws and parts on offset timings (`detwin`).
- **Original characters only.** Clawd stays in `vendor/` as reference; never ship it or any other
  brand's or game's character. Use Dumpling or design a new one with the same parts.
- Keys on pages: H = how to use/how to play; never Q/E for potions. No speechSynthesis.
- Licences: credit ClaudeAnimationBase (MIT) on pages built from the kit; keep `vendor/claude-animation-base/LICENSE`.

## 4. Check the result

With the dev server up, render a fixed-step sheet of each shot, strips of every key motion and seam,
and crops of the faces that carry the story; look at every image and go through the common-failures
list (§6), fix, look again. Then `npm test` (tests/unit/painted.test.mjs covers the pure parts) and
`npm run build`. A new page needs its entry in `vite.config.js`'s `rollupOptions.input`.
