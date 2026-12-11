// look.js - a 3dviz style or lighting-mood record (vendor/3dviz/knowledge/style-profile,
// lighting-profile) turned into a lit scene: tone mapping and exposure, sky, fog, key/fill/rim
// lights placed by elevation and azimuth, shadow fit, a RoomEnvironment where the record asks for
// one. lookFor() is pure data (it runs in node); applyLook() needs a renderer and a scene.
// The numbers are the records' authored starting points, tuned for the stated tone mapping; local
// lights (spot, point, rect area) are placed at a generic distance and should be moved onto their
// real emitter (a lamp socket, a sign, a window) by the caller.
import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { LOOKS } from './catalog.js';

export const TONE_MAPPING = {
  ACESFilmic: THREE.ACESFilmicToneMapping, AgX: THREE.AgXToneMapping, Neutral: THREE.NeutralToneMapping,
  Linear: THREE.LinearToneMapping, None: THREE.NoToneMapping
};

const PREFIXES = ['', 'knowledge.', 'knowledge.style-', 'knowledge.lighting-mood-'];

/** Short list of every look with numeric defaults; `kind` is 'style-profile' or 'lighting-profile'. */
export function listLooks({ kind } = {}) {
  return LOOKS.filter((l) => !kind || l.kind === kind).map(({ id, kind: k, title, summary }) => ({ id, kind: k, title, summary }));
}

/** The raw catalog entry: accepts 'knowledge.style-low-poly', 'style-low-poly', 'low-poly' or 'dusk-golden-hour'. */
export function findLook(name) {
  if (name && typeof name === 'object') return name;
  for (const p of PREFIXES) {
    const hit = LOOKS.find((l) => l.id === p + name);
    if (hit) return hit;
  }
  return null;
}

const num = (v, fallback) => (Number.isFinite(v) ? v : fallback);

function lightSpec(role, l) {
  if (!l || typeof l !== 'object' || !l.type || l.type === 'none') return null;
  const size = Array.isArray(l.size_m) ? l.size_m : [l.width_m, l.height_m];
  return {
    role, type: l.type, color: l.color ?? '#ffffff', intensity: num(l.intensity, 1),
    elevationDeg: num(l.elevation_deg, 45), azimuthDeg: num(l.azimuth_deg, 0),
    castShadow: l.castShadow === true,
    ...(l.type === 'HemisphereLight' ? { sky: l.sky ?? '#ffffff', ground: l.ground ?? '#444444' } : {}),
    ...(l.type === 'SpotLight' ? { angleDeg: num(l.angle_deg, 30), penumbra: num(l.penumbra, 0.3) } : {}),
    ...(l.type === 'SpotLight' || l.type === 'PointLight' ? { decay: num(l.decay, 2), range: num(l.distance_m ?? l.distance, 0) } : {}),
    ...(l.type === 'RectAreaLight' ? { width: num(size[0], 1.2), height: num(size[1], 0.8) } : {}),
    ...(Array.isArray(l.spacing_m) ? { spacing: l.spacing_m, height: l.height_m } : {}),
    ...(l.note ? { note: l.note } : {})
  };
}

/**
 * A record's defaults as plain numbers, ready for applyLook or your own rig. Pure: no renderer.
 * @returns {{id, kind, title, toneMapping: {mode, exposure, constant}, sky: {model, zenith, horizon},
 *   fog: null|{type, color, density}, lights: object[], practicals: object[], camera: null|object,
 *   shadow: {mapSize, bias, normalBias, extent}|null, environment: null|{type, intensity},
 *   post: {bloom: null|{threshold, strength, radius}, vignette: number, grain: number}, palette: object[]}}
 */
