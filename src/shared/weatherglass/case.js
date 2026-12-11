// The case the world lives in: glass panes on a brass frame, a lacquered
// mahogany plinth with an engraved brass nameplate and a gauge (temperature
// and humidity needles), standing on a dark table. The panes carry the
// condensation layer the weather breathes onto and the wipe tool clears:
// one small canvas per pane, painted by the simulation, read by the glass
// shader as a misted film with beads and running drops.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { NOISE_GLSL } from './noise.js';
import { MAP } from './world.js';

export const CASE = { X: MAP.X1 + 0.35, Z: MAP.Z1 + 0.35, BOTTOM: MAP.BOTTOM, TOP: 46 };

/** A tiny studio for the metal and glass to reflect: dark, with four softboxes. */
function studioEnv(renderer) {
  const scene = new THREE.Scene();
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(20, 24, 12), new THREE.MeshBasicMaterial({ color: 0x0c0a09, side: THREE.BackSide })));
  const box = (w, h, x, y, z, intensity, color = 0xfff2e0) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); scene.add(m);
  };
  box(10, 6, -9, 9, 7, 3.2);
  box(8, 5, 10, 7, -6, 1.6, 0xe0ecff);
  box(14, 2, 0, 14, 0, 2.2);
  box(6, 10, 0, 2, -15, 0.8, 0xffe0c0);
  const pm = new THREE.PMREMGenerator(renderer);
  const t = pm.fromScene(scene, 0.03).texture;
  pm.dispose();
  return t;
}

function brassMaterial(env) {
  const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.78, 0.58, 0.3), metalness: 1, roughness: 0.32, envMap: env, envMapIntensity: 1.4 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBrW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBrW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vBrW; ${NOISE_GLSL}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        float tarn = wgFbm(vBrW * 0.9);
        roughnessFactor = clamp(0.22 + tarn * 0.35 + wgNoise(vBrW * 14.0) * 0.08, 0.1, 0.75);`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb *= 0.62 + wgFbm(vBrW * 0.9 + 4.0) * 0.55;`);
  };
  return m;
}

