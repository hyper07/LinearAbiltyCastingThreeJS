/**
 * Bad TV / VHS / CRT post pass for three's EffectComposer (WebGL2).
 *
 * One ShaderPass that does, in order: Felix Turner's Bad TV distortion
 * (horizontal wobble from 2-D simplex noise in two octaves + vertical roll —
 * MIT, vendor/bad-tv-shader/), VHS chroma bleed / RGB shift, CRT barrel curve
 * with a dark bezel, scanlines and an RGB aperture mask, film grain and
 * Felix's static snow, flicker and vignette. Everything is a uniform, so the
 * same pass is a faint "old monitor" look at 0.2 and a broken tape at 1.
 *
 *   import { BadTVShader, createBadTVPass, BADTV_PRESETS } from '/src/shared/retro/badtv.js';
 *   const pass = createBadTVPass('vhs');            // ShaderPass; composer.addPass(pass)
 *   pass.setPreset('crt');                          // or 'broken', 'arcade', 'off'
 *   pass.uniforms.distortion.value = 4;             // tune any uniform
 *   pass.tick(dt);                                  // advance time (call each frame)
 *   pass.glitch(0.6);                               // a short burst (hit, damage, channel change)
 *
 * Also exported: the shader object alone (for your own ShaderPass or a full-
 * screen quad) and the three-element chain Felix's demo used, rebuilt on
 * r185's FilmShader / RGBShiftShader for comparison (createFelixChain).
 */
import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { RGBShiftShader } from 'three/addons/shaders/RGBShiftShader.js';
import { FilmPass } from 'three/addons/postprocessing/FilmPass.js';

const SNOISE = /* glsl */ `
// Ashima Arts 2-D simplex noise (MIT), as used by Felix Turner's BadTVShader.
vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec2 mod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec3 permute(vec3 x) { return mod289(((x * 34.0) + 1.0) * x); }
float snoise(vec2 v) {
  const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
  vec2 i = floor(v + dot(v, C.yy));
  vec2 x0 = v - i + dot(i, C.xx);
  vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  vec4 x12 = x0.xyxy + C.xxzz;
  x12.xy -= i1;
  i = mod289(i);
  vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
  vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
  m = m * m; m = m * m;
  vec3 x = 2.0 * fract(p * C.www) - 1.0;
  vec3 h = abs(x) - 0.5;
  vec3 ox = floor(x + 0.5);
  vec3 a0 = x - ox;
  m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
  vec3 g;
  g.x = a0.x * x0.x + h.x * x0.y;
  g.yz = a0.yz * x12.xz + h.yz * x12.yw;
  return 130.0 * dot(m, g);
}`;

