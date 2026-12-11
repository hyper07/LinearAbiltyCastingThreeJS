/**
 * Camera-facing ribbons from a polyline — one helper for lightning bolts and
 * wind streaks. Each point becomes two vertices pushed apart in the vertex
 * shader, perpendicular to both the line and the view ray, so a thin stroke
 * never goes edge-on.
 */
import * as THREE from 'three';

/**
 * @param {Array<{x,y,z}>} points
 * @param {number|((u:number)=>number)} width  metres (or a function of u 0..1)
 */
export function ribbonGeometry(points, width = 1) {
  const n = points.length;
  const pos = new Float32Array(n * 2 * 3);
  const tan = new Float32Array(n * 2 * 3);
  const side = new Float32Array(n * 2);
  const u = new Float32Array(n * 2);
  const wid = new Float32Array(n * 2);
  let len = 0;
  const acc = [0];
  for (let i = 1; i < n; i++) {
    len += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y, points[i].z - points[i - 1].z);
    acc.push(len);
  }
  for (let i = 0; i < n; i++) {
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(n - 1, i + 1)];
    const tx = b.x - a.x;
    const ty = b.y - a.y;
    const tz = b.z - a.z;
    const uu = len > 0 ? acc[i] / len : 0;
    const w = typeof width === 'function' ? width(uu) : width;
    for (let s = 0; s < 2; s++) {
      const k = i * 2 + s;
      pos.set([points[i].x, points[i].y, points[i].z], k * 3);
      tan.set([tx, ty, tz], k * 3);
      side[k] = s ? 1 : -1;
      u[k] = uu;
      wid[k] = w;
    }
  }
  const idx = [];
  for (let i = 0; i < n - 1; i++) {
    const a = i * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aTangent', new THREE.BufferAttribute(tan, 3));
  g.setAttribute('aSide', new THREE.BufferAttribute(side, 1));
  g.setAttribute('aU', new THREE.BufferAttribute(u, 1));
  g.setAttribute('aWidth', new THREE.BufferAttribute(wid, 1));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

/** Vertex shader for ribbonGeometry: varyings vU (along) and vV (-1..1 across). */
export const RIBBON_VERT = /* glsl */ `
attribute vec3 aTangent;
attribute float aSide;
attribute float aU;
attribute float aWidth;
uniform float uWidthScale;
varying float vU;
varying float vV;
varying float vViewZ;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vec3 t = (modelViewMatrix * vec4(aTangent, 0.0)).xyz;
  vec3 s = cross(normalize(t + 1e-6), normalize(mv.xyz));
  float l = length(s);
  s = l > 1e-5 ? s / l : vec3(1.0, 0.0, 0.0);
  mv.xyz += s * aSide * aWidth * 0.5 * uWidthScale;
  vU = aU;
  vV = aSide;
  vViewZ = -mv.z;
  gl_Position = projectionMatrix * mv;
}
`;
