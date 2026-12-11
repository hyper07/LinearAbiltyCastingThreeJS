// The camera's eye: renderer, lights, the sky light baked into an
// environment map, the dark room around the box, and the post chain that
// makes it read as a miniature — bloom for the sun and the windows, a
// tilt-shift blur above and below a sharp band, and a soft vignette with
// film grain. AgX tone mapping keeps the highlights from clipping.

import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

// A scene pass for one half of the scene: 'opaque' draws everything solid (and
// casts the shadows, once a frame); 'transparent' draws water, clouds, rain,
// mist and the like over it, depth-tested against the solid scene.
class SplitRenderPass extends Pass {
  constructor(scene, camera, which) {
    super();
    this.scene = scene; this.camera = camera; this.which = which;
    this.needsSwap = false;
    this.hidden = [];
  }
  render(renderer, writeBuffer, readBuffer) {
    const wantT = this.which === 'transparent';
    this.hidden.length = 0;
    this.scene.traverseVisible((o) => {
      if (!o.material || o === this.scene) return;
      const t = Array.isArray(o.material) ? o.material.some((m) => m.transparent) : o.material.transparent;
      if (t !== wantT) this.hidden.push(o);
    });
    for (const o of this.hidden) o.visible = false;
    const ac = renderer.autoClear;
    renderer.autoClear = false;
    renderer.shadowMap.needsUpdate = !wantT;
    renderer.setRenderTarget(this.renderToScreen ? null : readBuffer);
    if (!wantT) renderer.clear();
    renderer.render(this.scene, this.camera);
    renderer.autoClear = ac;
    for (const o of this.hidden) o.visible = true;
  }
}

// Copy the AO'd picture back into the buffer that still holds the scene's depth,
// without touching that depth, so the transparent pass can test against it.
class CopyBackPass extends Pass {
  constructor() {
    super();
    this.needsSwap = true;
    this.quad = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null } }, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 vUv; void main() { gl_FragColor = texture2D(tDiffuse, vUv); }',
    }));
  }
  render(renderer, writeBuffer, readBuffer) {
    this.quad.material.uniforms.tDiffuse.value = readBuffer.texture;
    const ac = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(writeBuffer);
    this.quad.render(renderer);
    renderer.autoClear = ac;
  }
}

const TiltShift = {
  uniforms: {
    tDiffuse: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uDir: { value: new THREE.Vector2(1, 0) },
    uFocus: { value: 0.46 }, uBand: { value: 0.16 }, uBlur: { value: 7.0 },
  },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform vec2 uRes, uDir; uniform float uFocus, uBand, uBlur;
    varying vec2 vUv;
    void main() {
      float d = max(0.0, abs(vUv.y - uFocus) - uBand);
      float r = clamp(d * 3.2, 0.0, 1.0) * uBlur;
      vec2 step_ = uDir / uRes * r / 4.0;
      vec4 c = texture2D(tDiffuse, vUv) * 0.1964;
      c += (texture2D(tDiffuse, vUv + step_ * 1.4118) + texture2D(tDiffuse, vUv - step_ * 1.4118)) * 0.2969;
      c += (texture2D(tDiffuse, vUv + step_ * 3.2941) + texture2D(tDiffuse, vUv - step_ * 3.2941)) * 0.0945;
      c += (texture2D(tDiffuse, vUv + step_ * 5.1765) + texture2D(tDiffuse, vUv - step_ * 5.1765)) * 0.0104;
      gl_FragColor = c;
    }`,
};

const Finish = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uVig: { value: 0.2 }, uGrain: { value: 0.03 }, uSat: { value: 1.12 }, uNight: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uTime, uVig, uGrain, uSat, uNight; varying vec2 vUv;
    float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      float l = dot(c.rgb, vec3(0.299, 0.587, 0.114));
      // by moonlight the eye loses colour and leans blue
      c.rgb = mix(vec3(l), c.rgb, uSat - uNight * 0.5);
      c.rgb = mix(c.rgb, c.rgb * vec3(0.82, 0.95, 1.18), uNight * 0.6);
      vec2 q = vUv - 0.5;
      c.rgb *= 1.0 - uVig * smoothstep(0.25, 0.85, dot(q, q) * 2.2);
      c.rgb += (h(vUv * 917.0 + fract(uTime * 7.13)) - 0.5) * uGrain;
      gl_FragColor = c;
    }`,
};

