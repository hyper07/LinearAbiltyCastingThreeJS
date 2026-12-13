// createFeather(spec): one feather as a mesh — rachis, two vanes lofted along
// it, barbs painted into its texture — and the feather atlas a bird's plumage
// shares. Shape and pattern maths: featherShape.js (pure).
//
// The feather frame: +Y along the rachis (root at 0), +X across toward the
// outer vane, +Z out of the upper surface. A tile's texture spans
// x ∈ [-xMax, xMax], y ∈ [0, length]; the geometry samples the same box.
import * as THREE from 'three';
import { featherSpec, vaneHalfWidths, rachisPoint, vaneCoverage, patternAt, hexToRgb } from './featherShape.js';
import { createPlumageMaterial } from './iridescence.js';
import { clamp, smoothstep, lerp, mulberry32 } from './math.js';

const hash = (n) => {
  let h = (n * 374761393) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/** Half-extent across the tile (m) for a spec: the widest vane plus the rachis sweep. */
export function tileXMax(spec) {
  let m = 0;
  for (let i = 0; i <= 32; i++) {
    const v = i / 32;
    const { inner, outer } = vaneHalfWidths(spec, v);
    const rx = rachisPoint(spec, v)[0];
    m = Math.max(m, Math.abs(rx - inner * spec.width), Math.abs(rx + outer * spec.width));
  }
  return m * 1.06 + spec.width * 0.02;
}

/**
 * Paint one feather into a canvas region (RGBA, sRGB, unpremultiplied).
 * Every pixel gets a colour (so mipmaps don't bleed dark), alpha is the outline.
 */
export function paintFeather(ctx, x0, y0, w, h, specIn, seed = 1) {
  const spec = featherSpec(specIn);
  const xMax = tileXMax(spec);
  const img = ctx.createImageData(w, h);
  const d = img.data;
  const L = spec.length, W = spec.width;
  const tanA = Math.tan(Math.max(5, spec.barbAngle) * Math.PI / 180);
  const rp = [0, 0, 0];
  const flight = spec.type === 'flight' || spec.type === 'tail';
  const down = spec.type === 'down';
  for (let py = 0; py < h; py++) {
    const v = 1 - (py + 0.5) / h;
    rachisPoint(spec, v, rp);
    const { inner, outer } = vaneHalfWidths(spec, v);
    const quillW = W * (flight ? 0.03 : 0.04) * (1 - 0.75 * v) + xMax * 0.012;
    for (let px = 0; px < w; px++) {
      const X = ((px + 0.5) / w * 2 - 1) * xMax;
      const rel = X - rp[0];
      const vw = (rel < 0 ? inner : outer) * W;
      const u = vw > 1e-7 ? rel / vw : rel < 0 ? -9 : 9;
      const across = Math.abs(rel);
      const along = v * L - across / tanA;
      const phase = along * 100 * spec.barbDensity * (flight ? 1 : 1.25) + (rel < 0 ? 0.37 : 0);
      const barb = Math.floor(phase) + (rel < 0 ? 7919 : 0);
      const rnd = hash(barb * 31 + seed);
      const ridge = 0.5 + 0.5 * Math.cos(2 * Math.PI * phase);
      let a;
      let col = patternAt(spec, clamp(u, -1, 1), v);
      if (down) {
        // down: soft barbs spraying from a short shaft
        const cy = 0.12 * L;
        const dy = v * L - cy, dx = rel;
        const r = Math.hypot(dx, dy);
        const ang = Math.atan2(dx, Math.max(dy, -0.2 * L));
        const N = 18;
        const k = Math.round(ang / (2.6 / N));
        const da = (ang - k * (2.6 / N)) * r + Math.sin(r / L * 14 + k) * 0.01 * L;
        const len = (0.55 + 0.45 * hash(k + seed * 13)) * L * 0.86;
        a = Math.abs(ang) < 1.35 && r < len ? 1 - smoothstep(0.004 * L, 0.012 * L, Math.abs(da)) : 0;
        // barbules: fuzz along each barb
        a = Math.max(a * 0.95, (Math.abs(ang) < 1.35 && r < len ? 0.35 : 0) * hash(px * 7 + py * 131 + seed));
        a *= 1 - smoothstep(0.6, 1, r / len);
        col = col.map((c) => c * (0.8 + 0.3 * (1 - r / L)));
      } else {
        a = vaneCoverage(spec, u, v, rnd);
        // loose feathers: toward the edge the barbs stand apart, you see between them
        if (spec.loose > 0) {
          const open = smoothstep(lerp(0.7, 0.15, spec.loose), 1, Math.abs(u)) * spec.loose;
          a *= 1 - open * (1 - smoothstep(0.3, 0.6, ridge));
        }
        // the quill: solid along the root and the shaft
        if (across < quillW && v > 0.002 && v < 0.97) a = 1;
        // a few barbs come unzipped near the edge of a blade
        if (flight && rnd < 0.03 && Math.abs(u) > 0.55) a *= smoothstep(0.2, 0.5, ridge);
        // shading: barbs (fine ridges), root shadow under the next feather, quill
        // (contour barbs: low contrast — at body scale a strong comb reads as weave)
        let shade = flight ? 0.88 + 0.2 * ridge : 0.86 + 0.16 * ridge;
        shade *= flight ? 0.9 + 0.2 * rnd : 0.95 + 0.1 * rnd;
        if (!flight) shade *= lerp(0.82, 1, smoothstep(0.04, 0.45, v));
        else shade *= lerp(0.7, 1, smoothstep(0, 0.2, v)) * (rel > 0 ? 0.92 : 1);
        col = col.map((c) => c * shade);
        const q = 1 - smoothstep(quillW * 0.55, quillW, across);
        if (q > 0) {
          const qc = col.map((c, i) => clamp(c * 1.55 + 0.06 + (i === 2 ? -0.01 : 0), 0, 1));
          // (spec.shaft: how pale the shaft shows, default 1; an owl's buff remiges hide theirs)
          col = col.map((c, i) => lerp(c, qc[i], q * (flight ? 0.75 : 0.4) * (spec.shaft ?? 1) * (1 - smoothstep(0.7, 1, v))));
        }
      }
      const o = (py * w + px) * 4;
      d[o] = clamp(col[0], 0, 1) * 255;
      d[o + 1] = clamp(col[1], 0, 1) * 255;
      d[o + 2] = clamp(col[2], 0, 1) * 255;
      d[o + 3] = clamp(a, 0, 1) * 255;
    }
  }
  ctx.putImageData(img, x0, y0);
  return { xMax, spec };
}

const makeCanvas = (w, h) => {
  if (typeof OffscreenCanvas !== 'undefined' && typeof document === 'undefined') return new OffscreenCanvas(w, h);
  return Object.assign(document.createElement('canvas'), { width: w, height: h });
};

/**
 * A feather atlas: one tile per named spec. tiles: { name: spec }.
 * Returns { texture, canvas, tiles: { name: { rect: [u0, v0, u1, v1], xMax, spec } } }.
 * Tiles are tileW × tileH (default 128 × 512), eight to a row.
 */
export function createFeatherAtlas(tiles, { tileW = 128, tileH = 512, cols = 8, seed = 11 } = {}) {
  const names = Object.keys(tiles);
  const rows = Math.max(1, Math.ceil(names.length / cols));
  const W = tileW * Math.min(cols, Math.max(1, names.length));
  const Wp = Math.pow(2, Math.ceil(Math.log2(W)));
  const Hp = Math.pow(2, Math.ceil(Math.log2(tileH * rows)));
  const canvas = makeCanvas(Wp, Hp);
  const ctx = canvas.getContext('2d', { willReadFrequently: false });
  const out = {};
  names.forEach((name, i) => {
    const cx = (i % cols) * tileW, cy = Math.floor(i / cols) * tileH;
    const { xMax, spec } = paintFeather(ctx, cx, cy, tileW, tileH, tiles[name], seed + i * 101);
    // uv rect (texture v is flipped: canvas top = v 1); half a texel in from the edges
    const u0 = (cx + 0.5) / Wp, u1 = (cx + tileW - 0.5) / Wp;
    const v1 = 1 - (cy + 0.5) / Hp, v0 = 1 - (cy + tileH - 0.5) / Hp;
    out[name] = { rect: [u0, v0, u1, v1], xMax, spec };
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.name = 'feather-atlas';
  return { texture, canvas, tiles: out, size: [Wp, Hp] };
}

/**
 * Feather surface vertices in the feather frame. along × across grid; the
 * vanes are cupped (edges curl down) and the rachis bows. Returns
 * { positions: [x, y, z][], uvs: [u, v][] (tile space 0…1), along, across }.
 */
export function featherSurface(specIn, { along = 8, across = 5, xMax } = {}) {
  const spec = featherSpec(specIn);
  const xm = xMax ?? tileXMax(spec);
  const W = spec.width;
  const positions = [], uvs = [];
  const rp = [0, 0, 0];
  for (let i = 0; i <= along; i++) {
    // denser toward the tip, where the outline turns
    const t = i / along;
    const v = Math.min(1, t * (1.02 - 0.02 * t));
    rachisPoint(spec, v, rp);
    const { inner, outer } = vaneHalfWidths(spec, Math.min(0.995, Math.max(v, spec.calamus + 0.02)));
    for (let j = 0; j <= across; j++) {
      const u = (j / across) * 2 - 1;
      // a little wider than the outline: the texture's alpha draws the edge
      const half = (u < 0 ? inner : outer) * W * 1.12 + xm * 0.04;
      const x = rp[0] + u * half;
      const flatX = clamp(x, -xm, xm);
      const z = rp[2] - spec.cup * W * u * u * (0.5 + 0.5 * Math.sin(Math.PI * clamp(v, 0, 1)));
      positions.push([flatX, rp[1], z]);
      uvs.push([(flatX / xm + 1) / 2, clamp(rp[1] / spec.length, 0, 1)]);
    }
  }
  return { positions, uvs, along, across, spec, xMax: xm };
}

/** Triangle indices for an along × across grid (front face = +Z). */
export function gridIndices(along, across, base = 0, out = []) {
  const row = across + 1;
  for (let i = 0; i < along; i++) {
    for (let j = 0; j < across; j++) {
      const a = base + i * row + j, b = a + 1, c = a + row, d = c + 1;
      out.push(a, b, c, b, d, c);
    }
  }
  return out;
}

/**
 * One feather, ready to add to a scene (the feather inspector, a quill on a
 * desk, a feather drifting down). spec: featherShape.js fields — type, length,
 * width, curvature, asymmetry, barbDensity, tip, pattern, iridescence…
 * Options: resolution (tile px, default 256 × 1024), lod ('hero' | 'card').
 * Returns a Mesh (feather frame: root at the origin, along +Y) with
 * userData { spec, texture }.
 */
export function createFeather(specIn, { resolution = 256, lod = 'hero', seed = 3 } = {}) {
  const spec = featherSpec(specIn);
  const canvas = makeCanvas(resolution, resolution * 4);
  const ctx = canvas.getContext('2d');
  const { xMax } = paintFeather(ctx, 0, 0, resolution, resolution * 4, spec, seed);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  const surf = featherSurface(spec, lod === 'hero' ? { along: 24, across: 8, xMax } : { along: 2, across: 1, xMax });
  const pos = [], uv = [], col = [], iri = [], iri2 = [];
  const ic = spec.iridescence ? new THREE.Color(spec.iridescence.colour) : new THREE.Color(0);
  const ig = spec.iridescence ? new THREE.Color(spec.iridescence.graze ?? spec.iridescence.colour) : new THREE.Color(0);
  const strength = spec.iridescence?.strength ?? 0;
  surf.positions.forEach((p, k) => {
    pos.push(...p);
    uv.push(...surf.uvs[k]);
    col.push(1, 1, 1);
    iri.push(ic.r, ic.g, ic.b, strength * 0.5);
    iri2.push(ig.r, ig.g, ig.b, 0.5);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aIri', new THREE.Float32BufferAttribute(iri, 4));
  g.setAttribute('aIri2', new THREE.Float32BufferAttribute(iri2, 4));
  g.setIndex(gridIndices(surf.along, surf.across));
  g.computeVertexNormals();
  const mat = createPlumageMaterial({ map: texture, alphaTest: 0.35, fluff: false });
  const mesh = new THREE.Mesh(g, mat);
  mesh.name = `Feather (${spec.type})`;
  // the rachis as a thin tapered tube (hero only): it catches the light the vane can't
  if (lod === 'hero') {
    const pts = [];
    const rp = [0, 0, 0];
    for (let i = 0; i <= 16; i++) {
      rachisPoint(spec, (i / 16) * 0.97, rp);
      pts.push(new THREE.Vector3(rp[0], rp[1], rp[2] + spec.width * 0.01));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const tube = new THREE.TubeGeometry(curve, 32, spec.width * 0.022, 6, false);
    // taper toward the tip
    const p = tube.attributes.position;
    const v3 = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v3.fromBufferAttribute(p, i);
      const t = clamp(v3.y / spec.length, 0, 1);
      const c = curve.getPoint(t);
      v3.sub(c).multiplyScalar(1 - 0.8 * t).add(c);
      p.setXYZ(i, v3.x, v3.y, v3.z);
    }
    tube.computeVertexNormals();
    const base = hexToRgb(spec.base);
    const quill = new THREE.Mesh(tube, new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(...base.map((c) => clamp(c * 1.6 + 0.12, 0, 1)), THREE.SRGBColorSpace), roughness: 0.45 }));
    quill.name = 'Rachis';
    mesh.add(quill);
  }
  mesh.userData = { spec, texture, xMax };
  return mesh;
}

export { mulberry32 };
