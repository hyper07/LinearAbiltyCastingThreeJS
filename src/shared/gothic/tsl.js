// Gothic kit, WebGPU half: Pendulum Lab's own rendering chain (three r185
// WebGPURenderer + TSL) for any building the kit builds. Import this only on
// a WebGPU page; index.js is the portable half.
//   applyCathedralLook  the lab's light on your meshes: a physical sky
//                       (SkyMesh → cube, measured to lux) and sun, the sun's
//                       shadow map tinted by the stained glass it crosses,
//                       the ray-traced radiosity bake in the vertices, a
//                       box-projected reflection probe, the mirror floor, and
//                       the post chain (MSAA, GTAO, bloom, AgX + grade at
//                       EV100 9.5) — main.js generalised.
//   createLabMaterials  the procedural TSL materials (limestone ashlar with
//                       stains and gilding, the labyrinth marble, stained
//                       glass, oak, brass, chrome, steel).
//   bakeVertexLight     the radiosity bake alone.
// Everything else re-exports the lab's modules as they are.
import '../pendulum/addons/r185-compat.js';
import { Box3, CubeCamera, CubeRenderTarget, DoubleSide, FrontSide, HalfFloatType, IrradianceNode, MeshBasicNodeMaterial, NoToneMapping, PMREMGenerator, Vector3 } from 'three/webgpu';
import { reflector } from 'three/tsl';
import { createStone, createFloor, createGlass, stainedGlass, createOak, createBrass, createChrome, createSteel, thinLine, withProbe, probe, weathering, stoneAlbedo, grisailleGlass, glassGlow, floorReflection } from '../pendulum/materials.js';
import { bakeNoiseVolume, noise, noiseVolume, NOISE_SIZE } from '../pendulum/noise-volume.js';
import { createVertexBake, BAKE_SCALE } from '../pendulum/vertexbake.js';
import { createSky, createSunTint, sunDirection, sunlight } from '../pendulum/sky.js';
import { createPostProcessing } from '../pendulum/post-processing.js';
import { filmicHDR, KNEE, SPAN } from '../pendulum/display-transform.js';
import { createDisplayRenderer, createDisplayOutput } from '../pendulum/display-output.js';
import { createPendulum, NAVE_CLEAR, CROSSING_CLEAR, CROSSING_SWING } from '../pendulum/pendulum.js';
import { createFurnishings } from '../pendulum/furnishings.js';
import { createSettings, createSettingsPanel } from '../pendulum/settings.js';
import { RayTracedRadiosity } from '../pendulum/addons/RayTracedRadiosity.js';
import { LightMapper } from '../pendulum/addons/LightMapper.js';

export { createStone, createFloor, createGlass, stainedGlass, createOak, createBrass, createChrome, createSteel, thinLine, withProbe, probe, weathering, stoneAlbedo, grisailleGlass, glassGlow, floorReflection };
export { bakeNoiseVolume, noise, noiseVolume, NOISE_SIZE, createVertexBake, BAKE_SCALE, createSky, createSunTint, sunDirection, sunlight };
export { createPostProcessing, filmicHDR, KNEE, SPAN, createDisplayRenderer, createDisplayOutput };
export { createPendulum, NAVE_CLEAR, CROSSING_CLEAR, CROSSING_SWING, createFurnishings, createSettings, createSettingsPanel };
export { RayTracedRadiosity, LightMapper };

/**
 * A WebGPURenderer as the lab makes it: high-performance adapter, storage
 * buffers up to 1 GB (the bake's BVH needs more than WebGPU's 128 MB default
 * for a big building), HDR canvas where the display has it.
 */
export async function createLabRenderer(canvas, { antialias = false, minBufferMB = 256 } = {}) {
  if (!navigator.gpu) throw new Error('WebGPU is needed for the gothic kit\'s lab look (tsl.js).');
  const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
  const MB = 1024 ** 2, limit = name => Math.min(1024 * MB, adapter?.limits[name] ?? 0), requiredLimits = {};
  for (const name of ['maxStorageBufferBindingSize', 'maxBufferSize']) if (limit(name) > 128 * MB) requiredLimits[name] = limit(name);
  if (limit('maxStorageBufferBindingSize') < minBufferMB * MB) console.warn(`gothic tsl: the GPU allows ${Math.round(limit('maxStorageBufferBindingSize') / MB)} MB buffers; a big bake may not fit`);
  const renderer = await createDisplayRenderer({ canvas, antialias, powerPreference: 'high-performance', requiredLimits });
  return renderer;
}

