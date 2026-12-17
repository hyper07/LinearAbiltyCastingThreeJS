/**
 * The pieces kept from the three.js resources list (knowledge/threejs-resources.md):
 * matcap catalogue and picking, procedural matcaps, GPU-particle maths, VFX
 * texture pixels, the PNG/OBJ/GLB plumbing of the fetch scripts, the Freesound
 * licence filter and the shader-comment GUI parser. All pure — no renderer.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import {
  MATCAP_LOOKS, MATCAP_TAGS, catalogueRow, classifyMatcap, colorDistance, matcapFeatures, matcapPixels, parseMatcapName, pickMatcap, pickMatcaps, rgbToHsl
} from '../../src/shared/matcap/catalog.js';
import { aliveAt, allocate, emitCount, keys4, overLife, positionAt, rng, spawnShape, spriteFrame } from '../../src/shared/particles/maths.js';
import { VFX_KINDS, fbm, vfxPixels } from '../../src/shared/vfxtex/pixels.js';
import { decodePng, parseObj, parseStl, writeGlb, vertexNormals } from '../../scripts/library/resources.mjs';
import { classifyLicence } from '../../scripts/library/freesound.mjs';
import { parseUiComments } from '../../src/shared/debug/shaderGui.js';

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} ≈ ${b}`);

/* ------------------------------------------------------------- matcaps */

test('matcap names: nidorx files parse to an id and their colours, dominant first', () => {
  const p = parseMatcapName('256/3B3C3F_DAD9D5_929290_ABACA8-256px.png');
  assert.equal(p.id, '3B3C3F_DAD9D5_929290_ABACA8');
  assert.deepEqual(p.colors, ['#3b3c3f', '#dad9d5', '#929290', '#abaca8']);
  assert.equal(parseMatcapName('readme.png'), null);
  assert.equal(parseMatcapName('ZZZZZZ_000000-256px.png'), null);
});

test('matcap catalogue: knowledge/matcaps.json is well formed and every row has a known tag', () => {
  const json = JSON.parse(readFileSync('knowledge/matcaps.json', 'utf8'));
  assert.ok(json.items.length > 600, `${json.items.length} rows`);
  assert.deepEqual(json.columns.slice(0, 3), ['id', 'tag', 'colors']);
  const ids = new Set();
  for (const row of json.items) {
    const [id, tag, colors] = row;
    assert.ok(MATCAP_TAGS.includes(tag), `${id}: ${tag}`);
    assert.ok(!ids.has(id), id);
    ids.add(id);
    assert.ok(colors.split(' ').every((c) => /^[0-9a-f]{6}$/.test(c)), id);
  }
  // Every tag the classifier gives is counted in the header.
  assert.equal(Object.values(json.tags).reduce((a, b) => a + b, 0), json.items.length);
  assert.ok(json.licence && json.credit, 'licence note and credit line kept');
});

test('matcap classifier: banded → toon, busy texture → textured, contrasty → metal, soft → clay', () => {
  const base = { mean: 0.5, std: 0.1, saturation: 0.2, hue: 200, specular: 0, bright: 0, dark: 0, grad: 0.004, flat: 0.1, edge: 0, rimRatio: 1 };
  assert.equal(classifyMatcap({ ...base, flat: 0.7, edge: 0.05, std: 0.25 }), 'toon');
  assert.equal(classifyMatcap({ ...base, grad: 0.03 }), 'textured');
  assert.equal(classifyMatcap({ ...base, std: 0.3, bright: 0.1, dark: 0.3 }), 'metal');
  assert.equal(classifyMatcap({ ...base, rimRatio: 2.2, mean: 0.3 }), 'glass-ish');
  assert.equal(classifyMatcap({ ...base, specular: 0.02, std: 0.15 }), 'plastic');
  assert.equal(classifyMatcap({ ...base, hue: 22, saturation: 0.4, mean: 0.6 }), 'skin');
  assert.equal(classifyMatcap(base), 'clay');
});

test('matcap features of our own procedural looks land in sensible tags', () => {
  const tagOf = (look) => {
    const px = matcapPixels(96, look);
    return classifyMatcap(matcapFeatures(px, 96, 96, 4));
  };
  assert.ok(['metal', 'plastic'].includes(tagOf('chrome')), tagOf('chrome'));
  assert.notEqual(tagOf('clay'), 'metal');
  const std = (look) => matcapFeatures(matcapPixels(96, look), 96, 96, 4).std;
  assert.ok(std('chrome') > std('clay'), 'chrome is more contrasty than clay');
  const f = matcapFeatures(matcapPixels(96, 'plastic'), 96, 96, 4);
  assert.ok(f.specular > 0, 'plastic has a white highlight');
});