export function lookFor(name) {
  const entry = findLook(name);
  if (!entry) throw new Error(`viz3d.lookFor: no look "${name}" (listLooks() names them)`);
  const v = entry.values;
  const mode = v.tone_mapping?.mode ?? 'ACESFilmic';
  const roles = Object.entries(v.lights ?? {}).filter(([k, l]) => k !== 'practicals' && typeof l === 'object');
  const cam = v.camera, orbit = cam?.orbit;
  return {
    id: entry.id, kind: entry.kind, title: entry.title,
    toneMapping: { mode, exposure: num(v.tone_mapping?.exposure, 1), constant: TONE_MAPPING[mode] ?? THREE.ACESFilmicToneMapping },
    sky: { model: v.sky?.model ?? 'solid', zenith: v.sky?.zenith ?? '#808080', horizon: v.sky?.horizon ?? v.sky?.zenith ?? '#808080' },
    fog: v.fog && v.fog.type !== 'none' && v.fog.density > 0 ? { type: v.fog.type, color: v.fog.color, density: v.fog.density } : null,
    lights: roles.map(([role, l]) => lightSpec(role, l)).filter(Boolean),
    practicals: [lightSpec('practicals', v.lights?.practicals)].filter(Boolean),
    camera: cam ? {
      fov: num(cam.fov_deg, 45), height: num(cam.height_m, 1.6), pitchDeg: num(cam.pitch_deg, 0),
      projection: typeof cam.projection === 'string' ? cam.projection : 'perspective',
      orbit: orbit ? { minPolarDeg: num(orbit.minPolar_deg, 0), maxPolarDeg: num(orbit.maxPolar_deg, 90),
        minDist: num(orbit.minDist_m, 1), maxDist: num(orbit.maxDist_m, 50) } : null
    } : null,
    shadow: v.shadow ? { mapSize: num(v.shadow.mapSize, 2048), bias: num(v.shadow.bias, -0.0002),
      normalBias: num(v.shadow.normalBias, 0.03), extent: num(v.shadow.camera_extent_m, 20) } : null,
    environment: v.environment && v.environment.type !== 'none' ? { type: v.environment.type, intensity: num(v.environment.intensity, 1) }
      : v.sky?.model === 'hdri' ? { type: 'RoomEnvironment', intensity: 1 } : null,
    post: {
      bloom: v.post?.bloom && typeof v.post.bloom === 'object' ? { threshold: num(v.post.bloom.threshold, 1), strength: num(v.post.bloom.strength, 0.3), radius: num(v.post.bloom.radius, 0.6) } : null,
      vignette: num(v.post?.vignette, 0), grain: num(v.post?.grain, 0)
    },
    palette: Array.isArray(v.palette) ? v.palette.map((p) => (typeof p === 'string' ? { hex: p } : p)) : []
  };
}

/** The orbit limits createCameraRig wants, from the look's camera block (null when it has none). */
export function cameraLimits(name) {
  return lookFor(name).camera?.orbit ?? null;
}

function gradientTexture(zenith, horizon) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 2; canvas.height = 256;
  const g = canvas.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, zenith); grad.addColorStop(1, horizon);
  g.fillStyle = grad; g.fillRect(0, 0, 2, 256);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

let rectLib = false;

/**
 * Applies a look to a renderer and scene. Returns the lights it made and a dispose() that puts the
 * renderer and scene back the way they were.
 * @param {THREE.WebGLRenderer} renderer
 * @param {THREE.Scene} scene
 * @param {string|object} name  a look id (see listLooks) or a lookFor() result you edited
 * @param {{camera?: THREE.PerspectiveCamera, target?: number[], distance?: number, localDistance?: number,
 *   shadowExtent?: number, background?: boolean, fog?: boolean, environment?: boolean, shadows?: boolean}} [options]
 */
