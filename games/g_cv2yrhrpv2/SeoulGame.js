import * as THREE from 'three';
// Kickrani's logo face: Bagel Fat One (OFL 1.1, Latin and Hangul), bundled, no network.
import '@fontsource/bagel-fat-one/400.css';
import { PowerKit } from '../../src/shared/powerKit.js';
import { setChoice } from '../../src/shared/power.js';
import { HelpPanel } from '../../src/shared/helpPanel.js';
import { GameMusic, musicMenu, seoulTrack, band, musicCreditHtml } from '../../src/shared/gameMusic.js';
import { CONTROLS, modeHint } from './controls.js';
import { TILE, USES, decodeTile, tileKey, tileOf } from './tiles.js';
import { Street } from './street.js';
import { roadPieces } from './bridges.js';
import { plazaY } from './plaza.js';
import { surfaceOf, walkY } from './surface.js';
import { endKey, JC, JL, JR, paintRuns } from './markings.js';
import { Weather, WEATHERS, fogRange } from './weather.js';
import { GroundMist } from './mist.js';
import { StreetLife } from './life.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SolidGTAOPass } from './aopass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { skyDome, followSun, GradeShader } from './sky.js';
import { Race } from './race.js';
import { seoulCredits } from './credits.js';
import { readAlleys, readRoads } from './alleys.js';
import { StreetTrees } from './trees.js';
import { NightLights, LAMP_FIELD_GLSL } from './nightlights.js';
import { Skyline, SKYLINE } from './skyline.js';
import { SKIP_IN } from './palaceCourts.js';
import { confetti } from '../../src/ui/pop.js';
import './city.css';

const el = (tag, className, text) => {
  const n = document.createElement(tag);
  if (className) n.className = className;
  if (text != null) n.textContent = text;
  return n;
};
/** A material that never gives out more than `max` (linear, before tone mapping): no single pixel too hot for the bloom. */
function capLight(mat, max) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader, r) => {
    prev?.call(mat, shader, r);
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `#include <opaque_fragment>\n  gl_FragColor.rgb = min(gl_FragColor.rgb, vec3(${max.toFixed(2)}));`);
  };
  mat.customProgramCacheKey = () => `cap-${max}`;
  return mat;
}
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const textureCache = new Map();
/** One of the library's ambientCG surfaces (`Color`, `NormalGL`, …), repeating; it arrives when it arrives. */
function texture(id, part) {
  const key = `${id}|${part}`;
  if (!textureCache.has(key)) {
    const t = new THREE.TextureLoader().load(`./library/ambientcg/${id}/${id}_1K-JPG_${part}.jpg`, undefined, undefined, () => {});
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 16;
    if (part === 'Color') t.colorSpace = THREE.SRGBColorSpace;
    textureCache.set(key, t);
  }
  return textureCache.get(key);
}

/** Two geometries as one, each in its own colour (per vertex). */
function mergeTwo(a, b, ca, cb) {
  const parts = [a, b].map((g, k) => {
    const n = g.toNonIndexed();
    const col = new THREE.Color(k ? cb : ca);
    const c = new Float32Array(n.attributes.position.count * 3);
    for (let i = 0; i < c.length; i += 3) [c[i], c[i + 1], c[i + 2]] = [col.r, col.g, col.b];
    n.setAttribute('color', new THREE.BufferAttribute(c, 3));
    n.deleteAttribute('uv');
    return n;
  });
  const geo = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'color']) {
    const arrays = parts.map((g) => g.attributes[name].array);
    const out = new Float32Array(arrays.reduce((s, x) => s + x.length, 0));
    let at = 0;
    for (const arr of arrays) {
      out.set(arr, at);
      at += arr.length;
    }
    geo.setAttribute(name, new THREE.BufferAttribute(out, 3));
  }
  return geo;
}

/**
 * The shop signs of a Korean street: sixteen of them, generic words (no
 * names of real businesses), white or coloured letters on strong colours.
 */
function signAtlas() {
  const words = ['편의점', '카페', '약국', '치킨', '분식', '노래방', '부동산', '병원', '안경', '꽃집', '빵집', '세탁', '미용실', '정육점', '식당', 'PC방'];
  const colors = [['#1d6fd1', '#fff'], ['#e8402a', '#fff'], ['#18a35a', '#fff'], ['#f4c21b', '#1a1a1a'], ['#7a2bd1', '#fff'], ['#ffffff', '#c41a1a'], ['#0f2a55', '#ffd34a'], ['#e3007a', '#fff']];
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const g = c.getContext('2d');
  words.forEach((w, k) => {
    const x = (k % 4) * 256;
    const y = Math.floor(k / 4) * 64;
    const [bg, fg] = colors[k % colors.length];
    g.fillStyle = bg;
    g.fillRect(x, y, 256, 64);
    g.strokeStyle = 'rgba(0,0,0,0.25)';
    g.lineWidth = 4;
    g.strokeRect(x + 2, y + 2, 252, 60);
    g.fillStyle = fg;
    g.font = '900 40px "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(w, x + 128, y + 34);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.flipY = false;
  return t;
}

/**
 * Asphalt, as a Seoul road has it: lanes as wide as the road really is (from its lane count),
 * on a two-way road a double yellow down the middle, on a one-way carriageway (half of a big
 * road) the yellow on the median side; white lane dashes, white edges; wheel tracks worn darker
 * in every lane, patches of newer asphalt, grime along the kerb; and at the ends of a road (its
 * junctions) a zebra crossing and a stop line.
 *
 * aPaint: metres across from the middle (− the right of the way it runs), metres along, the
 * width, and its length (negative: one way; 0.5: no crossings — a motorway or a bridge).
 */
function roadMaterial(uniforms) {
  const m = new THREE.MeshLambertMaterial({ map: texture('Asphalt031', 'Color'), vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uNight = uniforms.uNight;
    shader.uniforms.uWet = uniforms.uWet;
    shader.uniforms.uLamps = uniforms.uLamps;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aPaint;\nattribute vec4 aJunc;\nvarying vec4 vPaint;\nvarying vec4 vJunc;\nvarying vec3 vLampW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPaint = aPaint;\nvJunc = aJunc;\nvLampW = position;')
      // (inside another road, a hair behind it: where two lie over each other the road that keeps its paint
      // is drawn, never the two fighting over each pixel)
      .replace('#include <project_vertex>', '#include <project_vertex>\ngl_Position.z += step(0.5, aJunc.x) * 2.0e-5 * gl_Position.w;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec4 vPaint;\nvarying vec4 vJunc;\nvarying vec3 vLampW;\nuniform float uNight;\nuniform float uWet;\n${LAMP_FIELD_GLSL}\nvec3 roadGlow = vec3(0.0);\nfloat roadHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\nfloat roadNoise(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(roadHash(i), roadHash(i + vec2(1.0, 0.0)), f.x), mix(roadHash(i + vec2(0.0, 1.0)), roadHash(i + vec2(1.0, 1.0)), f.x), f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float w = vPaint.z;
        float o = vPaint.x;
        float along = vPaint.y;
        bool oneway = vPaint.w < 0.0;
        float total = abs(vPaint.w);
        float half_ = w * 0.5;
        float x = abs(o);
        float far = smoothstep(150.0, 600.0, length(vViewPosition));
        float near_ = 1.0 - far;
        // In a junction's middle (markings.js): its own lines stop (jc: its middle line, je: this side's edge
        // line), and the asphalt is the world's, not this road's — where two roads lie over each other there,
        // both draw the same.
        float jc = step(0.5, vJunc.x);
        float je = step(0.5, vJunc.y);
        vec2 wearAt = mix(vec2(along, o), vLampW.xz, jc);
        // Wear: patches of newer and older asphalt, grime along the kerbs.
        float patch_ = roadNoise(wearAt * 0.11);
        diffuseColor.rgb *= mix(0.9, 1.07, patch_);
        diffuseColor.rgb *= mix(mix(0.82, 1.0, smoothstep(0.0, 0.9, half_ - x)), 1.0, jc);
        // The lanes: how many and how wide.
        float lanesAll = max(1.0, floor((w - (oneway ? 1.0 : 1.6)) / 3.25 + 0.5));
        float perSide = oneway ? lanesAll : max(1.0, floor(lanesAll / 2.0 + 0.5));
        float laneW = oneway ? (w - 1.0) / perSide : (half_ - 0.8) / perSide;
        float start = oneway ? -half_ + 0.5 : 0.0;
        float lp = oneway ? (o - start) / laneW : x / laneW;
        float inLane = fract(lp);
        // Wheel tracks: two darker, smoother bands in every lane.
        float track = exp(-pow((inLane - 0.27) * 9.0, 2.0)) + exp(-pow((inLane - 0.73) * 9.0, 2.0));
        diffuseColor.rgb *= 1.0 - 0.1 * track * near_ * (1.0 - jc);
        // Wet: the asphalt goes dark; puddles where the road dips (in the wheel tracks and by the kerb), darker still.
        diffuseColor.rgb *= 1.0 - 0.45 * uWet;
        float puddle = smoothstep(0.56, 0.7, roadNoise(wearAt * 0.31) * 0.65 + roadNoise(wearAt * 1.7) * 0.25 + (track * 0.08 + smoothstep(half_ - 1.2, half_, x) * 0.12) * (1.0 - jc)) * uWet * near_;
        diffuseColor.rgb *= 1.0 - 0.4 * puddle;
        float lines = 0.0;
        float yellow = 0.0;
        // Crossings at the ends of a road (its junctions), not on motorways and bridges — back from the edge
        // of the road it meets (vJunc.z, .w: how far into that road each end of this one is), not its middle.
        float toEnd = min(along - vJunc.z, total - vJunc.w - along);
        bool crossing = total > 1.0 && w > 6.0 && toEnd > 2.0 && toEnd < 6.0 && jc < 0.5;
        bool stop = total > 1.0 && w > 6.0 && toEnd > 6.8 && toEnd < 7.25 && jc < 0.5;
        // (the lines a road this wide has: markings.js lineRules — none on one under 4 m; no middle line on a
        // two-way one under 5.5 m, where there is one lane to share)
        float dash = 1.0 - max(jc, je);
        if (w < 4.0) {
        } else if (crossing) {
          // A zebra: long white bars along the road, 0.45 m wide, 0.9 m apart.
          lines += step(fract((o + 40.0) / 0.9), 0.5) * step(x, half_ - 0.4);
        } else if (stop) {
          lines += oneway ? 1.0 : step(o, 0.0);
        } else if (oneway) {
          // The median side: double yellow; the kerb side: solid white; dashes between the lanes.
          float ym = half_ - 0.35 - o;
          yellow += (step(abs(ym - 0.0), 0.08) + step(abs(ym - 0.3), 0.08)) * (1.0 - je);
          lines += step(abs(o + half_ - 0.35), 0.08) * (1.0 - je);
          float edge = abs(fract(lp + 0.5) - 0.5) * laneW;
          lines += step(edge, 0.08) * step(0.6, lp) * step(lp, perSide - 0.4) * step(fract(along / 12.0), 0.45) * dash;
        } else if (w > 9.0) {
          // A two-way road: double yellow in the middle, lanes dashed each way, white edges.
          yellow += step(0.12, x) * step(x, 0.27) * (1.0 - jc);
          float edge = abs(fract(lp + 0.5) - 0.5) * laneW;
          lines += step(edge, 0.08) * step(0.6, lp) * step(lp, perSide - 0.4) * step(fract(along / 12.0), 0.45) * dash;
          lines += step(abs(x - (half_ - 0.35)), 0.08) * (1.0 - je);
        } else {
          // A small street: one dashed white line down the middle (two-way, wide enough for two), white edges.
          lines += step(x, 0.08) * step(fract(along / 8.0), 0.5) * step(5.5, w) * (1.0 - jc);
          lines += step(abs(x - (half_ - 0.35)), 0.08) * (1.0 - je);
        }
        // Paint is a little worn too.
        float worn = 0.75 + 0.25 * roadNoise(wearAt * 1.7);
        // (road paint, not a light: white thermoplastic is about 0.75 of white, with the asphalt's grain through it —
        // a 0.95 flat white edge line beside the kerb read as a glowing tube in the sun, bloomed)
        float grain = 0.88 + 0.12 * patch_;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.66, 0.14) * grain, clamp(yellow, 0.0, 1.0) * near_ * worn);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.74) * grain, clamp(lines, 0.0, 1.0) * near_ * worn);
        // At night: the lamps' pools (the light field: the lamps beyond the few lit for real), brighter in the puddles.
        vec3 pools = lampField(vLampW);
        roadGlow = diffuseColor.rgb * pools * 1.6;
        vec3 vdir = normalize(vViewPosition);
        roadGlow += vec3(0.16, 0.2, 0.28) * uWet * pow(1.0 - abs(vdir.z), 4.0) * 0.6;
        // Puddles mirror the sky at a low angle, and the lamps by night (rippled by the rain).
        float rip = 0.85 + 0.15 * sin(wearAt.x * 7.0 + wearAt.y * 5.0);
        roadGlow += vec3(0.2, 0.25, 0.33) * puddle * pow(1.0 - abs(vdir.z), 2.0) * 0.9 * rip * (1.0 - 0.85 * uNight);
        roadGlow += pools * puddle * 0.35 * rip;`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += roadGlow;');
  };
  return m;
}

/**
 * The pavements: Seoul's paving blocks (ambientCG PavingStones152, CC0), true to
 * size, their joints in relief from the normal map, sharp at a glancing angle
 * (mipmaps, 16× anisotropic). A little calmer in colour than the photo. Wet,
 * they go darker and glossy, with standing water in the low blocks.
 */
function pavementMaterial(uniforms) {
  const m = new THREE.MeshStandardMaterial({ map: texture('PavingStones152', 'Color'), normalMap: texture('PavingStones152', 'NormalGL'), roughnessMap: texture('PavingStones152', 'Roughness'), color: '#cfc6c0', roughness: 1, metalness: 0, normalScale: new THREE.Vector2(0.9, 0.9), envMapIntensity: 0.5, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uWet = uniforms.uWet;
    shader.uniforms.uNight = uniforms.uNight;
    shader.uniforms.uLamps = uniforms.uLamps;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aWalk;\nvarying vec3 vWalk;\nvarying vec3 vLampW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWalk = aWalk;\nvLampW = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uWet;\nuniform float uNight;\nvarying vec3 vWalk;\nvarying vec3 vLampW;\n${LAMP_FIELD_GLSL}\nfloat walkHash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        {
          // standing water where the blocks are low (dark in the photo), the rest just damp
          float low = 1.0 - smoothstep(0.25, 0.5, dot(diffuseColor.rgb, vec3(0.33)));
          roughnessFactor = mix(roughnessFactor, mix(0.66, 0.36, low), uWet);
          diffuseColor.rgb *= 1.0 - uWet * (0.45 + 0.2 * low);
        }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          // After dark: the lamps' pools, and the light of the shop windows spilling across the
          // pavement from the building side (shop by shop, 6 m each: most lit, warm or cool, some shut).
          vec2 unit = vec2(floor(vWalk.y / 6.0), vWalk.z);
          float lit = step(0.3, walkHash(unit));
          vec3 shopCol = mix(vec3(1.0, 0.8, 0.55), vec3(0.8, 0.9, 1.0), step(0.75, walkHash(unit + 7.1)));
          float edge = smoothstep(0.15, 1.0, vWalk.x);
          float within = smoothstep(0.0, 0.8, fract(vWalk.y / 6.0)) * smoothstep(1.0, 0.85, fract(vWalk.y / 6.0));
          vec3 spill = shopCol * lit * edge * edge * mix(0.55, 1.0, within) * uNight * 0.75;
          totalEmissiveRadiance += diffuseColor.rgb * (lampField(vLampW) * 1.6 + spill) * (1.0 + uWet * 0.6);
        }`);
  };
  return m;
}

