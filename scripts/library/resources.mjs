#!/usr/bin/env node
/**
 * Asset sources learnt from the three.js resources list (github.com/Fasani/three-js-resources,
 * studied in knowledge/threejs-resources.md), fetched into the git-ignored library/:
 *
 *   matcaps      641 matcap PNGs (256 px) from github.com/nidorx/matcaps, pinned to one commit,
 *                → library/matcaps/256/*.png + knowledge/matcaps.json (catalogue: colours, rough
 *                material tag, preview path). Licence: none stated upstream — see the note below.
 *   threedscans  five museum scans from threedscans.com (Oliver Laric's free scan archive; plain
 *                download links, no login), decimated to web size with meshoptimizer and written as
 *                GLB → library/threedscans/*.glb, catalogued as library models.
 *   freesound    CC0 / CC BY sound previews via the official Freesound API — only with
 *                FREESOUND_API_KEY set (scripts/library/freesound.mjs).
 *
 * `npm run dev` / `npm run build` fetch whatever is missing (scripts/library/ensure.mjs, versioned
 * by RESOURCE_VERSIONS in resource-versions.mjs, like the extras); by hand:
 *
 *   npm run library:fetch -- --sources matcaps,threedscans
 *   node scripts/library/resources.mjs matcaps            # one source, without the catalog rebuild
 */
import { existsSync } from 'node:fs';
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateSync } from 'node:zlib';
import { Budget, LIBRARY, ROOT, download, exists, extractZip, getJson, log, pool, rel, walk } from './lib.mjs';
import { catalogueRow, matcapFeatures } from '../../src/shared/matcap/catalog.js';
import { freesound } from './freesound.mjs';
import { RESOURCE_VERSIONS } from './resource-versions.mjs';

export { RESOURCE_VERSIONS, resourcesBehind } from './resource-versions.mjs';

/* ------------------------------------------------------------------------ */
/* PNG decoding (8-bit grey / RGB / RGBA, non-interlaced) — Node built-ins   */
/* ------------------------------------------------------------------------ */

export function decodePng(buffer) {
  if (buffer.readUInt32BE(0) !== 0x89504e47) throw new Error('not a PNG');
  let offset = 8;
  let width = 0, height = 0, depth = 0, type = 0, interlace = 0;
  const idat = [];
  let palette = null;
  while (offset < buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const kind = buffer.toString('ascii', offset + 4, offset + 8);
    const data = buffer.subarray(offset + 8, offset + 8 + length);
    if (kind === 'IHDR') {
      width = data.readUInt32BE(0); height = data.readUInt32BE(4);
      depth = data[8]; type = data[9]; interlace = data[12];
    } else if (kind === 'PLTE') palette = data;
    else if (kind === 'IDAT') idat.push(data);
    else if (kind === 'IEND') break;
    offset += 12 + length;
  }
  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[type];
  if (depth !== 8 || !channels || interlace) throw new Error(`unsupported PNG (depth ${depth}, type ${type}, interlace ${interlace})`);
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * channels;
  const out = new Uint8Array(height * stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const src = y * (stride + 1) + 1;
    const row = y * stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? out[row + x - channels] : 0;
      const b = y ? out[row - stride + x] : 0;
      const c = y && x >= channels ? out[row - stride + x - channels] : 0;
      let v = raw[src + x];
      if (filter === 1) v += a;
      else if (filter === 2) v += b;
      else if (filter === 3) v += (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      out[row + x] = v & 255;
    }
  }
  if (type === 3) {
    if (!palette) throw new Error('palette PNG without PLTE');
    const rgb = new Uint8Array(width * height * 3);
    for (let i = 0; i < out.length; i++) rgb.set(palette.subarray(out[i] * 3, out[i] * 3 + 3), i * 3);
    return { width, height, channels: 3, data: rgb };
  }
  // Grey and grey+alpha are widened to RGB(A) so callers see 3 or 4 channels.
  if (channels <= 2) {
    const wide = new Uint8Array(width * height * (channels + 2));
    for (let i = 0, j = 0; i < out.length; i += channels) {
      wide[j++] = out[i]; wide[j++] = out[i]; wide[j++] = out[i];
      if (channels === 2) wide[j++] = out[i + 1];
    }
    return { width, height, channels: channels + 2, data: wide };
  }
  return { width, height, channels, data: out };
}