export function applyLook(renderer, scene, name, options = {}) {
  const look = typeof name === 'object' && name.toneMapping ? name : lookFor(name);
  const { camera = null, target = [0, 0, 0], distance = 30, localDistance = 8, background = true,
    fog = true, environment = true, shadows = true } = options;
  const previous = { toneMapping: renderer.toneMapping, exposure: renderer.toneMappingExposure,
    background: scene.background, fog: scene.fog, environment: scene.environment,
    environmentIntensity: scene.environmentIntensity };
  const made = { textures: [], lights: [], targets: [] };
  const aim = new THREE.Vector3(...target);

  renderer.toneMapping = look.toneMapping.constant;
  renderer.toneMappingExposure = look.toneMapping.exposure;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  if (background) {
    const tex = look.sky.model === 'solid' ? null : gradientTexture(look.sky.zenith, look.sky.horizon);
    if (tex) made.textures.push(tex);
    scene.background = tex ?? new THREE.Color(look.sky.model === 'solid' ? look.sky.zenith : look.sky.horizon);
  }
  if (fog) scene.fog = look.fog ? new THREE.FogExp2(look.fog.color, look.fog.density) : null;
  if (environment && look.environment?.type === 'RoomEnvironment' && renderer.isWebGLRenderer) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    const env = pmrem.fromScene(room, 0.04).texture;
    room.dispose?.(); pmrem.dispose();
    made.textures.push(env);
    scene.environment = env;
    scene.environmentIntensity = look.environment.intensity;
  }

  const lights = {};
  const shadow = { mapSize: 2048, bias: -0.0002, normalBias: 0.03, extent: 20, ...(look.shadow ?? {}) };
  if (options.shadowExtent) shadow.extent = options.shadowExtent;
  let anyShadow = false;
  const place = (light, spec, radius) => {
    light.position.setFromSphericalCoords(radius, THREE.MathUtils.degToRad(90 - spec.elevationDeg),
      THREE.MathUtils.degToRad(spec.azimuthDeg)).add(aim);
  };
  for (const spec of look.lights) {
    let light = null;
    if (spec.type === 'HemisphereLight') light = new THREE.HemisphereLight(spec.sky, spec.ground, spec.intensity);
    else if (spec.type === 'DirectionalLight') { light = new THREE.DirectionalLight(spec.color, spec.intensity); place(light, spec, distance); }
    else if (spec.type === 'SpotLight') {
      light = new THREE.SpotLight(spec.color, spec.intensity, spec.range, THREE.MathUtils.degToRad(spec.angleDeg), spec.penumbra, spec.decay);
      place(light, spec, localDistance);
    } else if (spec.type === 'PointLight') { light = new THREE.PointLight(spec.color, spec.intensity, spec.range, spec.decay); place(light, spec, Math.min(localDistance, 4)); }
    else if (spec.type === 'RectAreaLight') {
      if (!rectLib && renderer.isWebGLRenderer) { RectAreaLightUniformsLib.init(); rectLib = true; }
      light = new THREE.RectAreaLight(spec.color, spec.intensity, spec.width, spec.height);
      place(light, spec, localDistance); light.lookAt(aim);
    }
    if (!light) continue;
    light.name = `viz3d-${spec.role}`;
    if (light.target) { light.target.position.copy(aim); scene.add(light.target); made.targets.push(light.target); }
    if (shadows && spec.castShadow && light.shadow) {
      anyShadow = true;
      light.castShadow = true;
      light.shadow.mapSize.set(shadow.mapSize, shadow.mapSize);
      light.shadow.bias = shadow.bias; light.shadow.normalBias = shadow.normalBias;
      if (light.isDirectionalLight) {
        const box = light.shadow.camera;
        box.left = box.bottom = -shadow.extent; box.right = box.top = shadow.extent;
        box.near = 0.5; box.far = distance * 2 + shadow.extent;
        box.updateProjectionMatrix();
      }
    }
    scene.add(light);
    lights[spec.role] = light;
    made.lights.push(light);
  }
  if (anyShadow) { renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; } // r185 deprecates PCFSoft

  if (camera?.isPerspectiveCamera && look.camera) { camera.fov = look.camera.fov; camera.updateProjectionMatrix(); }

  return {
    look, lights,
    dispose() {
      for (const light of made.lights) { light.parent?.remove(light); light.shadow?.map?.dispose(); light.dispose?.(); }
      for (const t of made.targets) t.parent?.remove(t);
      for (const t of made.textures) t.dispose();
      renderer.toneMapping = previous.toneMapping; renderer.toneMappingExposure = previous.exposure;
      scene.background = previous.background; scene.fog = previous.fog;
      scene.environment = previous.environment; scene.environmentIntensity = previous.environmentIntensity;
    }
  };
}
