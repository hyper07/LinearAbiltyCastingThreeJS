// Bake Pocket Weather's 3D objects into GLB files in public/assets/nature/
// (with the dev server running): npm run nature:export [-- id id …]
import { chromium } from 'playwright';
import { writeFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs';

const BASE = process.env.BASE_URL || 'http://127.0.0.1:5173/';
const OUT = 'public/assets/nature';
mkdirSync(OUT, { recursive: true });
const only = process.argv.slice(2);
const b = await chromium.launch({ args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=metal'] });
const p = await b.newPage();
p.on('pageerror', (e) => console.log('[pageerror]', String(e.stack || e).slice(0, 600)));
p.on('console', (m) => { if (m.type() === 'error') console.log('[error]', m.text().slice(0, 600)); });
await p.goto(new URL('tools/nature-export/index.html', BASE).href);
await p.waitForFunction(() => window.natureExport, null, { timeout: 120000 });
await p.evaluate(() => window.natureExport.ready);
const ids = only.length ? only : await p.evaluate(() => window.natureExport.list());
const catPath = `${OUT}/catalog.json`;
const catalog = existsSync(catPath) ? JSON.parse(readFileSync(catPath, 'utf8')) : { assets: {} };
for (const id of ids) {
  const t0 = Date.now();
  try {
    const r = await p.evaluate((i) => window.natureExport.build(i), id);
    writeFileSync(`${OUT}/${id}.glb`, Buffer.from(r.base64, 'base64'));
    catalog.assets[id] = { file: `${id}.glb`, ...r.info };
    console.log(`${id}  ${(r.info.bytes / 1024).toFixed(0)} KB  ${r.info.triangles} tris  ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  } catch (e) { console.log(`${id}  FAILED  ${String(e.message || e).slice(0, 400)}`); }
}
catalog.about = 'Pocket Weather nature assets as GLB: shapes and surfaces baked from the in-game shaders (no wind, season or snow animation — for those use the code assets in src/shared/nature/). Units are metres, y up, standing on y = 0. Animals: polyfork, CC BY 4.0 — credit visibly. Everything else made in code for this repo.';
writeFileSync(catPath, JSON.stringify(catalog, null, 2));
await b.close();
