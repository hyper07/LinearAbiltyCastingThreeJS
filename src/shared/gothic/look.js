// The cathedral look for a plain three.js scene (WebGL2, or WebGPU with
// plain materials): AgX tone mapping and exposure, the lab's sun (colour
// from the air at its elevation, daylight.js) with a shadow fitted round the
// building, a sky/ground hemisphere, and a small equirect sky as the
// environment (a DataTexture, so no PMREM pass and no renderer-specific
// code). Presets: settings.js PORTABLE_LOOKS (daylight, golden, overcast,
// candlelit, physical). The lab's full WebGPU chain (SkyMesh → PMREM, baked
// radiosity, GTAO, bloom, the filmic grade) is tsl.js applyCathedralLook.
import { AgXToneMapping, ACESFilmicToneMapping, Color, DataTexture, DirectionalLight, EquirectangularReflectionMapping, FloatType, HemisphereLight, LinearFilter, NeutralToneMapping, PCFSoftShadowMap, RGBAFormat, SRGBColorSpace, Vector3 } from 'three';
import { PORTABLE_LOOKS } from './settings.js';
import { sunlight, sunDirection } from './daylight.js';

const CURVES = { AgX: AgXToneMapping, ACES: ACESFilmicToneMapping, Neutral: NeutralToneMapping };

/** A small equirect sky (linear float): zenith, horizon, ground and a sun glow. */
export function skyEnvironment({ zenith = [.32, .45, .7], horizon = [.75, .78, .82], ground = [.22, .2, .18], sun = new Vector3(0, 1, 0), sunColor = [1, .95, .85], glow = 6, width = 128, height = 64 } = {}) {
  const data = new Float32Array(width * height * 4), d = new Vector3();
  for (let j = 0; j < height; j++) {
    const lat = (j + .5) / height * Math.PI - Math.PI / 2; // −π/2 at the bottom row
    for (let i = 0; i < width; i++) {
      const lon = (i + .5) / width * Math.PI * 2 - Math.PI;
      d.set(Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon));
      const y = d.y, k = (j * width + i) * 4;
      const t = Math.max(0, y) ** .45, g = Math.min(1, Math.max(0, -y * 4));
      const halo = Math.max(0, d.dot(sun)) ** 64 * glow + Math.max(0, d.dot(sun)) ** 6 * .35;
      for (let c = 0; c < 3; c++) data[k + c] = y >= 0 ? horizon[c] + (zenith[c] - horizon[c]) * t + sunColor[c] * halo : horizon[c] * (1 - g) * .6 + ground[c] * g;
      data[k + 3] = 1;
    }
  }
  const tex = new DataTexture(data, width, height, RGBAFormat, FloatType);
  tex.mapping = EquirectangularReflectionMapping; tex.magFilter = tex.minFilter = LinearFilter; tex.needsUpdate = true;
  return tex;
}

/**
 * Sets up `renderer` and `scene` for a Gothic interior. options: preset
 * (name or object), bounds (Box3 of the building, for the sun's shadow),
 * sun { elevation, azimuth, intensity } overrides, shadows (true),
 * shadowSize (4096). Returns { sun, hemisphere, environment, preset,
 * setSun(elevation, azimuth), fitShadow(bounds), dispose() }.
 */
export function applyCathedralLook(renderer, scene, { preset = 'daylight', bounds = null, sun: sunOverride = {}, shadows = true, shadowSize = 4096, background = true } = {}) {
  const P = typeof preset === 'string' ? PORTABLE_LOOKS[preset] : preset;
  if (!P) throw new Error(`applyCathedralLook: unknown preset ${preset} (${Object.keys(PORTABLE_LOOKS).join(', ')})`);
  renderer.toneMapping = CURVES[P.toneMapping] ?? AgXToneMapping;
  renderer.toneMappingExposure = P.exposure;
  renderer.outputColorSpace = SRGBColorSpace;
  if (shadows && renderer.shadowMap) { renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFSoftShadowMap; }
  const S = { ...P.sun, ...sunOverride };
  const sun = new DirectionalLight(0xffffff, S.intensity);
  sun.name = 'Sun'; sun.castShadow = shadows && S.intensity > 0;
  sun.shadow.mapSize.set(shadowSize, shadowSize); sun.shadow.bias = -.0002; sun.shadow.normalBias = .05;
  const hemisphere = new HemisphereLight(new Color().setRGB(...P.hemisphere.sky), new Color().setRGB(...P.hemisphere.ground), P.hemisphere.intensity);
  hemisphere.name = 'Sky and ground';
  scene.add(sun, sun.target, hemisphere);
  if (background) scene.background = new Color().setRGB(...P.background);
  const toSun = new Vector3();
  let environment = null;
  function setSun(elevation = S.elevation, azimuth = S.azimuth) {
    sunDirection({ sunElevation: elevation, sunAzimuth: azimuth }, toSun);
    const { color } = sunlight(elevation, sun.color);
    sun.visible = elevation > 0 && S.intensity > 0;
    environment?.dispose();
    environment = skyEnvironment({ sun: toSun, sunColor: [color.r, color.g, color.b], glow: elevation > 0 ? 6 : 0 });
    scene.environment = environment;
    scene.environmentIntensity = P.environment;
    fitShadow(bounds);
  }
  function fitShadow(box) {
    bounds = box;
    const centre = box ? box.getCenter(new Vector3()) : new Vector3();
    const radius = box ? box.getSize(new Vector3()).length() / 2 : 30;
    sun.target.position.copy(centre);
    sun.position.copy(centre).addScaledVector(toSun, radius * 2);
    Object.assign(sun.shadow.camera, { left: -radius, right: radius, top: radius, bottom: -radius, near: radius * .5, far: radius * 3.5 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.needsUpdate = true;
  }
  setSun();
  return { sun, hemisphere, get environment() { return environment; }, preset: P, toSun, setSun, fitShadow, dispose() { scene.remove(sun, sun.target, hemisphere); environment?.dispose(); } };
}