test('matcap picking: by tag, by closest colour, by seed (stable)', () => {
  const items = [
    catalogueRow('FF0000_800000-256px.png', { mean: 0.4, std: 0.15, saturation: 0.6, hue: 0, specular: 0.02, bright: 0, dark: 0, grad: 0.004, flat: 0.1, edge: 0, rimRatio: 1 }, 'a'),
    catalogueRow('0000FF_000080-256px.png', { mean: 0.3, std: 0.3, saturation: 0.6, hue: 240, specular: 0, bright: 0.1, dark: 0.3, grad: 0.004, flat: 0.1, edge: 0, rimRatio: 1 }, 'b'),
    catalogueRow('808080_404040-256px.png', { mean: 0.5, std: 0.05, saturation: 0, hue: 0, specular: 0, bright: 0, dark: 0, grad: 0.004, flat: 0.1, edge: 0, rimRatio: 1 }, 'c')
  ];
  assert.equal(items[0].tag, 'plastic');
  assert.equal(items[1].tag, 'metal');
  assert.ok(items[0].words.includes('red') && items[1].words.includes('blue') && items[2].words.includes('grey'));
  assert.equal(pickMatcap(items, { tag: 'metal' }).id, '0000FF_000080');
  assert.equal(pickMatcap(items, { color: '#e01010' }).id, 'FF0000_800000');
  assert.equal(pickMatcap(items, '#7a7a7a').id, '808080_404040');
  assert.equal(pickMatcap(items, { word: 'blue' }).id, '0000FF_000080');
  const a = pickMatcaps(items, { seed: 3 }).map((r) => r.id);
  assert.deepEqual(a, pickMatcaps(items, { seed: 3 }).map((r) => r.id));
  assert.ok(colorDistance('#ff0000', '#fe0101') < 2 && colorDistance('#ff0000', '#0000ff') > 100);
  near(rgbToHsl([255, 0, 0]).h, 0);
});

test('procedural matcaps: deterministic, lit from the top left, rim colour outside the disc', () => {
  for (const look of Object.keys(MATCAP_LOOKS)) {
    const a = matcapPixels(32, look);
    assert.equal(a.length, 32 * 32 * 4);
    assert.deepEqual(a, matcapPixels(32, look), look);
  }
  const px = matcapPixels(64, 'clay');
  const lum = (x, y) => { const i = (y * 64 + x) * 4; return px[i] + px[i + 1] + px[i + 2]; };
  assert.ok(lum(20, 20) > lum(44, 44), 'upper-left brighter than lower-right');
  assert.equal(px[3], 255);
  const toon = matcapPixels(64, 'toon');
  const levels = new Set();
  for (let x = 8; x < 56; x++) { const i = (32 * 64 + x) * 4; levels.add(toon[i]); }
  assert.ok(levels.size < 24, `toon bands: ${levels.size} levels across a row`);
});

/* ----------------------------------------------------------- particles */

test('particles: values over life go through 4 keys, widened from scalars and pairs', () => {
  const k = [0, 1, 0.5, 0];
  near(overLife(k, 0), 0);
  near(overLife(k, 1 / 3), 1);
  near(overLife(k, 0.5), 0.75);
  near(overLife(k, 1), 0);
  near(overLife(k, 2), 0);
  near(overLife(3, 0.7), 3);
  assert.deepEqual(keys4(2), [2, 2, 2, 2]);
  const pair = keys4([0, 3]);
  near(pair[1], 1); near(pair[2], 2); near(pair[3], 3);
});

test('particles: closed-form motion matches a fine Euler integration, drag included', () => {
  const p0 = [1, 2, 3], v = [2, 5, -1], a = [0, -9.8, 0.5], drag = 1.3, T = 1.7;
  let p = [...p0], vel = [...v], launch = [...v];
  const dt = 1e-4;
  for (let t = 0; t < T - 1e-9; t += dt) {
    // launch velocity decays with drag; acceleration integrates undamped (as in the shader)
    for (let i = 0; i < 3; i++) {
      p[i] += (launch[i] + a[i] * t) * dt;
      launch[i] *= Math.exp(-drag * dt);
    }
  }
  const q = positionAt(p0, v, a, drag, T);
  for (let i = 0; i < 3; i++) near(q[i], p[i], 2e-3);
  // No drag: plain ballistic.
  const b = positionAt([0, 0, 0], [0, 10, 0], [0, -10, 0], 0, 1);
  near(b[1], 5);
  assert.ok(aliveAt(1, 2, 2.5) && !aliveAt(1, 2, 3.5) && !aliveAt(1, 2, 0.5));
  void vel;
});

