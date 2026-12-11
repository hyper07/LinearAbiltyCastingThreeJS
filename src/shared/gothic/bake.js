// Light in the vertices, without a GPU: a portable stand-in for Pendulum
// Lab's ray-traced radiosity bake (vertexbake.js, WebGPU only — see tsl.js
// bakeVertexLight). Each vertex casts cosine-weighted rays through a
// three-mesh-bvh BVH of everything given; hits nearer than `radius` occlude
// it (more the nearer), and the result goes into the `color` attribute as a
// light factor (the material keeps the albedo, as glTF multiplies them):
//   colour = floor + (1 − floor) · AO^gamma  (+ `up` brighter towards the
//   vaults, − darker on downward faces: the lab's bake has the clerestory
//   light falling from above)
// Like the lab, long edges are split first (`maxEdge`), so a wall has
// vertices to hold its light. Works in node too.
import { BufferAttribute, BufferGeometry, DoubleSide, Float32BufferAttribute, Matrix3, Ray, Uint32BufferAttribute, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MeshBVH } from 'three-mesh-bvh';

// Splits edges longer than maxEdge (in halves, round after round), every
// attribute interpolated, edges shared by position so pieces stay joined.
export function subdivideLongEdges(geometry, maxEdge = 2, rounds = 6) {
  if (!maxEdge) return geometry;
  let g = geometry.index ? geometry : geometry.toNonIndexed();
  const ext = geometry.userData.exterior;
  for (let round = 0; round < rounds; round++) {
    const pos = g.attributes.position, idx = g.index.array, names = Object.keys(g.attributes);
    const data = names.map(n => ({ n, size: g.attributes[n].itemSize, a: Array.from(g.attributes[n].array) }));
    const P = data[names.indexOf('position')].a, limit = maxEdge * maxEdge;
    const key = i => `${Math.round(P[i * 3] * 1e4)},${Math.round(P[i * 3 + 1] * 1e4)},${Math.round(P[i * 3 + 2] * 1e4)}`;
    const ids = new Map(), at = new Int32Array(pos.count);
    for (let i = 0; i < pos.count; i++) { const k = key(i); if (!ids.has(k)) ids.set(k, ids.size); at[i] = ids.get(k); }
    const len = (a, b) => (P[a * 3] - P[b * 3]) ** 2 + (P[a * 3 + 1] - P[b * 3 + 1]) ** 2 + (P[a * 3 + 2] - P[b * 3 + 2]) ** 2;
    const ek = (a, b) => at[a] < at[b] ? at[a] * 4194304 + at[b] : at[b] * 4194304 + at[a];
    const marked = new Set();
    for (let t = 0; t < idx.length; t += 3) for (let e = 0; e < 3; e++) { const a = idx[t + e], b = idx[t + (e + 1) % 3]; if (len(a, b) > limit) marked.add(ek(a, b)); }
    if (!marked.size) break;
    let count = pos.count; const mids = new Map(), out = [];
    const extFlags = ext ? Array.from(round === 0 ? ext : g.userData.exterior) : null;
    const mid = (a, b) => {
      const k = a < b ? a * 4194304 + b : b * 4194304 + a; let m = mids.get(k);
      if (m === undefined) { m = count++; for (const { size, a: arr } of data) for (let c = 0; c < size; c++) arr.push((arr[a * size + c] + arr[b * size + c]) / 2); if (extFlags) extFlags.push(extFlags[a] & extFlags[b]); mids.set(k, m); }
      return m;
    };
    for (let t = 0; t < idx.length; t += 3) {
      const c = [idx[t], idx[t + 1], idx[t + 2]], s = [0, 1, 2].map(e => marked.has(ek(c[e], c[(e + 1) % 3]))), n = s[0] + s[1] + s[2];
      if (n === 0) out.push(...c);
      else if (n === 1) { const e = s.indexOf(true), a = c[e], b = c[(e + 1) % 3], o = c[(e + 2) % 3], m = mid(a, b); out.push(a, m, o, m, b, o); }
      else if (n === 2) { const u = s.indexOf(false), a = c[(u + 1) % 3], b = c[(u + 2) % 3], o = c[u], ab = mid(a, b), bc = mid(b, o); out.push(ab, b, bc, a, ab, bc, a, bc, o); }
      else { const m01 = mid(c[0], c[1]), m12 = mid(c[1], c[2]), m20 = mid(c[2], c[0]); out.push(c[0], m01, m20, m01, c[1], m12, m20, m12, c[2], m01, m12, m20); }
    }
    const next = new BufferGeometry();
    for (const { n, size, a } of data) {
      if (n === 'normal') for (let i = 0; i < a.length; i += 3) { const l = Math.hypot(a[i], a[i + 1], a[i + 2]) || 1; a[i] /= l; a[i + 1] /= l; a[i + 2] /= l; }
      next.setAttribute(n, new Float32BufferAttribute(a, size));
    }
    next.setIndex(new Uint32BufferAttribute(out, 1));
    next.userData = { ...geometry.userData, exterior: extFlags ? Uint8Array.from(extFlags) : undefined };
    next.name = geometry.name;
    g = next;
  }
  return g;
}

