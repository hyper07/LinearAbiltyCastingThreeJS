// Pendulum Lab's tuned numbers, as data (no imports: safe anywhere). The
// lab's live settings object is src/shared/pendulum/settings.js
// createSettings(); LAB below is that object's defaults plus the constants
// buried in its modules, with where each lives. PORTABLE_LOOKS are the
// kit's presets for plain three.js scenes (look.js applyCathedralLook).

/** The lab's settings panel defaults (createSettings()). */
export const LAB_SETTINGS = Object.freeze({
  paused: false, tour: true, sound: true,
  // pendulum: ball radius (m), lowest gap under it (m), half swing (m), earth spin ×
  radius: 1, height: .2, amplitude: 5, earth: 2000,
  // light: daylight/sun scale, sun elevation/azimuth (°, azimuth clockwise from north = +x)
  daylight: 1, sun: 1, sunElevation: 24, sunAzimuth: 189,
  weathering: 1, grisaille: .7, glass: 1, sunShadowSize: 8192,
  ao: true, aoRadius: 1.5, aoSamples: 16, aoResolution: .5, bakedLight: false,
  bakeRays: 16,
  reflections: true, reflectionScale: 1, probe: 1,
  // camera exposure EV100 and the grade
  ev100: 9.5,
  saturation: 1.5, contrast: 1.5, cool: 0, vignette: 2, bloom: .15
});

/** Every other tuned constant of the lab, grouped, with its home. */
export const LAB = Object.freeze({
  camera: { fov: 45, near: .1, far: 140, eye: 1.65, walk: 2, run: 6, tourSpeed: 1.05, lookWindow: 4, lookTaps: 17, lookSigma: 1.6, file: 'viewer.js' },
  exposure: { ev100: 9.5, exposure: 1 / (1.2 * 2 ** 9.5), formula: '1 / (1.2 · 2^EV100)', file: 'post-processing.js' },
  toneMapping: { curve: 'AgX (agxToneMapping) then saturation 1.5 and contrast 1.5 about mid-grey 0.18, clipped at SDR white; HDR: gain from KNEE 0.5 over SPAN 6 stops to the display peak', knee: .5, span: 6, file: 'display-transform.js' },
  post: { msaa: 4, gtao: { radius: 1.5, samples: 16, resolution: .5, denoise: 'edge-aware à-trous (DenoiseNode)' }, bloom: { strength: .15, radius: .6, threshold: 1.5, inputClamp: 24 }, vignette: { from: .3, to: .85, strength: 2 * .3 }, cool: [.86, .98, 1.1], file: 'post-processing.js' },
  sun: { solarLux: 128000, kelvin: 5778, at24deg: 'sunlight(24) ≈ 69,000 lux', turbidity: .06, angstrom: 1.3, ozone: .3, shadow: { mapSize: 8192, bias: -.0002, normalBias: .05, autoUpdate: false, bothSides: true }, file: 'gothic/daylight.js + sky.js' },
  sky: { model: 'three SkyMesh (no sun disc, still clouds) → 128² half-float cube, measured on the GPU (4096 directions) and scaled to Krochmann–Seidl illuminance', illuminanceAt35deg: 12500, cube: 128, file: 'sky.js' },
  glass: { grisaille: .7, texelMetres: .01, pad: 32, sunDisc: .0093, samples: 64, leadHalfWidth: .006, barSpacing: .72, mosaic: .13, file: 'materials.js stainedGlass + sky.js createSunTint' },
  probe: { cube: 256, type: 'HalfFloat', position: 'nave centre, 3 m up', box: 'nave + aisles, floor to vault crown', file: 'main.js' },
  mirror: { resolutionScale: 1, offset: -.002, blurSamples: 16, roughness: .15, file: 'main.js + materials.js createFloor' },
  bake: { raysPerSample: 4, bounces: 3, cacheSamples: 8, cacheShare: .25, omega: .8, bakeScale: 1 / 16, maxEdge: 2, points: 1, iterations: 16, smooth: .15, finalRays: 16, frameMs: 45, chunk: 65536, records: '≈1.24 M', triangles: '≈1.7 M after subdivision', file: 'vertexbake.js' },
  noise: { size: 128, channels: 'r fBm 6 oct from 4 · g fBm 4 oct from 16 · b Worley 12 · a ridged 5 oct from 6', file: 'noise-volume.js' },
  materials: {
    limestone: { albedoWeathered: [.44, .42, .39], albedoRestored: [.72, .69, .63], roughness: .85, course: .42, block: .9, joint: .004, arris: .008 },
    marble: { roughness: .15, tile: .72, white: [.62, .61, .58], whiteWeathered: [.36, .37, .35], black: [.028, .028, .031], aisleHalfWidth: 1.29 },
    oak: { color: [.06, .035, .018], roughness: .6, clearcoat: .8, clearcoatRoughness: .12 },
    brass: { color: [.82, .6, .3], metalness: 1, roughness: .28 },
    chrome: { f0: [.55, .556, .565] }, steel: { color: [.2, .2, .21], metalness: 1, roughness: .45 }, iron: { color: [.025, .025, .028], metalness: .85, roughness: .45 },
    gilding: { color: [1, .71, .29], leaf: .08 }, ultramarine: [.016, .032, .15], flame: { kelvin: 1900, luminance: 3000 }
  },
  pendulum: { latitude: 48.85, siderealDay: 86164.1, gravity: 9.81, wireRadius: .004, linePixels: 1.5, anchorBelowCrown: .55, naveClear: 'pier axis − pier − colonnette − 0.3', crossingSwing: { azimuth: 0, delay: 2.8 } },
  sound: { level: .9, reverbSeconds: 7, organ: [0, 16.5, 'west wall + 2.5'], tremulant: { rate: 4.8, depth: .035 }, organGain: .32, wet: .55, room: .05, chordEvery: '3 half-swings', file: 'soundscape.js' },
  fog: 'none — the port has no fog or volumetric shafts (see shafts.js for the kit\'s beams)'
});

