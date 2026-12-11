/**
 * Builds src/shared/viz3d/catalog.js: the data half of the viz3d skill functions, taken from the
 * vendored 3dviz-pro-max records (MIT, vendor/3dviz/) so the browser never reads 600 JSON files.
 *
 *   KITS        the 22 blueprint kits: module path, params with defaults, sockets, tiers (T0 size,
 *               T2 surface families, T3 hero GLB), the looks they were proved under
 *   LOOKS       every style / lighting-mood record that carries numeric defaults: tone mapping,
 *               sky, fog, key/fill/rim lights, camera, shadow, environment, post, palette
 *   CHECKLISTS  the visual review prompts and the per-frame inspection checks, as data
 *
 *   node scripts/viz3d-catalog.mjs          # rewrite the file
 *   node scripts/viz3d-catalog.mjs --check  # exit 1 when the file is stale
 *
 * tests/unit/viz3d.test.mjs fails when the committed catalog no longer matches the records.
 */
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const VENDOR = 'vendor/3dviz';
export const CATALOG_FILE = 'src/shared/viz3d/catalog.js';

const readJson = (p) => JSON.parse(readFileSync(path.join(ROOT, p), 'utf8'));
const recordsOf = (kind) => readdirSync(path.join(ROOT, VENDOR, 'knowledge', kind)).filter((f) => f.endsWith('.json')).sort()
  .map((f) => ({ file: `${VENDOR}/knowledge/${kind}/${f}`, ...readJson(`${VENDOR}/knowledge/${kind}/${f}`) }))
  .filter((r) => !r.status || r.status === 'active');
const vendorPath = (p) => p && `${VENDOR}/${p.replace(/^templates\//, '')}`;

function kitEntry(r) {
  const gltf = r.asset?.kind !== 'procedural-js';
  const module = vendorPath(gltf ? r.asset.path.replace(/\.glb$/, '.js') : r.asset.path);
  const params = (r.params ?? []).map(({ name, type, range, default: def, unit }) => ({ name, type, range, default: def, unit }));
  const t3 = r.tiers?.T3?.asset?.path ? vendorPath(r.tiers.T3.asset.path) : null;
  return {
    id: r.id.replace(/^knowledge\.blueprint-/, ''),
    record: r.id,
    title: r.title?.en ?? r.id,
    group: module.split('/')[3],
    summary: r.summary,
    module,
    factory: r.asset?.factory ?? 'create',
    async: gltf,
    params,
    defaults: Object.fromEntries(params.map((p) => [p.name, p.default])),
    sockets: (r.sockets ?? []).map((s) => s.name),
    footprint_m: r.footprint_m ?? null,
    fitsLooks: r.fits_looks ?? [],
    tiers: {
      T0: r.tiers?.T0?.size_m ? { size_m: r.tiers.T0.size_m } : null,
      T2: r.tiers?.T2?.families ? { families: r.tiers.T2.families, ao: r.tiers.T2.ao ?? null, status: r.tiers.T2.status ?? null } : null,
      T3: t3 ? { glb: t3, module: t3.replace(/\.glb$/, '.js'), status: r.tiers.T3.status ?? null } : null
    },
    path: r.file
  };
}

const NUMERIC_KEYS = ['tone_mapping', 'sky', 'fog', 'lights', 'camera', 'shadow', 'environment', 'post', 'palette', 'materials', 'feeling'];
function lookEntry(r) {
  const v = r.defaults.values;
  const values = Object.fromEntries(NUMERIC_KEYS.filter((k) => v[k] !== undefined).map((k) => [k, v[k]]));
  return { id: r.id, kind: r.knowledge_kind, title: r.title?.en ?? r.id, summary: r.summary, values, path: r.file };
}

/** "1. **Title.** body" items under "## Group" headings, and "- bullet" lines, from one checklist. */
export function parseChecklist(markdown) {
  const sections = [];
  let section = null, item = null;
  for (const line of markdown.split('\n')) {
    const h = line.match(/^##\s+(.+)/);
    if (h) { section = { title: h[1].trim(), items: [], bullets: [] }; sections.push(section); item = null; continue; }
    if (!section) continue;
    const n = line.match(/^(\d+)\.\s+\*\*(.+?)\*\*\s*(.*)/);
    if (n) { item = { n: Number(n[1]), title: n[2].replace(/[:.]$/, '').trim(), text: n[3].trim() }; section.items.push(item); continue; }
    const b = line.match(/^-\s+(.*)/);
    if (b) { item = { text: b[1].trim() }; section.bullets.push(item); continue; }
    if (item && /^\s{2,}\S/.test(line)) { item.text = `${item.text} ${line.trim()}`.trim(); continue; }
    if (!line.trim()) item = null;
  }
  return sections;
}

function checklists() {
  const visual = parseChecklist(readFileSync(path.join(ROOT, VENDOR, 'checklists/visual-anti-slop.md'), 'utf8'));
  const frame = parseChecklist(readFileSync(path.join(ROOT, VENDOR, 'checklists/inspection-per-frame.md'), 'utf8'));
  return {
    visual: visual.flatMap((s) => s.items.map((i) => ({ ...i, group: s.title }))),
    frameViews: frame.find((s) => /views/i.test(s.title))?.bullets.map((b) => b.text) ?? [],
    frame: frame.flatMap((s) => s.items.map((i) => ({ ...i, group: s.title }))),
    source: { visual: `${VENDOR}/checklists/visual-anti-slop.md`, frame: `${VENDOR}/checklists/inspection-per-frame.md` }
  };
}

export function buildCatalog() {
  const KITS = recordsOf('blueprint').map(kitEntry);
  const LOOKS = [...recordsOf('style-profile'), ...recordsOf('lighting-profile')]
    .filter((r) => r.defaults?.values?.lights && r.defaults.values.tone_mapping)
    .map(lookEntry);
  const CHECKLISTS = checklists();
  return `// Generated by scripts/viz3d-catalog.mjs from vendor/3dviz (3dviz-pro-max, MIT). Do not edit by hand:
// change the records, then run \`node scripts/viz3d-catalog.mjs\`.
export const KITS = ${JSON.stringify(KITS)};
export const LOOKS = ${JSON.stringify(LOOKS)};
export const CHECKLISTS = ${JSON.stringify(CHECKLISTS)};
`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const text = buildCatalog();
  const file = path.join(ROOT, CATALOG_FILE);
  if (process.argv.includes('--check')) {
    let old = '';
    try { old = readFileSync(file, 'utf8'); } catch {}
    if (old !== text) { console.error(`${CATALOG_FILE} is stale: run node scripts/viz3d-catalog.mjs`); process.exit(1); }
    console.log(`${CATALOG_FILE} is up to date`);
  } else {
    writeFileSync(file, text);
    console.log(`wrote ${CATALOG_FILE} (${(text.length / 1024).toFixed(1)} KB)`);
  }
}
