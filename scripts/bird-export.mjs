// Bake the bird kit's species into public/assets/birds/ (with the dev server
// running): npm run bird:export [-- id id … | textures]
// GLB per species (skinned, perched rest pose, clips Perch / Fly / Glide /
// Hover / TakeOff / Land), feather atlases and showcase feathers, catalog.json.
// BIRD_QUERY='?lod=hero&tile=low' picks the LOD and the atlas tile size baked in.
import { chromium } from 'playwright';
import { writeFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs';
import { dirname } from 'node:path';

const BASE = process.env.BASE_URL || 'http://127.0.0.1:5173/';
const OUT = 'public/assets/birds';
mkdirSync(`${OUT}/textures`, { recursive: true });
const only = process.argv.slice(2);
const b = await chromium.launch({ args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=metal'] });
const p = await b.newPage({ viewport: { width: 640, height: 360 } });
p.on('pageerror', (e) => console.log('[pageerror]', String(e.stack || e).slice(0, 600)));
p.on('console', (m) => { if (m.type() === 'error') console.log('[error]', m.text().slice(0, 600)); });
await p.goto(new URL(`tools/bird-export/index.html${process.env.BIRD_QUERY ?? '?lod=hero&tile=low'}`, BASE).href);
await p.waitForFunction(() => window.birdExport, null, { timeout: 120000 });
const all = await p.evaluate(() => window.birdExport.list());
const ids = only.length ? only : [...all, 'textures'];
const catPath = `${OUT}/catalog.json`;
const catalog = existsSync(catPath) ? JSON.parse(readFileSync(catPath, 'utf8')) : { assets: {}, textures: {} };
const write = (files) => { for (const f of files) { mkdirSync(dirname(`${OUT}/${f.path}`), { recursive: true }); writeFileSync(`${OUT}/${f.path}`, Buffer.from(f.base64, 'base64')); } };
for (const id of ids) {
  const t0 = Date.now();
  try {
    if (id === 'textures') {
      catalog.textures = {};
      for (const s of all) {
        const r = await p.evaluate((i) => window.birdExport.textures(i), s);
        write(r.files);
        catalog.textures[s] = r.info;
      }
      console.log(`textures  ${((Date.now() - t0) / 1000).toFixed(1)} s`);
      continue;
    }
    const r = await p.evaluate((i) => window.birdExport.build(i), id);
    write(r.files);
    catalog.assets[id] = { file: `${id}.glb`, ...r.info };
    console.log(`${id}  ${(r.info.bytes / 1024).toFixed(0)} KB  ${r.info.triangles} tris  ${r.info.clips.map((c) => c.name).join(',')}  ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  } catch (e) { console.log(`${id}  FAILED  ${String(e.message || e).slice(0, 400)}`); }
}
catalog.assets = Object.fromEntries([...all.filter((id) => catalog.assets[id]), ...Object.keys(catalog.assets).filter((id) => !all.includes(id))].map((id) => [id, catalog.assets[id]]));
catalog.about = 'The bird kit (src/shared/birds, after Feather Lab — ttillberg\'s codevember-2026/12 "Feather", MIT) as ready GLB files: one skinned bird per species on the generic avian rig, perched rest pose with the feet at the origin and the bill toward +Z, metres, y up. MeshStandardMaterial only: vertex colours (body markings, baked structural colour) × the feather atlas (alpha-tested, double-sided). Clips: Perch, Fly (in place), Glide, Hover, TakeOff and Land (root motion on the "root" bone). Code version (live iridescence, LOD, controllers): src/shared/birds/. Guide: knowledge/bird-kit.md.';
catalog.look = { lights: 'HemisphereLight(0xeef2ff, 0x50583a, 0.9) + DirectionalLight 2.4 and an environment map', toneMapping: 'AgX', perch: 'perchRadius ≈ 0.55 × the toe length (each asset has its own)' };
writeFileSync(catPath, JSON.stringify(catalog, null, 2));
await b.close();
