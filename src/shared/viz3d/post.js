// post.js - the 3dviz post stack (vendor/3dviz/rigs/post-stack.js) rebuilt on three's own
// EffectComposer, because the original needs pmndrs `postprocessing`, which this repo does not
// install. Same options: bloom {threshold, strength, radius}, vignette 0..1, optional dof, and the
// tone mapping applied once at the end - here by OutputPass, which reads renderer.toneMapping and
// toneMappingExposure (set them first, e.g. with applyLook). Pass order: render, bloom, depth of
// field, vignette, output. Bloom numbers from a record are starting points: UnrealBloomPass's
// strength is not pmndrs' intensity, so check the frame and retune.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { lookFor } from './look.js';

// pmndrs-style vignette: multiplies towards black from `offset` (0 centre, 1 corner) outwards, so a
// dark scene stays dark (three's VignetteShader mixes towards grey, which lifts a night frame).
const VIGNETTE = {
  name: 'Viz3dVignette',
  uniforms: { tDiffuse: { value: null }, offset: { value: 0.35 }, darkness: { value: 0.4 } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float offset; uniform float darkness; varying vec2 vUv;
    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      float d = length(vUv - 0.5) * 1.41421356;
      gl_FragColor = vec4(texel.rgb * (1.0 - darkness * smoothstep(offset, 1.0, d)), texel.a);
    }`
};

/** Bloom and vignette options for createPostStack from a look's post block (dof stays yours). */
export function postOptionsFor(name) {
  const { post } = lookFor(name);
  return { bloom: post.bloom, vignette: post.vignette };
}

/**
 * @param {{renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera,
 *   bloom?: {threshold: number, strength: number, radius: number}|null, vignette?: number,
 *   dof?: {focus: number, aperture?: number, maxblur?: number}|null}} options
 * @returns {{composer, passes, render(dt?), setSize(w, h), dispose()}}
 */
export function createPostStack({ renderer, scene, camera, bloom = null, vignette = 0, dof = null }) {
  const size = renderer.getSize(new THREE.Vector2());
  const composer = new EffectComposer(renderer);
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.setSize(size.x, size.y);
  const passes = { render: new RenderPass(scene, camera) };
  composer.addPass(passes.render);
  if (bloom) {
    passes.bloom = new UnrealBloomPass(size.clone(), bloom.strength, bloom.radius, bloom.threshold);
    composer.addPass(passes.bloom);
  }
  if (dof) {
    passes.dof = new BokehPass(scene, camera, { focus: dof.focus, aperture: dof.aperture ?? 0.002, maxblur: dof.maxblur ?? 0.01 });
    composer.addPass(passes.dof);
  }
  if (vignette > 0) {
    passes.vignette = new ShaderPass(VIGNETTE);
    passes.vignette.uniforms.darkness.value = Math.min(1, vignette);
    composer.addPass(passes.vignette);
  }
  passes.output = new OutputPass();
  composer.addPass(passes.output);
  return {
    composer, passes,
    /** Call instead of renderer.render. */
    render(dt) { composer.render(dt); },
    /** Call from the same resize handler that resizes the renderer. */
    setSize(width, height) { composer.setSize(width, height); },
    dispose() { for (const p of Object.values(passes)) p.dispose?.(); composer.dispose(); }
  };
}
