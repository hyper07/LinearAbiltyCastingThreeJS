// The camera's eye: renderer, lights, the sky light baked into an
// environment map, the dark room around the box, and the post chain that
// makes it read as a miniature — bloom for the sun and the windows, a
// tilt-shift blur above and below a sharp band, and a soft vignette with
// film grain. AgX tone mapping keeps the highlights from clipping.

import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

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

export function createRender(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.5, 900);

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
  Object.assign(sun.shadow.camera, { left: -46, right: 46, top: 40, bottom: -40, near: 1, far: 220 });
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
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(256, 256, { type: THREE.HalfFloatType, samples: 4 }));
  composer.addPass(new RenderPass(scene, camera));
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
    renderer, scene, camera, composer, sun, hemi, room, roomMat, envMat, bakeSky, bloom, tiltH, tiltV, finish,
    render(time) { finish.uniforms.uTime.value = time; composer.render(); },
    setSize,
    setTilt(focus, band, blur) {
      for (const p of [tiltH, tiltV]) { p.uniforms.uFocus.value = focus; p.uniforms.uBand.value = band; p.uniforms.uBlur.value = blur; }
    },
  };
}