export const BadTVShader = {
  name: 'BadTVShader',
  uniforms: {
    tDiffuse: { value: null },
    resolution: { value: new THREE.Vector2(1, 1) },
    time: { value: 0 },
    // Felix Turner's Bad TV
    distortion: { value: 3.0 }, // thick wobble
    distortion2: { value: 5.0 }, // fine wobble
    speed: { value: 0.2 }, // wobble travel speed
    rollSpeed: { value: 0.0 }, // vertical roll (0 = stable picture)
    // VHS / CRT
    rgbShift: { value: 0.002 }, // chroma offset in uv
    curvature: { value: 0.0 }, // barrel bulge 0–0.3
    scanlines: { value: 0.0 }, // 0–1 darkness of scanlines
    scanlineCount: { value: 0 }, // 0 = one per 3 screen pixels
    mask: { value: 0.0 }, // RGB aperture mask strength
    noise: { value: 0.0 }, // film grain
    staticAmount: { value: 0.0 }, // Felix's StaticShader snow
    staticSize: { value: 4.0 }, // snow grain size in pixels
    flicker: { value: 0.0 },
    vignette: { value: 0.0 },
    glitch: { value: 0.0 } // 0–1 burst, decays in tick()
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 resolution;
    uniform float time, distortion, distortion2, speed, rollSpeed;
    uniform float rgbShift, curvature, scanlines, scanlineCount, mask, noise, staticAmount, staticSize, flicker, vignette, glitch;
    varying vec2 vUv;
    ${SNOISE}
    float rand(vec2 co) { return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453); }

    vec2 barrel(vec2 uv, float k) {
      vec2 c = uv * 2.0 - 1.0;
      c *= 1.0 + k * dot(c, c);
      return c * 0.5 + 0.5;
    }

    void main() {
      vec2 uv = barrel(vUv, curvature);
      float inside = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);

      // Bad TV: offset each row by noise travelling up the screen (Felix Turner).
      float dist = distortion * (1.0 + glitch * 4.0);
      float yt = uv.y - time * speed;
      float offset = snoise(vec2(yt * 3.0, 0.0)) * 0.2;
      offset = offset * dist * offset * dist * offset;
      offset += snoise(vec2(yt * 50.0, 0.0)) * (distortion2 + glitch * 20.0) * 0.001;
      vec2 p = vec2(fract(uv.x + offset), fract(uv.y - time * rollSpeed));

      // VHS chroma bleed: red and blue sampled apart along x.
      float sh = rgbShift * (1.0 + glitch * 6.0);
      vec3 col;
      col.r = texture2D(tDiffuse, p + vec2(sh, 0.0)).r;
      col.g = texture2D(tDiffuse, p).g;
      col.b = texture2D(tDiffuse, p - vec2(sh, 0.0)).b;

      // Scanlines and the aperture mask.
      float lines = scanlineCount > 0.0 ? scanlineCount : resolution.y / 3.0;
      col *= 1.0 - scanlines * (0.5 + 0.5 * sin(uv.y * lines * 6.28318));
      float m = mod(gl_FragCoord.x, 3.0);
      vec3 aperture = vec3(m < 1.0 ? 1.0 : 0.7, (m >= 1.0 && m < 2.0) ? 1.0 : 0.7, m >= 2.0 ? 1.0 : 0.7);
      col *= mix(vec3(1.0), aperture, mask);

      // Grain, static snow (Felix Turner), flicker.
      col += (rand(uv * resolution + fract(time) * 100.0) - 0.5) * noise;
      vec2 cell = floor(gl_FragCoord.xy / staticSize);
      col += rand(cell * (1.0 + fract(time))) * (staticAmount + glitch * 0.25);
      col *= 1.0 - flicker * (0.5 + 0.5 * sin(time * 60.0)) * 0.15;

      // Vignette and the dark bezel outside the curved screen.
      vec2 v = uv * (1.0 - uv.yx);
      col *= mix(1.0, pow(clamp(v.x * v.y * 15.0, 0.0, 1.0), 0.25), vignette);
      gl_FragColor = vec4(col * inside, 1.0);
    }`
};

export const BADTV_PRESETS = {
  off: { distortion: 0, distortion2: 0, speed: 0, rollSpeed: 0, rgbShift: 0, curvature: 0, scanlines: 0, mask: 0, noise: 0, staticAmount: 0, flicker: 0, vignette: 0 },
  crt: { distortion: 0.4, distortion2: 1, speed: 0.1, rollSpeed: 0, rgbShift: 0.0012, curvature: 0.12, scanlines: 0.35, mask: 0.35, noise: 0.04, staticAmount: 0, flicker: 0.2, vignette: 0.8 },
  vhs: { distortion: 2.2, distortion2: 4, speed: 0.15, rollSpeed: 0, rgbShift: 0.004, curvature: 0.03, scanlines: 0.15, mask: 0, noise: 0.08, staticAmount: 0.03, flicker: 0.3, vignette: 0.5 },
  arcade: { distortion: 0, distortion2: 0.5, speed: 0.1, rollSpeed: 0, rgbShift: 0.0008, curvature: 0.18, scanlines: 0.55, mask: 0.5, noise: 0.02, staticAmount: 0, flicker: 0.1, vignette: 1 },
  broken: { distortion: 6, distortion2: 12, speed: 0.3, rollSpeed: 0.08, rgbShift: 0.01, curvature: 0.08, scanlines: 0.3, mask: 0.2, noise: 0.15, staticAmount: 0.15, flicker: 0.8, vignette: 0.7 }
};

/** A ShaderPass with setPreset(name|object), tick(dt), glitch(amount) and setSize(w, h). */
export function createBadTVPass(preset = 'vhs') {
  const pass = new ShaderPass(BadTVShader);
  const u = pass.uniforms;
  pass.setPreset = (p) => {
    for (const [k, v] of Object.entries(typeof p === 'string' ? BADTV_PRESETS[p] ?? {} : p)) if (u[k]) u[k].value = v;
    return pass;
  };
  pass.tick = (dt) => {
    u.time.value += dt;
    u.glitch.value = Math.max(0, u.glitch.value - dt * 2.5);
  };
  pass.glitch = (amount = 0.6) => { u.glitch.value = Math.min(1, u.glitch.value + amount); };
  const baseSetSize = pass.setSize?.bind(pass);
  pass.setSize = (w, h) => { baseSetSize?.(w, h); u.resolution.value.set(w, h); };
  return pass.setPreset(preset);
}

/**
 * Felix Turner's demo chain on r185 (Film + BadTV + RGBShift + Static), for
 * comparing against the single pass above. Returns the passes in order.
 */
export function createFelixChain() {
  const film = new FilmPass(0.35, false);
  const badtv = createBadTVPass({ ...BADTV_PRESETS.off, distortion: 3, distortion2: 5, speed: 0.2, rollSpeed: 0.1 });
  const rgb = new ShaderPass(RGBShiftShader);
  rgb.uniforms.amount.value = 0.005;
  const snow = createBadTVPass({ ...BADTV_PRESETS.off, staticAmount: 0.2, staticSize: 4 });
  return [film, badtv, rgb, snow];
}
