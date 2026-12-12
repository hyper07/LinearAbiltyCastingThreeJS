// The feather inspector: one feather of the chosen bird, big, on a dark
// studio sweep, turning slowly under a moving key light so the barbs, the
// rachis and any structural colour show. Its spec can be edited live.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createFeather } from '../birds/feather.js';
import { featherSpec } from '../birds/featherShape.js';

export function createInspector(renderer) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x15130f);
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.35;
  pm.dispose();
  const camera = new THREE.PerspectiveCamera(28, 1, 0.01, 50);
  camera.position.set(0, 0, 2.4);
  scene.add(new THREE.HemisphereLight(0xfff4e0, 0x201810, 0.5));
  const key = new THREE.DirectionalLight(0xfff0dc, 2.6);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xc8d8ff, 1.2);
  rim.position.set(-2, 1, -2);
  scene.add(rim);
  // a soft sweep behind
  const sweep = new THREE.Mesh(new THREE.PlaneGeometry(8, 5), new THREE.ShaderMaterial({
    uniforms: {},
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 vUv; void main(){ float d = distance(vUv, vec2(0.5, 0.55)); vec3 c = mix(vec3(0.16, 0.14, 0.11), vec3(0.05, 0.045, 0.04), smoothstep(0.0, 0.6, d)); gl_FragColor = vec4(c, 1.0); }',
  }));
  sweep.position.z = -1.5;
  scene.add(sweep);
  const holder = new THREE.Group();
  scene.add(holder);
  let feather = null;
  let spec = null;
  let t = 0;
  const api = {
    scene,
    camera,
    get spec() {
      return spec;
    },
    get mesh() {
      return feather;
    },
    /** Show a feather spec (featherShape.js fields). */
    show(s) {
      if (feather) {
        holder.remove(feather);
        feather.geometry.dispose();
        feather.material.map?.dispose();
        feather.material.dispose();
      }
      spec = featherSpec(s);
      feather = createFeather(spec, { resolution: 256 });
      // fit: the feather's length fills ~80 % of the view height
      const k = 1.0 / spec.length;
      feather.scale.setScalar(k);
      feather.position.y = -0.5;
      holder.add(feather);
      return feather;
    },
    resize(w, h) {
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    },
    update(dt) {
      t += dt;
      holder.rotation.y = Math.sin(t * 0.35) * 0.9;
      holder.rotation.x = Math.sin(t * 0.21) * 0.15 - 0.1;
      key.position.set(Math.cos(t * 0.6) * 2, 1.5 + Math.sin(t * 0.4) * 0.8, 2);
    },
  };
  return api;
}