/* ------------------------------------------------------------------------ */
/* nidorx/matcaps                                                            */
/* ------------------------------------------------------------------------ */

/** The upstream commit the catalogue was built from (raw files are fetched at this sha). */
export const MATCAPS_COMMIT = '1b1e43a338335b6401034d48488298966755d717';
const MATCAP_RES = '256';

export async function matcaps({ budget = new Budget(Infinity) } = {}) {
  const SRC = 'matcaps';
  const dir = path.join(LIBRARY, SRC, MATCAP_RES);
  const tree = await getJson(`https://api.github.com/repos/nidorx/matcaps/git/trees/${MATCAPS_COMMIT}?recursive=1`);
  const files = tree.tree.filter((t) => t.type === 'blob' && t.path.startsWith(`${MATCAP_RES}/`) && t.path.endsWith('.png'));
  log(SRC, `${files.length} matcaps at ${MATCAP_RES} px`);
  let done = 0;
  await pool(files, 6, async (f) => {
    const dest = path.join(dir, path.basename(f.path));
    try {
      await download(`https://raw.githubusercontent.com/nidorx/matcaps/${MATCAPS_COMMIT}/${f.path}`, dest, budget, f.size);
    } catch (error) {
      if (!error.budget) log(SRC, `skip ${f.path}: ${error.message}`);
    }
    if (++done % 100 === 0) log(SRC, `${done}/${files.length}`);
  });
  const items = await buildMatcapCatalogue(dir);
  await writeFile(path.join(LIBRARY, SRC, 'CREDITS.md'), MATCAP_CREDITS);
  if (items.length) await writeFile(path.join(LIBRARY, SRC, '.done'), String(RESOURCE_VERSIONS.matcaps));
  log(SRC, `${items.length} catalogued → knowledge/matcaps.json`);
  return [];
}

const MATCAP_CREDITS = `# Matcaps

From https://github.com/nidorx/matcaps (commit ${MATCAPS_COMMIT}), 256 px PNGs.
The collection was gathered by its maintainer (Alex Rodin, "nidorx") from the ZBrushCentral matcap
repository, Pixologic's free matcap library and BadKing; the original authors are not recorded and
the repository has no licence file. Treat these as prototyping material: credit "MatCaps by nidorx
(github.com/nidorx/matcaps)" and prefer our procedural matcaps (src/shared/matcap, MATCAP_LOOKS) or a
matcap you painted yourself in anything you ship.
`;

/** Read every PNG, measure it, classify it and write knowledge/matcaps.json (sorted, deterministic). */
export async function buildMatcapCatalogue(dir = path.join(LIBRARY, 'matcaps', MATCAP_RES)) {
  const names = (await readdir(dir).catch(() => [])).filter((n) => n.endsWith('.png')).sort();
  const items = [];
  for (const name of names) {
    try {
      const png = decodePng(await readFile(path.join(dir, name)));
      const row = catalogueRow(name, matcapFeatures(png.data, png.width, png.height, png.channels), `library/matcaps/${MATCAP_RES}/${name}`);
      if (row) items.push(row);
    } catch (error) {
      log('matcaps', `skip ${name}: ${error.message}`);
    }
  }
  if (!items.length) return items;
  const tags = {};
  for (const r of items) tags[r.tag] = (tags[r.tag] ?? 0) + 1;
  const json = {
    source: 'https://github.com/nidorx/matcaps',
    commit: MATCAPS_COMMIT,
    resolution: Number(MATCAP_RES),
    licence: 'No licence file upstream (collected from ZBrushCentral, Pixologic and BadKing; original authors unknown). Prototype with these; ship our procedural looks.',
    credit: 'MatCaps by nidorx — github.com/nidorx/matcaps',
    tags,
    columns: ['id', 'tag', 'colors', 'words', 'hue', 'sat', 'lum'],
    note: 'file = <id>-256px.png; preview = library/matcaps/256/<file>; fetch: npm run library:fetch -- --sources matcaps',
    items: items.map((r) => [r.id, r.tag, r.colors.map((c) => c.slice(1)).join(' '), r.words.join(' '), r.hue, r.sat, r.lum])
  };
  await writeFile(path.join(ROOT, 'knowledge', 'matcaps.json'), `${JSON.stringify(json).replace(/\],\[/g, '],\n[')}\n`);
  return items;
}

/* ------------------------------------------------------------------------ */
/* threedscans.com                                                           */
/* ------------------------------------------------------------------------ */

