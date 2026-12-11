// Bake Pendulum Lab's cathedral, the gothic kit's pieces and fittings and
// the stained-glass/floor textures into public/assets/gothic/ (with the dev
// server running): npm run gothic:export [-- id id … | textures]
// Runs the lab (WebGPU) in headless Chromium for the radiosity bake.
import { chromium } from 'playwright';
import { writeFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs';
import { dirname } from 'node:path';

const BASE = process.env.BASE_URL || 'http://127.0.0.1:5173/';
const OUT = 'public/assets/gothic';
mkdirSync(`${OUT}/textures`, { recursive: true });
const only = process.argv.slice(2);
const b = await chromium.launch({ args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=metal', '--enable-unsafe-webgpu'] });
const p = await b.newPage({ viewport: { width: 640, height: 360 } });
p.on('pageerror', (e) => console.log('[pageerror]', String(e.stack || e).slice(0, 600)));
p.on('console', (m) => { if (m.type() === 'error') console.log('[error]', m.text().slice(0, 600), JSON.stringify(m.location())); });
await p.goto(new URL(`tools/gothic-export/index.html${process.env.GOTHIC_QUERY ?? ''}`, BASE).href);
await p.waitForFunction(() => window.gothicExport, null, { timeout: 120000 });
const ids = only.length ? only : [...await p.evaluate(() => window.gothicExport.list()), 'textures'];
const catPath = `${OUT}/catalog.json`;
const catalog = existsSync(catPath) ? JSON.parse(readFileSync(catPath, 'utf8')) : { assets: {}, textures: {} };
if (ids.includes('textures')) catalog.textures = {};
const write = (files) => { for (const f of files) { mkdirSync(dirname(`${OUT}/${f.path}`), { recursive: true }); writeFileSync(`${OUT}/${f.path}`, Buffer.from(f.base64, 'base64')); } };
for (const id of ids) {
  const t0 = Date.now();
  try {
    if (id === 'textures') {
      const r = await p.evaluate(() => window.gothicExport.textures());
      write(r.files); Object.assign(catalog.textures, r.info);
      console.log(`textures  ${r.files.length} files  ${((Date.now() - t0) / 1000).toFixed(1)} s`);
      continue;
    }
    const r = await p.evaluate((i) => window.gothicExport.build(i), id);
    write(r.files);
    catalog.assets[id] = { file: `${id}.glb`, ...r.info };
    if (r.info.referenceLux) catalog.light = { referenceLux: r.info.referenceLux };
    console.log(`${id}  ${(r.info.bytes / 1024).toFixed(0)} KB  ${r.info.triangles} tris  ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  } catch (e) { console.log(`${id}  FAILED  ${String(e.message || e).slice(0, 400)}`); }
}
// keep the catalog in the exporter's order
const order = await p.evaluate(() => window.gothicExport.list());
catalog.assets = Object.fromEntries([...order.filter(id => catalog.assets[id]), ...Object.keys(catalog.assets).filter(id => !order.includes(id))].map(id => [id, catalog.assets[id]]));
const ref = catalog.light?.referenceLux ?? 4000;
catalog.about = 'Pendulum Lab (codevember-2026/18 "Pendulum" by mrdoob, MIT) as ready GLB files: the Amiens cathedral and its fittings with the lab\'s ray-traced radiosity bake, and the gothic kit\'s pieces with CPU ambient occlusion. The light is in COLOR_0 (a factor: baked irradiance ÷ light.referenceLux; exterior faces 0.45), the albedo in the materials (MeshStandard / MeshPhysical, no custom shaders). Geometry is quantised (KHR_mesh_quantization), 16-bit indices. Metres, y up, floors at y = 0. Code version: src/shared/gothic/. Guide: knowledge/gothic-kit.md.';
catalog.look = { ambient: +(ref * (1 / (1.2 * 2 ** 9.5))).toFixed(2), toneMapping: 'AgX', exposure: 1, note: 'AmbientLight(look.ambient) alone gives the lab\'s exposure (EV100 9.5) for the radiosity-baked files: ambient = referenceLux × 1/(1.2·2^9.5). The AO-baked pieces read well at 1.5–3 with a sun.' };
writeFileSync(catPath, JSON.stringify(catalog, null, 2));
await b.close();
