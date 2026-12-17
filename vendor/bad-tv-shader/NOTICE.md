# bad-tv-shader

From https://github.com/felixturner/bad-tv-shader (commit 6d279ebb6d0962c7d409d801424a3b7303efeec9),
Copyright (c) Felix Turner, MIT License (`LICENSE`). Uses Ashima Arts' 2-D simplex noise (MIT).

Kept for reference: `BadTVShader.js` (horizontal wobble + vertical roll) and `StaticShader.js`
(additive digital snow), written for three.js r60-era globals (`THREE.BadTVShader`).

Our r185 version is `src/shared/retro/badtv.js` (`BadTVShader`, `createBadTVPass`): the same
distortion and snow maths in one ShaderPass, plus VHS chroma bleed, CRT curvature, scanlines,
aperture mask, grain, flicker, vignette and a glitch burst. Proof: `/resources-lab.html`.