/**
 * Chosen for the gothic kit: medieval church sculpture. `size` is the largest
 * dimension in metres from the scan's page; `up` the scan's up axis in its own
 * file ('y', 'z', '-y' = stored upside down, '-z'), checked by eye on silhouettes.
 */
export const SCANS = [
  { id: 'saint-hugh', title: 'Saint Hugh', place: 'St Hugh\'s, Lincoln', page: 'https://threedscans.com/lincoln/saint-hughs/', zip: 'https://threedscans.com/wp-content/uploads/2016/02/St_Hugh.stl.zip', size: 0.72, up: '-y', tags: ['saint', 'statue', 'bishop', 'gothic', 'medieval'] },
  { id: 'seated-lion', title: 'Seated Lion', place: 'The Collection, Lincoln', page: 'https://threedscans.com/lincoln/leon/', zip: 'https://threedscans.com/wp-content/uploads/2016/02/Lion.stl.zip', size: 0.32, up: 'z', tags: ['lion', 'statue', 'medieval'] },
  { id: 'queen-margaret', title: 'Queen Margaret', place: 'The Collection, Lincoln', page: 'https://threedscans.com/lincoln/queen-margaret/', zip: 'https://threedscans.com/wp-content/uploads/2016/04/queenmargaretLCNUG1927656.stl.zip', size: 0.9, up: '-y', tags: ['queen', 'bust', 'statue', 'gothic', 'medieval'] },
  { id: 'grantham-tomb', title: 'Grantham Tomb', place: 'St Mary le Wigford, Lincoln', page: 'https://threedscans.com/lincoln/grantham-tomb/', zip: 'https://threedscans.com/wp-content/uploads/2016/04/thegranthamtomb.stl.zip', size: 1.81, up: 'z', tags: ['tomb', 'effigy', 'gothic', 'medieval', 'monument'] },
  { id: 'head-of-saint-john', title: 'Head of Saint John the Baptist on a Platter', place: 'Bode Museum, Berlin', page: 'https://threedscans.com/bode-museum/haupt-johannes-des-taufers-in-einer-schussel/', zip: 'https://threedscans.com/wp-content/uploads/2019/12/John_the_Baptist.obj.zip', size: 0.36, up: 'z', tags: ['saint', 'relief', 'statue', 'gothic', 'medieval'] }
];
const SCAN_TRIANGLES = 40000;

export async function threedscans({ budget = new Budget(Infinity) } = {}) {
  const SRC = 'threedscans';
  const out = path.join(LIBRARY, SRC);
  const cache = path.join(LIBRARY, '.cache', SRC);
  await mkdir(out, { recursive: true });
  const { MeshoptSimplifier } = await import('meshoptimizer');
  await MeshoptSimplifier.ready;
  const assets = [];
  for (const scan of SCANS) {
    const glb = path.join(out, `${scan.id}.glb`);
    try {
      if (!(await exists(glb))) {
        const zip = path.join(cache, path.basename(new URL(scan.zip).pathname));
        log(SRC, `${scan.title}: downloading`);
        await download(scan.zip, zip, budget);
        const tmp = path.join(cache, scan.id);
        await rm(tmp, { recursive: true, force: true });
        await extractZip(zip, tmp);
        const meshFile = (await walk(tmp)).find((f) => /\.(stl|obj)$/i.test(f) && !f.includes('__MACOSX'));
        if (!meshFile) throw new Error('no STL/OBJ in the zip');
        const buf = await readFile(meshFile);
        const raw = /\.stl$/i.test(meshFile) ? parseStl(buf) : parseObj(buf.toString('latin1'));
        const mesh = prepareScan(raw, scan, MeshoptSimplifier);
        await writeFile(glb, writeGlb(mesh, { name: scan.title, extras: { source: scan.page, credit: `${scan.title}, ${scan.place} — Three D Scans (threedscans.com), Oliver Laric` } }));
        log(SRC, `${scan.title}: ${raw.indices.length / 3} → ${mesh.indices.length / 3} triangles`);
        await rm(tmp, { recursive: true, force: true });
        await rm(zip, { force: true });
      }
      assets.push({
        id: `${SRC}/${scan.id}`,
        name: scan.title,
        source: SRC,
        pack: 'Three D Scans',
        file: rel(glb),
        files: [rel(glb)],
        tags: [...scan.tags, 'scan', 'sculpture'],
        license: 'No copyright claimed (Three D Scans: "free 3D scan archive", objects in the public domain)',
        author: `Oliver Laric / Three D Scans; ${scan.place}`,
        url: scan.page
      });
    } catch (error) {
      if (error.budget) break;
      log(SRC, `skip ${scan.title}: ${error.message}`);
    }
  }
  await writeFile(path.join(out, 'CREDITS.md'), `# Three D Scans\n\nFree museum scans from https://threedscans.com (a project started in 2012 by Oliver Laric; no copyright is claimed on the scans and the scanned objects are in the public domain). Decimated to about ${SCAN_TRIANGLES / 1000}k triangles with meshoptimizer (MIT) and written as GLB. Credit the scan and the holding institution:\n\n${SCANS.map((s) => `- ${s.title} — ${s.place} — ${s.page}`).join('\n')}\n`);
  if (assets.length === SCANS.length) await writeFile(path.join(out, '.done'), String(RESOURCE_VERSIONS.threedscans));
  return assets;
}