function woodMaterial(env) {
  const m = new THREE.MeshPhysicalMaterial({ color: 0x3a1a10, roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.25, envMap: env, envMapIntensity: 0.9 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWdW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWdW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWdW; ${NOISE_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float grain = wgNoise(vec3(vWdW.x * 0.35, vWdW.y * 9.0, vWdW.z * 9.0));
        float rings = sin((vWdW.y * 6.0 + vWdW.z * 3.0 + grain * 5.0)) * 0.5 + 0.5;
        diffuseColor.rgb *= 0.6 + rings * 0.3 + grain * 0.3;`);
  };
  return m;
}

function plateTexture(text) {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 160;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 160);
  grad.addColorStop(0, '#b9934e'); grad.addColorStop(0.5, '#d9b56c'); grad.addColorStop(1, '#8e6a32');
  g.fillStyle = grad; g.fillRect(0, 0, 1024, 160);
  g.strokeStyle = 'rgba(60,40,15,0.7)'; g.lineWidth = 6; g.strokeRect(14, 14, 996, 132);
  g.font = '600 76px Georgia, "Times New Roman", serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.letterSpacing = '14px';
  g.fillStyle = 'rgba(255,240,200,0.5)'; g.fillText(text, 514, 84);   // the engraving's lit lip
  g.fillStyle = 'rgba(48,30,10,0.92)'; g.fillText(text, 512, 81);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function gaugeFace() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#efe6d2'; g.beginPath(); g.arc(256, 256, 250, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#2a2018'; g.fillStyle = '#2a2018'; g.lineCap = 'round';
  // temperature: -20..40 over the upper arc
  for (let i = 0; i <= 60; i += 2) {
    const a = Math.PI * (1.15 + (i / 60) * 0.7);
    const r0 = i % 10 ? 196 : 180;
    g.lineWidth = i % 10 ? 3 : 6;
    g.beginPath(); g.moveTo(256 + Math.cos(a) * r0, 256 + Math.sin(a) * r0); g.lineTo(256 + Math.cos(a) * 222, 256 + Math.sin(a) * 222); g.stroke();
    if (i % 20 === 0) { g.font = '600 34px Georgia, serif'; g.textAlign = 'center'; g.fillText(String(i - 20), 256 + Math.cos(a) * 148, 268 + Math.sin(a) * 148); }
  }
  // humidity: 0..100 over the lower arc
  for (let i = 0; i <= 100; i += 5) {
    const a = Math.PI * (0.85 - (i / 100) * 0.7);
    g.lineWidth = i % 25 ? 2 : 5;
    g.beginPath(); g.moveTo(256 + Math.cos(a) * (i % 25 ? 200 : 186), 256 + Math.sin(a) * (i % 25 ? 200 : 186)); g.lineTo(256 + Math.cos(a) * 222, 256 + Math.sin(a) * 222); g.stroke();
  }
  g.font = 'italic 30px Georgia, serif'; g.textAlign = 'center';
  g.fillText('°C', 256, 200); g.fillText('humidity', 256, 340);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------- glass ----------
const PANE_RES = 128;

function glassMaterial(env, condTex, U) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: {
      uCond: { value: condTex }, uTime: U.time, uSun: U.sunAmount, uFrost: U.glassFrost,
      uTint: { value: new THREE.Color(0.55, 0.85, 0.8) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vW; varying vec3 vN; varying vec2 vUv;
      void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uCond; uniform float uTime, uSun, uFrost; uniform vec3 uTint;
      varying vec3 vW; varying vec3 vN; varying vec2 vUv;
      ${NOISE_GLSL}
      void main() {
        vec3 V = normalize(cameraPosition - vW);
        vec3 N = normalize(vN); if (dot(N, V) < 0.0) N = -N;
        float F = 0.04 + 0.96 * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 5.0);
        // the studio's softboxes, reflected: soft bright rectangles in a dark room
        vec3 r = reflect(-V, N);
        float box1 = smoothstep(0.82, 0.9, dot(r, normalize(vec3(-0.6, 0.55, 0.5))));
        float box2 = smoothstep(0.86, 0.93, dot(r, normalize(vec3(0.7, 0.45, -0.45))));
        float strip = smoothstep(0.9, 0.97, r.y) * 0.8;
        vec3 refl = vec3(1.0, 0.95, 0.88) * box1 * 2.2 + vec3(0.85, 0.9, 1.0) * box2 * 1.2 + vec3(1.0) * strip + vec3(0.06, 0.055, 0.05);
        vec3 col = refl * F * 1.4;
        float a = F * 0.55 + 0.03;
        // the thick green edge of the glass
        vec2 e = min(vUv, 1.0 - vUv);
        float edge = smoothstep(0.012, 0.0, min(e.x * 1.6, e.y));
        col += uTint * edge * 0.55; a = max(a, edge * 0.65);
        // condensation: film where the pane is misted, beads on it, a few running drops
        vec4 cond = texture2D(uCond, vUv);
        float film = cond.r;
        float beads = smoothstep(0.62, 0.74, wgNoise2(vUv * vec2(170.0, 130.0))) * film;
        col += vec3(0.82, 0.86, 0.88) * film * 0.22 * (0.3 + 0.7 * uSun) + vec3(1.0) * beads * 0.25;
        a = max(a, film * 0.38 + beads * 0.3);
        float drop = cond.g;
        col += vec3(0.9) * drop * 0.3; a = max(a, drop * 0.4);
        // frost ferns when it is freezing
        float fern = smoothstep(0.55, 0.85, wgFbm(vec3(vUv * vec2(26.0, 20.0), 1.0))) * smoothstep(0.55, 0.0, min(e.x, e.y) * 3.0);
        col += vec3(0.85, 0.92, 0.96) * fern * uFrost * 0.6; a = max(a, fern * uFrost * 0.7);
        gl_FragColor = vec4(col, a);
      }`,
  });
}

export function createCase(scene, renderer, shared) {
  const U = shared.uniforms;
  const group = new THREE.Group();
  scene.add(group);
  const env = studioEnv(renderer);
  const brass = brassMaterial(env), wood = woodMaterial(env);
  const { X, Z, BOTTOM, TOP } = CASE;

  // ---- brass frame (hidden: the island is shown open, without its case) ----
  const frame = new THREE.Group();
  frame.visible = false;
  group.add(frame);
  const bar = (sx, sy, sz, x, y, z, r = 0.12) => {
    const m = new THREE.Mesh(new RoundedBoxGeometry(sx, sy, sz, 2, r), brass);
    m.position.set(x, y, z); m.castShadow = true; frame.add(m); return m;
  };
  const T = 0.55;
  for (const y of [BOTTOM + 0.4, TOP]) {
    bar(2 * X + T, T * (y === TOP ? 1 : 2.2), T, 0, y, Z);
    bar(2 * X + T, T * (y === TOP ? 1 : 2.2), T, 0, y, -Z);
    bar(T, T * (y === TOP ? 1 : 2.2), 2 * Z + T, X, y, 0);
    bar(T, T * (y === TOP ? 1 : 2.2), 2 * Z + T, -X, y, 0);
  }
  const H = TOP - BOTTOM;
  for (const sx of [X, -X]) for (const sz of [Z, -Z]) {
    bar(T * 1.3, H, T * 1.3, sx, BOTTOM + H / 2, sz, 0.2);
    const fin = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.42, 0], [0.42, 0.18], [0.24, 0.32], [0.34, 0.62], [0.2, 0.9], [0.08, 1.2], [0, 1.25]].map(([a, b]) => new THREE.Vector2(a, b)), 16), brass);
    fin.position.set(sx, TOP + 0.25, sz); frame.add(fin);
  }
  // mullions at a third of the long sides, as on a real case
  for (const sx of [-X / 3, X / 3]) bar(T * 0.7, H, T * 0.7, sx, BOTTOM + H / 2, -Z, 0.12);

  // ---- plinth and table (the plinth, nameplate and gauge are hidden: the island sits on the table) ----
  const base = new THREE.Group();
  base.visible = false;
  group.add(base);
  const plinth = new THREE.Mesh(new RoundedBoxGeometry(2 * X + 3.4, 3.4, 2 * Z + 3.4, 4, 0.5), wood);
  plinth.position.y = BOTTOM - 1.7; plinth.receiveShadow = plinth.castShadow = true; base.add(plinth);
  const foot = new THREE.Mesh(new RoundedBoxGeometry(2 * X + 5.2, 1.3, 2 * Z + 5.2, 4, 0.45), wood);
  foot.position.y = BOTTOM - 3.9; foot.receiveShadow = true; base.add(foot);
  const lip = new THREE.Mesh(new RoundedBoxGeometry(2 * X + 2.2, 0.6, 2 * Z + 2.2, 3, 0.25), brass);
  lip.position.y = BOTTOM - 0.05; base.add(lip);
  const table = new THREE.Mesh(new THREE.CircleGeometry(140, 64), new THREE.MeshStandardMaterial({ color: 0x1c1410, roughness: 0.55, envMap: env, envMapIntensity: 0.4 }));
  table.rotation.x = -Math.PI / 2; table.position.y = BOTTOM - 0.03; table.receiveShadow = true; group.add(table);

  // ---- nameplate and gauge on the plinth front ----
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(13, 2.0), new THREE.MeshStandardMaterial({ map: plateTexture('POCKET WEATHER'), metalness: 0.85, roughness: 0.35, envMap: env }));
  plate.position.set(-6, BOTTOM - 1.75, Z + 1.72); base.add(plate);
  const gauge = new THREE.Group();
  const bezel = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.2, 12, 40), brass);
  const face = new THREE.Mesh(new THREE.CircleGeometry(1.2, 40), new THREE.MeshStandardMaterial({ map: gaugeFace(), roughness: 0.4 }));
  const needleMat = new THREE.MeshStandardMaterial({ color: 0x1a1410, roughness: 0.4 });
  const tempNeedle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.95, 0.02), needleMat); tempNeedle.geometry.translate(0, 0.45, 0.02);
  const humNeedle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.85, 0.02), new THREE.MeshStandardMaterial({ color: 0x8a2a1a })); humNeedle.geometry.translate(0, -0.4, 0.03);
  const glassCap = new THREE.Mesh(new THREE.CircleGeometry(1.22, 40), new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.12, roughness: 0.05, metalness: 0, envMap: env }));
  glassCap.position.z = 0.08;
  gauge.add(bezel, face, tempNeedle, humNeedle, glassCap);
  gauge.position.set(14, BOTTOM - 1.75, Z + 1.75);
  base.add(gauge);

  // ---- glass panes, each with its own condensation canvas (hidden with the frame) ----
  const glass = new THREE.Group();
  glass.visible = false;
  group.add(glass);
  const panes = [];
  const pane = (w, h, x, y, z, ry, rx = 0, name) => {
    const cv = document.createElement('canvas');
    cv.width = PANE_RES; cv.height = Math.round(PANE_RES * h / w) || PANE_RES;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, cv.width, cv.height);
    const tex = new THREE.CanvasTexture(cv);
    tex.minFilter = THREE.LinearFilter;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glassMaterial(env, tex, U));
    m.position.set(x, y, z); m.rotation.set(rx, ry, 0);
    m.renderOrder = 20;
    glass.add(m);
    const p = { name, mesh: m, canvas: cv, ctx, tex, w, h };
    panes.push(p);
    return p;
  };
  const midY = BOTTOM + H / 2;
  pane(2 * X, H, 0, midY, Z, 0, 0, 'front');
  pane(2 * X, H, 0, midY, -Z, Math.PI, 0, 'back');
  pane(2 * Z, H, X, midY, 0, Math.PI / 2, 0, 'right');
  pane(2 * Z, H, -X, midY, 0, -Math.PI / 2, 0, 'left');
  pane(2 * X, 2 * Z, 0, TOP, 0, 0, -Math.PI / 2, 'top');

  return {
    group, panes, env, gauge, frame, glass, base,
    /** Show or hide the brass frame and the glass. */
    setOpen(open) { frame.visible = glass.visible = !open; },
    /** Point the gauge's needles: temperature °C (-20..40) and humidity 0..1. */
    setGauge(temp, hum) {
      const t = THREE.MathUtils.clamp((temp + 20) / 60, 0, 1);
      tempNeedle.rotation.z = -(Math.PI * (1.15 + t * 0.7) - Math.PI * 1.5);
      humNeedle.rotation.z = -(Math.PI * (0.85 - THREE.MathUtils.clamp(hum, 0, 1) * 0.7) - Math.PI * 0.5);
    },
    jiggle() { gauge.userData.jiggle = 1; },
  };
}
