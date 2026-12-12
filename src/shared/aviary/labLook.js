// The "Lab" look for the Aviary's branch scene: Feather Lab's own light, backdrop and lens
// (src/shared/feather — ttillberg's codevember-2026/12 "Feather", MIT), so a kit bird is seen
// as the lab's hummingbird is. Used as it is, not copied: the misty out-of-focus forest sphere
// with its bokeh discs (env/backdrop.ts), the same sphere brighter from above baked into the
// environment map, a soft hemisphere fill, a warm key from high front-left with soft shadows,
// a cool rim from behind, and the lab's post (post.ts): a 4× MSAA HalfFloat scene target (the
// coat's alpha-to-coverage needs it), a depth-of-field gather focused on the head, Neutral tone
// mapping and the lab's grade (a touch cool, plum in the shadows, soft contrast, vignette, grain).
// Low quality keeps the light and the backdrop and draws straight to the (antialiased) canvas.
import * as THREE from 'three';
import { createBackdrop } from '../feather/env/backdrop.ts';
import { createPost } from '../feather/post.ts';

/** The lab's settings defaults (feather/main.ts) */
const LAB = { exposure: 1.15, contrast: 0.87, sat: 0.97, aperture: 85, envIntensity: 1.6 };

export function createLabLook(renderer, { post: usePost = true } = {}) {
  const group = new THREE.Group();
  group.name = 'Lab look';
  const backdrop = createBackdrop();
  group.add(backdrop.mesh);
  // the same backdrop, brighter from above, as the environment
  let environment;
  {
    const envScene = new THREE.Scene();
    const env = createBackdrop();
    env.material.uniforms.uEnv.value = 1;
    envScene.add(env.mesh);
    const pm = new THREE.PMREMGenerator(renderer);
    environment = pm.fromScene(envScene, 0.02).texture;
    pm.dispose();
    env.mesh.geometry.dispose();
    env.material.dispose();
  }
  const hemi = new THREE.HemisphereLight(0xeef2e6, 0x3a3826, 0.6);
  const key = new THREE.DirectionalLight(0xfff4e6, 2.2);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.bias = -0.0015;
  key.shadow.normalBias = 0.025;
  key.shadow.radius = 4;
  const rim = new THREE.DirectionalLight(0xf2fae8, 1.4);
  group.add(hemi, key, key.target, rim, rim.target);
  // (the lab's light directions, from its bird at the origin; lab units are 10 cm)
  const KEY = new THREE.Vector3(-1.3, 3.6, 1.5);
  const RIM = new THREE.Vector3(1.5, 1.8, -2.5);

  const post = usePost ? createPost(renderer, { samples: 4 }) : null;
  if (post) {
    const g = post.grade;
    g.uWhite.value.set(1.0, 1.0, 1.04);
    g.uLift.value.set(0.015, 0.005, 0.022);
    g.uGamma.value.set(1.0, 1.04, 1.0);
    g.uVignette.value = 0.22;
    g.uExposure.value = LAB.exposure;
    g.uContrast.value = LAB.contrast;
    g.uSat.value = LAB.sat;
    g.uReveal.value = 1;
    post.dof.uAperture.value = LAB.aperture;
  }
  const focus = new THREE.Vector3();
  let time = 0;

  return {
    group,
    environment,
    environmentIntensity: LAB.envIntensity,
    toneMapping: THREE.NeutralToneMapping,
    exposure: usePost ? 1 : LAB.exposure,
    lights: { hemi, key, rim },
    post,
    /**
     * Place the light round the bird (size: its length in metres, the lab's bird is 10 cm) and
     * the backdrop round the camera; focus the lens on `head`.
     */
    update(dt, camera, centre, size, head) {
      time += dt;
      backdrop.material.uniforms.uTime.value = time;
      backdrop.mesh.position.copy(camera.position);
      const s = size / 0.1;
      key.target.position.copy(centre);
      key.position.copy(centre).addScaledVector(KEY, 0.1 * s);
      const b = 0.12 * s;
      Object.assign(key.shadow.camera, { left: -b, right: b, top: b, bottom: -b, near: 0.05 * s, far: 0.8 * s });
      key.shadow.camera.updateProjectionMatrix();
      rim.target.position.copy(centre);
      rim.position.copy(centre).addScaledVector(RIM, 0.1 * s);
      if (head) focus.copy(head);
      post?.focusOn(focus);
    },
    setSize(w, h, dpr) {
      post?.setSize(w, h, dpr);
    },
    render(scene, camera) {
      if (post) post.render(scene, camera, time, null);
      else renderer.render(scene, camera);
    },
  };
}