/** Binary or ASCII STL → unwelded triangle soup { positions, indices }. */
export function parseStl(buf) {
  const count = buf.length >= 84 ? buf.readUInt32LE(80) : 0;
  if (count && 84 + count * 50 === buf.length) {
    const positions = new Float32Array(count * 9);
    for (let t = 0; t < count; t++) {
      const o = 84 + t * 50 + 12;
      for (let k = 0; k < 9; k++) positions[t * 9 + k] = buf.readFloatLE(o + k * 4);
    }
    return { positions, indices: Uint32Array.from({ length: count * 3 }, (_, i) => i) };
  }
  const values = [];
  const re = /vertex\s+(\S+)\s+(\S+)\s+(\S+)/g;
  const text = buf.toString('latin1');
  let m;
  while ((m = re.exec(text))) values.push(+m[1], +m[2], +m[3]);
  const positions = Float32Array.from(values);
  return { positions, indices: Uint32Array.from({ length: values.length / 3 }, (_, i) => i) };
}

/** OBJ positions and faces only (polygons fanned). */
export function parseObj(text) {
  const pos = [];
  const idx = [];
  let start = 0;
  while (start < text.length) {
    let end = text.indexOf('\n', start);
    if (end < 0) end = text.length;
    const line = text.slice(start, end);
    start = end + 1;
    if (line.startsWith('v ')) {
      const p = line.trim().split(/\s+/);
      pos.push(+p[1], +p[2], +p[3]);
    } else if (line.startsWith('f ')) {
      const p = line.trim().split(/\s+/).slice(1).map((s) => {
        const v = parseInt(s, 10);
        return v < 0 ? pos.length / 3 + v : v - 1;
      });
      for (let i = 1; i + 1 < p.length; i++) idx.push(p[0], p[i], p[i + 1]);
    }
  }
  return { positions: Float32Array.from(pos), indices: Uint32Array.from(idx) };
}

/** Weld, simplify, orient Y-up, scale to real size (metres), base on y = 0, centre in x/z, smooth normals. */
export function prepareScan({ positions, indices }, { up = 'z', size = 1 }, simplifier) {
  // Weld identical positions (STL repeats every corner).
  const remap = simplifier.generatePositionRemap(positions, 3);
  let welded = indices.map((i) => remap[i]);
  const target = Math.min(welded.length, SCAN_TRIANGLES * 3);
  let [simple] = simplifier.simplify(welded, positions, 3, target, 0.01, ['Prune']);
  if (simple.length > SCAN_TRIANGLES * 3 * 1.3) [simple] = [simplifier.simplifySloppy(simple, positions, 3, null, target, 0.02)[0]];
  // Compact to the vertices still used.
  const map = new Map();
  const out = [];
  const idx = new Uint32Array(simple.length);
  for (let i = 0; i < simple.length; i++) {
    const v = simple[i];
    if (!map.has(v)) {
      map.set(v, out.length / 3);
      let x = positions[v * 3], y = positions[v * 3 + 1], z = positions[v * 3 + 2];
      if (up === 'z') [y, z] = [z, -y];
      else if (up === '-y') [y, z] = [-y, -z];
      else if (up === '-z') [y, z] = [-z, y];
      out.push(x, y, z);
    }
    idx[i] = map.get(v);
  }
  const pos = Float32Array.from(out);
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], pos[i + k]); max[k] = Math.max(max[k], pos[i + k]); }
  const scale = size / Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]);
  const cx = (min[0] + max[0]) / 2, cz = (min[2] + max[2]) / 2;
  for (let i = 0; i < pos.length; i += 3) {
    pos[i] = (pos[i] - cx) * scale;
    pos[i + 1] = (pos[i + 1] - min[1]) * scale;
    pos[i + 2] = (pos[i + 2] - cz) * scale;
  }
  welded = null;
  return { positions: pos, normals: vertexNormals(pos, idx), indices: idx };
}