const _ray = new Ray(), _n = new Vector3(), _p = new Vector3(), _t = new Vector3(), _b = new Vector3(), _d = new Vector3(), _nm = new Matrix3();

/**
 * Bakes ambient occlusion into the vertex colours of `meshes` (Mesh list,
 * world transforms applied for the rays; geometries are subdivided and
 * replaced). `occluders` adds more meshes that only cast. Returns stats.
 * Options: rays 24, radius 3 (m), floor .22, gamma 1.2, up .25, maxEdge 2,
 * skipExterior (the builder's outside faces get the plain floor value).
 */
export function bakeVertexAO(meshes, { occluders = [], rays = 24, radius = 3, floor = .22, gamma = 1.2, up = .25, maxEdge = 2, skipExterior = true, onProgress = null } = {}) {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  for (const mesh of meshes) {
    mesh.updateWorldMatrix(true, false);
    const sub = subdivideLongEdges(mesh.geometry, maxEdge);
    if (sub !== mesh.geometry) mesh.geometry = sub;
  }
  // One BVH of every caster, in world space.
  const world = [...meshes, ...occluders].map(m => {
    const g = new BufferGeometry();
    g.setAttribute('position', m.geometry.attributes.position.clone().applyMatrix4(m.matrixWorld));
    g.setIndex(m.geometry.index ? m.geometry.index.clone() : null);
    return g.index ? g : g.toNonIndexed();
  });
  const all = mergeGeometries(world.map(g => (g.index ? g : g)), false);
  const bvh = new MeshBVH(all);
  // Directions: a cosine-weighted spiral (Fibonacci on the disc), turned per vertex.
  const dirs = Array.from({ length: rays }, (_, i) => { const r = Math.sqrt((i + .5) / rays), a = i * 2.399963; return [r * Math.cos(a), r * Math.sin(a), Math.sqrt(Math.max(0, 1 - r * r))]; });
  let vertices = 0;
  for (const mesh of meshes) {
    const g = mesh.geometry, pos = g.attributes.position, nor = g.attributes.normal, n = pos.count;
    const colour = new Float32Array(n * 3), ext = skipExterior ? g.userData.exterior : null;
    _nm.getNormalMatrix(mesh.matrixWorld);
    for (let i = 0; i < n; i++) {
      if (ext?.[i]) { colour.fill(floor, i * 3, i * 3 + 3); continue; }
      _p.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      _n.fromBufferAttribute(nor, i).applyMatrix3(_nm).normalize();
      // tangent frame (Duff et al.), turned by a per-vertex angle
      const s = _n.z >= 0 ? 1 : -1, a = -1 / (s + _n.z), b = _n.x * _n.y * a;
      _t.set(1 + s * _n.x * _n.x * a, s * b, -s * _n.x); _b.set(b, s + _n.y * _n.y * a, -_n.y);
      const spin = (i * 0.618034) % 1 * Math.PI * 2, cs = Math.cos(spin), sn = Math.sin(spin);
      let occ = 0;
      for (const [x, y, z] of dirs) {
        const rx = x * cs - y * sn, ry = x * sn + y * cs;
        _d.copy(_t).multiplyScalar(rx).addScaledVector(_b, ry).addScaledVector(_n, z).normalize();
        _ray.origin.copy(_p).addScaledVector(_n, .01); _ray.direction.copy(_d);
        const hit = bvh.raycastFirst(_ray, DoubleSide, 0, radius);
        if (hit) occ += 1 - hit.distance / radius;
      }
      const ao = Math.max(0, 1 - occ / rays) ** gamma;
      const lift = 1 + up * _n.y;
      const v = Math.min(1, (floor + (1 - floor) * ao) * lift);
      colour[i * 3] = colour[i * 3 + 1] = colour[i * 3 + 2] = v;
    }
    g.setAttribute('color', new BufferAttribute(colour, 3));
    vertices += n;
    onProgress?.(vertices);
  }
  all.dispose();
  return { vertices, seconds: ((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0) / 1000 };
}

/**
 * Sorts a builder geometry's triangles by their `paint` and adds a group
 * per paint (material index = paint: 0 stone, 1 gilding, 2 ultramarine,
 * 3 foliage, 4 sculpture) — use with createPaintMaterials().
 */
export function splitByPaint(geometry) {
  const paint = geometry.attributes.paint, index = geometry.index.array;
  if (!paint) { geometry.clearGroups(); geometry.addGroup(0, index.length, 0); return geometry; }
  const buckets = [[], [], [], [], []];
  for (let t = 0; t < index.length; t += 3) buckets[Math.max(0, Math.min(4, Math.round(paint.getX(index[t]))))].push(index[t], index[t + 1], index[t + 2]);
  const out = new Uint32Array(index.length); let o = 0;
  geometry.clearGroups();
  buckets.forEach((list, k) => { if (!list.length) return; out.set(list, o); geometry.addGroup(o, list.length, k); o += list.length; });
  geometry.setIndex(new BufferAttribute(out, 1));
  return geometry;
}

/**
 * The glass geometry (one with per-vertex `tag`s, from the builders) split
 * per window shape, each with uv remapped 0–1 over its shape's rectangle:
 * [{ key, tag, geometry }]. Give each its own createStainedGlass texture.
 */
export function splitGlassByShape(geometry) {
  const tag = geometry.attributes.tag, uv = geometry.attributes.uv, index = geometry.index.array, groups = new Map();
  for (let t = 0; t < index.length; t += 3) {
    const v = index[t], key = [tag.getX(v), tag.getY(v), tag.getZ(v), tag.getW(v)].map(x => +x.toFixed(3)).join();
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(index[t], index[t + 1], index[t + 2]);
  }
  return [...groups].map(([key, tris]) => {
    const t4 = key.split(',').map(Number), [hw, spring, rise, sill] = t4;
    const [x0, y0, x1, y1] = sill < 0 ? [-hw, spring - hw, hw, spring + hw] : [-hw, sill, hw, spring + rise];
    const remap = new Map(), pos = [], nor = [], uvs = [], idx = [];
    for (const v of tris) {
      if (!remap.has(v)) {
        remap.set(v, pos.length / 3);
        pos.push(geometry.attributes.position.getX(v), geometry.attributes.position.getY(v), geometry.attributes.position.getZ(v));
        nor.push(geometry.attributes.normal.getX(v), geometry.attributes.normal.getY(v), geometry.attributes.normal.getZ(v));
        uvs.push((uv.getX(v) - x0) / (x1 - x0), (uv.getY(v) - y0) / (y1 - y0));
      }
      idx.push(remap.get(v));
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
    g.setIndex(idx);
    return { key, tag: t4, geometry: g };
  });
}