/** The lab's mirror: a TSL reflector 2 mm under the floor (add `reflection.target` to the scene). */
export function createLabFloor(scene, { resolutionScale = 1 } = {}) {
  const reflection = reflector({ resolutionScale, generateMipmaps: true, bounces: false });
  reflection.target.rotateX(-Math.PI / 2);
  reflection.target.position.y = -.002;
  reflection.target.name = 'Floor mirror';
  scene.add(reflection.target);
  return reflection;
}

/**
 * The lab's materials. anchor: [x, y, z] the floor's labyrinth centre (its
 * x, z); reflection: createLabFloor() for the mirror (null: none); sky: the
 * createSky() whose cube the glass glows with.
 */
export function createLabMaterials({ sky = null, anchor = [0, 0, 0], reflection = null } = {}) {
  return {
    stone: createStone(), floor: createFloor(anchor, reflection), plainFloor: createFloor(anchor),
    glass: createGlass(glassGlow, sky?.texture ?? null), planks: createOak('x'), panels: createOak('y'), brass: withProbe(createBrass()),
    chrome: createChrome(), steel: createSteel()
  };
}

/**
 * The radiosity bake on `meshes` (their geometry is subdivided in place),
 * as the lab stages it: `hide` (objects the bake must not see: glass,
 * pendulums) hidden, the sky as the background at BAKE_SCALE × `throughGlass`
 * of its light, then restored. Returns the lab's bake ({ node, start, step,
 * state, progress, lightAttribute }); call step() once a frame.
 */
export function bakeVertexLight(renderer, scene, { meshes, sky, settings, hide = [], throughGlass = () => .35, tint = null, maxEdge = 2, points = 1, iterations = 16, smooth = .15, onDone = () => {} }) {
  const stage = () => {
    const shown = hide.filter(o => o.visible), background = scene.background, backgroundIntensity = scene.backgroundIntensity;
    for (const o of shown) o.visible = false;
    sky.setSun(BAKE_SCALE * throughGlass());
    if (tint) tint.enabled.value = 0;
    scene.background = settings.daylight > 0 ? sky.texture : null;
    scene.backgroundIntensity = sky.intensity(BAKE_SCALE * throughGlass());
    return () => {
      scene.background = background; scene.backgroundIntensity = backgroundIntensity;
      sky.setSun(1);
      if (tint) tint.enabled.value = 1;
      for (const o of shown) o.visible = true;
    };
  };
  const bake = createVertexBake(renderer, { scene, meshes, stage, settings, maxEdge, points, iterations, smooth, onDone });
  // r185 has no material.lightMapNode: give the light-map slot an
  // IrradianceNode of the bake (adds it to the material's diffuse
  // irradiance, as a light map's texels are). NOT main.js's way — its
  // setupLightMap returns the raw node flagged isLightingNode, which r185's
  // LightsNode builds but never adds to the irradiance: in Pendulum Lab the
  // bake shows only in &view=light (knowledge/gothic-kit.md, known issues).
  bake.feed = materials => { for (const m of materials) m.setupLightMap = () => new IrradianceNode(bake.node); };
  return bake;
}

/**
 * The lab's look on a building. `baked`: meshes whose diffuse light is
 * baked (stone, floor, oak — they must use createLabMaterials' materials);
 * `glass`: the glass mesh (tints the sun, glows with the sky); `bounds`:
 * Box3 of the building (shadow camera, probe box); `probeAt`: where the
 * reflection probe stands (default: the bounds' centre, 3 m up); `hide`:
 * more objects the bake must not see (pendulums). Returns { sky, sun, tint,
 * bake, post, settings, render(), step(), rebake(), captureProbe() } —
 * call render() every frame (it advances the bake too). `sky`: a createSky()
 * already made (createLabMaterials needs it for the glass).
 */