// replaces NaN and Inf with black, by their exponent bits (see the bloom pass below)
const Scrub = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
    bool bad(float v) { return (floatBitsToUint(v) & 0x7f800000u) == 0x7f800000u; }
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      if (bad(c.r) || bad(c.g) || bad(c.b) || bad(c.a)) c = vec4(0.0, 0.0, 0.0, 1.0);
      gl_FragColor = c;
    }`,
};

export function createRender(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.5, 1400);

  // --- the room: a dark, warm falloff around the box ---
  const roomMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uGlow: { value: new THREE.Color(0x3a2d22) }, uDark: { value: new THREE.Color(0x0b0908) } },
    vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 uGlow, uDark; varying vec3 vP;
      void main() { vec3 d = normalize(vP); float g = smoothstep(-0.2, 0.5, d.y) * (1.0 - smoothstep(0.5, 1.0, d.y));
        gl_FragColor = vec4(mix(uDark, uGlow, g * 0.85), 1.0); }`,
  });
  const room = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), roomMat);
  scene.add(room);

  // --- lights ---
  const sun = new THREE.DirectionalLight(0xfff1dc, 3.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -82, right: 82, top: 70, bottom: -70, near: 1, far: 360 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  sun.shadow.radius = 2.5;
  scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight(0xbfd6ec, 0x4a3a28, 0.18);
  scene.add(hemi);

  // --- the sky light: a gradient dome baked to an environment map ---
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const envMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: { uTop: { value: new THREE.Color(0x6f9cc8) }, uHorizon: { value: new THREE.Color(0xd8dfe0) }, uGround: { value: new THREE.Color(0x4a4032) }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(0xfff0d0) } },
    vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 uTop, uHorizon, uGround, uSunDir, uSunCol; varying vec3 vP;
      void main() { vec3 d = normalize(vP);
        vec3 c = d.y > 0.0 ? mix(uHorizon, uTop, pow(d.y, 0.6)) : mix(uHorizon, uGround, pow(-d.y, 0.5));
        c += uSunCol * pow(max(0.0, dot(d, uSunDir)), 48.0) * 6.0 + uSunCol * pow(max(0.0, dot(d, uSunDir)), 4.0) * 0.4;
        gl_FragColor = vec4(c, 1.0); }`,
  });
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), envMat));
  let envRT = null;
  function bakeSky() {
    const next = pmrem.fromScene(envScene, 0.02);
    scene.environment = next.texture;
    scene.environmentIntensity = 0.38;
    envRT?.dispose();
    envRT = next;
  }
  bakeSky();

  // --- post ---
  // both composer buffers carry a depth texture: the AO reads it, the transparent pass tests against it
  const rt = new THREE.WebGLRenderTarget(256, 256, { type: THREE.HalfFloatType, samples: 4 });
  rt.depthTexture = new THREE.DepthTexture(256, 256, THREE.FloatType);
  const composer = new EffectComposer(renderer, rt);
  renderer.shadowMap.autoUpdate = false;
  composer.addPass(new SplitRenderPass(scene, camera, 'opaque'));
  // ground-truth ambient occlusion from that depth (normals rebuilt from it, so
  // alpha-cut leaves and grass shade right), at half resolution, denoised
  const gtao = new GTAOPass(scene, camera, 256, 256);
  gtao.setGBuffer(composer.readBuffer.depthTexture);
  gtao.updateGtaoMaterial({ radius: 1.1, distanceExponent: 1.6, thickness: 1.6, scale: 1.15, samples: 16, distanceFallOff: 1.0 });
  gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 });
  gtao.blendIntensity = 0.9;
  const gtaoSetSize = gtao.setSize.bind(gtao);
  gtao.setSize = (w, h) => gtaoSetSize(Math.max(1, Math.round(w / 2)), Math.max(1, Math.round(h / 2)));
  const gtaoRender = gtao.render.bind(gtao);
  gtao.render = (renderer_, write, read, ...rest) => {
    // the scene was drawn into whichever buffer is "read" this frame
    gtao.gtaoMaterial.uniforms.tDepth.value = read.depthTexture;
    gtao.pdMaterial.uniforms.tDepth.value = read.depthTexture;
    gtaoRender(renderer_, write, read, ...rest);
  };
  composer.addPass(gtao);
  composer.addPass(new CopyBackPass());
  composer.addPass(new SplitRenderPass(scene, camera, 'transparent'));
  // One NaN or Inf pixel (a pow() of a tiny negative, a 0/0 on some GPU) becomes a black square
  // in the bloom, whose blur works on shrinking grids, and it blinks as the pixel comes and goes.
  // Scrub them before the bloom. The test is on the bits, so fast-math drivers cannot optimise it away.
  composer.addPass(new ShaderPass(Scrub));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.32, 0.55, 0.88);
  composer.addPass(bloom);
  const tiltH = new ShaderPass(TiltShift); tiltH.uniforms.uDir.value.set(1, 0);
  const tiltV = new ShaderPass(TiltShift); tiltV.uniforms.uDir.value.set(0, 1);
  composer.addPass(tiltH); composer.addPass(tiltV);
  composer.addPass(new OutputPass());
  const finish = new ShaderPass(Finish);
  composer.addPass(finish);

  function setSize(w, h) {
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const pr = renderer.getPixelRatio();
    for (const p of [tiltH, tiltV]) p.uniforms.uRes.value.set(w * pr, h * pr);
  }

  return {
    renderer, scene, camera, composer, sun, hemi, room, roomMat, envMat, bakeSky, bloom, tiltH, tiltV, finish, gtao,
    /** Called before each frame's composer run (e.g. the lake's mirror). */
    beforeRender: [],
    render(time) {
      finish.uniforms.uTime.value = time;
      for (const f of this.beforeRender) f(renderer, scene, camera);
      composer.render();
    },
    setSize,
    setTilt(focus, band, blur) {
      for (const p of [tiltH, tiltV]) { p.uniforms.uFocus.value = focus; p.uniforms.uBand.value = band; p.uniforms.uBlur.value = blur; }
    },
  };
}
