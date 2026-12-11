/**
 * Refresh knowledge/polyfork.json, our copy of polyfork.dev's public catalogue,
 * from its JSON API (every model with its flags and real-world size) and its
 * kits list. The index is free to copy (github.com/lucas-martinic/polyfork-catalog,
 * LICENSE.md); the models it points to are CC BY 4.0 as mesh files.
 *
 *   npm run library:polyfork-index            # fetch and rewrite the index
 *   npm run library:polyfork-index -- --dry   # report what would change
 *
 * Models no longer listed are kept (games may use them) and marked gone: 1.
 * Columns are append-only, so readers that take [id, title, type, kit, triangles] keep working.
 */
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const FILE = path.join(ROOT, 'knowledge', 'polyfork.json');
const API = 'https://polyfork.dev/api';
const HEADERS = { 'User-Agent': 'asset-library-fetch', Accept: 'application/json' };
const dry = process.argv.includes('--dry');

const get = async (url, tries = 3) => {
  for (let i = 0; ; i++) {
    try {
      const res = await fetch(url, { headers: HEADERS });
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
      return await res.json();
    } catch (e) {
      if (i + 1 >= tries) throw e;
      await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
    }
  }
};

// every published model, 100 a page
const first = await get(`${API}/assets?per_page=100&page=1&sort=latest`);
const rows = [...first.assets];
const pages = Math.ceil(first.total / 100);
for (let p = 2; p <= pages; p++) {
  rows.push(...(await get(`${API}/assets?per_page=100&page=${p}&sort=latest`)).assets);
  await new Promise((r) => setTimeout(r, 120));   // gentle on their server
}
const { kits: kitRows } = await get(`${API}/kits`);

const old = JSON.parse(await readFile(FILE, 'utf8'));
const COLUMNS = ['id', 'title', 'type', 'kit', 'triangles', 'flags', 'size', 'mass', 'gone'];
// flags: r = named posable parts (doors, lids, booms), s = Mixamo-named skeleton (Idle/Walk/Run play on it),
//        l = walking legs that plant on the ground (IK), a = an aimable arm (IK), n = lights up at night,
//        k = createAsset() knobs (colorways, sliders), d = areas for your own decal
const flags = (a) => [a.has_rig && 'r', a.has_skeleton && 's', a.ik_type === 'legs' && 'l', a.ik_type === 'arm' && 'a',
  a.has_night && 'n', a.remixable && 'k', a.has_decals && 'd'].filter(Boolean).join('');
const r2 = (v) => Math.round(v * 100) / 100;

const models = new Map();
for (const a of rows) {
  if (a.free === false) continue;   // only the free low-poly models
  models.set(a.id, [a.id, a.title, a.class, a.kit ?? null, a.triangles ?? null, flags(a),
    a.size_m ? [r2(a.size_m.x), r2(a.size_m.y), r2(a.size_m.z)] : null, a.mass_kg ?? null, 0]);
}
let gone = 0;
for (const m of old.models) if (!models.has(m[0])) { models.set(m[0], [m[0], m[1], m[2], m[3], m[4], m[5] ?? '', m[6] ?? null, m[7] ?? null, 1]); gone++; }

const kits = { ...Object.fromEntries(Object.entries(old.kits).map(([id, k]) => [id, { ...k, gone: 1 }])) };
for (const k of kitRows) {
  kits[k.id] = { title: k.title, parts: k.parts_published, planned: k.parts_planned, complete: k.status === 'published' };
}
// a kit is gone only if nothing listed points to it any more
for (const [id, k] of Object.entries(kits)) if (k.gone && [...models.values()].some((m) => m[3] === id && !m[8])) delete k.gone;

const out = {
  source: 'polyfork.dev (index from its public API and github.com/lucas-martinic/polyfork-catalog, free to copy; models CC BY 4.0 as mesh files — keep each model\'s credit line when re-hosting; the .mjs modules are linked from the CDN, never re-hosted)',
  glb: 'https://polyfork.dev/cdn/<id>.glb',
  module: 'https://polyfork.dev/cdn/<id>.mjs',
  params: 'https://polyfork.dev/cdn/<id>-params.json',
  page: 'https://polyfork.dev/asset/<id>',
  updated: new Date().toISOString().slice(0, 10),
  columns: COLUMNS,
  flagKey: { r: 'posable named parts', s: 'humanoid skeleton (Mixamo names)', l: 'IK walking legs', a: 'IK arm', n: 'night lights', k: 'createAsset knobs', d: 'decal areas' },
  kits,
  models: [...models.values()].sort((a, b) => a[0].localeCompare(b[0])),
};
const live = out.models.filter((m) => !m[8]).length;
console.log(`${live} models listed (${out.models.length - old.models.length + gone} new, ${gone} no longer listed, kept), ${kitRows.length} kits (${kitRows.filter((k) => k.status === 'published').length} finished)`);
if (!dry) {
  // one model per line keeps the diff readable
  const body = JSON.stringify({ ...out, models: [] }, null, 1).replace('"models": []', `"models": [\n${out.models.map((m) => JSON.stringify(m)).join(',\n')}\n]`);
  await writeFile(FILE, body + '\n');
  console.log('wrote knowledge/polyfork.json');
}