/** Presets for plain three.js scenes (look.js). Units are three's display units, not lux. */
export const PORTABLE_LOOKS = Object.freeze({
  // The lab's sun (24° up, azimuth 189°) through glass, in a dim nave.
  daylight: { toneMapping: 'AgX', exposure: .85, sun: { elevation: 24, azimuth: 189, intensity: 3.4 }, hemisphere: { sky: [.62, .68, .8], ground: [.25, .21, .17], intensity: .28 }, environment: .3, background: [.02, .02, .025], shafts: .035 },
  golden: { toneMapping: 'AgX', exposure: 1.25, sun: { elevation: 9, azimuth: 250, intensity: 2.8 }, hemisphere: { sky: [.7, .62, .55], ground: [.25, .18, .12], intensity: .35 }, environment: .35, background: [.03, .02, .02], shafts: .08 },
  overcast: { toneMapping: 'AgX', exposure: 1.1, sun: { elevation: 40, azimuth: 160, intensity: .4 }, hemisphere: { sky: [.75, .78, .82], ground: [.3, .28, .26], intensity: .9 }, environment: .8, background: [.04, .04, .045], shafts: 0 },
  candlelit: { toneMapping: 'AgX', exposure: 1.6, sun: { elevation: -10, azimuth: 0, intensity: 0 }, hemisphere: { sky: [.12, .14, .22], ground: [.08, .05, .03], intensity: .12 }, environment: .05, background: [.005, .005, .01], shafts: 0, candles: { kelvin: 1900, intensity: 6, distance: 12 } },
  // The lab's own units, for a scene lit in lux: sun ≈ 69,000 lux at 24°, sky ≈ 10,700 lux.
  physical: { toneMapping: 'AgX', exposure: 1 / (1.2 * 2 ** 9.5), sun: { elevation: 24, azimuth: 189, intensity: 69000 }, hemisphere: { sky: [.62, .68, .8], ground: [.25, .21, .17], intensity: 3400 }, environment: 3400, background: [0, 0, 0], shafts: 0 }
});