export async function applyCathedralLook(renderer, scene, camera, { settings = createSettings(), sky = null, baked = [], glass = null, materials = null, bounds, probeAt = null, hide = [], maxEdge = 2, onBaked = () => {} } = {}) {
  bakeNoiseVolume(renderer);
  renderer.toneMapping = NoToneMapping;
  const box = bounds ?? new Box3().setFromObject(scene);
  sky ??= createSky(renderer, settings);
  scene.add(sky.group);
  // The reflection probe (box-projected inside the building).
  const probeTarget = new CubeRenderTarget(256, { type: HalfFloatType }), probeCamera = new CubeCamera(.1, 400, probeTarget);
  const centre = box.getCenter(new Vector3());
  probeCamera.position.copy(probeAt ? new Vector3(...probeAt) : new Vector3(centre.x, 3, centre.z));
  const pmrem = new PMREMGenerator(renderer), prefiltered = pmrem.fromCubemap(probeTarget.texture);
  probe.texture = prefiltered.texture; probe.centre.value.copy(probeCamera.position);
  probe.min.value.copy(box.min).setY(0); probe.max.value.copy(box.max);
  probe.intensity.value = settings.probe;
  scene.environment = prefiltered.texture;
  const hidden = [...hide, ...(glass ? [glass] : [])];
  function captureProbe() {
    for (const o of hidden) o.visible = false;
    probeCamera.update(renderer, scene);
    for (const o of hidden) o.visible = true;
    pmrem.fromCubemap(probeTarget.texture, prefiltered);
  }
  // The sun, lit live, its shadow both-sided and still; tinted by the glass.
  renderer.shadowMap.enabled = true;
  for (const m of baked) { m.castShadow = m.receiveShadow = true; for (const mat of [m.material].flat()) mat.shadowSide = DoubleSide; }
  const tint = glass ? createSunTint(glass, stainedGlass) : null;
  if (tint) { tint.renderGlass(renderer); sky.sun.colorNode = sky.radiance.mul(tint.node); }
  sky.sun.castShadow = true;
  Object.assign(sky.sun.shadow, { bias: -.0002, normalBias: .05, autoUpdate: false });
  // One re-render flag for several lighting setups (view, mirror, probe):
  // hold it up for whole frames, as main.js does.
  let shadowFrames = 0;
  Object.defineProperty(sky.sun.shadow, 'needsUpdate', { get: () => shadowFrames > 0, set: value => { if (value) shadowFrames = Math.max(shadowFrames, 2); } });
  const toSun = new Vector3(), corner = new Vector3(), low = new Vector3(), high = new Vector3();
  function fitSun() {
    const { sun } = sky, cam = sun.shadow.camera;
    sunDirection(settings, toSun);
    box.getCenter(sun.target.position);
    sun.position.copy(sun.target.position).addScaledVector(toSun, 200);
    sun.updateMatrixWorld(); sun.target.updateMatrixWorld();
    cam.position.copy(sun.position); cam.lookAt(sun.target.position); cam.updateMatrixWorld();
    low.setScalar(Infinity); high.setScalar(-Infinity);
    for (let i = 0; i < 8; i++) { corner.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).applyMatrix4(cam.matrixWorldInverse); low.min(corner); high.max(corner); }
    Object.assign(cam, { left: low.x, right: high.x, bottom: low.y, top: high.y, near: Math.max(.5, -high.z - 1), far: -low.z + 1 });
    cam.updateProjectionMatrix();
    sun.shadow.mapSize.setScalar(settings.sunShadowSize);
    sun.shadow.needsUpdate = true;
    tint?.render(renderer, cam);
  }
  // The bake.
  let throughGlass = .35;
  const bake = bakeVertexLight(renderer, scene, { meshes: baked, sky, settings, hide: hidden, tint, maxEdge, throughGlass: () => throughGlass, onDone: (info) => { captureProbe(); onBaked(info); } });
  const bakedMaterials = new Set(baked.flatMap(m => [m.material].flat()));
  bake.feed(bakedMaterials);
  for (const mat of bakedMaterials) if (mat !== materials?.floor && mat !== materials?.plainFloor) withProbe(mat);
  if (materials?.glass) glassGlow.value = sky.intensity(settings.glass);
  async function rebake() {
    weathering.value = settings.weathering;
    const measured = Promise.all([sky.update(), tint ? tint.measureGlass(renderer) : throughGlass]);
    fitSun();
    const [, glassLight] = await measured;
    throughGlass = glassLight;
    glassGlow.value = sky.intensity(settings.glass);
    bake.start();
  }
  const post = createPostProcessing(renderer, scene, camera, { settings, displayOutput: null });
  scene.updateMatrixWorld(true);
  await rebake();
  return {
    sky, sun: sky.sun, tint, bake, post, settings, probe, captureProbe, fitSun, rebake,
    apply() { post.apply(); probe.intensity.value = settings.probe; },
    step() { if (bake.state === 'baking') bake.step(); },
    render() { if (bake.state === 'baking') bake.step(); post.render(); if (shadowFrames > 0) shadowFrames--; }
  };
}

/** The baked light alone on a mesh (grey 0.2, as the lab's &view=light). */
export function bakedLightMaterial(bake, side = FrontSide) {
  const material = new MeshBasicNodeMaterial({ side });
  material.colorNode = bake.node.mul(.2 / Math.PI);
  material.setupEnvironment = () => null;
  return material;
}