export function vertexNormals(pos, idx) {
  const n = new Float32Array(pos.length);
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const o of [a, b, c]) { n[o] += nx; n[o + 1] += ny; n[o + 2] += nz; }
  }
  for (let i = 0; i < n.length; i += 3) {
    const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1;
    n[i] /= l; n[i + 1] /= l; n[i + 2] /= l;
  }
  return n;
}

/** One mesh, one stone-coloured material → a GLB buffer. */
export function writeGlb({ positions, normals, indices }, { name = 'scan', color = [0.78, 0.75, 0.7, 1], extras = {} } = {}) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.length; i += 3) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], positions[i + k]); max[k] = Math.max(max[k], positions[i + k]); }
  const vCount = positions.length / 3;
  const big = vCount > 65535;
  const indexBytes = big ? Buffer.from(indices.buffer, indices.byteOffset, indices.byteLength) : Buffer.from(Uint16Array.from(indices).buffer);
  const pad = (b) => (b.length % 4 ? Buffer.concat([b, Buffer.alloc(4 - (b.length % 4))]) : b);
  const parts = [Buffer.from(positions.buffer, positions.byteOffset, positions.byteLength), Buffer.from(normals.buffer, normals.byteOffset, normals.byteLength), pad(indexBytes)];
  const offsets = [];
  let o = 0;
  for (const p of parts) { offsets.push(o); o += p.length; }
  const bin = Buffer.concat(parts);
  const gltf = {
    asset: { version: '2.0', generator: 'LinearAbiltyCastingThreeJS scripts/library/resources.mjs', extras },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, name }],
    meshes: [{ name, primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, indices: 2, material: 0 }] }],
    materials: [{ name: 'stone', pbrMetallicRoughness: { baseColorFactor: color, metallicFactor: 0, roughnessFactor: 0.85 } }],
    buffers: [{ byteLength: bin.length }],
    bufferViews: [
      { buffer: 0, byteOffset: offsets[0], byteLength: parts[0].length, target: 34962 },
      { buffer: 0, byteOffset: offsets[1], byteLength: parts[1].length, target: 34962 },
      { buffer: 0, byteOffset: offsets[2], byteLength: indexBytes.length, target: 34963 }
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: vCount, type: 'VEC3', min, max },
      { bufferView: 1, componentType: 5126, count: vCount, type: 'VEC3' },
      { bufferView: 2, componentType: big ? 5125 : 5123, count: indices.length, type: 'SCALAR' }
    ]
  };
  const json = Buffer.from(JSON.stringify(gltf));
  const jsonChunk = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)]);
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(12 + 8 + jsonChunk.length + 8 + bin.length, 8);
  const ch = (len, type) => { const b = Buffer.alloc(8); b.writeUInt32LE(len, 0); b.writeUInt32LE(type, 4); return b; };
  return Buffer.concat([header, ch(jsonChunk.length, 0x4e4f534a), jsonChunk, ch(bin.length, 0x004e4942), bin]);
}

export const RESOURCE_SOURCES = { matcaps, threedscans, freesound };

// `node scripts/library/resources.mjs <source…>` — run sources directly.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const wanted = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(RESOURCE_SOURCES);
  for (const name of wanted) {
    if (!RESOURCE_SOURCES[name]) { console.error(`Unknown source ${name}. Known: ${Object.keys(RESOURCE_SOURCES).join(', ')}`); process.exit(1); }
    const assets = await RESOURCE_SOURCES[name]({ budget: new Budget(Infinity) });
    if (assets.length) {
      const { writeManifest } = await import('./lib.mjs');
      await writeManifest(name, assets);
    }
  }
  if (existsSync(path.join(LIBRARY, 'catalog.json')) && wanted.includes('threedscans')) console.log('[library] run `npm run library:index` to add the scans to library/catalog.json');
}