test('particles: ring buffer wraps in at most two runs and never exceeds capacity', () => {
  assert.deepEqual(allocate(0, 10, 100), { slots: [[0, 10]], cursor: 10 });
  assert.deepEqual(allocate(95, 10, 100), { slots: [[95, 5], [0, 5]], cursor: 5 });
  assert.deepEqual(allocate(40, 500, 100).slots.reduce((n, [, l]) => n + l, 0), 100);
  assert.deepEqual(allocate(7, 0, 100), { slots: [], cursor: 7 });
  // Continuous emission keeps the fraction: 2.5/s for 1 s in 10 steps → 25 → over 10 s exactly 25.
  let carry = 0, total = 0;
  for (let i = 0; i < 100; i++) { const e = emitCount(2.5, 0.1, carry); carry = e.carry; total += e.count; }
  assert.equal(total, 25);
});

test('particles: spawn shapes stay inside their volumes, directions are unit length', () => {
  const r = rng(42);
  for (let i = 0; i < 400; i++) {
    const s = spawnShape({ type: 'sphere', radius: 2 }, r);
    assert.ok(Math.hypot(...s.offset) <= 2 + 1e-9);
    near(Math.hypot(...s.dir), 1, 1e-9);
    const b = spawnShape({ type: 'box', size: [2, 4, 6] }, r);
    assert.ok(Math.abs(b.offset[0]) <= 1 && Math.abs(b.offset[1]) <= 2 && Math.abs(b.offset[2]) <= 3);
    const c = spawnShape({ type: 'cone', angle: 20 }, r);
    assert.ok(c.dir[1] >= Math.cos((20 * Math.PI) / 180) - 1e-9);
    const d = spawnShape({ type: 'disc', radius: 1 }, r);
    assert.ok(d.offset[1] === 0 && Math.hypot(d.offset[0], d.offset[2]) <= 1);
  }
  const s = rng(1), t = rng(1);
  assert.equal(s(), t());
});

test('particles: sprite-sheet frames run left to right, top row first', () => {
  assert.equal(spriteFrame(0, 4, 4).frame, 0);
  assert.equal(spriteFrame(0.999, 4, 4).frame, 15);
  const f5 = spriteFrame(5 / 16 + 0.01, 4, 4);
  assert.equal(f5.frame, 5);
  near(f5.offset[0], 0.25);
  near(f5.offset[1], 0.5); // second row from the top
});

/* ------------------------------------------------------------ vfx tex */

test('vfx textures: every kind paints, centred shapes fade to nothing at the border', () => {
  for (const kind of VFX_KINDS) {
    const p = vfxPixels(kind, { size: 48 });
    assert.equal(p.data.length, p.width * p.height * 4, kind);
    let max = 0;
    for (let i = 3; i < p.data.length; i += 4) max = Math.max(max, p.data[i]);
    assert.ok(max > 150, `${kind} reaches full strength (${max})`);
  }
  for (const kind of ['glow', 'flare', 'ring', 'shockwave', 'smoke', 'star']) {
    const p = vfxPixels(kind, { size: 48 });
    assert.ok(p.data[3] < 8, `${kind} corner is clear`);
  }
  assert.throws(() => vfxPixels('nope'));
});

test('vfx textures: noise and cells tile seamlessly', () => {
  for (const kind of ['noise', 'cells']) {
    const p = vfxPixels(kind, { size: 64, period: 4 });
    const a = (x, y) => p.data[(y * 64 + x) * 4 + 3];
    // The step across the wrap is no bigger than an ordinary step between neighbours inside.
    let wrap = 0, inside = 0;
    for (let y = 0; y < 64; y++) { wrap += Math.abs(a(0, y) - a(63, y)); inside += Math.abs(a(31, y) - a(32, y)); }
    for (let x = 0; x < 64; x++) { wrap += Math.abs(a(x, 0) - a(x, 63)); inside += Math.abs(a(x, 31) - a(x, 32)); }
    assert.ok(wrap < inside * 1.6 + 128 * 4, `${kind} edges match (wrap ${wrap / 128}, inside ${inside / 128})`);
  }
  near(fbm(1.25, 2.5, { period: 4 }), fbm(5.25, 6.5, { period: 4 }), 1e-9);
});

/* ------------------------------------------------- fetch-script plumbing */