/** Where the game's world begins: Seoul City Hall, in the source's grid (EPSG:5186, metres). */
const ORIGIN = { x: 198050, y: 551860 };
/** Wall colours by what a building is for (see tiles.js USES), light to read windows on. */
/** Buildings in the register drawn by hand instead (skyline.js: the 63 Building's gold tower), by name. */
const SKYLINE_SKIP = new Set(SKYLINE.map((l) => l.skip).filter(Boolean));
/** …and by place, where the register's blocks have no name (the palace's gate and throne hall): their middles. */
const SKYLINE_SKIP_AT = SKYLINE.flatMap((l) => l.skipAt ?? []);
/** …and by area: the palace's corridors and inner gates (palaceCourts.js draws them), the register's low blocks inside these rectangles. */
const SKYLINE_SKIP_IN = SKIP_IN;
const PALETTE = { house: '#d8c9b4', apartment: '#e4e2dc', shop: '#d9cfc0', office: '#9fb0c0', public: '#d2c4b2', industry: '#b9b3a6', other: '#cfc8bc' };
/** Quiet runs the city at 45 frames a second. */
const POWER_PROFILE = { quietFps: 45 };
const QUALITY = { low: 800, medium: 1300, high: 2000 };
const ATTRIBUTION = '건물 buildings: 국토교통부 GIS건물통합정보 · 공공누리 제1유형(출처표시)';
const WATER = new THREE.Color('#3f74b3');
/** Roads are looked up by squares this wide (metres). */
const ROAD_CELL = 40;
/** A street edge standing more than this over the land is a retaining wall (granite blocks), not the slab's side. */
const CLIFF = 1.6;
/** How far past a street's edge the hillside is looked at for a retaining wall up. */
const UPHILL = 3;
/** The asphalt's colour in a junction's middle, whichever road draws it there. */
const JUNCTION_ASPHALT = new THREE.Color('#96989e');
/**
 * Street furniture is drawn only this near (m, to the nearest edge of its tile): past it a lamp post or a
 * garden wall is a hair's width on the screen. After dark the lamps' heads stay at any distance — the
 * rows of street lights over the city — only their poles go.
 */
const FURNITURE_FAR = { lamps: 450, walls: 600 };
export { ROAD_CELL };

/**
 * Kickrani (Seoul, for real): every building in the city at its true place and height,
 * from the national building register (public data, KOGL type 1), streamed
 * as map tiles while you fly over it or walk its streets.
 *
 * The world is the source's own grid in metres, moved so City Hall is the
 * origin: +X is east, −Z is north. The land (hills, and the Han where the
 * elevation model is level) and the main roads come from open data the
 * converter downloads; without them the ground is flat. Heights only shape
 * the ground: no elevation figure or coordinate is ever shown. Nothing here
 * is sent anywhere: districts you have visited are kept in this browser.
 */
export class SeoulGame {
  /** @param {HTMLElement} host @param {{ onClose?: () => void, base?: string }} [options] */
  constructor(host, { onClose = () => {}, base = './geo/seoul/', account = null } = {}) {
    this.account = account;
    this.host = host;
    this.onClose = onClose;
    this.base = base;
    this.origin = ORIGIN;
    this.tiles = new Map(); // key → { state, mesh?, foot?, place? }
    this.lands = new Map(); // key → { ground, roads? }: the land of every tile in view, built on or not
    this.queue = [];
    this.keys = new Set();
    this.mode = 'fly';
    this.pos = new THREE.Vector3(0, 260, 900);
    this.yaw = 0; // 0 looks north (−Z)
    this.pitch = -0.32;
    // The day goes by on its own: it starts at the time it is in Seoul now, and a whole day takes 24 minutes.
    const kst = new Date(Date.now() + 9 * 3600e3);
    this.hour = kst.getUTCHours() + kst.getUTCMinutes() / 60;
    this.quality = 'medium';
    this.visited = new Set();
    try {
      this.visited = new Set(JSON.parse(localStorage.getItem('gamory.seoul.visited') ?? '[]'));
      this.quality = localStorage.getItem('gamory.seoul.quality') ?? 'medium';
    } catch {
      /* private mode: nothing kept */
    }
    if (!QUALITY[this.quality]) this.quality = 'medium';
    window.seoul = this;
  }

  /* ----------------------------------------------------------------- open */

  async open() {
    this.root = el('div', 'seoul');
    this.root.tabIndex = -1;
    this.root.innerHTML = `
      <div class="seoul__stage" data-stage><canvas class="seoul__labels" data-labels></canvas></div>
      <header class="seoul__top">
        <div class="seoul__where"><b data-place>Seoul</b><small data-sub>서울특별시</small></div>
        <div class="seoul__stamps" data-stamps title="Districts you have visited"></div>
        <button type="button" class="seoul__x" data-close aria-label="Leave Kickrani">✕</button>
      </header>
      <div class="seoul__toast" data-toast role="status" aria-live="polite" hidden></div>
      <div class="seoul__msg" data-msg hidden></div>
      <aside class="seoul__places" data-places hidden></aside>
      <aside class="seoul__gfx" data-gfx hidden></aside>
      <footer class="seoul__bar">
        <div class="seoul__group">
          <button type="button" data-mode="fly" title="Fly over the city (F switches)">🛸 Fly</button>
          <button type="button" data-mode="walk" title="Walk the streets (F switches)">🚶 Walk</button>
          <button type="button" data-mode="drive" title="Drive: into the nearest car, or one brought to the road beside you">🚗 Drive</button>
          <button type="button" data-who title="Who you are on the street (V)">🧍</button>
          <button type="button" data-race title="Race bikes through real streets and alleys — alone against bots, or with up to four friends">🚲 Race</button>
          <button type="button" data-open-places title="Districts and tall buildings to go to (M)">🧭 Places</button>
          <button type="button" data-open-gfx title="Graphics: Quiet keeps your laptop cool (G)">⚙️ Graphics</button>
          <button type="button" data-help-button title="How to play (H)">❔ Help</button>
        </div>
        <span class="seoul__time" title="The time and weather in the city: they change by themselves"><span data-weather></span><span data-clock></span></span>
        <label class="seoul__quality">View<select data-quality aria-label="How far you can see"><option value="low">Near</option><option value="medium">Far</option><option value="high">Farthest</option></select></label>
        <span class="seoul__help" data-help></span>
      </footer>
      <button type="button" class="seoul__credits-btn" data-credits-open title="Who made the map, the models and the music">ⓒ Credits</button>
      <aside class="seoul__credits" data-credits hidden role="dialog" aria-label="Credits"></aside>`;
    this.host.append(this.root);
    const $ = (s) => this.root.querySelector(s);
    this.$ = $;
    $('[data-close]').addEventListener('click', () => this.close());
    for (const b of this.root.querySelectorAll('[data-mode]')) b.addEventListener('click', () => this.setMode(b.dataset.mode));
    $('[data-open-places]').addEventListener('click', () => this.togglePlaces());
    $('[data-open-gfx]').addEventListener('click', () => this.toggleGraphics());
    $('[data-credits-open]').addEventListener('click', () => this.toggleCredits());
    // How to play (H or I, the bar's ❔): the city stops drawing while it's up.
    this.help = new HelpPanel({
      host: this.root,
      id: 'seoul',
      table: CONTROLS,
      onOpen: () => {
        this.keys.clear();
        this.power?.setMenu('still');
      },
      onClose: () => {
        this.power?.setMenu('none');
        this.root.focus();
      }
    });
    $('[data-help-button]').addEventListener('click', () => this.help.open());
    $('[data-quality]').value = this.quality;
    $('[data-quality]').addEventListener('change', (e) => {
      this.quality = e.target.value;
      try {
        localStorage.setItem('gamory.seoul.quality', this.quality);
      } catch {
        /* private mode */
      }
      // The View list is the Graphics menu's draw distance too.
      const want = { low: 'near', medium: 'medium', high: 'far' }[this.quality];
      if (this.power && this.power.choices.distance !== want) this.power.set(setChoice(this.power.state, 'distance', want, POWER_PROFILE));
      this.root.focus();
    });
    this._scene($('[data-stage]'));
    this._showWeather();
    this._input($('[data-stage]'));
    this.street = new Street(this);
    this.street.whoButton = $('[data-who]');
    this.street.dress(this.street.who);
    $('[data-who]').addEventListener('click', () => this.street.switchPerson());
    this.race = new Race(this);
    $('[data-race]').addEventListener('click', () => this.race.menu());
    this.setMode('fly');
    this.setHour(this.hour);
    this._stamps();
    this.root.focus();
    this._last = performance.now();
    // Power: a capped loop (60, or 45 on Quiet), stopped in a hidden tab; the sun's shadows and AO on the menu.
    this.power = new PowerKit('seoul', { renderer: this.renderer, profile: POWER_PROFILE, features: { grass: false, ao: true, rays: false, shadows: true }, onChange: () => this.applyPower() });
    this.applyPower();
    // The soundtrack (docs/music.md): the course's orchestral track while racing, Lamplit Avenue driving at night; otherwise the
    // city is left to its own sounds (the engine, the horn). On/off and volume are in the Graphics panel.
    this.music = new GameMusic('seoul', { settle: 2.5, hold: 0 });
    this.power.start((ms, now) => this._frame(now));
    // The index says which tiles exist; without it the map was never converted.
    try {
      const r = await fetch(`${this.base}index.json`);
      if (!r.ok) throw new Error(String(r.status));
      this.index = await r.json();
      this.index.landmarks = (this.index.landmarks ?? []).map((l) => ({ ...l, wx: l.x - ORIGIN.x, wz: -(l.y - ORIGIN.y) }));
      // The land and the roads, if the converter had them: both are needed before anything is built on them.
      const bin = (name) => fetch(`${this.base}${name}`).then((x) => (x.ok ? x.arrayBuffer() : null)).catch(() => null);
      // (and the small streets round the bike courses, alleys.bin if converted: levelled with the roads they meet)
      const [terrain, roads, alleys] = await Promise.all([this.index.terrain ? bin('terrain.bin') : null, this.index.roads ? bin('roads.bin') : null, this.index.roads ? bin('alleys.bin') : null]);
      if (terrain) this._terrain(terrain);
      if (roads) this._roads(roads, alleys);
      if (this.terrain) {
        this.ground.visible = false;
        this.pos.y += this.groundAt(this.pos.x, this.pos.z);
      }
      this.skyline = new Skyline(this);
      // The credits (map, models, textures, music) are behind the Credits button: on the menus, the pause screen and in the city.
      this.creditOpts = { alleys: Boolean(this.alleyCount), terrain: Boolean(this.terrain) };
      this.ready = true;
      // Kickrani opens on its races; close the menu to fly, walk and drive the city.
      this.race.menu();
      this.help.openFirstTime();
    } catch {
      this._message('<b>Seoul\'s map isn\'t installed on this server yet.</b><br>Download 국토교통부 GIS건물통합정보 for 서울특별시 (file <code>AL_D010_11_…</code>, free, KOGL type 1) into <code>library/Seoul_Map.zip/</code> or <code>data/geo/seoul/</code>, then run <code>npm run geo:seoul</code> and open this again.');
    }
    return this;
  }

