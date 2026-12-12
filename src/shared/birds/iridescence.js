// Structural colour for feathers: Feather Lab's "thin-film" lobe as a portable
// MeshStandardMaterial patch (the lab's own, fuller version is
// src/shared/feather/bird/plumageMaterial.ts: per-barb glints, scallops, hair
// shells — bound to its attribute layout).
//
// The model (as in the lab): a narrow lobe round each feather's platelet
// normal; its colour slides from the head-on hue to the grazing one; it is fed
// by the view (so the flash follows the head), by each directional light (a
// sharper glint) and scaled by the ambient light; a soft ceiling on the
// brightest channel keeps it saturated, never white.
//
// Per-vertex attributes (all optional — a mesh without them just doesn't flash):
//   aIri   vec4  rgb head-on colour (linear), a strength (0 none … ~2 gorget)
//   aIri2  vec4  rgb grazing colour (linear), a per-feather random 0…1 (tilts the platelet)
//   aLift  vec4  xyz lift direction (the body normal at the root), w lift distance (m) — ruffle
// Uniforms: uFluff (0 sleek … 1 fully ruffled), uFlash (iridescence gain), uPower (lobe exponent).
import * as THREE from 'three';

export const IRIDESCENCE_GLSL = /* glsl */ `
vec3 birdStructural(vec3 nI, vec3 V, vec3 headOn, vec3 graze, float power, vec3 ambient) {
  float c = clamp(dot(nI, V), 0.0, 1.0);
  vec3 col = mix(graze, headOn, smoothstep(0.3, 0.8, c));
  return col * pow(c, power) * (ambient * 2.2 + 0.05);
}
vec3 birdSoftCeiling(vec3 fl) {
  fl = max(fl, vec3(0.0));
  float m = max(max(fl.r, fl.g), fl.b);
  return fl / (1.0 + m / 0.55);
}`;

// The body loft under the coat, drawn as overlapping feathers: wherever the contour
// feathers part, more feathers show, never bare plastic. aFeath = (s, around, weight,
// rows along s): rows of rounded tips pointing to the tail, odd rows half a feather off,
// a shadow under every tip, a shaft and barbs; it fades out before the cells get
// smaller than a few pixels (no shimmer at a distance).
export const SCALES_GLSL = /* glsl */ `
if (vFeath.z > 0.001) {
  vec2 g = vec2(vFeath.x * vFeath.w, vFeath.y * vFeath.w * 1.6);
  float row = floor(g.x);
  g.y += mod(row, 2.0) * 0.5;
  vec2 c = fract(g);
  float a = 2.0 * c.y - 1.0;
  float tip = 0.38 * (1.0 - a * a);
  float e = fract(c.x - tip);
  float shade = mix(0.62, 1.0, smoothstep(0.0, 0.3, e)) * mix(1.0, 0.9, smoothstep(0.75, 1.0, e));
  float shaft = 1.0 - 0.1 * (1.0 - smoothstep(0.0, 0.05, abs(a))) * smoothstep(0.1, 0.4, e);
  float barbs = 0.95 + 0.05 * sin((e * 1.2 + abs(a) * 1.8) * 38.0);
  float aa = clamp(1.6 - 2.5 * max(fwidth(g.x), fwidth(g.y)), 0.0, 1.0);
  diffuseColor.rgb *= mix(1.0, shade * shaft * barbs, vFeath.z * aa);
}`;

/**
 * Patch a MeshStandardMaterial with the structural-colour lobe, the ruffle hinge,
 * a downy rim light and matte feather specular. Returns the uniforms.
 */
export function applyPlumage(material, { flash = 1, power = 7, fluff = true, rim = 1.4, specular = 0.35, scales = false, key = 'bird-plumage-v3' } = {}) {
  const uniforms = { uFluff: { value: 0 }, uFlash: { value: flash }, uPower: { value: power }, uRim: { value: rim }, uSpec: { value: specular } };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec4 aIri;
attribute vec4 aIri2;
attribute vec4 aLift;
uniform float uFluff;
varying vec4 vIri;
varying vec4 vIri2;${scales ? '\nattribute vec4 aFeath;\nvarying vec4 vFeath;' : ''}`)
      .replace('#include <begin_vertex>', `vec3 transformed = vec3(position)${fluff ? ' + aLift.xyz * aLift.w * uFluff' : ''};
vIri = aIri; vIri2 = aIri2;${scales ? ' vFeath = aFeath;' : ''}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float uFlash;
uniform float uPower;
uniform float uRim;
uniform float uSpec;
varying vec4 vIri;
varying vec4 vIri2;
${scales ? 'varying vec4 vFeath;' : ''}
${IRIDESCENCE_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
${scales ? SCALES_GLSL : ''}`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
{
  vec3 V = geometryViewDir;
  vec3 ambient = (irradiance + iblIrradiance) * RECIPROCAL_PI;
  if (vIri.a > 0.001) {
    // each feather's platelets lean a little its own way
    float j = vIri2.a - 0.5;
    vec3 nI = normalize(normal + vec3(j * 0.5, -j * 0.3, 0.0));
    vec3 flash = birdStructural(nI, V, vIri.rgb, vIri2.rgb, uPower, ambient);
    #if NUM_DIR_LIGHTS > 0
    for (int i = 0; i < NUM_DIR_LIGHTS; i++) {
      vec3 Ld = directionalLights[i].direction;
      vec3 H = normalize(Ld + V);
      float nh = max(dot(nI, H), 0.0);
      float cl = max(dot(nI, Ld), 0.0);
      vec3 colL = mix(vIri2.rgb, vIri.rgb, smoothstep(0.3, 0.8, nh));
      flash += colL * pow(nh, uPower * 6.0) * cl * directionalLights[i].color * 0.3;
    }
    #endif
    totalEmissiveRadiance += birdSoftCeiling(flash * vIri.a * 3.0) * uFlash;
  }
  // downy edge light: thin barbs scatter at grazing angles (clamped base: never pow of a negative)
  float fres = pow(clamp(1.0 - abs(dot(normal, V)), 0.0, 1.0), 3.0);
  reflectedLight.indirectDiffuse += diffuseColor.rgb * ambient * fres * uRim;
  reflectedLight.directSpecular *= uSpec;
  reflectedLight.indirectSpecular *= uSpec;
}`);
  };
  material.customProgramCacheKey = () => `${key}-${fluff ? 1 : 0}${scales ? '-s' : ''}`;
  material.userData.plumage = uniforms;
  return uniforms;
}

/** The feather material: MeshStandard, vertex colours × the feather atlas, alpha-tested, both sides. */
export function createPlumageMaterial({ map = null, alphaTest = 0.42, flash = 1, side = THREE.DoubleSide, roughness = 0.78, fluff = true } = {}) {
  const m = new THREE.MeshStandardMaterial({ map, vertexColors: true, alphaTest: map ? alphaTest : 0, side, roughness, metalness: 0 });
  m.name = 'Feathers';
  applyPlumage(m, { flash, fluff });
  return m;
}
