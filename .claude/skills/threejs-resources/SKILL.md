---
name: threejs-resources
description: Use when a scene or game in this repo needs any of the pieces kept from the three.js resources list (github.com/Fasani/three-js-resources) — matcap materials (cheap clay, plush, toy, plastic, chrome, gold, toon, skin, jelly looks for low-GPU tiers and kids' characters; 641 library matcaps picked by tag or colour), a smooth camera with fly-to / fit-to-box / orbit limits / tours (yomotsu camera-controls), a retro Bad TV / VHS / CRT / arcade screen pass with scanlines, curvature, chroma bleed and glitch bursts, a GPU particle emitter (fire, smoke, sparks, magic, snow, fountain; thousands in one draw call; sprite-sheet flipbooks), procedural VFX textures (glow, flare, star, ring, shockwave, spark, smoke, tileable noise and Voronoi cells, beam, dot, smoke flipbook), museum statue scans for gothic scenes (Three D Scans), CC0 / CC BY sound effects from Freesound, WebGL frame capture with Spector.js, live shader-uniform sliders from GLSL comments; or when choosing a free asset source (models, HDRIs, textures, matcaps, sounds, fonts, icons), checking its licence, API and whether it needs a login, or deciding between OrbitControls and camera-controls, three's Water and other oceans, EffectComposer and pmndrs/postprocessing. Draws on knowledge/threejs-resources.md and src/shared/{matcap, cameracontrols, retro, particles, vfxtex, debug}. Proof page: /resources-lab.html.
---

# three.js resources, kept

A 2021 link list, every entry checked in December 2026 (alive? moved? licence? API?
already here?) and the useful parts turned into code and assets. The study and the
table of every entry: `knowledge/threejs-resources.md` (§13 is the one-glance table).
Records: `npm run kb -- matcap`, `crt vhs`, `gpu particles`, `fly to camera`,
`flare glow texture`, `freesound`, `statue scan`, `spector`.

## 1. Pieces

| Need | Call | Notes |
| --- | --- | --- |
| Cheap stylised material | `matcapMaterial('plush')` · `matcapMaterial({ look: 'toon', base: '#7cc46b' })` from `src/shared/matcap/index.js` | ours, licence-free, sync. Looks: clay, plush, plastic, toy, chrome, gold, toon, skin, jelly, ceramic, rubber (`MATCAP_LOOKS`) |
| A library matcap | `await matcapMaterial({ tag, color, word, bright })` or `(id)`; `findMatcaps(query)`; `loadMatcap(id)` | 641 from nidorx/matcaps, tags clay/plastic/skin/textured/glass-ish/metal, catalogue `knowledge/matcaps.json`, PNGs `library/matcaps/256/`. **No licence upstream: prototype only**, credit "MatCaps by nidorx"; ship our looks |
| Smooth camera | `createCameraRig(camera, canvas, { limits, smoothTime, boundary })` from `src/shared/cameracontrols/` → `flyTo(obj | [pos], [target])`, `fit`, `orbitTo(az, polar)`, `tour(stops)`, `update(dt)` → moved | camera-controls (MIT). New viewers/tools only — do not convert existing games |
| Retro screen | `createBadTVPass('crt'|'vhs'|'arcade'|'broken'|'off')` from `src/shared/retro/badtv.js`; `tick(dt)`, `glitch(0.6)`, `setPreset` | add **after OutputPass** |
| Particles | `createGpuEmitter({ ...PARTICLE_PRESETS.fire, map })` from `src/shared/particles/emitter.js` → `object`, `position`, `rate`, `burst(n, { at, tint })`, `update(dt)`, `set(patch)` | presets fire, smoke, sparks, magic, snow, fountain; `frames` for flipbooks; pure maths in `maths.js` |
| VFX texture | `vfxTexture(kind, opts)` from `src/shared/vfxtex/` | glow, flare, star, ring, shockwave, spark, smoke, noise, cells, beam, dot, smokeSheet (→ `tex.userData.frames`) |
| Statues | `library/threedscans/{queen-margaret,saint-hugh,grantham-tomb,head-of-saint-john,seated-lion}.glb` | ~40k tris, real size, Y-up, base y=0; credit scan + institution (Three D Scans, Oliver Laric) |
| Sounds | `npm run library:freesound -- "coin" "door creak" --per 8` | needs `FREESOUND_API_KEY` in `.env`; CC0 / CC BY only; credits in `library/sounds/freesound/credits.json` |
| Frame capture | `spectorHook(renderer.domElement)` from `src/shared/debug/spector.js`, open with `?spector` | WebGL only |
| Shader sliders | `uniform float uGlow; // ui({ min: 0, max: 2 })` + `shaderGui(material, gui)` from `src/shared/debug/shaderGui.js` | lil-gui |

## 2. Rules

- **Licences decide.** Kept = MIT/CC0/"no copyright" with credit. No licence = learn the
  idea, rewrite it (Shader.lab, magicshader, Shadertoy's CC BY-NC-SA default). Logins and
  sites that refuse scripts (Mixamo, Sketchfab downloads, TurboSquid, Flaticon/Freepik,
  FreePBR, ZapSplat) are by hand only, credited; never spoof a client.
- **Credits are visible**: the page's credits corner names every kept resource used
  (see `/resources-lab.html`), plus `docs/third-party.md` and `library/CREDITS.md`.
- **Library is fetched, never committed.** `npm run dev`/`build` run
  `scripts/library/resources-ensure.mjs` (versions in `resource-versions.mjs`); by hand
  `npm run library:fetch -- --sources matcaps,threedscans[,freesound]`.
- **Choose by need**: matcap vs PBR (`tech.matcap-when`); camera-controls vs OrbitControls
  (§3 of the study); three's Water / Water2 / our toon sea instead of jbouny/ocean;
  `own.particles.gpu` for effects vs `tech.gpu-particles` (ping-pong) for interacting
  particles; three's EffectComposer by default, pmndrs/postprocessing only for a new
  WebGL2 page with many stacked effects.
- Check `npm run kb -- <effect> --kind pixel-effect` before drawing a new 2D effect —
  244 pixel-art effects already exist.

## 3. Proof

`/resources-lab.html` (`src/shared/resourceslab/main.js`): matcap gallery with a picker
(ours / library by tag and colour) on a knot, sphere, rounded box and the Queen Margaret
scan; fly-to and a tour; CRT/VHS/arcade/broken + glitch; fire, smoke, sparks, magic and
fountain emitters; every VFX texture clickable onto the particles. `window.resourcesLab`.
