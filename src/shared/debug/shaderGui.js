/**
 * Live-tune shader uniforms from comments in the GLSL — the idea of luruke's
 * magicshader (no licence upstream, so learnt, not copied): write
 *
 *   uniform float uGlow;   // ui({ value: 0.5, min: 0, max: 2, step: 0.01 })
 *   uniform vec3  uTint;   // ui({ value: '#ff8040' })
 *   uniform vec2  uOffset; // ui({ value: [0, 0], min: -1, max: 1 })
 *   uniform bool  uBands;  // ui({ value: true })
 *
 * and call shaderGui(material, gui): missing uniforms are created with their
 * value, and a lil-gui folder gets a slider / colour / checkbox per uniform.
 * Works on ShaderMaterial and RawShaderMaterial (WebGL2).
 *
 *   import GUI from 'lil-gui';
 *   import { shaderGui } from '/src/shared/debug/shaderGui.js';
 *   shaderGui(material, new GUI(), { title: 'Water' });
 */
import * as THREE from 'three';

/** Relaxed object literal → JSON (unquoted keys, single quotes, trailing commas). */
function relaxed(src) {
  const json = src
    .replace(/'([^']*)'/g, '"$1"')
    .replace(/([{,]\s*)([A-Za-z_$][\w$]*)\s*:/g, '$1"$2":')
    .replace(/,\s*([}\]])/g, '$1');
  return JSON.parse(json);
}

/** Uniform declarations with a ui({...}) comment → [{ name, type, options }]. Pure. */
export function parseUiComments(...sources) {
  const out = [];
  const seen = new Set();
  const re = /uniform\s+(?:(?:lowp|mediump|highp)\s+)?(float|int|bool|vec2|vec3|vec4)\s+(\w+)\s*;\s*\/\/\s*ui\((\{[^\n]*\})\)/g;
  for (const src of sources) {
    let m;
    while ((m = re.exec(src ?? ''))) {
      if (seen.has(m[2])) continue;
      seen.add(m[2]);
      let options = {};
      try { options = relaxed(m[3]); } catch { /* keep defaults */ }
      out.push({ name: m[2], type: m[1], options });
    }
  }
  return out;
}

function initial(type, v) {
  if (type === 'vec3' && (typeof v === 'string' || v == null)) return new THREE.Color(v ?? '#ffffff');
  if (type === 'vec2') return new THREE.Vector2(...(v ?? [0, 0]));
  if (type === 'vec3') return new THREE.Vector3(...v);
  if (type === 'vec4') return new THREE.Vector4(...(v ?? [0, 0, 0, 0]));
  if (type === 'bool') return !!v;
  return v ?? 0;
}

export function shaderGui(material, gui, { title = material.name || material.type } = {}) {
  const folder = gui.addFolder(title);
  for (const { name, type, options: o } of parseUiComments(material.vertexShader, material.fragmentShader)) {
    material.uniforms[name] ??= { value: initial(type, o.value) };
    const u = material.uniforms[name];
    const label = o.label ?? name;
    if (u.value?.isColor) folder.addColor(u, 'value').name(label);
    else if (typeof u.value === 'boolean') folder.add(u, 'value').name(label);
    else if (typeof u.value === 'number') folder.add(u, 'value', o.min ?? 0, o.max ?? 1, o.step ?? (type === 'int' ? 1 : 0.001)).name(label);
    else for (const axis of ['x', 'y', 'z', 'w'].filter((a) => a in u.value)) folder.add(u.value, axis, o.min ?? -1, o.max ?? 1, o.step ?? 0.001).name(`${label}.${axis}`);
  }
  return folder;
}
