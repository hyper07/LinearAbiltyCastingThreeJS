/**
 * createToonSky — a painted toon sky: stepped horizon gradient, sun with halo
 * rings (a crescent moon at night), procedural stars, long cloud banks on the
 * horizon and small puff clouds drifting overhead, a squall deck, and rain.
 *
 * Every cloud is painted at start-up on a canvas (circles in three flat tones,
 * the tone kept in the red channel and the shape in alpha), then coloured by
 * the palette in the shader — so the same clouds turn peach at dawn, white at
 * noon, coral at sunset and slate at night. No image files.
 *
 * After the long/small cloud and sky shaders of Robin Payot's Three.js ocean
 * (MIT): painted cloud sprites with a gentle UV sway on a horizon ring, a sky
 * gradient and twinkling stars. Reimplemented with procedural paint.
 */
import * as THREE from 'three';
import { QUALITY } from './quality.js';
import { PALETTES, lightDirection } from './palettes.js';

function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 100000) / 100000;
  };
}

/**
 * Paint one cloud on a canvas: three tones (belly / middle / lit top) in red, shape in alpha.
 * kind: 'long' (a wide stratus bank) or 'puff' (a small cumulus).
 */
export function paintCloud(kind = 'puff', seed = 1) {
  const r = rng(seed * 7919 + (kind === 'long' ? 17 : 3));
  const W = kind === 'long' ? 1024 : 256;
  const H = kind === 'long' ? 200 : 150;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  const base = H * 0.82;
  const blobs = [];
  if (kind === 'long') {
    const n = 26;
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const x = W * (0.06 + 0.88 * t) + (r() - 0.5) * 30;
      const env = Math.sin(Math.PI * t) ** 0.6;
      const rad = (18 + r() * 46) * (0.45 + 0.75 * env);
      blobs.push([x, base - rad * (0.35 + r() * 0.5), rad]);
    }
  } else {
    const n = 5 + Math.floor(r() * 4);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const x = W * (0.16 + 0.68 * t) + (r() - 0.5) * 16;
      const env = Math.sin(Math.PI * t) ** 0.8;
      const rad = (16 + r() * 18) * (0.55 + 0.8 * env);
      blobs.push([x, base - rad * (0.3 + r() * 0.6), rad]);
    }
  }
  const circles = (dx, dy, k, style) => {
    g.fillStyle = style;
    g.beginPath();
    for (const [x, y, rad] of blobs) {
      g.moveTo(x + dx + rad * k, y + dy);
      g.arc(x + dx, y + dy, rad * k, 0, Math.PI * 2);
    }
    g.fill();
  };
  // shape: blobs over a flat base
  circles(0, 0, 1, 'rgb(0,0,0)');
  g.fillRect(blobs[0][0], base - 6, blobs[blobs.length - 1][0] - blobs[0][0], 6);
  g.globalCompositeOperation = 'destination-out';
  g.fillRect(0, base, W, H - base);
  // tones, kept inside the shape
  g.globalCompositeOperation = 'source-atop';
  const lift = kind === 'long' ? 9 : 7;
  circles(-lift * 0.4, -lift * 0.9, 0.9, 'rgb(130,0,0)');
  circles(-lift * 0.9, -lift * 2.0, 0.74, 'rgb(255,0,0)');
  g.globalCompositeOperation = 'source-over';
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.NoColorSpace;
  tex.premultiplyAlpha = false;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = 2;
  return { texture: tex, aspect: W / H };
}

