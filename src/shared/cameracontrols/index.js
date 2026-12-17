/**
 * A thin wrapper over yomotsu/camera-controls (MIT, npm `camera-controls`,
 * peer three >= 0.126 — works with our r185): an orbit camera with smooth
 * transitions built in, for viewers, galleries, dioramas, unit pickers and
 * "fly to this thing" UIs.
 *
 *   import { createCameraRig } from '/src/shared/cameracontrols/index.js';
 *   const rig = createCameraRig(camera, renderer.domElement, {
 *     limits: { minDistance: 2, maxDistance: 40, minPolarDeg: 10, maxPolarDeg: 85 },
 *     smoothTime: 0.35, boundary: new THREE.Box3(...)
 *   });
 *   rig.flyTo(mesh);                              // frame an object (fitToBox, padded), animated
 *   rig.flyTo([px, py, pz], [tx, ty, tz]);         // exact pose, animated
 *   rig.orbitTo(azimuthDeg, polarDeg);             // turn around the target
 *   await rig.fit(group, { padding: 0.2 });       // promise resolves when the move ends
 *   rig.tour([{ pos, target, hold: 2 }, …]);      // simple keyframe tour, any input cancels it
 *   // each frame (returns true while the camera moved → render on demand):
 *   if (rig.update(dt)) renderer.render(scene, camera);
 *
 * Prefer it over three's OrbitControls when you need: animated fly-to /
 * fit-to-box / fit-to-sphere with promises, a target boundary box, damped
 * dolly-to-cursor, truck + dolly + rotate as transitions you can trigger from
 * code, 'rest'/'sleep' events for render-on-demand, or a camera that must not
 * snap when gameplay code moves it. Keep OrbitControls (or our own rigs —
 * vendor/3dviz/rigs/camera-orbit-follow.js, src/shared/*\/camera.js) for
 * third-person game cameras that follow a character every frame, and do not
 * convert existing games: this is for new viewers and tools.
 */
import * as THREE from 'three';
import CameraControls from 'camera-controls';

let installed = false;
function install() {
  if (installed) return;
  CameraControls.install({
    THREE: {
      Vector2: THREE.Vector2, Vector3: THREE.Vector3, Vector4: THREE.Vector4, Quaternion: THREE.Quaternion,
      Matrix4: THREE.Matrix4, Spherical: THREE.Spherical, Box3: THREE.Box3, Sphere: THREE.Sphere,
      Raycaster: THREE.Raycaster
    }
  });
  installed = true;
}

const DEG = Math.PI / 180;

export function createCameraRig(camera, domElement, { limits = {}, smoothTime = 0.3, draggingSmoothTime = 0.12, dollyToCursor = true, boundary = null, padding = 0.15 } = {}) {
  install();
  const controls = new CameraControls(camera, domElement);
  controls.smoothTime = smoothTime;
  controls.draggingSmoothTime = draggingSmoothTime;
  controls.dollyToCursor = dollyToCursor;
  setLimits(limits);
  if (boundary) controls.setBoundary(boundary);

  let tourToken = 0;
  const cancelTour = () => { tourToken++; };
  controls.addEventListener('controlstart', cancelTour);

  function setLimits({ minDistance, maxDistance, minPolarDeg, maxPolarDeg, minAzimuthDeg, maxAzimuthDeg, minZoom, maxZoom } = {}) {
    if (minDistance != null) controls.minDistance = minDistance;
    if (maxDistance != null) controls.maxDistance = maxDistance;
    if (minPolarDeg != null) controls.minPolarAngle = minPolarDeg * DEG;
    if (maxPolarDeg != null) controls.maxPolarAngle = maxPolarDeg * DEG;
    if (minAzimuthDeg != null) controls.minAzimuthAngle = minAzimuthDeg * DEG;
    if (maxAzimuthDeg != null) controls.maxAzimuthAngle = maxAzimuthDeg * DEG;
    if (minZoom != null) controls.minZoom = minZoom;
    if (maxZoom != null) controls.maxZoom = maxZoom;
  }

  /** Frame an Object3D / Box3 / Sphere, keeping the current viewing direction. */
  function fit(target, { padding: pad = padding, cover = false, animate = true } = {}) {
    if (target?.isSphere) return controls.fitToSphere(target, animate);
    const box = target?.isBox3 ? target : new THREE.Box3().setFromObject(target);
    const size = box.getSize(new THREE.Vector3());
    const p = Math.max(size.x, size.y, size.z) * pad;
    return controls.fitToBox(box, animate, { cover, paddingTop: p, paddingBottom: p, paddingLeft: p, paddingRight: p });
  }

  /** flyTo(object) frames it; flyTo([pos], [target]) goes to an exact pose. Resolves when it arrives. */
  function flyTo(a, b, { animate = true } = {}) {
    cancelTour();
    if (Array.isArray(a) || a?.isVector3) {
      const p = Array.isArray(a) ? a : a.toArray();
      const t = b ? (Array.isArray(b) ? b : b.toArray()) : controls.getTarget(new THREE.Vector3()).toArray();
      return controls.setLookAt(p[0], p[1], p[2], t[0], t[1], t[2], animate);
    }
    return fit(a, { animate });
  }

  function orbitTo(azimuthDeg, polarDeg, { animate = true } = {}) {
    return controls.rotateTo(azimuthDeg * DEG, polarDeg * DEG, animate);
  }

  /** Visit poses in order: [{ pos: [x,y,z], target: [x,y,z], hold: seconds }]; any user input stops it. */
  async function tour(stops, { loop = false } = {}) {
    const token = ++tourToken;
    do {
      for (const s of stops) {
        if (token !== tourToken) return false;
        await controls.setLookAt(...s.pos, ...s.target, true);
        if (token !== tourToken) return false;
        await new Promise((r) => setTimeout(r, (s.hold ?? 1.5) * 1000));
      }
    } while (loop && token === tourToken);
    return token === tourToken;
  }

  return {
    controls,
    fit,
    flyTo,
    orbitTo,
    tour,
    cancelTour,
    setLimits,
    setBoundary: (box) => controls.setBoundary(box ?? undefined),
    /** Step the damping; true while the camera moved (render on demand). */
    update: (dt) => controls.update(dt),
    dispose: () => { cancelTour(); controls.dispose(); }
  };
}

export { CameraControls };