  /** Graphics: the draw distance is the View (how far tiles load: the streaming ring), people beyond it aren't drawn, bloom on or off. */
  applyPower() {
    const c = this.power.choices;
    const q = { near: 'low', medium: 'medium', far: 'high' }[c.distance];
    if (q !== this.quality) {
      this.quality = q;
      const sel = this.$?.('[data-quality]');
      if (sel) sel.value = q;
    }
    this.lifeFar = { near: 110, medium: 170, far: 200 }[c.distance];
    this.bloomOn = c.bloom;
    // The sun's shadows: off on the low tier; a smaller map on Near shadows. AO on the high tier only.
    const shadows = c.shadows !== 'off' && q !== 'low';
    if (shadows !== this.renderer.shadowMap.enabled) {
      this.renderer.shadowMap.enabled = shadows;
      this.sun.castShadow = shadows;
      this.scene.traverse((o) => o.material && (o.material.needsUpdate = true));
    }
    const size = c.shadows === 'full' && q === 'high' ? 2048 : 1024;
    if (this.sun.shadow.mapSize.x !== size) {
      this.sun.shadow.mapSize.set(size, size);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
    this.shadowBox = size > 1024 ? 90 : 60;
    if (this.gtao) this.gtao.enabled = Boolean(c.ao) && q === 'high';
    this.power.invalidate();
  }

  /**
   * The Credits panel (the corner button, or Credits on the race menu and pause screen): every
   * source with its site and licence, every CC BY model by name and author, and the music.
   */
  toggleCredits(open) {
    const box = this.$('[data-credits]');
    const show = open ?? box.hidden;
    box.hidden = !show;
    if (show) {
      const link = (url, text) => `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(text)}</a>`;
      box.innerHTML = `<header><b>Credits</b><button type="button" class="seoul__x" data-credits-close aria-label="Close the credits">✕</button></header>
        ${seoulCredits(this.creditOpts).map((c) => `<section><h4>${link(c.site, c.name)} <small>${link(c.licenceUrl, c.licence)}</small></h4><p>${esc(c.what)}</p>${c.items ? `<ul>${c.items.map((i) => `<li>${link(i.url, i.name)}${i.by ? ` by ${esc(i.by)}` : ''}</li>`).join('')}</ul>` : ''}</section>`).join('')}
        <section><h4>Music</h4><p data-music-credit>${musicCreditHtml('seoul', esc)}</p></section>
        <p class="seoul__credits-own">The plush riders, their scooters, the street trees, the shop signs and the city's shaders are made for the game. Full notices: docs/third-party.md.</p>`;
      box.querySelector('[data-credits-close]').addEventListener('click', () => this.toggleCredits(false));
    }
    this.root.focus();
  }

  /** The Graphics panel (G, or the bar's button). */
  toggleGraphics(open) {
    const box = this.$('[data-gfx]');
    const show = open ?? box.hidden;
    box.hidden = !show;
    if (show) box.replaceChildren(this.power.menu(), musicMenu());
    this.root.focus();
  }

  close() {
    this.music?.dispose();
    this.power?.dispose();
    this._resize?.disconnect();
    window.removeEventListener('keydown', this._down, true);
    window.removeEventListener('keyup', this._up, true);
    for (const t of this.tiles.values()) this._free(t);
    this.tiles.clear();
    for (const l of this.lands.values()) for (const m of [l.ground, l.roads, l.walks, l.trees, l.lamps, l.walls]) m?.geometry?.dispose();
    this.lands.clear();
    this.race?.dispose();
    this.street?.dispose();
    this.weather?.dispose();
    this.mist?.dispose();
    this.streetTrees?.dispose();
    this.nightLights?.dispose();
    this.life?.dispose();
    this.composer?.dispose();
    this.renderer?.dispose();
    this.root?.remove();
    if (window.seoul === this) delete window.seoul;
    this.onClose();
  }

  _message(html) {
    const m = this.$('[data-msg]');
    m.hidden = !html;
    m.innerHTML = html ?? '';
  }

  toast(text) {
    const t = this.$('[data-toast]');
    t.textContent = text;
    t.hidden = false;
    clearTimeout(this._toastT);
    this._toastT = setTimeout(() => (t.hidden = true), 3200);
  }

  /* ---------------------------------------------------------------- scene */

  _scene(stage) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    // AgX: film-like, keeps the signs' strong colours from going neon (render-quality.md §2).
    this.renderer.toneMapping = THREE.AgXToneMapping;
    this.renderer.toneMappingExposure = 1.25;
    // The sun's shadows, in a box round you (on where the Graphics choice allows: applyPower).
    this.renderer.shadowMap.enabled = false;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.canvas = this.renderer.domElement;
    this.canvas.className = 'seoul__canvas';
    stage.prepend(this.canvas);
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog('#b9d4ee', 400, 2200);
    this.camera = new THREE.PerspectiveCamera(58, 1, 1, 9000);
    this.hemi = new THREE.HemisphereLight('#dcecff', '#6a6458', 1.15);
    this.sun = new THREE.DirectionalLight('#fff3dc', 2.1);
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.06;
    this.sun.shadow.radius = 2;
    this.scene.add(this.hemi, this.sun, this.sun.target);
    // Weather: rain, storms, snow and fog, round the camera.
    this.weather = new Weather(this.scene);
    this.weather.auto = true;
    this.weather.onChange = () => this._showWeather();
    // (a fog bank's low mist over the street, round the camera)
    this.mist = new GroundMist(this.scene);
    for (const k of ['rain', 'snow', 'fog', 'wet', 'thick']) this.weather.level[k] = WEATHERS[this.weather.kind][k];
    // Bright windows, signs, lamps and headlights glow (bloom), most at night.
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    // Ambient occlusion (the shadow line in every window reveal, under signs and sills), on the high tier.
    this.gtao = new SolidGTAOPass(this.scene, this.camera, 640, 360);
    this.gtao.updateGtaoMaterial({ radius: 1.6, distanceExponent: 1.5, thickness: 2, scale: 1.2, samples: 12 });
    this.gtao.blendIntensity = 0.9;
    this.gtao.enabled = false;
    this.composer.addPass(this.gtao);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.45, 1.05);
    // (what the bloom spreads is capped: one pixel far hotter than the rest — a lamp's underside under its
    // own light, a glint off a car — flickering in and out as it crossed the pixel grid blew up into a
    // glare over half the screen for a frame. Bright things still glow; no single pixel floods.)
    const hp = this.bloom.materialHighPassFilter;
    hp.fragmentShader = hp.fragmentShader.replace('gl_FragColor = mix( outputColor, texel, alpha );', 'gl_FragColor = mix( outputColor, vec4( min( texel.rgb, vec3( 2.5 ) ), texel.a ), alpha );');
    hp.needsUpdate = true;
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.grade);
    // The ground: flat, with a faint block pattern so speed and distance can be felt.
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = '#93a08c';
    g.fillRect(0, 0, 128, 128);
    g.strokeStyle = 'rgba(255,255,255,0.10)';
    g.lineWidth = 2;
    g.strokeRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(60000 / 100, 60000 / 100);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(60000, 60000).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: tex }));
    this.scene.add(this.ground);
    // One material for every building: its colour per vertex, windows drawn by the shader.
    this.uniforms = { uNight: { value: 0 }, uWet: { value: 0 }, uSkyTop: { value: new THREE.Color('#5b8fd6') }, uSkyLow: { value: new THREE.Color('#bcd4ea') } };
    this.wind = { uTime: { value: 0 }, uWind: { value: 0.5 } };
    // Street trees: ginkgos and plane trees, instanced for the whole city (trees.js).
    this.streetTrees = new StreetTrees(this.scene, this.wind, texture);
    // The lights after dark (nightlights.js): lamps for real and as a field in the road's shader, a headlight.
    this.nightLights = new NightLights(this.scene);
    this.uniforms.uLamps = this.nightLights.field;
    this.material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    // The sky: deep overhead, hazy at the horizon, a glow round the sun.
    this.sky = skyDome(this.uniforms);
    this.scene.add(this.sky);
    this.signs = signAtlas();
    this.material.onBeforeCompile = (shader) => {
      shader.uniforms.uNight = this.uniforms.uNight;
      shader.uniforms.uSigns = { value: this.signs };
      shader.uniforms.uSkyTop = this.uniforms.uSkyTop;
      shader.uniforms.uSkyLow = this.uniforms.uSkyLow;
      // Near walls in real materials: red brick, small tiles, render (ambientCG, CC0).
      shader.uniforms.uBrick = { value: texture('Bricks105', 'Color') };
      shader.uniforms.uRender = { value: texture('Concrete034', 'Color') };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec3 aWall;\nattribute vec2 aKind;\nvarying vec3 vWall;\nvarying vec2 vKind;\nvarying vec3 vWorldN;\nvarying vec3 vWorldPos;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWall = aWall;\nvKind = aKind;\nvWorldN = normal;\nvWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uNight;\nuniform sampler2D uSigns;\nuniform sampler2D uBrick;\nuniform sampler2D uRender;\nuniform vec3 uSkyTop;\nuniform vec3 uSkyLow;\nvarying vec3 vWall;\nvarying vec2 vKind;\nvarying vec3 vWorldN;\nvarying vec3 vWorldPos;\nfloat seoulLit = 0.0;\nvec3 seoulGlow = vec3(0.0);\nfloat seoulHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }\nvec3 seoulRoom(vec2 f, vec3 Vt, float seed, float night, float lit) {\n  // Interior mapping: the window is the front of a room; follow the view ray in to its back wall, ceiling, floor or side.\n  vec3 v = normalize(Vt);\n  float tx = (v.x > 0.0 ? 1.0 - f.x : f.x) / max(1e-3, abs(v.x));\n  float ty = (v.y > 0.0 ? 1.0 - f.y : f.y) / max(1e-3, abs(v.y));\n  float tz = 0.85 / max(1e-3, v.z);\n  float t = min(min(tx, ty), tz);\n  vec3 h = vec3(f, 0.0) + v * t;\n  vec3 wallC = mix(vec3(0.78, 0.74, 0.68), vec3(0.62, 0.68, 0.74), step(0.5, seed));\n  vec3 col;\n  if (t == tz) {\n    col = wallC * (0.75 + 0.25 * h.y);\n    col = mix(col, vec3(0.32, 0.3, 0.3), step(0.22, h.y) * step(h.y, 0.34) * step(0.15, fract(h.x * 1.7 + seed)) * 0.8);\n  } else if (t == ty) {\n    if (v.y > 0.0) {\n      col = vec3(0.86, 0.86, 0.84);\n      float panel = step(0.55, fract(h.x * 2.0 + 0.25)) * step(0.5, fract(h.z * 2.4));\n      col += panel * lit * vec3(1.4, 1.3, 1.1);\n    } else col = vec3(0.4, 0.37, 0.34) * (0.8 + 0.4 * seed);\n  } else {\n    col = wallC * 0.82;\n  }\n  // Day: a room is darker than outside; night: unlit rooms dark, lit ones bright.\n  float bright = mix(0.42, mix(0.05, 1.15, lit), night);\n  return col * bright;\n}')
        .replace('#include <color_fragment>', `#include <color_fragment>
          if (vWall.x >= 0.0) {
            // What it is: 0 house · 1 apartment · 2 shop · 3 office · 4 public · 5 industry · 6 other; and how tall.
            float kind = vKind.x;
            float tall = vKind.y;
            float far = smoothstep(350.0, 1300.0, length(vViewPosition));
            // Glass towers: about half the tall offices (the rest stone with punched windows), and the very tallest.
            bool curtain = kind != 1.0 && kind != 0.0 && ((kind == 3.0 && tall > 22.0 && fract(vWall.z * 5.3) < 0.5) || tall > 90.0);
            bool flats = kind == 1.0;
            // Close up, the wall is a real material: the low red buildings brick, the grey-brown ones small
            // tiles, the rest render — its grain and colour, fading out with distance.
            float nearT = 1.0 - smoothstep(50.0, 240.0, length(vViewPosition));
            if (nearT > 0.0 && !curtain && tall < 25.0 && kind != 1.0) {
              float seedW = vWall.z;
              vec2 wuv = vec2(vWall.x, vWall.y);
              if (seedW < 0.2) {
                vec3 brick = texture2D(uBrick, wuv / 1.6).rgb;
                // (Until the texture is in, it samples black: leave the wall as it is.)
                diffuseColor.rgb = mix(diffuseColor.rgb, brick * vec3(1.18, 1.05, 1.0), nearT * 0.85 * step(0.03, brick.r + brick.g));
              } else if (seedW < 0.4) {
                vec3 tile = texture2D(uBrick, wuv / 0.7).rgb;
                float l = max(dot(tile, vec3(0.333)), 0.35 * step(dot(tile, vec3(0.333)), 0.01));
                diffuseColor.rgb *= mix(1.0, 0.55 + l * 1.3, nearT * 0.7);
              } else {
                float l = dot(texture2D(uRender, wuv / 3.0).rgb, vec3(0.333));
                l = l < 0.01 ? 0.45 : l;
                diffuseColor.rgb *= mix(1.0, 0.6 + l * 0.9, nearT * 0.6);
              }
            }
            float floorH = flats ? 2.8 : curtain ? 3.8 : 3.3;
            float bay = curtain ? 1.6 : flats ? 3.6 : 3.2;
            vec2 cell = vec2(vWall.x / bay, vWall.y / floorH);
            vec2 f = fract(cell);
            vec2 id = floor(cell);
            float r = seoulHash(id + vWall.z * 31.0);
            // Glass: the sky in it by day (lighter higher up), dark at night.
            float tint = fract(vWall.z * 13.7);
            vec3 tone = tint < 0.3 ? vec3(0.1, 0.17, 0.25) : tint < 0.5 ? vec3(0.1, 0.19, 0.19) : tint < 0.8 ? vec3(0.09, 0.11, 0.14) : vec3(0.17, 0.14, 0.11);
            // Glass reflects: the sky above, the street and the buildings across it below the horizon,
            // more of it at a glancing angle — what makes a glass tower look like glass.
            vec3 V = normalize(vWorldPos - cameraPosition);
            vec3 N = normalize(vWorldN);
            vec3 Rf = reflect(V, N);
            float fres = 0.18 + 0.82 * pow(1.0 - clamp(dot(-V, N), 0.0, 1.0), 3.0);
            float across = mix(seoulHash(vec2(floor(atan(Rf.z, Rf.x) * 7.0), 3.0)), 0.5, 1.0 - far * 0.0) * 0.6 + 0.2;
            vec3 city = mix(uSkyLow * 0.45, vec3(0.36, 0.35, 0.33), across) * (0.6 + 0.4 * (1.0 - uNight));
            float cityTop = 0.03 + 0.1 * across;
            vec3 refl = mix(city, mix(uSkyLow, uSkyTop, sqrt(clamp((Rf.y - cityTop) / (1.0 - cityTop), 0.0, 1.0))), smoothstep(cityTop - 0.03, cityTop + 0.03, Rf.y));
            vec3 glass = mix(tone, refl, fres * (curtain ? 0.8 : 0.6));
            glass = mix(glass, vec3(0.04, 0.05, 0.08) + refl * 0.15, uNight * 0.85);
            // Near, the glass has rooms behind it (interior mapping), lit or not, under the reflection.
            vec3 Tw = normalize(cross(vec3(0.0, 1.0, 0.0), N));
            vec3 Vt = vec3(dot(V, Tw), dot(V, vec3(0.0, 1.0, 0.0)), max(0.05, dot(V, -N)));
            float roomNear = (1.0 - far) * (1.0 - smoothstep(120.0, 420.0, length(vViewPosition)));
            float roomLit = step(1.0 - (0.25 + 0.3 * fract(vWall.z * 7.3 + 0.35)), r);
            vec3 room = seoulRoom(f, Vt, fract(r * 7.1), uNight, roomLit);
            glass = mix(glass, mix(room * mix(vec3(1.0), tone * 4.0, 0.35), refl, fres * (curtain ? 0.75 : 0.55)), roomNear);
            float win = 0.0;
            bool office = !curtain && !flats && kind != 0.0 && tall >= 15.0;
            // The top: a plain parapet band, no windows.
            float parapet = step(tall - 1.8, vWall.y);
            if (curtain) {
              // A curtain wall: glass with thin mullions and a band at each floor; each pane a touch different.
              bool fins = fract(vWall.z * 3.1) < 0.5;
              float mull = fins ? step(0.16, f.x) * step(0.05, f.y) : step(0.05, f.x) * step(0.12, f.y);
              win = mull * (1.0 - parapet);
              vec3 pane = glass * (0.92 + 0.12 * r * (1.0 - far)) * (fins ? vec3(0.78, 0.85, 1.0) : vec3(1.0));
              if (fins) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.9, 0.88), 0.85);
              // Mullions and floor bands in aluminium, a little of the building's own colour in them.
              diffuseColor.rgb = mix(mix(vec3(0.6, 0.62, 0.65), diffuseColor.rgb, 0.3) * 0.85, pane, win * 0.96);
            } else if (flats) {
              // Flats: a long window band with a pale balcony rail below it on every floor.
              win = step(0.08, f.x) * step(f.x, 0.92) * step(0.38, f.y) * step(f.y, 0.86) * (1.0 - parapet);
              float rail = step(0.3, f.y) * step(f.y, 0.36);
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.92, 0.88), 0.55);
              diffuseColor.rgb = mix(diffuseColor.rgb, glass, win * 0.85 * (1.0 - far));
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.98), rail * 0.6 * (1.0 - far));
            } else if (office) {
              // An office tower in stone or precast: rows and rows of small punched windows, 1.5 m apart.
              vec2 oc = vec2(vWall.x / 1.55, vWall.y / 3.6);
              vec2 of = fract(oc);
              id = floor(oc);
              r = seoulHash(id + vWall.z * 31.0);
              win = step(0.2, of.x) * step(of.x, 0.8) * step(0.3, of.y) * step(of.y, 0.84) * (1.0 - parapet);
              // A lintel's shadow on the glass, a sill's light below it.
              float sill = step(0.24, of.y) * step(of.y, 0.3) * step(0.18, of.x) * step(of.x, 0.82);
              diffuseColor.rgb = mix(diffuseColor.rgb, glass * (1.0 - 0.35 * step(0.76, of.y)), win * mix(0.95, 0.55, far));
              diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.18, sill * (1.0 - far));
              f = of;
            } else {
              win = step(0.2, f.x) * step(f.x, 0.8) * step(0.3, f.y) * step(f.y, 0.78) * (1.0 - parapet);
              diffuseColor.rgb = mix(diffuseColor.rgb, glass, win * 0.8 * (1.0 - far));
            }
            diffuseColor.rgb *= 1.0 + 0.07 * parapet;
            // A big screen on some tall stone towers, as Seoul's main streets have: a poster by day, lit at night.
            if (office && tall > 45.0 && vWall.z < 0.3) {
              float face = floor((vWall.x - 1000.0) / 26.0);
              vec2 bp = vec2(fract((vWall.x - 1000.0) / 26.0), (vWall.y - tall * 0.38) / (tall * 0.22));
              if (seoulHash(vec2(face, vWall.z * 71.0)) < 0.35 && bp.x > 0.2 && bp.x < 0.72 && bp.y > 0.0 && bp.y < 1.0) {
                float pick = floor(seoulHash(vec2(face, vWall.z * 13.0)) * 16.0);
                vec2 uv = vec2((mod(pick, 4.0) + (bp.x - 0.2) / 0.52) / 4.0, (floor(pick / 4.0) + 1.0 - bp.y) / 4.0);
                vec3 ad = texture2D(uSigns, uv).rgb;
                float frame = step(0.03, (bp.x - 0.2) / 0.52) * step((bp.x - 0.2) / 0.52, 0.97) * step(0.03, bp.y) * step(bp.y, 0.97);
                diffuseColor.rgb = mix(vec3(0.1), ad, frame);
                seoulGlow += ad * frame * (0.12 + uNight * 0.6);
                win = 0.0;
              }
            }
            // Depth: a slab edge at every floor, a shadow under each lintel, grime low down.
            if (!curtain) {
              diffuseColor.rgb *= 1.0 - 0.18 * step(f.y, 0.06) * (1.0 - parapet);
              diffuseColor.rgb *= 1.0 - 0.35 * win * step(flats ? 0.76 : 0.68, f.y);
              diffuseColor.rgb *= mix(0.97, 1.03, step(0.5, fract(id.x * 0.25)));
            }
            diffuseColor.rgb *= mix(0.78, 1.0, smoothstep(0.0, 14.0, vWall.y));
            // Lit windows at night: one in five to two in five, mostly warm, a few cool or TV-blue, dimmer far off.
            float on = step(1.0 - (0.2 + 0.22 * fract(vWall.z * 7.3 + 0.35)), r);
            float hue = seoulHash(id * 1.7 + 3.1);
            vec3 warm = hue < 0.62 ? vec3(1.0, 0.72, 0.42) : hue < 0.85 ? vec3(1.0, 0.86, 0.66) : hue < 0.95 ? vec3(0.7, 0.82, 1.0) : vec3(0.55, 0.65, 1.0);
            float lamp = 0.55 + 0.45 * seoulHash(id + 9.0);
            // The window's lit glass is brightest in the middle (a lamp in the room, curtains at the sides).
            float inner = win * (0.6 + 0.4 * (1.0 - abs(f.x - 0.5) * 2.0));
            seoulGlow += warm * uNight * mix(inner * on * lamp, 0.05, far) * 0.42;
            // Street level, far off: shop glass on the ground floor, lit warm at night, some shut. (No
            // signs out here: near the course facades.js puts each shop's own sign over it.)
            bool street = (kind == 2.0 || kind == 6.0 || kind == 3.0 || (kind == 0.0 && vWall.z > 0.55)) && vWall.y < 3.3 && far < 0.9;
            if (street) {
              float pane = step(0.06, fract(vWall.x / 2.4)) * step(0.15, vWall.y / 3.3);
              float open = step(0.3, seoulHash(vec2(floor(vWall.x / 7.0), vWall.z * 53.0)));
              diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.12, 0.14, 0.16), mix(vec3(0.32, 0.33, 0.35), vec3(0.45, 0.38, 0.28), open), uNight), pane * 0.9);
              seoulGlow += vec3(1.0, 0.8, 0.58) * pane * uNight * open * 0.28;
            }
            seoulLit = 0.0;
          } else {
            // A roof: darker, flatter.
            diffuseColor.rgb *= 0.85;
          }`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += seoulGlow;');
    };
    this.buildings = new THREE.Group();
    this.scene.add(this.buildings);
    this.labels = this.root.querySelector('[data-labels]');
    this.lctx = this.labels.getContext('2d');
    const fit = () => {
      if (!this.renderer) return;
      const w = stage.clientWidth;
      const h = stage.clientHeight;
      this.renderer.setSize(w, h, false);
      this.composer?.setSize(w, h);
      this.camera.aspect = w / Math.max(1, h);
      this.camera.updateProjectionMatrix();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      this.labels.width = Math.round(w * dpr);
      this.labels.height = Math.round(h * dpr);
      this.size = { w, h, dpr };
    };
    this._resize = new ResizeObserver(fit);
    this._resize.observe(stage);
    fit();
  }

  /** The hour, 0–24: where the sun is, the sky's colour, and whether windows are lit. */
  setHour(hour) {
    this.hour = ((hour % 24) + 24) % 24;
    const day = Math.max(0, Math.sin(((this.hour - 6) / 12) * Math.PI)); // 0 at 6 and 18, 1 at noon
    const night = 1 - Math.min(1, day * 2.4);
    const dusk = day > 0 ? Math.max(0, 1 - Math.abs(day - 0.18) * 5) : 0; // only while the sun is low, not all night
    // The blue hour: the sun just down or just up, the sky a clear deep blue (BLDG_5), not grey.
    const s = Math.sin(((this.hour - 6) / 12) * Math.PI);
    const blue = Math.max(0, 1 - Math.abs(s - 0.02) * 6);
    // The horizon's colour (the dome deepens it overhead): hazy blue by day, warm at golden hour, deep blue at dusk.
    const sky = new THREE.Color('#0b1226').lerp(new THREE.Color('#9cc4ea'), Math.min(1, day * 3.5)).lerp(new THREE.Color('#f4b070'), dusk * 0.5 * (1 - blue)).lerp(new THREE.Color('#7d93c4'), blue * 0.8);
    this.skyBase = sky.clone();
    this.scene.background = sky;
    this.scene.fog.color.copy(sky);
    const a = ((this.hour - 6) / 12) * Math.PI;
    // A Seoul sun: about 45° up at noon (between winter's 29° and summer's 76°), low and long-shadowed late on.
    this.sunDir = new THREE.Vector3(Math.cos(a) * 0.85, Math.max(0.1, Math.sin(a) * 0.82), 0.5).normalize();
    // Sunlight several times the sky's light, so shadows read; warm and still strong at golden hour.
    // At night: a little cold moonlight, the city lit by its own windows, signs and lamps.
    this.sun.intensity = 0.08 + 3.1 * Math.min(1, day * 3) ** 0.7;
    this.sun.color.set('#fff1d8').lerp(new THREE.Color('#ffa055'), dusk).lerp(new THREE.Color('#9fb4ff'), Math.max(0, (night - 0.6) / 0.4) * 0.7);
    this.hemi.intensity = 0.14 + 0.62 * Math.sqrt(day) + night * 0.12;
    // Shade is lit by the blue sky: cooler as the sun gets low and warm (golden hour's blue shadows).
    this.hemi.color.set('#dcecff').lerp(new THREE.Color('#8fb0e6'), dusk * 0.8).lerp(new THREE.Color('#9db0e0'), night * 0.6);
    // Night lifted a little: the shadows a deep blue, not black; the exposure a touch up.
    if (this.grade) this.grade.uniforms.uLift.value = night * 0.045;
    this.renderer.toneMappingExposure = 1.25 + night * 0.2;
    this.hemi.groundColor.set('#6a6458').lerp(new THREE.Color('#7a5a44'), dusk * 0.6);
    this.hemiBase = this.hemi.intensity;
    this.sunBase = this.sun.intensity;
    this.uniforms.uNight.value = night;
    if (this.sky) {
      const u = this.sky.userData.u;
      u.uSunDir.value.copy(this.sunDir);
      u.uSunCol.value.copy(this.sun.color);
      u.uDusk.value = Math.max(dusk * (1 - blue), blue * 0.35);
    }
    if (this.lampMat) this.lampMat.emissiveIntensity = night * 3;
    this.ground.material.color.setScalar(0.5 + Math.min(1, day * 1.6) * 0.7);
    const h = Math.floor(this.hour);
    this.$('[data-clock]').textContent = `${String(h).padStart(2, '0')}:${String(Math.round((this.hour - h) * 60)).padStart(2, '0')}`;
  }

  /* ---------------------------------------------------------------- tiles */

  /** Load what is near, drop what is far: called every frame, does a little each time. */
  _stream() {
    if (!this.ready) return;
    const reach = QUALITY[this.quality] + (this.mode === 'fly' ? Math.min(1200, this.pos.y * 1.2) : 0);
    const [ctx, cty] = tileOf(this.pos.x + ORIGIN.x, -this.pos.z + ORIGIN.y);
    const span = Math.ceil(reach / TILE);
    const want = new Map();
    const land = new Map();
    for (let dx = -span; dx <= span; dx++) {
      for (let dy = -span; dy <= span; dy++) {
        const d = Math.hypot(dx, dy) * TILE;
        const key = tileKey(ctx + dx, cty + dy);
        if (d > reach) continue;
        if (this.index.tiles[key]) want.set(key, d);
        if (this.terrain) land.set(key, d);
      }
    }
    // The land of every tile in view (hills and water have no buildings): a few a frame, nearest first.
    for (const [key, l] of this.lands) {
      if (land.has(key)) continue;
      this._freeLand(l);
      this.lands.delete(key);
    }
    let made = 0;
    for (const [key] of [...land].filter(([k]) => !this.lands.has(k)).sort((a, b) => a[1] - b[1])) {
      if (made++ >= 6) break;
      this.lands.set(key, this._land(key));
    }
    this._furniture();
    for (const [key, t] of this.tiles) {
      if (want.has(key)) continue;
      this._free(t);
      this.tiles.delete(key);
    }
    const fogK = this.weather?.level.fog ?? 1;
    // Aerial haze from a couple of hundred metres (BLDG_1: the far towers blue-grey), farther up high.
    const lift = Math.max(0, this.camera.position.y - (this.groundAt?.(this.camera.position.x, this.camera.position.z) ?? 0));
    const fr = fogRange(reach, fogK, this.weather?.level.thick ?? 0, lift, this.uniforms?.uNight.value ?? 0);
    this.scene.fog.near = fr.near;
    this.scene.fog.far = fr.far;
    this.camera.far = reach * 1.6 + 2000;
    this.camera.updateProjectionMatrix();
    // Nearest first, a few fetches at a time.
    const missing = [...want].filter(([key]) => !this.tiles.has(key)).sort((a, b) => a[1] - b[1]);
    let loading = [...this.tiles.values()].filter((t) => t.state === 'loading').length;
    for (const [key] of missing) {
      if (loading >= 6) break;
      loading++;
      const t = { key, state: 'loading' };
      this.tiles.set(key, t);
      fetch(`${this.base}${key}.bin`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status))))).then((buf) => {
        if (this.tiles.get(key) !== t) return;
        t.data = decodeTile(new Uint8Array(buf));
        t.state = 'fetched';
      }).catch(() => {
        t.state = 'failed';
      });
    }
    // Building a tile's mesh takes a moment: one a frame, the nearest first.
    const ready = [...this.tiles.values()].filter((t) => t.state === 'fetched').sort((a, b) => (want.get(a.key) ?? 0) - (want.get(b.key) ?? 0))[0];
    if (ready) this._build(ready);
    this.loadingCount = missing.length + (ready ? 1 : 0);
  }

  /** Lamp posts and garden walls only near (FURNITURE_FAR); lamp heads everywhere after dark. */
  _furniture() {
    const cam = this.camera.position;
    const night = (this.uniforms?.uNight.value ?? 0) > 0.05;
    for (const [key, l] of this.lands) {
      if (!l.lamps && !l.walls) continue;
      const [tx, ty] = key.split('_').map(Number);
      const x0 = tx * TILE - ORIGIN.x;
      const z1 = -(ty * TILE - ORIGIN.y);
      // (to the nearest point of the tile's square)
      const d = Math.hypot(Math.max(x0 - cam.x, 0, cam.x - (x0 + TILE)), Math.max(z1 - TILE - cam.z, 0, cam.z - z1));
      if (l.lamps) {
        const [poles, heads] = l.lamps.children;
        poles.visible = d < FURNITURE_FAR.lamps;
        if (heads) heads.visible = poles.visible || night;
      }
      if (l.walls) l.walls.visible = d < FURNITURE_FAR.walls;
    }
  }

  /** Take a tile's land down: its ground, roads, pavements, kerbs, trees and lamps (and what they told surfaceAt). */
  _freeLand(l) {
    for (const m of [l.ground, l.roads, l.walks, l.trees, l.lamps, l.walls, l.retain]) {
      if (!m) continue;
      if (m.userData.treeId != null) this.streetTrees.remove(m.userData.treeId);
      if (m.userData.lampId != null) this.nightLights.remove(m.userData.lampId);
      this.scene.remove(m);
      // Trees and lamps share their shapes across tiles: free only their own instance data.
      if (m.isInstancedMesh) m.dispose();
      else if (m.isGroup) m.children.forEach((c) => c.dispose?.());
      else m.geometry.dispose();
      for (const [hash, owned] of [[this.roadHash, m.userData.owned], [this.walkHash, m.userData.walkOwned]]) {
        for (const [cell, seg] of owned ?? []) {
          const list = hash?.get(cell);
          const at = list?.indexOf(seg) ?? -1;
          if (at >= 0) list.splice(at, 1);
        }
      }
    }
  }

  /**
   * A race's golmok (lines of [x, z, width, class] points — its course's small streets and its short
   * cuts): where one runs across a road's pavement, the pavement there is a dropped kerb — flush with
   * the road for the alley's width, ramping up to kerb height either side — so the alley's mouth is
   * one surface from the road into the alley, no step, no kerb across it. Lands already built where
   * they cross are built again. `null` puts the kerbs back.
   */
  setMouths(lines) {
    // (each stretch of a line with a small street at either end: the one into the road too)
    const small = (p) => (p[3] ?? 4) >= 5 || (p[2] ?? 8) < 7.5;
    this.mouthLines = [];
    for (const pts of lines ?? []) for (let j = 1; j < pts.length; j++) if (small(pts[j - 1]) || small(pts[j])) this.mouthLines.push([pts[j - 1], pts[j]]);
    const box = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity };
    for (const line of this.mouthLines) for (const [x, z] of line) Object.assign(box, { x0: Math.min(box.x0, x), x1: Math.max(box.x1, x), z0: Math.min(box.z0, z), z1: Math.max(box.z1, z) });
    for (const was of [this._mouthBox, box]) {
      if (!was || !Number.isFinite(was.x0)) continue;
      for (const [key, l] of [...this.lands]) {
        const [tx, ty] = key.split('_').map(Number);
        const x0 = tx * TILE - ORIGIN.x;
        const z1 = -(ty * TILE - ORIGIN.y);
        if (x0 > was.x1 + 30 || x0 + TILE < was.x0 - 30 || z1 - TILE > was.z1 + 30 || z1 < was.z0 - 30) continue;
        this._freeLand(l);
        this.lands.set(key, this._land(key));
      }
    }
    this._mouthBox = box;
  }

  /**
   * Where the alley mouths cut a road's pavements: for each side (−1 left, +1 right) the stretches
   * (metres along the road's line, from its first point) where the kerb is dropped.
   */
  _mouthDrops(line, half) {
    const drops = { '-1': [], 1: [] };
    const small = (p) => (p[3] ?? 4) >= 5 || (p[2] ?? 8) < 7.5;
    if (!this.mouthLines?.length || line.length < 2) return drops;
    let x0 = Infinity;
    let x1 = -Infinity;
    let z0 = Infinity;
    let z1 = -Infinity;
    for (const [x, z] of line) {
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      z0 = Math.min(z0, z);
      z1 = Math.max(z1, z);
    }
    const pad = half + 6;
    const cross = (ax, az, bx, bz, cx, cz, dx, dz) => {
      const rx = bx - ax;
      const rz = bz - az;
      const sx = dx - cx;
      const sz = dz - cz;
      const den = rx * sz - rz * sx;
      if (Math.abs(den) < 1e-9) return null;
      const t = ((cx - ax) * sz - (cz - az) * sx) / den;
      const u = ((cx - ax) * rz - (cz - az) * rx) / den;
      // (the road's side a little past each end of its stretch: round a bend, the two sides' stretches don't meet)
      const e = 1.5 / (Math.hypot(rx, rz) || 1);
      return t >= -e && t <= 1 + e && u >= 0 && u <= 1 ? { t, u, sin: Math.abs(den) / (Math.hypot(rx, rz) * Math.hypot(sx, sz)) } : null;
    };
    let along = 0;
    for (let i = 1; i < line.length; i++) {
      const [ax, az] = line[i - 1];
      const [bx, bz] = line[i];
      const len = Math.hypot(bx - ax, bz - az) || 1e-6;
      const nx = (bz - az) / len; // right of a→b (as _roadMesh's right side)
      const nz = -(bx - ax) / len;
      for (const pts of this.mouthLines) {
        for (let j = 1; j < pts.length; j++) {
          const p = pts[j - 1];
          const q = pts[j];
          if (Math.max(p[0], q[0]) < x0 - pad || Math.min(p[0], q[0]) > x1 + pad || Math.max(p[1], q[1]) < z0 - pad || Math.min(p[1], q[1]) > z1 + pad) continue;
          const w = Math.min(small(p) ? p[2] ?? 4 : 99, small(q) ? q[2] ?? 4 : 99);
          for (const side of [-1, 1]) {
            // the alley's line across the kerb's line, or across the pavement's back edge
            for (const off of [half, half + 1.5, half + 3]) {
              const hit = cross(ax + nx * off * side, az + nz * off * side, bx + nx * off * side, bz + nz * off * side, p[0], p[1], q[0], q[1]);
              if (!hit) continue;
              const at = along + hit.t * len;
              const reach = Math.min(2.5, 1 / Math.max(0.4, hit.sin)) * (w / 2) + 0.8;
              drops[side].push([at - reach, at + reach]);
              break;
            }
          }
        }
      }
      along += len;
    }
    return drops;
  }

  _free(t) {
    if (t.mesh) {
      this.buildings.remove(t.mesh);
      t.mesh.geometry.dispose();
    }
    t.mesh = null;
    t.foot = null;
    t.data = null;
  }

  /** A tile's buildings as one mesh: walls and flat roofs, a colour each, and where its windows go. */
  _build(t) {
    const [tx, ty] = t.key.split('_').map(Number);
    const ox = tx * TILE - ORIGIN.x;
    const oz = -(ty * TILE - ORIGIN.y);
    const pos = [];
    const nor = [];
    const col = [];
    const wall = [];
    const kinds = [];
    const foot = [];
    const color = new THREE.Color();
    const roof = new THREE.Color();
    let seedBase = (tx * 73856093) ^ (ty * 19349663);
    for (const b of t.data.buildings) {
      // (a landmark drawn by hand instead, always on the skyline: skyline.js)
      if (b.name && SKYLINE_SKIP.has(b.name)) continue;
      const n = b.ring.length / 2;
      const h = b.height;
      seedBase = (seedBase * 1664525 + 1013904223) | 0;
      const seed = ((seedBase >>> 8) & 0xffff) / 0xffff;
      color.set(PALETTE[USES[b.use]] ?? PALETTE.other).offsetHSL((seed - 0.5) * 0.04, (seed - 0.5) * 0.08, (seed - 0.5) * 0.16 - (h > 60 ? 0.05 : 0));
      // Low buildings: some brick-red, some stone, some grey render — not all one pale.
      // Office towers in stone and precast, as downtown's are: brown, beige, white, grey, sandstone, charcoal.
      if (h >= 20 && ['office', 'public', 'other', 'shop'].includes(USES[b.use])) color.set(['#8c6b55', '#c8b79f', '#e6e3dc', '#9aa1a8', '#b59a7e', '#6d727a', '#ddd6c8'][Math.floor(seed * 7)]).offsetHSL(0, 0, (seed * 7 % 1 - 0.5) * 0.06);
      else if (h < 25 && USES[b.use] !== 'apartment') color.lerp(new THREE.Color(['#a65a44', '#8c8478', '#b8b2a8', '#d9d2c4', '#6f6a66'][Math.floor(seed * 5)]), 0.55);
      roof.copy(color).multiplyScalar(0.8).lerp(new THREE.Color('#8a8f96'), 0.35);
      // World points: east is +X, north is −Z.
      const xs = new Float32Array(n);
      const zs = new Float32Array(n);
      let minx = Infinity;
      let maxx = -Infinity;
      let minz = Infinity;
      let maxz = -Infinity;
      for (let i = 0; i < n; i++) {
        xs[i] = ox + b.ring[i * 2];
        zs[i] = oz - b.ring[i * 2 + 1];
        minx = Math.min(minx, xs[i]);
        maxx = Math.max(maxx, xs[i]);
        minz = Math.min(minz, zs[i]);
        maxz = Math.max(maxz, zs[i]);
      }
      if (b.height < 10 && SKYLINE_SKIP_IN.some(([x0, z0, x1, z1]) => (minx + maxx) / 2 > x0 && (minx + maxx) / 2 < x1 && (minz + maxz) / 2 > z0 && (minz + maxz) / 2 < z1)) continue;
      if (SKYLINE_SKIP_AT.some(([sx, sz]) => Math.abs((minx + maxx) / 2 - sx) < 10 && Math.abs((minz + maxz) / 2 - sz) < 10 && maxx - minx < 60)) continue;
      // It stands on the land: its top is its height above the ground at its middle; its walls reach down to the lowest corner.
      let low = Infinity;
      for (let i = 0; i < n; i++) low = Math.min(low, this.groundAt(xs[i], zs[i]));
      const base = low - 1.5;
      const top = this.groundAt((minx + maxx) / 2, (minz + maxz) / 2) + b.height;
      // (base, top, kind, seed, where its walls' u starts and which way: for the near facades, facades.js)
      foot.push({ minx, maxx, minz, maxz, xs, zs, h: b.height, name: b.name, base, top, kind: Math.max(0, USES.indexOf(USES[b.use] ?? 'other')), seed, start: seed * 3.2, flip: 0 });
      const kind = Math.max(0, USES.indexOf(USES[b.use] ?? 'other'));
      let area = 0;
      for (let i = 0; i < n; i++) area += xs[i] * zs[(i + 1) % n] - xs[(i + 1) % n] * zs[i];
      const flip = area > 0 ? -1 : 1;
      foot.at(-1).flip = flip;
      let along = seed * 3.2;
      // Where its walls are in the tile's mesh (the near facades hide them: hideWalls).
      foot.at(-1).v0 = pos.length / 3;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const dx = xs[j] - xs[i];
        const dz = zs[j] - zs[i];
        const len = Math.hypot(dx, dz) || 1;
        // The ring runs counter-clockwise seen from above (north up), so this points outward.
        const nx = -dz / len;
        const nz = dx / len;
        const u0 = along * flip + 1000;
        const u1 = (along + len) * flip + 1000;
        along = u1;
        pos.push(xs[i], base, zs[i], xs[j], base, zs[j], xs[j], top, zs[j], xs[i], base, zs[i], xs[j], top, zs[j], xs[i], top, zs[i]);
        for (let k = 0; k < 6; k++) nor.push(nx, 0, nz);
        // Darker at the foot: a cheap shadow where walls meet the street.
        for (const top of [0, 0, 1, 0, 1, 1]) col.push(color.r * (top ? 1 : 0.78), color.g * (top ? 1 : 0.78), color.b * (top ? 1 : 0.78));
        wall.push(u0, 0, seed, u1, 0, seed, u1, h, seed, u0, 0, seed, u1, h, seed, u0, h, seed);
        for (let k = 0; k < 6; k++) kinds.push(kind, h);
      }
      foot.at(-1).v1 = pos.length / 3;
      const contour = [];
      for (let i = 0; i < n; i++) contour.push(new THREE.Vector2(xs[i], zs[i]));
      for (let [a, c, d] of THREE.ShapeUtils.triangulateShape(contour, [])) {
        // Facing the sky, whichever way the triangulation wound it (else the roof is lit from below).
        if ((zs[c] - zs[a]) * (xs[d] - xs[a]) - (xs[c] - xs[a]) * (zs[d] - zs[a]) < 0) [c, d] = [d, c];
        pos.push(xs[a], top, zs[a], xs[c], top, zs[c], xs[d], top, zs[d]);
        for (let k = 0; k < 3; k++) {
          nor.push(0, 1, 0);
          col.push(roof.r, roof.g, roof.b);
          wall.push(-1, 0, seed);
          kinds.push(kind, h);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setAttribute('aWall', new THREE.Float32BufferAttribute(wall, 3));
    geo.setAttribute('aKind', new THREE.Float32BufferAttribute(kinds, 2));
    geo.computeBoundingSphere();
    t.mesh = new THREE.Mesh(geo, this.material);
    t.mesh.castShadow = t.mesh.receiveShadow = true;
    this.buildings.add(t.mesh);
    t.foot = foot;
    t.place = t.data.place;
    t.count = t.data.buildings.length;
    t.data = null;
    t.state = 'ready';
  }

  /* ----------------------------------------------- the land, roads, a tower */

  /** Read terrain.bin: a grid of ground heights (and where there is water) over the whole city. */
  _terrain(buf) {
    const v = new DataView(buf);
    if (v.getUint32(0, true) !== 0x544f4553) return;
    const cols = v.getUint16(14, true);
    const rows = v.getUint16(16, true);
    this.terrain = {
      x0: v.getInt32(4, true) - ORIGIN.x, y0: v.getInt32(8, true) - ORIGIN.y, cell: v.getUint16(12, true), cols, rows,
      h: new Uint16Array(buf, 24, cols * rows), water: new Uint8Array(buf, 24 + cols * rows * 2, cols * rows)
    };
  }

  /** How high the ground is at a point, in the world's metres (0 everywhere without terrain). */
  groundAt(x, z) {
    const t = this.terrain;
    if (!t) return 0;
    const fx = Math.max(0, Math.min(t.cols - 1.001, (x - t.x0) / t.cell));
    const fy = Math.max(0, Math.min(t.rows - 1.001, (-z - t.y0) / t.cell));
    const i = Math.floor(fx);
    const j = Math.floor(fy);
    const u = fx - i;
    const w = fy - j;
    const at = (a, b) => t.h[b * t.cols + a];
    return (at(i, j) * (1 - u) * (1 - w) + at(i + 1, j) * u * (1 - w) + at(i, j + 1) * (1 - u) * w + at(i + 1, j + 1) * u * w) / 10;
  }

  /** Whether a point is on water (the Han, a stream, a lake). */
  waterAt(x, z) {
    const t = this.terrain;
    if (!t) return false;
    const i = Math.round((x - t.x0) / t.cell);
    const j = Math.round((-z - t.y0) / t.cell);
    return i >= 0 && j >= 0 && i < t.cols && j < t.rows && t.water[j * t.cols + i] === 1;
  }

  /** One tile's land: the ground as a mesh coloured by what it is, and the roads that cross it. */
  _land(key) {
    const [tx, ty] = key.split('_').map(Number);
    const t = this.terrain;
    const ox = tx * TILE - ORIGIN.x;
    const oy = ty * TILE - ORIGIN.y;
    const n = TILE / t.cell; // cells across
    const pos = [];
    const col = [];
    const idx = [];
    const c = new THREE.Color();
    const town = new THREE.Color('#8f8b85');
    const wood = new THREE.Color('#4f7d48');
    const rock = new THREE.Color('#8f8f86');
    for (let j = 0; j <= n; j++) {
      for (let i = 0; i <= n; i++) {
        const x = ox + i * t.cell;
        const y = oy + j * t.cell;
        const z = -y;
        const h = this.groundAt(x, z);
        pos.push(x, h, z);
        if (this.waterAt(x, z)) c.copy(WATER);
        else {
          // Steep or high is wooded hillside; the highest is bare rock; the rest is town.
          const slope = Math.hypot(this.groundAt(x + t.cell, z) - this.groundAt(x - t.cell, z), this.groundAt(x, z + t.cell) - this.groundAt(x, z - t.cell)) / (2 * t.cell);
          c.copy(town).lerp(wood, Math.min(1, Math.max(0, slope * 5 - 0.25) + Math.max(0, (h - 110) / 120)));
          if (h > 420) c.lerp(rock, Math.min(1, (h - 420) / 200));
        }
        col.push(c.r, c.g, c.b);
      }
    }
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const a = j * (n + 1) + i;
        idx.push(a, a + 1, a + n + 2, a, a + n + 2, a + n + 1);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    // Paving underfoot, tiled in the world's metres.
    const uv = [];
    for (let k = 0; k < pos.length; k += 3) uv.push(pos[k] / 5, pos[k + 2] / 5);
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    this.landMaterial ??= new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, map: texture('Concrete034', 'Color') });
    const ground = new THREE.Mesh(geo, this.landMaterial);
    this.scene.add(ground);
    const roads = this._roadMesh(key);
    return { ground, roads, ...(roads?.userData.street ?? {}) };
  }

  /**
   * Read roads.bin and sort every road into the tiles it crosses; level them all — with the small streets
   * (alleys.bin) that meet them — flat across, smooth along (roadLevel.js), and keep where each lies (`levelAt`).
   */
  _roads(buf, alleyBuf = null) {
    const all = readRoads(buf, ORIGIN);
    if (!all) return;
    const small = alleyBuf ? readAlleys(alleyBuf, ORIGIN) : [];
    // (an alley's point's key, as roads.bin's: where they share a point, the same)
    const head = new DataView(buf);
    const kx = head.getInt32(4, true);
    const ky = head.getInt32(8, true);
    const key = (x, z) => `${Math.round((x + ORIGIN.x - kx) * 10)}|${Math.round((-z + ORIGIN.y - ky) * 10)}`;
    this.roadTiles = new Map();
    for (const { road } of all) {
      // A road is listed with the tile it starts in (traffic, people, race courses).
      const first = tileKey(...tileOf(road.pts[0] + ORIGIN.x, -road.pts[1] + ORIGIN.y));
      if (!this.roadTiles.has(first)) this.roadTiles.set(first, []);
      this.roadTiles.get(first).push(road);
    }
    this.roadPieces = roadPieces(all, {
      water: (x, z) => this.waterAt(x, z),
      tile: (x, z) => tileKey(...tileOf(x + ORIGIN.x, -z + ORIGIN.y)),
      ground: this.terrain ? (x, z) => this.groundAt(x, z) : null,
      alleys: small,
      key
    });
    // Where every street lies (main roads and alleys alike), by 40 m cell: levelAt. (Stretches as 7 numbers
    // each in one array — ax, az, bx, bz, the level at each end, half the width — listed by cell.)
    let count = 0;
    for (const road of [...all.map((a) => a.road), ...small]) if (road.level) count += road.level.h.length - 1;
    const segs = (this.levelSegs = new Float32Array(count * 7));
    this.levelHash = new Map();
    let n = 0;
    for (const road of [...all.map((a) => a.road), ...small]) {
      const lv = road.level;
      if (!lv) continue;
      for (let i = 1; i < lv.h.length; i++, n++) {
        segs.set([lv.xz[i * 2 - 2], lv.xz[i * 2 - 1], lv.xz[i * 2], lv.xz[i * 2 + 1], lv.h[i - 1], lv.h[i], road.width / 2], n * 7);
        const cell = `${Math.floor((lv.xz[i * 2 - 2] + lv.xz[i * 2]) / 2 / ROAD_CELL)}_${Math.floor((lv.xz[i * 2 - 1] + lv.xz[i * 2 + 1]) / 2 / ROAD_CELL)}`;
        let at = this.levelHash.get(cell);
        if (!at) this.levelHash.set(cell, (at = []));
        at.push(n);
      }
    }
    // Every road's surface on the map, by 40 m cell, so trees, lamps and pavements keep off all of them —
    // a big road is two roads in the data, one each way, and what lines one must not stand on the other.
    // (each with the road it is of, and listed by its ends' points too: where the paint stops, markings.js)
    this.roadArea = new Map();
    this.roadEnds = new Map();
    const byEnd = (x, z, seg) => {
      const k = endKey(x, z);
      let at = this.roadEnds.get(k);
      if (!at) this.roadEnds.set(k, (at = []));
      at.push(seg);
    };
    for (const list of this.roadPieces.values()) {
      for (const r of list) {
        const half = r.width / 2;
        for (let i = 3; i < r.line.length; i += 3) {
          const seg = [r.line[i - 3], r.line[i - 2], r.line[i], r.line[i + 1], half, r.id, Boolean(r.bridge)];
          const cell = `${Math.floor((seg[0] + seg[2]) / 2 / ROAD_CELL)}_${Math.floor((seg[1] + seg[3]) / 2 / ROAD_CELL)}`;
          let at = this.roadArea.get(cell);
          if (!at) this.roadArea.set(cell, (at = []));
          at.push(seg);
          byEnd(seg[0], seg[1], seg);
          byEnd(seg[2], seg[3], seg);
        }
      }
    }
    if (small.length) this._alleys(small);
  }

  /**
   * The level the street at a point is laid at (roadLevel.js: flat across it, smooth along it) — the land's
   * height it lies over, its slab 0.9 m higher — or null off every street. Where two lie over each other (a
   * dual carriageway's two ways, a junction), the one whose middle is nearest; `from` (a height), the one
   * nearest it instead. `reach`: metres past a street's edge it still counts (its pavement).
   */
  levelAt(x, z, from = null, reach = 3) {
    if (!this.levelHash) return null;
    const cx = Math.floor(x / ROAD_CELL);
    const cz = Math.floor(z / ROAD_CELL);
    let best = null;
    let score = Infinity;
    for (let i = cx - 1; i <= cx + 1; i++) {
      for (let j = cz - 1; j <= cz + 1; j++) {
        for (const q of this.levelHash.get(`${i}_${j}`) ?? []) {
          const o = q * 7;
          const S = this.levelSegs;
          const ax = S[o];
          const az = S[o + 1];
          const bx = S[o + 2];
          const bz = S[o + 3];
          const ha = S[o + 4];
          const hb = S[o + 5];
          const half = S[o + 6];
          const dx = bx - ax;
          const dz = bz - az;
          const k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
          const d = Math.hypot(x - ax - dx * k, z - az - dz * k);
          if (d > half + reach) continue;
          const h = ha + (hb - ha) * k;
          // (on its surface before beside it; then by height, or by how near its middle)
          const s = (d > half ? 1000 : 0) + (from != null ? Math.abs(h + 0.9 - from) * 10 : 0) + d;
          if (s < score) {
            score = s;
            best = h;
          }
        }
      }
    }
    return best;
  }

  /** The level under a point if it is on (or by) a street, else the land's height: what heights there are measured from. */
  baseAt(x, z, from = null) {
    return this.levelAt(x, z, from) ?? this.groundAt(x, z);
  }

  /**
   * The small streets (alleys.bin): each listed with the tile it starts in, beside the
   * main roads, so the bike courses can be planned through them and people walk them.
   * They are not drawn with the city: the race lays the ones its course uses (golmok.js).
   */
  _alleys(list) {
    for (const road of list) {
      const key = tileKey(...tileOf(road.pts[0] + ORIGIN.x, -road.pts[1] + ORIGIN.y));
      if (!this.roadTiles.has(key)) this.roadTiles.set(key, []);
      this.roadTiles.get(key).push(road);
    }
    this.alleyCount = list.length;
  }

  /**
   * A race's own time and weather: the clock stops at `hour` and the weather is set (at
   * once, not eased in). `null` gives the city its own clock and changing weather back.
   */
  raceSky(hour, weather) {
    if (hour == null) {
      if (this.clockPaused) {
        this.clockPaused = false;
        if (this.weather) this.weather.auto = true;
      }
      return;
    }
    this.clockPaused = true;
    this.setHour(hour);
    if (this.weather && WEATHERS[weather]) {
      this.weather.auto = false;
      this.weather.set(weather);
      for (const k of ['rain', 'snow', 'fog', 'wet', 'thick']) this.weather.level[k] = WEATHERS[weather][k];
    }
    this._showWeather();
  }

  /** The road surfaces' stretches (roadArea) in the squares round a point. */
  _roadAreaNear(x, z) {
    const cx = Math.floor(x / ROAD_CELL);
    const cz = Math.floor(z / ROAD_CELL);
    const out = [];
    for (let i = cx - 1; i <= cx + 1; i++) for (let j = cz - 1; j <= cz + 1; j++) for (const s of this.roadArea?.get(`${i}_${j}`) ?? []) out.push(s);
    return out;
  }

  /** Whether a point is on any road's surface (with `margin` metres more each side). */
  onRoad(x, z, margin = 0) {
    if (!this.roadArea) return false;
    const cx = Math.floor(x / ROAD_CELL);
    const cz = Math.floor(z / ROAD_CELL);
    for (let i = cx - 1; i <= cx + 1; i++) {
      for (let j = cz - 1; j <= cz + 1; j++) {
        for (const [ax, az, bx, bz, half] of this.roadArea.get(`${i}_${j}`) ?? []) {
          const dx = bx - ax;
          const dz = bz - az;
          const k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
          if (Math.hypot(x - (ax + dx * k), z - (az + dz * k)) < half + margin) return true;
        }
      }
    }
    return false;
  }

  /** The roads drawn with a tile, as ribbons laid on the ground (lifted on bridges). */
  _roadMesh(key) {
    const list = this.roadPieces?.get(key);
    if (!list?.length) return null;
    const pos = [];
    const col = [];
    const paint = []; // per vertex: metres across from the middle, metres along, the road's width
    const junc = []; // per vertex: its middle in a junction (0/1), its strip's edge line in one, and how far into one each end of the road is
    const walk = []; // the pavements
    const walkA = []; // per pavement vertex: across (0 at the kerb, 1 at the building side), metres along, which side
    const wall = []; // the road's sides: kerbs, the slab's edge, bridge girders and parapets
    const wallCol = [];
    const retain = []; // retaining walls: down to the land where a hill road stands over it, up where the hill rises beside it
    const retainUV = [];
    const trees = [];
    const lamps = [];
    const c = new THREE.Color();
    const owned = [];
    const walkOwned = [];
    this.roadHash ??= new Map();
    for (const r of list) {
      // Points no more than 10 m apart, each with its deck height (worked out for the whole road network).
      let line = [];
      let eased = [];
      // (and the level each point lies at: roadLevel.js, flat across; without one, the land under its middle)
      let lv = [];
      for (let i = 0; i < r.line.length; i += 3) {
        line.push([r.line[i], r.line[i + 1]]);
        eased.push(r.line[i + 2]);
        lv.push(r.level ? r.level[i / 3] : this.groundAt(r.line[i], r.line[i + 1]));
      }
      // Alley mouths across its pavements (setMouths): a point at each end of each drop and its ramps,
      // and how high the kerb is at every point, each side.
      const drops = this._mouthDrops(line, r.width / 2);
      const RAMP = 0.9;
      const marks = [];
      for (const side of [-1, 1]) for (const [a, b] of drops[side]) marks.push(a - RAMP, a, b, b + RAMP);
      // (a point at each of these, metres along the line)
      const insert = (at) => {
        if (!at.length) return;
        const out = [line[0]];
        const outE = [eased[0]];
        const outL = [lv[0]];
        let acc = 0;
        for (let i = 1; i < line.length; i++) {
          const [ax, az] = line[i - 1];
          const [bx, bz] = line[i];
          const len = Math.hypot(bx - ax, bz - az) || 1e-6;
          for (const m of at.filter((v) => v > acc + 0.05 && v < acc + len - 0.05).sort((u, v) => u - v)) {
            const t = (m - acc) / len;
            out.push([ax + (bx - ax) * t, az + (bz - az) * t]);
            outE.push(eased[i - 1] + (eased[i] - eased[i - 1]) * t);
            outL.push(lv[i - 1] + (lv[i] - lv[i - 1]) * t);
          }
          out.push(line[i]);
          outE.push(eased[i]);
          outL.push(lv[i]);
          acc += len;
        }
        line = out;
        eased = outE;
        lv = outL;
      };
      insert(marks);
      // Where its paint stops (markings.js): its middle, its left edge line, its right, each inside another
      // road crossing it — a point where each changes, so the lines end there and not a stretch on.
      const runs = r.bridge ? [[0, Infinity, 0]] : paintRuns(line, r.width / 2, r.id, (x, z) => this._roadAreaNear(x, z), this.roadEnds);
      insert(runs.slice(1).map((q) => q[0]));
      const flagsAt = (a) => (runs.find((q) => a < q[1]) ?? runs[runs.length - 1])?.[2] ?? 0;
      // (a crossing and a stop line at a road's end are drawn back from the junction's edge, not its middle)
      const lineLen = runs.length ? runs[runs.length - 1][1] : 0;
      const startCut = (r.along ?? 0) < 0.5 && runs[0] && runs[0][2] & JC ? runs[0][1] : 0;
      const tail = runs[runs.length - 1];
      const endCut = r.total != null && Math.abs((r.along ?? 0) + lineLen - r.total) < 0.5 && tail && tail[2] & JC ? lineLen - tail[0] : 0;
      const kerbAt = (side, a) => {
        let k = 0;
        for (const [d0, d1] of drops[side]) k = Math.max(k, a >= d0 && a <= d1 ? 1 : a < d0 ? 1 - (d0 - a) / RAMP : 1 - (a - d1) / RAMP);
        return 0.14 * (1 - Math.max(0, Math.min(1, k)));
      };
      let localAlong = 0;
      c.set(r.cls <= 1 ? '#8c8e94' : '#9a9ca2');
      const half = r.width / 2;
      let prev = null;
      let last = null;
      let along = r.along ?? 0;
      let nextTree = Math.ceil(((r.along ?? 0) - 8) / 16) * 16 + 8;
      // A street is planted with one kind: ginkgos on most, plane trees on some (from where the road starts).
      const kind = Math.abs(Math.sin(r.line[0] * 0.0131 + r.line[1] * 0.0077) * 1000) % 1 < 0.62 ? 'ginkgo' : 'plane';
      const expressway = r.cls === 0;
      // For the paint: the road's length (crossings at its ends; none on a motorway or a bridge), negative if one way.
      const mark = (expressway || r.bridge ? 0.5 : r.total ?? 0.5) * (r.oneway ? -1 : 1);
      line.forEach(([x, z], i) => {
        const [nx, nz] = line[Math.min(line.length - 1, i + 1)];
        const [px, pz] = line[Math.max(0, i - 1)];
        const dx = nx - px;
        const dz = nz - pz;
        const len = Math.hypot(dx, dz) || 1;
        // Level from side to side, at its level (roadLevel.js): never tipped across with the hillside — where
        // the land falls away beside it, it stands on a retaining wall over the drop; where streets meet, they
        // meet on one flat plate.
        const y = lv[i] + 0.9 + eased[i];
        const edgeY = () => y;
        const left = [x - (dz / len) * half, 0, z + (dx / len) * half];
        const right = [x + (dz / len) * half, 0, z - (dx / len) * half];
        left[1] = edgeY(left[0], left[2]);
        right[1] = edgeY(right[0], right[2]);
        if (last) {
          along += Math.hypot(x - last[0], z - last[2]);
          localAlong += Math.hypot(x - last[0], z - last[2]);
        }
        // The pavement each side: a step up, a paving strip 3 m wide (not on an expressway or a bridge) —
        // dropped flush with the road across an alley's mouth.
        const onBridge = eased[i] > 1;
        const kerb = 0.14;
        const kL = kerbAt(-1, localAlong);
        const kR = kerbAt(1, localAlong);
        const outL = [x - (dz / len) * (half + 3), 0, z + (dx / len) * (half + 3)];
        const outR = [x + (dz / len) * (half + 3), 0, z - (dx / len) * (half + 3)];
        outL[1] = edgeY(outL[0], outL[2]) + kL;
        outR[1] = edgeY(outR[0], outR[2]) + kR;
        const inL = [left[0], left[1] + kL, left[2]];
        const inR = [right[0], right[1] + kR, right[2]];
        if (prev) {
          // (two strips, either side of the middle line: the ground under a wide road isn't a plane)
          const mid = [x, y, z];
          pos.push(...prev.left, ...prev.mid, ...mid, ...prev.left, ...mid, ...left);
          pos.push(...prev.mid, ...prev.right, ...right, ...prev.mid, ...right, ...mid);
          // (in a junction's middle, the asphalt is the same whichever road draws it: where two lie over each
          // other on a hill, neither shows through the other)
          const fl = flagsAt((prev.local + localAlong) / 2);
          const tone = fl & JC ? JUNCTION_ASPHALT : c;
          for (let k = 0; k < 12; k++) col.push(tone.r, tone.g, tone.b);
          for (let k = 0; k < 6; k++) junc.push(fl & JC ? 1 : 0, fl & JL ? 1 : 0, startCut, endCut);
          for (let k = 0; k < 6; k++) junc.push(fl & JC ? 1 : 0, fl & JR ? 1 : 0, startCut, endCut);
          const a0 = prev.along;
          for (const [o, v] of [[-half, a0], [0, a0], [0, along], [-half, a0], [0, along], [-half, along], [0, a0], [half, a0], [half, along], [0, a0], [half, along], [0, along]]) paint.push(o, v, r.width, mark);
          // (Not where it would lie across another road: the other carriageway, a crossing. Cut where it
          // meets one, not left out for the whole stretch: a whole stretch left out at a junction was a
          // hole a rider cutting the corner dropped into; one left in lay over the crossing road, a step
          // up in the middle of the junction.)
          const paved = !expressway && !onBridge && !prev.bridge;
          const lerp3 = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
          const n = paved ? Math.max(1, Math.ceil(Math.hypot(x - last[0], z - last[2]) / 1.5)) : 0;
          const runsOf = (pIn, inn, pOut, out) => {
            const runs = [];
            let from = null;
            for (let q = 0; q <= n; q++) {
              const t = q / n;
              const a = lerp3(pIn, inn, t);
              const b = lerp3(pOut, out, t);
              const clear = !this.onRoad(b[0], b[2]) && !this.onRoad((a[0] + b[0]) / 2, (a[2] + b[2]) / 2, -0.5) && !this.onRoad(a[0] * 0.8 + b[0] * 0.2, a[2] * 0.8 + b[2] * 0.2, -0.5);
              if (clear && from == null) from = t;
              if ((!clear || q === n) && from != null) {
                const to = clear ? t : (q - 1) / n;
                if (to - from > 1e-6) runs.push([from, to]);
                from = null;
              }
            }
            return runs;
          };
          const sides = paved
            ? [
                { side: -1, pe: prev.left, e: left, pIn: prev.inL, inn: inL, po: prev.outL, oo: outL, seed: r.line[0] * 0.37 + 1 },
                { side: 1, pe: prev.right, e: right, pIn: prev.inR, inn: inR, po: prev.outR, oo: outR, seed: r.line[1] * 0.41 + 2 }
              ]
            : [];
          for (const sd of sides) sd.runs = runsOf(sd.pIn, sd.inn, sd.po, sd.oo);
          for (const sd of sides) {
            for (const [t0, t1] of sd.runs) {
              const i0 = lerp3(sd.pIn, sd.inn, t0);
              const i1 = lerp3(sd.pIn, sd.inn, t1);
              const o0 = lerp3(sd.po, sd.oo, t0);
              const o1 = lerp3(sd.po, sd.oo, t1);
              const v0 = prev.along + (along - prev.along) * t0;
              const v1 = prev.along + (along - prev.along) * t1;
              const sS = sd.seed;
              if (sd.side < 0) {
                walk.push(...i0, ...o0, ...o1, ...i0, ...o1, ...i1);
                walkA.push(0, v0, sS, 1, v0, sS, 1, v1, sS, 0, v0, sS, 1, v1, sS, 0, v1, sS);
              } else {
                walk.push(...o0, ...i0, ...i1, ...o0, ...i1, ...o1);
                walkA.push(1, v0, sS, 0, v0, sS, 0, v1, sS, 1, v0, sS, 0, v1, sS, 1, v1, sS);
              }
              // So whoever rides or walks onto it stands on it (surfaceAt), at its height — the dropped kerbs too.
              const ax = last[0] + (x - last[0]) * t0;
              const az = last[2] + (z - last[2]) * t0;
              const bx = last[0] + (x - last[0]) * t1;
              const bz = last[2] + (z - last[2]) * t1;
              // (and its corners as drawn: round a bend they are mitred, not square to the line — someone stood
              // by its outer edge there stood in the air over the land, or on paving the lookup didn't know)
              const q = [i0[0], i0[2], i0[1], o0[0], o0[2], o0[1], o1[0], o1[2], o1[1], i1[0], i1[2], i1[1]];
              const seg = { ax, az, bx, bz, ya: i0[1], yb: i1[1], oa: o0[1], ob: o1[1], inner: half, outer: half + 3, side: sd.side, q };
              const cell = `${Math.floor((ax + bx) / 2 / ROAD_CELL)}_${Math.floor((az + bz) / 2 / ROAD_CELL)}`;
              this.walkHash ??= new Map();
              if (!this.walkHash.has(cell)) this.walkHash.set(cell, []);
              this.walkHash.get(cell).push(seg);
              walkOwned.push([cell, seg]);
            }
          }
          // The road is a slab, not a sheet: a granite kerb up to the pavement, the pavement's edge and
          // the slab's sides down into the ground; on a bridge a deep girder under the deck and a
          // concrete parapet along it; on a motorway a concrete barrier.
          const quad = (a, b, ya0, ya1, yb0, yb1, col) => {
            wall.push(a[0], ya0, a[2], b[0], yb0, b[2], b[0], yb1, b[2], a[0], ya0, a[2], b[0], yb1, b[2], a[0], ya1, a[2]);
            for (let k = 0; k < 6; k++) wallCol.push(col[0], col[1], col[2]);
          };
          // (the blocks in metres: along the wall, and up it)
          const retainQuad = (a, b, ya0, ya1, yb0, yb1, ua, ub) => {
            retain.push(a[0], ya0, a[2], b[0], yb0, b[2], b[0], yb1, b[2], a[0], ya0, a[2], b[0], yb1, b[2], a[0], ya1, a[2]);
            retainUV.push(ua, ya0 / 2.4, ub, yb0 / 2.4, ub, yb1 / 2.4, ua, ya0 / 2.4, ub, yb1 / 2.4, ua, ya1 / 2.4);
          };
          const KERB = [0.78, 0.77, 0.74];
          const SLAB = [0.5, 0.49, 0.47];
          const GIRDER = [0.6, 0.6, 0.62];
          const BARRIER = [0.72, 0.71, 0.69];
          const gA = (p) => this.groundAt(p[0], p[2]) - 0.4;
          const bridgeDeck = onBridge || prev.bridge;
          // The street's outer edge (`t0`–`t1` of this stretch, on `side`): down to the land — where the land falls
          // away beside a hill road, a retaining wall of granite blocks over the drop (no rail: ride off it and you
          // fall) — and where the hillside rises just past it, a retaining wall up, holding the hill back.
          const edge = (a, b, t0, t1, side) => {
            const ua = (prev.along + (along - prev.along) * t0) / 2.4;
            const ub = (prev.along + (along - prev.along) * t1) / 2.4;
            const ga = gA(a);
            const gb = gA(b);
            if (Math.max(a[1] - ga, b[1] - gb) > CLIFF) retainQuad(a, b, ga, a[1], gb, b[1], ua, ub);
            else quad(a, b, ga, a[1], gb, b[1], SLAB);
            const ox = (dz / len) * side * UPHILL;
            const oz = (-dx / len) * side * UPHILL;
            if (this.onRoad(a[0] + ox, a[2] + oz) || this.onRoad(b[0] + ox, b[2] + oz)) return;
            const la = this.groundAt(a[0] + ox, a[2] + oz) + 0.3;
            const lb = this.groundAt(b[0] + ox, b[2] + oz) + 0.3;
            if (la > a[1] + 0.15 || lb > b[1] + 0.15) retainQuad(a, b, a[1], Math.max(a[1], la), b[1], Math.max(b[1], lb), ua, ub);
          };
          for (const [pe, e, side] of [[prev.left, left, -1], [prev.right, right, 1]]) {
            const sd = sides.find((q) => q.side === side);
            if (sd) {
              // the kerb and the pavement's outer edge where it is paved; the slab's side where it isn't
              let at = 0;
              for (const [t0, t1] of [...sd.runs, [1, 1]]) {
                if (t0 > at + 1e-6) {
                  const a = lerp3(pe, e, at);
                  const b = lerp3(pe, e, t0);
                  quad(a, b, gA(a), a[1], gA(b), b[1], SLAB);
                }
                if (t1 > t0 + 1e-6) {
                  const a = lerp3(pe, e, t0);
                  const b = lerp3(pe, e, t1);
                  quad(a, b, a[1], lerp3(sd.pIn, sd.inn, t0)[1], b[1], lerp3(sd.pIn, sd.inn, t1)[1], KERB);
                  edge(lerp3(sd.po, sd.oo, t0), lerp3(sd.po, sd.oo, t1), t0, t1, side);
                }
                at = Math.max(at, t1);
              }
            } else if (bridgeDeck) {
              // The girder under the deck's edge, then the parapet: outer face, top, inner face.
              quad(pe, e, pe[1] - 1.7, pe[1], e[1] - 1.7, e[1], GIRDER);
              quad(pe, e, pe[1], pe[1] + 1.0, e[1], e[1] + 1.0, BARRIER);
            } else {
              edge(pe, e, 0, 1, side);
              if (expressway) quad(pe, e, pe[1], pe[1] + 0.85, e[1], e[1] + 0.85, BARRIER);
            }
          }
          // A ginkgo every so often along the pavement, and a lamp at every other.
          while (!expressway && !onBridge && along >= nextTree) {
            const side = Math.floor(nextTree / 16) % 2 ? 1 : -1;
            const off = half + 1.9;
            const tx = x + (dz / len) * off * side;
            const tz = z - (dx / len) * off * side;
            const lx = x + (dz / len) * (half + 0.5) * side;
            const lz = z - (dx / len) * (half + 0.5) * side;
            // Never on a road: not on the other carriageway, a crossing or a slip road.
            if (Math.floor(nextTree / 16) % 3 === 0) {
              if (!this.onRoad(lx, lz, 0.3)) lamps.push([lx, edgeY(lx, lz) + kerb, lz, Math.atan2(-dz * side, dx * side)]);
            } else if (!this.onRoad(tx, tz, 1.4)) trees.push({ x: tx, y: edgeY(tx, tz) + kerb, z: tz, yaw: Math.atan2(dx, dz), species: kind, seed: nextTree + r.line[0] * 0.001 });
            nextTree += 16;
          }
          // Remember the stretch, so someone walking here stands on the road and not under it.
          // (with its edges' heights: level across, as the mesh — roadLevel.js)
          const seg = { ax: last[0], ay: last[1], az: last[2], bx: x, by: y, bz: z, half: half + 0.5, w: half, aL: prev.left[1], aR: prev.right[1], bL: left[1], bR: right[1] }; // (ay, by: the middle's)
          const cell = `${Math.floor((last[0] + x) / 2 / ROAD_CELL)}_${Math.floor((last[2] + z) / 2 / ROAD_CELL)}`;
          if (!this.roadHash.has(cell)) this.roadHash.set(cell, []);
          this.roadHash.get(cell).push(seg);
          owned.push([cell, seg]);
        }
        last = [x, y, z];
        prev = { left, right, mid: [x, y, z], inL, inR, outL, outR, along, bridge: onBridge, local: localAlong };
      });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setAttribute('aPaint', new THREE.Float32BufferAttribute(paint, 4));
    geo.setAttribute('aJunc', new THREE.Float32BufferAttribute(junc, 4));
    const uv = [];
    for (let k = 0; k < pos.length; k += 3) uv.push(pos[k] / 6, pos[k + 2] / 6);
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.computeVertexNormals();
    this.roadMaterial ??= roadMaterial(this.uniforms);
    const mesh = new THREE.Mesh(geo, this.roadMaterial);
    mesh.userData.owned = owned;
    mesh.userData.walkOwned = walkOwned;
    mesh.receiveShadow = true;
    this.scene.add(mesh);
    mesh.userData.street = this._street(walk, trees, lamps, walkA);
    if (wall.length) {
      const wg = new THREE.BufferGeometry();
      wg.setAttribute('position', new THREE.Float32BufferAttribute(wall, 3));
      wg.setAttribute('color', new THREE.Float32BufferAttribute(wallCol, 3));
      const uv = [];
      for (let k = 0; k < wall.length; k += 3) uv.push((wall[k] + wall[k + 2]) / 3, wall[k + 1] / 3);
      wg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      wg.computeVertexNormals();
      this.wallMaterial ??= new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, map: texture('Concrete034', 'Color') });
      const walls = new THREE.Mesh(wg, this.wallMaterial);
      walls.receiveShadow = true;
      this.scene.add(walls);
      mesh.userData.street.walls = walls;
    }
    if (retain.length) {
      const rg = new THREE.BufferGeometry();
      rg.setAttribute('position', new THREE.Float32BufferAttribute(retain, 3));
      rg.setAttribute('uv', new THREE.Float32BufferAttribute(retainUV, 2));
      rg.computeVertexNormals();
      // Granite blocks with moss in the joints (ambientCG PavingStones138, CC0), a touch darker than the paving.
      this.retainMaterial ??= new THREE.MeshLambertMaterial({ color: '#b9b4a8', side: THREE.DoubleSide, map: texture('PavingStones138', 'Color') });
      const ret = new THREE.Mesh(rg, this.retainMaterial);
      ret.receiveShadow = true;
      ret.castShadow = true;
      this.scene.add(ret);
      mesh.userData.street.retain = ret;
    }
    return mesh;
  }

  /** A tile's pavements (one mesh), ginkgo trees and street lamps (instanced). */
  _street(walk, trees, lamps, walkA = null) {
    const out = {};
    if (walk.length) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(walk, 3));
      const uv = [];
      // (PavingStones152: about twelve rows of 20 × 10 cm blocks in a 1.6 m tile)
      for (let k = 0; k < walk.length; k += 3) uv.push(walk[k] / 1.6, walk[k + 2] / 1.6);
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setAttribute('aWalk', walkA?.length === walk.length ? new THREE.Float32BufferAttribute(walkA, 3) : new THREE.Float32BufferAttribute(new Float32Array(walk.length), 3));
      geo.computeVertexNormals();
      this.walkMaterial ??= pavementMaterial(this.uniforms);
      out.walks = new THREE.Mesh(geo, this.walkMaterial);
      out.walks.receiveShadow = true;
      this.scene.add(out.walks);
    }
    const o = new THREE.Object3D();
    if (trees.length) {
      // Street trees (trees.js): registered with the city's instanced trees; this handle takes them away again.
      out.trees = new THREE.Group();
      out.trees.userData.treeId = this.streetTrees.add(trees);
      out.trees.geometry = { dispose() {} };
    }
    if (lamps.length) {
      // A tall grey street lamp: a pole, an arm over the road, a lamp that glows after dark.
      this.lampParts ??= (() => {
        const pole = new THREE.CylinderGeometry(0.08, 0.12, 8, 6).translate(0, 4, 0);
        const arm = new THREE.BoxGeometry(0.08, 0.08, 2.2).translate(0, 7.9, -1.1);
        const head = new THREE.BoxGeometry(0.35, 0.14, 0.7).translate(0, 7.8, -2.1);
        const metal = mergeTwo(pole, arm, '#7a7f86', '#7a7f86');
        this.lampMat = new THREE.MeshLambertMaterial({ color: '#fff4d8', emissive: '#ffd58a', emissiveIntensity: 0 });
        const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
        // (each lit lamp's own light hangs a hand under its head: the head's and the arm's undersides took
        // thousands of times the street's light — a far lamp a few bright pixels that came and went as it
        // moved across the pixel grid, and the bloom blew each into a big glare for a frame. Capped.)
        capLight(this.lampMat, 3.6);
        capLight(mat, 1.1);
        return { geo: metal, mat, head, headMat: this.lampMat };
      })();
      const poles = new THREE.InstancedMesh(this.lampParts.geo, this.lampParts.mat, lamps.length);
      const heads = new THREE.InstancedMesh(this.lampParts.head, this.lampParts.headMat, lamps.length);
      lamps.forEach(([x, y, z, a], k) => {
        o.position.set(x, y, z);
        o.rotation.set(0, a, 0);
        o.scale.set(1, 1, 1);
        o.updateMatrix();
        poles.setMatrixAt(k, o.matrix);
        heads.setMatrixAt(k, o.matrix);
      });
      const lampGroup = new THREE.Group();
      lampGroup.add(poles, heads);
      lampGroup.geometry = { dispose() {} };
      out.lamps = lampGroup;
      // the lamp heads (at the end of each arm), lit after dark
      lampGroup.userData.lampId = this.nightLights.add(lamps.map(([x, y, z, a]) => ({ x: x - Math.sin(a) * 2.1, y: y + 7.8, z: z - Math.cos(a) * 2.1, ground: y - 0.12, pole: [x, z] })));
      this.scene.add(lampGroup);
      this.lampMat.emissiveIntensity = (this.uniforms.uNight.value ?? 0) * 3;
    }
    return out;
  }

  /**
   * What you stand on at a point (surface.js `surfaceOf`): the road's, a pavement's, or the ground.
   * `exact`: only what is drawn right there (a person, a sign, a bin put down) — no crack bridged.
   */
  surfaceAt(x, z, from = Infinity, mainOnly = false, exact = false) {
    const ground = this.groundAt(x, z);
    // (a square's paving — Gwanghwamun Square, Cheong Wa Dae's drive: plaza.js — over the land, flush with the pavements)
    const plaza = plazaY(x, z, () => ground);
    if (plaza != null) return Math.max(plaza, this.roadHash ? this._surfaceOf(ground, x, z, from, mainOnly, exact) : ground);
    if (!this.roadHash) return ground;
    return this._surfaceOf(ground, x, z, from, mainOnly, exact);
  }

  _surfaceOf(ground, x, z, from, mainOnly, exact) {
    const cx = Math.floor(x / ROAD_CELL);
    const cz = Math.floor(z / ROAD_CELL);
    const roads = [];
    const walks = [];
    for (let i = cx - 1; i <= cx + 1; i++) {
      for (let j = cz - 1; j <= cz + 1; j++) {
        const key = `${i}_${j}`;
        for (const s of this.roadHash.get(key) ?? []) roads.push(s);
        for (const s of this.walkHash?.get(key) ?? []) walks.push(s);
      }
    }
    return surfaceOf(ground, roads, walks, x, z, from, mainOnly, exact);
  }

  /** A pavement strip's height at a point (null if the point isn't on it). */
  _onWalk(s, x, z) {
    return walkY(s, x, z);
  }

  /** Whether a point is on a road's pavement (the main roads' paving strips). */
  onWalk(x, z) {
    const cx = Math.floor(x / ROAD_CELL);
    const cz = Math.floor(z / ROAD_CELL);
    for (let i = cx - 1; i <= cx + 1; i++) for (let j = cz - 1; j <= cz + 1; j++) for (const s of this.walkHash?.get(`${i}_${j}`) ?? []) if (this._onWalk(s, x, z) != null) return true;
    return false;
  }

  /**
   * Hide (or show again) a building's walls in its tile's mesh, while facades.js has built it
   * for real: its wall triangles are folded to a point, and put back from a copy.
   */
  hideWalls(b, hide) {
    const mesh = b.tile?.mesh;
    if (!mesh || b.v1 == null || b.v1 <= b.v0) return;
    const attr = mesh.geometry.attributes.position;
    const a = b.v0 * 3;
    const z = b.v1 * 3;
    if (hide) {
      if (b.saved) return;
      b.saved = attr.array.slice(a, z);
      for (let i = a + 3; i < z; i += 3) {
        attr.array[i] = attr.array[a];
        attr.array[i + 1] = attr.array[a + 1];
        attr.array[i + 2] = attr.array[a + 2];
      }
    } else {
      if (!b.saved) return;
      attr.array.set(b.saved, a);
      b.saved = null;
    }
    attr.addUpdateRange(a, z - a);
    attr.needsUpdate = true;
  }

  /** The building standing at a point on the ground (its footprint), or null. */
  buildingAt(x, z) {
    const [tx, ty] = tileOf(x + ORIGIN.x, -z + ORIGIN.y);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const t = this.tiles.get(tileKey(tx + dx, ty + dy));
        if (!t?.foot) continue;
        for (const b of t.foot) {
          if (x < b.minx || x > b.maxx || z < b.minz || z > b.maxz) continue;
          let inside = false;
          for (let i = 0, j = b.xs.length - 1; i < b.xs.length; j = i++) {
            if ((b.zs[i] > z) !== (b.zs[j] > z) && x < ((b.xs[j] - b.xs[i]) * (z - b.zs[i])) / (b.zs[j] - b.zs[i]) + b.xs[i]) inside = !inside;
          }
          if (inside) return b;
        }
      }
    }
    return null;
  }

  /* ---------------------------------------------------------------- moving */

  /**
   * Fly, walk or drive. `keep` (from getting in or out of a car) keeps you
   * where you are; otherwise walking starts on the ground under you.
   */
  setMode(mode, { keep = false, fromRace = false } = {}) {
    const was = this.mode;
    // Leaving a race by another button: the race takes itself down first.
    if (was === 'race' && mode !== 'race' && !fromRace) {
      this.race.quit();
      if (mode === 'fly') return;
    }
    if (mode === 'race') {
      this.mode = 'race';
      this.street.hide();
      for (const b of this.root.querySelectorAll('[data-mode]')) b.classList.remove('is-on');
      this.root.focus();
      return;
    }
    this.mode = mode === 'walk' || mode === 'drive' ? mode : 'fly';
    if (this.mode !== 'fly' && was === 'fly' && !keep) {
      // Land where you were hovering — beside a building, not inside one.
      for (let k = 0; k < 40 && this.buildingAt(this.pos.x, this.pos.z); k++) this.pos.x += 6;
      // Landing from the air: on the road if one is under you (a bridge too), else on the ground.
      this.pos.y = this.surfaceAt(this.pos.x, this.pos.z);
      this.pitch = Math.max(-0.5, Math.min(0.3, this.pitch));
      this.zoom = 4.5;
      this.street.walk();
    }
    if (this.mode === 'walk' && !keep) this.street.walk();
    if (this.mode === 'drive' && !keep && !this.street.drive()) {
      this.mode = 'walk';
      this.toast('The cars are still on their way — try again in a moment');
    }
    if (this.mode === 'fly') {
      this.street.hide();
      this.pos.y = Math.max(this.pos.y, this.groundAt(this.pos.x, this.pos.z) + 120);
      if (this.camera.fov !== 58) {
        this.camera.fov = 58;
        this.camera.updateProjectionMatrix();
      }
    }
    for (const b of this.root.querySelectorAll('[data-mode]')) b.classList.toggle('is-on', b.dataset.mode === this.mode);
    this.$('[data-help]').textContent = modeHint(this.mode);
    this.root.focus();
  }

  /** The roads that start in the tiles around a point (for traffic and people walking). */
  roadsNear(x, z, reach = 1) {
    if (!this.roadTiles) return [];
    const [tx, ty] = tileOf(x + ORIGIN.x, -z + ORIGIN.y);
    const out = [];
    for (let dx = -reach; dx <= reach; dx++) for (let dy = -reach; dy <= reach; dy++) out.push(...(this.roadTiles.get(tileKey(tx + dx, ty + dy)) ?? []));
    return out;
  }

  /** Jump to a place: above it, looking north across it. */
  goTo(wx, wz, { height = 0, name = '' } = {}) {
    this.setMode('fly');
    this.pos.set(wx, this.groundAt(wx, wz) + Math.max(180, height + 120), wz + 420 + height);
    this.yaw = 0;
    this.pitch = -0.38;
    if (name) this.toast(name);
    this.togglePlaces(false);
  }

  _move(dt) {
    const k = this.keys;
    const typing = document.activeElement?.matches?.('input, select');
    let f = 0;
    let s = 0;
    let up = 0;
    if (!typing) {
      if (k.has('KeyW') || k.has('ArrowUp')) f += 1;
      if (k.has('KeyS') || k.has('ArrowDown')) f -= 1;
      if (k.has('KeyD') || k.has('ArrowRight')) s += 1;
      if (k.has('KeyA') || k.has('ArrowLeft')) s -= 1;
      if (k.has('Space') || k.has('KeyE')) up += 1;
      if (k.has('KeyC') || k.has('KeyQ')) up -= 1;
    }
    const fast = k.has('ShiftLeft') || k.has('ShiftRight');
    // Forward on the ground plane: yaw 0 looks north (−Z).
    const fx = -Math.sin(this.yaw);
    const fz = -Math.cos(this.yaw);
    const rx = -fz;
    const rz = fx;
    if (this.mode === 'fly') {
      const speed = (60 + Math.max(0, this.pos.y - this.groundAt(this.pos.x, this.pos.z)) * 0.6) * (fast ? 3.5 : 1);
      this.pos.x += (fx * f + rx * s) * speed * dt;
      this.pos.z += (fz * f + rz * s) * speed * dt;
      const floor = this.groundAt(this.pos.x, this.pos.z) + 8;
      this.pos.y = Math.max(floor, Math.min(floor + 2600, this.pos.y + up * speed * 0.7 * dt + f * Math.sin(this.pitch) * speed * dt * 0.6));
      this.speed = Math.hypot(f, s) * speed;
    } else if (this.mode === 'race') this.race.update(dt);
    else this.street.update(dt);
    // Stay over the city.
    this.pos.x = Math.max(-21000, Math.min(21000, this.pos.x));
    this.pos.z = Math.max(-17000, Math.min(18000, this.pos.z));
  }

  _camera() {
    const dir = new THREE.Vector3(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch));
    if (this.mode === 'fly') {
      this.camera.position.copy(this.pos);
      this.camera.lookAt(this.pos.clone().add(dir));
    } else if (this.mode === 'race') this.race.camera(this.camera);
    else this.street.camera(this.camera);
    // The sun's shadow box round the camera (or the sun far off, without shadows).
    if (this.renderer.shadowMap.enabled) followSun(this.sun, this.sunDir, this.camera.position, this.shadowBox ?? 80);
    else {
      this.sun.position.copy(this.camera.position).addScaledVector(this.sunDir, 800);
      this.sun.target.position.copy(this.camera.position);
      this.sun.target.updateMatrixWorld();
    }
    if (this.sky) {
      this.sky.position.copy(this.camera.position);
      this.sky.scale.setScalar(this.camera.far * 0.9);
    }
    this.ground.position.set(Math.round(this.pos.x / 100) * 100, 0, Math.round(this.pos.z / 100) * 100);
  }

  _input(stage) {
    let drag = null;
    stage.addEventListener('pointerdown', (e) => {
      drag = { x: e.clientX, y: e.clientY };
      stage.setPointerCapture?.(e.pointerId);
      this.root.focus();
    });
    stage.addEventListener('pointermove', (e) => {
      if (!drag) return;
      this.yaw -= (e.clientX - drag.x) * 0.0045;
      this.dragAt = performance.now();
      this.pitch = Math.max(-1.45, Math.min(this.mode === 'fly' ? 0.9 : 0.35, this.pitch - (e.clientY - drag.y) * 0.004));
      drag = { x: e.clientX, y: e.clientY };
    });
    const end = () => (drag = null);
    stage.addEventListener('pointerup', end);
    stage.addEventListener('pointercancel', end);
    stage.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (this.mode !== 'fly') this.zoom = Math.max(2.5, Math.min(40, this.zoom * (e.deltaY > 0 ? 1.12 : 0.89)));
      else {
        const g = this.groundAt(this.pos.x, this.pos.z);
        this.pos.y = g + Math.max(8, Math.min(2600, (this.pos.y - g) * (e.deltaY > 0 ? 1.1 : 0.91)));
      }
    }, { passive: false });
    stage.addEventListener('contextmenu', (e) => e.preventDefault());
    this._down = (e) => {
      if (!this.root.isConnected) return;
      if (e.target?.matches?.('input[type="search"], input[type="text"]')) {
        if (e.key === 'Escape') this.togglePlaces(false);
        e.stopPropagation();
        return;
      }
      e.stopPropagation();
      if (this.help?.isOpen) {
        if (e.code === 'Escape' || e.code === 'KeyH' || e.code === 'KeyI') this.help.close();
        return;
      }
      if (!this.$('[data-credits]').hidden && e.code === 'Escape') {
        this.toggleCredits(false);
        return;
      }
      // The race menus take their keys first (← → to choose, Enter, Esc to go back).
      if (!e.repeat && this.race?.lobby?.key(e)) return;
      // (the race's own: Enter skips the wait once you are home; any key on the podium brings the results)
      if (!e.repeat && this.mode === 'race' && this.race?.key?.(e)) return;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      this.keys.add(e.code);
      if (e.repeat) return;
      if (this.mode === 'race') {
        // Esc (or P) pauses a race under way; from the menus and the results, Esc leaves.
        const live = ['grid', 'racing'].includes(this.race.phase);
        if ((e.code === 'Escape' || e.code === 'KeyP') && live) return this.race.togglePause();
        if (e.code === 'Escape') return this.race.quit();
        if (this.race.paused) return;
        if (e.code === 'KeyR' && !e.repeat) this.race.reset();
        const slot = ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code);
        if (slot >= 0) this.race.useSlot(slot);
        else if (e.code === 'Space' || e.code === 'KeyB') this.race.horn();
        else if (e.code === 'KeyH' || e.code === 'KeyI') this.help.toggle();
        return;
      }
      if (e.code === 'KeyF') this.setMode(this.mode === 'fly' ? 'walk' : 'fly');
      else if (e.code === 'KeyE' && this.mode !== 'fly') this.street.use();
      else if (e.code === 'KeyB' && this.mode === 'drive') this.street.horn();
      else if (e.code === 'KeyH' || e.code === 'KeyI') this.help.toggle();
      else if (e.code === 'KeyV' && this.mode !== 'fly') this.street.switchPerson();
      else if (e.code === 'KeyM') this.togglePlaces();
      else if (e.code === 'KeyG') this.toggleGraphics();
      else if (e.code === 'Escape') (!this.$('[data-gfx]').hidden ? this.toggleGraphics(false) : this.$('[data-places]').hidden ? this.close() : this.togglePlaces(false));
    };
    this._up = (e) => this.keys.delete(e.code);
    window.addEventListener('keydown', this._down, true);
    window.addEventListener('keyup', this._up, true);
    window.addEventListener('blur', () => this.keys.clear());
  }

  /* ----------------------------------------------------- where you are */

  _where() {
    const [tx, ty] = tileOf(this.pos.x + ORIGIN.x, -this.pos.z + ORIGIN.y);
    const t = this.tiles.get(tileKey(tx, ty));
    const place = t?.place || '';
    if (place && place !== this._place) {
      this._place = place;
      const [gu, dong] = place.split(' ');
      this.$('[data-place]').textContent = gu ?? 'Seoul';
      this.$('[data-sub]').textContent = `서울특별시 ${place}${dong ? '' : ''}`;
      if (gu && !this.visited.has(gu) && (this.index?.districts ?? []).some((d) => d.name === gu)) {
        this.visited.add(gu);
        try {
          localStorage.setItem('gamory.seoul.visited', JSON.stringify([...this.visited]));
        } catch {
          /* private mode */
        }
        this._stamps();
        // Exploring the city, a new district is a moment; mid-race it's a distraction — counted, not shown.
        if (this.mode !== 'race') {
          this.toast(`New district: ${gu} — ${this.visited.size} of ${this.index.districts.length}`);
          confetti(null, this.visited.size === this.index.districts.length ? 160 : 40);
        }
      }
    } else if (!place && !t && this._place !== '') {
      this._place = '';
      this.$('[data-place]').textContent = 'Seoul';
      this.$('[data-sub]').textContent = '서울특별시';
    }
  }

  _stamps() {
    const total = this.index?.districts?.length ?? 25;
    this.$('[data-stamps]').textContent = `🏙 ${this.visited.size} / ${total} districts`;
  }

  togglePlaces(force) {
    const box = this.$('[data-places]');
    const open = force ?? box.hidden;
    box.hidden = !open;
    if (!open || !this.index) return this.root.focus();
    box.innerHTML = `<header><b>Places</b><input type="search" placeholder="Search towers and districts" data-find aria-label="Search places" /><button type="button" class="seoul__x" data-places-close aria-label="Close">✕</button></header>
      <h4>Districts <small>${this.visited.size} of ${this.index.districts.length} visited</small></h4><div class="seoul__chips" data-districts></div>
      <h4>Tallest named buildings</h4><div class="seoul__list" data-landmarks></div>
      <h4>Where the map comes from</h4><p class="seoul__sources">${[`${ATTRIBUTION} (KOGL type 1)`, ...(this.index.credits ?? [])].map(esc).join('<br>')}</p>
      <h4>Music</h4><p class="seoul__sources" data-music-credit>${musicCreditHtml('seoul', esc)}</p>`;
    box.querySelector('[data-places-close]').addEventListener('click', () => this.togglePlaces(false));
    const fill = (q = '') => {
      const d = box.querySelector('[data-districts]');
      d.replaceChildren(...this.index.districts.filter((x) => x.name.includes(q)).map((x) => {
        const b = el('button', this.visited.has(x.name) ? 'is-done' : '', `${this.visited.has(x.name) ? '✓ ' : ''}${x.name}`);
        b.type = 'button';
        b.dataset.district = x.name;
        b.title = `${x.count.toLocaleString()} buildings`;
        b.addEventListener('click', () => this.goTo(x.x - ORIGIN.x, -(x.y - ORIGIN.y), { name: x.name }));
        return b;
      }));
      const l = box.querySelector('[data-landmarks]');
      l.replaceChildren(...this.index.landmarks.filter((x) => !q || x.name.toLowerCase().includes(q.toLowerCase()) || x.place.includes(q)).slice(0, 60).map((x) => {
        const b = el('button');
        b.type = 'button';
        b.dataset.landmark = x.name;
        b.innerHTML = `<b>${esc(x.name)}</b><small>${esc(x.place)}</small><i>${x.height} m</i>`;
        b.addEventListener('click', () => this.goTo(x.wx, x.wz, { height: x.height, name: `${x.name} · ${x.height} m` }));
        return b;
      }));
    };
    box.querySelector('[data-find]').addEventListener('input', (e) => fill(e.target.value.trim()));
    fill();
  }

  /** Names over the tall buildings in view. */
  _labels() {
    const ctx = this.lctx;
    const { w, h, dpr } = this.size;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (!this.index) return;
    const reach = QUALITY[this.quality] + 900;
    const v = new THREE.Vector3();
    const shown = [];
    for (const l of this.index.landmarks) {
      const d = Math.hypot(l.wx - this.camera.position.x, l.wz - this.camera.position.z);
      if (d > reach) continue;
      v.set(l.wx, (l.base ??= this.groundAt(l.wx, l.wz)) + l.height + 8, l.wz).project(this.camera);
      if (v.z > 1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05) continue;
      shown.push({ l, d, x: ((v.x + 1) / 2) * w, y: ((1 - v.y) / 2) * h });
    }
    shown.sort((a, b) => b.l.height - a.l.height);
    const taken = [];
    ctx.textAlign = 'center';
    for (const s of shown.slice(0, 40)) {
      if (taken.some((t) => Math.abs(t.x - s.x) < 90 && Math.abs(t.y - s.y) < 26)) continue;
      taken.push(s);
      if (taken.length > 14) break;
      const text = `${s.l.name} · ${s.l.height} m`;
      ctx.font = '700 12px "Nunito Variable", system-ui, sans-serif';
      const tw = ctx.measureText(text).width + 14;
      ctx.fillStyle = 'rgba(20, 16, 40, 0.78)';
      ctx.beginPath();
      ctx.roundRect(s.x - tw / 2, s.y - 22, tw, 20, 8);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillText(text, s.x, s.y - 8);
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.fillRect(s.x - 0.5, s.y - 2, 1, 10);
    }
  }

  /** The weather's part of each frame: the sky under cloud, lightning, wet roads, bloom by night. */
  _weather(dt) {
    const w = this.weather;
    // The clock: 24 minutes a day (an hour a minute); the light is set again a few times a second.
    this._hourT = (this._hourT ?? 0) + dt;
    this._hourAcc = (this._hourAcc ?? 0) + (this.clockPaused ? 0 : dt / 60);
    if (this._hourT > 0.25) {
      this.setHour(this.hour + this._hourAcc);
      this._showWeather();
      this._hourT = 0;
      this._hourAcc = 0;
    }
    const night = this.uniforms.uNight.value;
    w.update(dt, this.camera, night);
    const cloud = Math.max(w.level.rain, w.level.snow * 0.8, (1 - w.level.fog) * 0.9);
    if (this.skyBase) {
      const sky = this.scene.background;
      sky.copy(this.skyBase).lerp(this._grey ??= new THREE.Color(), 0);
      // Under cloud the day sky greys and dims; at night it takes the city's orange glow.
      const grey = (this._greyC ??= new THREE.Color()).setRGB(0.42, 0.45, 0.5).lerp(new THREE.Color('#2a2430'), night);
      sky.lerp(grey, cloud * 0.75);
      if (w.flash > 0) sky.lerp(this._bolt ??= new THREE.Color('#c9c6ff'), w.flash * 0.75);
      // A fog bank: the sky and the far street one grey-white (by day) or a deep blue-grey lit from
      // below by the city (at night); the dome fades into it too, so nothing reads past it.
      const thick = w.level.thick ?? 0;
      if (thick > 0.001) {
        // (by night a dark blue-grey murk, a shade lighter than the dark street so it reads as fog, not as night)
        const fogC = (this._fogC ??= new THREE.Color()).setRGB(0.6, 0.63, 0.66).lerp(this._fogN ??= new THREE.Color('#3f4655'), night);
        sky.lerp(fogC, thick * 0.9);
      }
      if (this.sky) {
        this.sky.userData.u.uFog.value = thick * 0.97;
        this.sky.userData.u.uFogCol.value.copy(sky);
      }
      this.scene.fog.color.copy(sky);
      if (this.mist) {
        const race = this.mode === 'race' ? this.race : null;
        const holes = race?.podium ? [{ x: race.podium.x, z: race.podium.z, r: 4.5 }] : (race?.racers ?? []).filter((r) => !r.left).map((r) => ({ x: r.s.x, z: r.s.z, r: 1.1 }));
        const cp = this.camera.position;
        this.mist.update(dt, { camera: this.camera, ground: this.groundAt?.(cp.x, cp.z) ?? 0, amount: thick, color: sky, holes });
      }
      // What glass reflects: the sky overhead deeper than at the horizon.
      this.uniforms.uSkyTop.value.copy(sky).multiplyScalar(0.8).lerp(this._deep ??= new THREE.Color('#2f6fd0'), 0.35 * (1 - night) * (1 - cloud));
      this.uniforms.uSkyLow.value.copy(sky).lerp(this._haze ??= new THREE.Color('#e8eef3'), 0.3 * (1 - night));
    }
    // The studio reflections, for the city: a little by day, almost none at night.
    const day = 1 - night;
    this.scene.environmentIntensity = (0.04 + 0.22 * day) * (1 - cloud * 0.4) + w.flash * 0.4;
    this.hemi.intensity = (this.hemiBase ?? 1) * (1 - cloud * 0.35) + w.flash * 2.4;
    this.sun.intensity = (this.sunBase ?? 1) * (1 - cloud * 0.75);
    this.uniforms.uWet.value = w.level.wet;
    this.wind.uTime.value += dt;
    this.wind.uWind.value += ((WEATHERS[w.kind].wind ?? 0.5) - this.wind.uWind.value) * Math.min(1, dt * 0.5);
    if (this.bloom) this.bloom.strength = 0.16 + night * 0.32 + w.level.wet * night * 0.12;
  }

  /** The weather in the bar (it changes by itself: Weather.auto). */
  _showWeather() {
    const info = WEATHERS[this.weather?.kind];
    const b = this.$?.('[data-weather]');
    const day = (this.uniforms?.uNight.value ?? 1) < 0.5;
    if (b && info) b.textContent = `${this.weather.kind === 'clear' && day ? '☀️' : info.icon} ${info.name}`;
  }

  /** The course's track on the grid and in the race, Lamplit Avenue in a car after dark (a dead band so dusk doesn't flap it). */
  _music(dt) {
    if (!this.music) return;
    this._night = band(this.uniforms?.uNight?.value ?? 0, this._night, 0.6, 0.4);
    const race = this.race;
    const menu = Boolean(race?.stageOn);
    const podium = this.mode === 'race' && Boolean(race?.podium);
    const racing = this.mode === 'race' && ['grid', 'racing', 'done'].includes(race?.phase);
    const area = seoulTrack({ mode: this.mode, racing, night: this._night, course: race?.courseId, menu, podium });
    // A new screen (the menus, the grid, the podium) changes the music at once, crossfading;
    // a drive into the night settles first.
    if (area !== this._musicArea) {
      const screen = menu || podium || racing || this._musicScreen;
      this._musicArea = area;
      this._musicScreen = menu || podium || racing;
      if (screen) return this.music.jump(area, { fade: podium ? 1.2 : 1.6 });
    }
    this.music.update(dt, { area });
  }

  _frame(now) {
    const dt = Math.min(0.1, (now - this._last) / 1000);
    this._last = now;
    // The race menus: their own little stage instead of the city (light, and smooth on any machine).
    if (this.race?.stageOn && this.race.stage) {
      const { w = 16, h = 9 } = this.size ?? {};
      this.race.stage.update(dt, w / Math.max(1, h));
      this._music(dt);
      this.power.gpuBegin();
      this.race.stage.render(this.renderer);
      this.power.gpuEnd();
      this.power.sample(dt * 1000);
      this.power.showFps(this.root);
      if (!this._labelsClear) {
        this.lctx?.clearRect(0, 0, this.labels.width, this.labels.height);
        this._labelsClear = true;
      }
      return;
    }
    this._labelsClear = false;
    this._move(dt);
    this._camera();
    this._stream();
    this.streetTrees?.update(this.camera);
    const me = this.mode === 'race' ? this.race?.me : null;
    const podium = this.mode === 'race' ? this.race?.podium : null;
    this.nightLights?.update(this.camera, { night: this.uniforms.uNight.value, wet: this.weather?.level.wet ?? 0, fog: this.weather?.level.thick ?? 0, rider: me && me.mode === 'ride' && !podium ? { x: me.s.x, y: me.y, z: me.s.z, heading: me.s.heading } : null, spot: podium ? { x: podium.x, y: podium.y, z: podium.z } : null });
    this._where();
    this._weather(dt);
    // People on the pavements, bikes and scooters (once the roads are in).
    if (!this.life && this.roadTiles && this.terrain) this.life = new StreetLife(this);
    this.life?.update(dt);
    this.skyline?.update(this.camera, { night: this.uniforms.uNight.value, thick: this.weather?.level.thick ?? 0, fog: this.scene.fog });
    this._music(dt);
    this.power.gpuBegin();
    if (this.quality === 'low' || this.bloomOn === false) this.renderer.render(this.scene, this.camera);
    else this.composer.render(dt);
    // (the race's rival panel takes its still after the frame: rivalPanel.js)
    if (this.mode === 'race') this.race?.afterDraw?.();
    this.power.gpuEnd();
    this.power.sample(dt * 1000);
    this.power.showFps(this.root);
    this._labels();
  }
}