const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww; // on the far plane
}
`;
const SKY_FRAG = /* glsl */ `
uniform vec3 uTop, uHorizon, uFog, uSun, uGlow;
uniform vec3 uSunDir;
uniform float uStars, uMoon, uFlash, uTime, uSteps;
varying vec3 vDir;
float sh(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec3 d = normalize(vDir);
  float e = d.y;
  float t = pow(clamp(e / 0.6, 0.0, 1.0), 0.75);
  float st = floor(t * uSteps + 0.5) / uSteps;
  t = mix(t, st, 0.4);
  vec3 col = mix(uHorizon, uTop, t);
  // sun / moon
  float sd = dot(d, normalize(uSunDir));
  float halo = smoothstep(0.6, 1.0, sd);
  col = mix(col, uGlow, halo * halo * 0.65);
  col = mix(col, mix(uGlow, uSun, 0.5), step(0.9935, sd) * 0.45 * (1.0 - uMoon * 0.6));
  float disc = smoothstep(0.99885, 0.9991, sd);
  if (uMoon > 0.5) {
    vec3 off = normalize(normalize(uSunDir) + vec3(0.018, 0.012, 0.0));
    disc *= 1.0 - smoothstep(0.99905, 0.9993, dot(d, off));
  }
  col = mix(col, uSun, disc);
  // stars
  if (uStars > 0.01 && e > 0.0) {
    vec2 sp = vec2(atan(d.z, d.x) * 90.0, asin(clamp(d.y, -1.0, 1.0)) * 90.0);
    vec2 cell = floor(sp);
    float h = sh(cell);
    vec2 f = fract(sp) - 0.5 - (vec2(sh(cell + 3.1), sh(cell + 7.7)) - 0.5) * 0.6;
    float size = 0.06 + 0.12 * fract(h * 37.0);
    float star = step(0.965, h) * (1.0 - smoothstep(size * 0.5, size, length(f)));
    float tw = 0.6 + 0.4 * sin(uTime * (1.5 + 3.0 * fract(h * 91.0)) + h * 40.0);
    col += vec3(0.95, 0.95, 1.0) * star * tw * uStars * smoothstep(0.0, 0.15, e);
  }
  // below the horizon: the fog colour, so the far sea melts into the sky
  col = mix(col, uFog, smoothstep(0.02, -0.04, e));
  col = mix(col, uFog, (1.0 - smoothstep(0.0, 0.07, abs(e))) * 0.5);
  col += uFlash * vec3(0.45, 0.48, 0.62) * (0.4 + 0.6 * smoothstep(0.0, 0.5, e));
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const CLOUD_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
const CLOUD_FRAG = /* glsl */ `
uniform sampler2D map;
uniform vec3 uLit, uShade, uHaze;
uniform float uOpacity, uTime, uHazeAmt, uFlash, uSeed;
varying vec2 vUv;
void main() {
  vec2 uv = vUv;
  uv.x += 0.012 * sin(uv.y * 3.0 + uTime * 0.35 + uSeed);
  vec4 t = texture2D(map, uv);
  float tone = t.r;
  vec3 col = mix(uShade, uLit, smoothstep(0.25, 0.4, tone) * 0.55 + smoothstep(0.75, 0.85, tone) * 0.45);
  col = mix(col, uHaze, uHazeAmt * (1.0 - vUv.y * 0.6));
  col += uFlash * vec3(0.5, 0.52, 0.66);
  float a = t.a * uOpacity;
  if (a < 0.01) discard;
  gl_FragColor = vec4(col, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/**
 * @param {object} [o]
 * @param {object} [o.palette]
 * @param {object} [o.quality]  QUALITY tier (puffs, longClouds counts)
 * @param {number} [o.seed=7]
 * @param {number} [o.radius=4200] sky dome radius (camera far must exceed it)
 */
export function createToonSky({ palette = PALETTES.day, quality = QUALITY.high, seed = 7, radius = 4200 } = {}) {
  const group = new THREE.Group();
  group.name = 'toonSky';
  const domeMat = new THREE.ShaderMaterial({
    vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false,
    uniforms: {
      uTop: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uFog: { value: new THREE.Color() }, uSun: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uStars: { value: 0 }, uMoon: { value: 0 }, uFlash: { value: 0 }, uTime: { value: 0 }, uSteps: { value: 7 }
    }
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 24), domeMat);
  dome.frustumCulled = false;
  dome.renderOrder = -10;
  group.add(dome);

  const cloudU = { uLit: { value: new THREE.Color() }, uShade: { value: new THREE.Color() }, uHaze: { value: new THREE.Color() }, uTime: { value: 0 }, uFlash: { value: 0 } };
  const r = rng(seed);
  const longTex = [0, 1, 2].map((i) => paintCloud('long', seed + i));
  const puffTex = [0, 1, 2, 3].map((i) => paintCloud('puff', seed + 10 + i));
  const cloudMat = (tex, opacity, haze) =>
    new THREE.ShaderMaterial({
      vertexShader: CLOUD_VERT, fragmentShader: CLOUD_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { ...cloudU, map: { value: tex.texture }, uOpacity: { value: opacity }, uHazeAmt: { value: haze }, uSeed: { value: r() * 10 } }
    });

  // long banks on the horizon ring (follow the camera)
  const ring = new THREE.Group();
  group.add(ring);
  const nLong = quality.longClouds ?? 8;
  for (let i = 0; i < nLong; i++) {
    const tex = longTex[i % longTex.length];
    const a = (i / nLong) * Math.PI * 2 + r() * 0.5;
    const dist = radius * (0.72 + r() * 0.12);
    const w = dist * (0.42 + r() * 0.3);
    const h = w / tex.aspect;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), cloudMat(tex, 0.95, 0.25 + r() * 0.2));
    const elev = 0.012 + r() * 0.05;
    m.position.set(Math.sin(a) * dist, Math.tan(elev) * dist + h * 0.32, -Math.cos(a) * dist);
    m.lookAt(0, m.position.y, 0);
    m.renderOrder = -5;
    m.frustumCulled = false;
    ring.add(m);
  }

  // small puffs in the world, drifting with the wind
  const puffs = [];
  const nPuff = quality.puffs ?? 20;
  const area = 1700;
  function makePuff(storm) {
    const tex = puffTex[Math.floor(r() * puffTex.length)];
    const w = storm ? 260 + r() * 260 : 70 + r() * 110;
    const mat = cloudMat(tex, storm ? 0 : 0.92, storm ? 0.05 : 0.08);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w / tex.aspect), mat);
    m.position.set((r() - 0.5) * area * 2, storm ? 120 + r() * 60 : 150 + r() * 140, (r() - 0.5) * area * 2);
    m.renderOrder = -4;
    m.userData = { storm, speed: 0.6 + r() * 0.8 };
    group.add(m);
    puffs.push(m);
    return m;
  }
  for (let i = 0; i < nPuff; i++) makePuff(false);
  const stormCount = Math.round(nPuff * 0.6);
  for (let i = 0; i < stormCount; i++) makePuff(true);

  let storm = 0;
  let pal = palette;
  const wind = new THREE.Vector2(0.6, -0.2);
  function setPalette(p) {
    pal = p;
    const u = domeMat.uniforms;
    u.uTop.value.set(p.skyTop);
    u.uHorizon.value.set(p.skyHorizon);
    u.uFog.value.set(p.fog);
    u.uSun.value.set(p.sun);
    u.uGlow.value.set(p.sunGlow);
    const d = lightDirection(p);
    u.uSunDir.value.set(d.x, d.y, d.z);
    u.uStars.value = p.stars;
    u.uMoon.value = p.moon;
    cloudU.uLit.value.set(p.cloudLit);
    cloudU.uShade.value.set(p.cloudShade);
    cloudU.uHaze.value.set(p.skyHorizon);
  }
  setPalette(palette);

  /** 0..1: fades in the squall deck. */
  function setStorm(k) {
    storm = k;
  }
  function setFlash(v) {
    domeMat.uniforms.uFlash.value = v;
    cloudU.uFlash.value = v;
  }
  /** Wind in m/s as a vector (x, z) the clouds drift with. */
  function setWind(x, z) {
    wind.set(x, z);
  }

  function update(dt, camera) {
    const t = (domeMat.uniforms.uTime.value += dt);
    cloudU.uTime.value = t;
    group.position.set(0, 0, 0);
    dome.position.copy(camera.position);
    ring.position.set(camera.position.x, 0, camera.position.z);
    for (const m of puffs) {
      m.position.x += wind.x * dt * 1.8 * m.userData.speed;
      m.position.z += wind.y * dt * 1.8 * m.userData.speed;
      const dx = m.position.x - camera.position.x;
      const dz = m.position.z - camera.position.z;
      if (dx > area) m.position.x -= area * 2;
      if (dx < -area) m.position.x += area * 2;
      if (dz > area) m.position.z -= area * 2;
      if (dz < -area) m.position.z += area * 2;
      m.rotation.y = Math.atan2(camera.position.x - m.position.x, camera.position.z - m.position.z);
      if (m.userData.storm) {
        m.material.uniforms.uOpacity.value = storm * 0.96;
        m.visible = storm > 0.01;
      } else m.material.uniforms.uOpacity.value = 0.92 * (1 - storm * 0.5);
    }
  }

  return {
    group, dome, update, setPalette, setStorm, setFlash, setWind,
    get palette() { return pal; },
    dispose() {
      group.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); });
      [...longTex, ...puffTex].forEach((t) => t.texture.dispose());
      group.removeFromParent();
    }
  };
}

const RAIN_VERT = /* glsl */ `
attribute float aEnd;
uniform vec3 uCenter;
uniform float uTime, uBox, uHeight, uLen;
uniform vec2 uSlant;
varying float vEnd;
void main() {
  vec3 p = position;
  float fall = 28.0 + p.y * 0.0;
  float y = mod(p.y - uTime * fall, uHeight);
  vec3 w = vec3(mod(p.x + uTime * uSlant.x * 4.0 - uCenter.x + uBox * 0.5, uBox) - uBox * 0.5 + uCenter.x, y, mod(p.z + uTime * uSlant.y * 4.0 - uCenter.z + uBox * 0.5, uBox) - uBox * 0.5 + uCenter.z);
  w += aEnd * vec3(-uSlant.x * 0.05, uLen, -uSlant.y * 0.05) ;
  vEnd = aEnd;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}
`;
const RAIN_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;
varying float vEnd;
void main() {
  gl_FragColor = vec4(uColor, uOpacity * (0.25 + 0.75 * vEnd));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/**
 * Rain streaks in a box that follows the camera (one LineSegments draw).
 * @returns {{ mesh, update(dt, camera, windX, windZ), setAmount(0..1) }}
 */
export function createRain({ count = 2000, box = 90, height = 50, color = '#d8e2ee' } = {}) {
  const pos = new Float32Array(count * 6);
  const end = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const x = Math.random() * box;
    const y = Math.random() * height;
    const z = Math.random() * box;
    pos.set([x, y, z, x, y, z], i * 6);
    end[i * 2 + 1] = 1;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
  const mat = new THREE.ShaderMaterial({
    vertexShader: RAIN_VERT, fragmentShader: RAIN_FRAG, transparent: true, depthWrite: false,
    uniforms: { uCenter: { value: new THREE.Vector3() }, uTime: { value: 0 }, uBox: { value: box }, uHeight: { value: height }, uLen: { value: 1.3 }, uSlant: { value: new THREE.Vector2() }, uColor: { value: new THREE.Color(color) }, uOpacity: { value: 0 } }
  });
  const mesh = new THREE.LineSegments(g, mat);
  mesh.frustumCulled = false;
  mesh.visible = false;
  let amount = 0;
  return {
    mesh,
    setAmount(k) {
      amount = k;
    },
    update(dt, camera, windX = 0, windZ = 0) {
      mat.uniforms.uTime.value += dt;
      mat.uniforms.uCenter.value.set(camera.position.x, 0, camera.position.z);
      mat.uniforms.uSlant.value.set(windX, windZ);
      mat.uniforms.uOpacity.value = amount * 0.55;
      mesh.visible = amount > 0.01;
    }
  };
}