function png(width, height, rgb) {
  const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (buf) => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4); ihdr[8] = 8; ihdr[9] = 2;
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 3 + 1)] = y % 2 ? 2 : 1; // Up and Sub filters
    for (let x = 0; x < width * 3; x++) {
      const v = rgb[y * width * 3 + x];
      const prev = y % 2 ? (y ? rgb[(y - 1) * width * 3 + x] : 0) : (x >= 3 ? rgb[y * width * 3 + x - 3] : 0);
      raw[y * (width * 3 + 1) + 1 + x] = (v - prev) & 255;
    }
  }
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

test('PNG decoder: RGB with Sub and Up filters round-trips', () => {
  const w = 5, h = 4;
  const rgb = Uint8Array.from({ length: w * h * 3 }, (_, i) => (i * 37 + 11) & 255);
  const out = decodePng(png(w, h, rgb));
  assert.equal(out.width, w);
  assert.equal(out.channels, 3);
  assert.deepEqual([...out.data], [...rgb]);
});

test('scan plumbing: OBJ and STL parse, normals are unit, the GLB is a valid glTF 2.0 container', () => {
  const obj = parseObj('v 0 0 0\nv 1 0 0\nv 1 1 0\nv 0 1 0\nf 1 2 3 4\n');
  assert.deepEqual([...obj.indices], [0, 1, 2, 0, 2, 3]);
  const stl = parseStl(Buffer.from('solid t\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 1 0 0\nvertex 0 1 0\nendloop\nendfacet\nendsolid t\n'));
  assert.equal(stl.positions.length, 9);
  const n = vertexNormals(obj.positions, obj.indices);
  for (let i = 0; i < n.length; i += 3) near(Math.hypot(n[i], n[i + 1], n[i + 2]), 1, 1e-6);
  near(n[2], 1, 1e-6);
  const glb = writeGlb({ positions: obj.positions, normals: n, indices: obj.indices }, { name: 'quad' });
  assert.equal(glb.readUInt32LE(0), 0x46546c67);
  assert.equal(glb.readUInt32LE(8), glb.length);
  const json = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString());
  assert.equal(json.asset.version, '2.0');
  assert.equal(json.accessors[0].count, 4);
  assert.equal(json.accessors[2].count, 6);
  assert.equal(glb.length % 4, 0);
});

test('Freesound licences: CC0 and CC BY pass, NonCommercial and Sampling+ do not', () => {
  assert.equal(classifyLicence('http://creativecommons.org/publicdomain/zero/1.0/').spdx, 'CC0-1.0');
  assert.equal(classifyLicence('Creative Commons 0').ok, true);
  assert.equal(classifyLicence('https://creativecommons.org/licenses/by/4.0/').spdx, 'CC-BY-4.0');
  assert.equal(classifyLicence('http://creativecommons.org/licenses/by/3.0/').spdx, 'CC-BY-3.0');
  assert.equal(classifyLicence('Attribution').ok, true);
  assert.equal(classifyLicence('http://creativecommons.org/licenses/by-nc/3.0/').ok, false);
  assert.equal(classifyLicence('Attribution NonCommercial').ok, false);
  assert.equal(classifyLicence('http://creativecommons.org/licenses/sampling+/1.0/').ok, false);
  assert.equal(classifyLicence('').ok, false);
});

test('shader GUI comments: uniforms with ui({…}) are found with their options', () => {
  const frag = `
    uniform float uGlow; // ui({ value: 0.5, min: 0, max: 2, step: 0.01 })
    uniform vec3 uTint;  // ui({ value: '#ff8040', label: 'tint', })
    uniform highp vec2 uOffset; // ui({ value: [0, 0], min: -1, max: 1 })
    uniform float uPlain;
  `;
  const found = parseUiComments('', frag);
  assert.deepEqual(found.map((f) => f.name), ['uGlow', 'uTint', 'uOffset']);
  assert.equal(found[0].options.max, 2);
  assert.equal(found[1].options.value, '#ff8040');
  assert.deepEqual(found[2].options.value, [0, 0]);
  assert.equal(found[2].type, 'vec2');
});

test('knowledge base: the kept resources are found first for plain words', async () => {
  const { loadIndex, search } = await import('../../scripts/kb.mjs');
  const index = loadIndex();
  const top = (q) => search(index, q).slice(0, 3).map((x) => x.r.id);
  assert.ok(top('matcap').includes('own.matcap'));
  assert.ok(top('crt vhs scanlines').includes('own.retro.badtv'));
  assert.ok(top('gpu particles emitter').includes('own.particles.gpu'));
  assert.ok(top('camera fly to fit').includes('own.cameracontrols'));
  assert.ok(top('freesound sounds').includes('own.freesound'));
  assert.ok(top('flare glow texture').includes('own.vfxtex'));
});
