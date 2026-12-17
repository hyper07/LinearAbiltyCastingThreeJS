// scripts/painted/render.mjs — the painted kit's review tool, adapted from ClaudeAnimationBase's render.mjs (MIT).
// Renders /painted-studio.html (or any page exposing window.paintedStudio) in Playwright's Chromium, through the
// dev server (default http://127.0.0.1:5173/; pass --url=… for another page or host).
//
//   Look at it (open the images and actually look):
//     node scripts/painted/render.mjs --sheet=0.5,1,1.5,2 [--cols=4] [--w=480] --out=out/painted/a.jpg   chosen times
//     node scripts/painted/render.mjs --every=0.125 --range=3.9:7.9 --cols=8 --w=240 --out=…            a fixed step: read timing
//     node scripts/painted/render.mjs --strip=2.0:2.5 [--cols=6] [--w=320] --out=…                       EVERY frame in a stretch
//     node scripts/painted/render.mjs --sheet=2.1,2.2 --crop=760,300,400,400 --w=600 --out=…             full-res crops (faces, paws)
//     node scripts/painted/render.mjs --strip=2.0:2.5 --crop-at=960,780,500,400 --out=…                  crops following a WORLD point
//     node scripts/painted/render.mjs --stills=1.2,3.4 --out=out/painted/stills                           full-res PNGs
//   Make the video:
//     node scripts/painted/render.mjs --png [--range=0:4] --out=out/painted/frames                       a PNG sequence (always works)
//     node scripts/painted/render.mjs --clip --out=out/painted/film.mp4                                   MP4, only if ffmpeg is installed
//                                                                                                          (otherwise it writes the PNGs and
//                                                                                                          prints the ffmpeg line to run later)
//   Loops (model sheets): add --loop=emotions or --loop=views (times are loop times).
//   Other: --fps=24, --url=http://127.0.0.1:5173/painted-studio.html
import { chromium } from 'playwright';
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, ...v] = a.replace(/^--/, '').split('='); return [k, v.length ? v.join('=') : true]; }));
const URL = args.url || `${process.env.BASE_URL || 'http://127.0.0.1:5173/'}painted-studio.html`;
const fps = +(args.fps || 24);
const times = (s) => String(s).split(',').map(Number);
const span = (s) => String(s).split(':').map(Number);
// comma-separated fields that keep commas inside parentheses; numbers stay numbers, the rest are page expressions
const fields = (s) => { const out = []; let d = 0, cur = ''; for (const ch of String(s)) { if (ch === ',' && !d) { out.push(cur); cur = ''; continue; } d += ch === '(' ? 1 : ch === ')' ? -1 : 0; cur += ch; } out.push(cur); return out.map((v) => (isNaN(+v) ? v : +v)); };
const hasFfmpeg = () => spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' }).status === 0;
const write = (file, dataUrl) => { mkdirSync(dirname(resolve(file)), { recursive: true }); writeFileSync(file, Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64')); };

const browser = await chromium.launch({ args: ['--ignore-gpu-blocklist', '--enable-gpu-rasterization'] });
const errors = [];
async function openPage(tag = '') {
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  page.on('console', (m) => { if (m.type() === 'error') { errors.push(m.text()); console.log(`[page${tag}]`, m.text()); } });
  page.on('pageerror', (e) => { errors.push(e.message); console.log(`[page error${tag}]`, e.message); });
  await page.goto(`${URL}${URL.includes('?') ? '&' : '?'}render`, { waitUntil: 'load' });
  await page.waitForFunction('window.paintedStudio && window.paintedStudio.ready === true', null, { timeout: 60000 });
  if (args.loop) {
    const ok = await page.evaluate((n) => window.paintedStudio.setLoop(n) === n, args.loop);
    if (!ok) { console.error(`no loop named "${args.loop}"`); process.exit(1); }
  }
  return page;
}
const lengthOf = (page) => page.evaluate(() => window.paintedStudio.length());
const frameOf = (page, t, type = 'image/png', q = 0.92) => page.evaluate(([t2, ty, qq]) => window.paintedStudio.renderAt(t2, ty, qq), [t, type, q]);

try {
  if (args.sheet || args.strip || args.every) {
    const page = await openPage(), out = args.out || 'out/painted/sheet.jpg';
    let ts;
    if (args.strip) { const [a, b] = span(args.strip); ts = []; for (let i = Math.round(a * fps); i <= Math.round(b * fps); i++) ts.push(i / fps); }
    else if (args.every) { const step = +args.every, [a, b] = args.range ? span(args.range) : [0, await lengthOf(page)]; ts = []; for (let t = a; t <= b + 1e-6; t += step) ts.push(+t.toFixed(4)); }
    else ts = times(args.sheet);
    const crop = args.crop ? times(args.crop) : null;
    let at = args['crop-at'] ? fields(args['crop-at']) : null;
    if (at) at = await page.evaluate((v) => v.map((x) => (typeof x === 'string' ? (0, eval)(x) : x)), at);
    const cols = +(args.cols || (args.strip ? 6 : args.every ? 8 : 3)), w = +(args.w || (args.strip ? 320 : args.every ? 240 : 640));
    const { url, ms } = await page.evaluate(([t2, c, ww, cr, a2]) => window.paintedStudio.renderSheet(t2, c, ww, cr, a2), [ts, cols, w, crop, at]);
    write(out, url);
    console.log(`${out}  (${ts.length} frames)  ms/frame: ${ms.join(' ')}`);
  } else if (args.stills) {
    const page = await openPage(), out = args.out || 'out/painted/stills';
    for (const s of times(args.stills)) {
      const t0 = Date.now(), f = `${out}/t${s.toFixed(2).replace('.', '_')}.png`;
      write(f, await frameOf(page, s));
      console.log(`${f}  ${Date.now() - t0} ms`);
    }
  } else if (args.png || args.clip) {
    const probe = await openPage(), len = await lengthOf(probe); await probe.close();
    const [a, b] = args.range ? span(args.range) : [0, len], n = Math.round((b - a) * fps);
    const dir = args.png === true || !args.png ? (args.clip ? 'out/painted/frames' : args.out || 'out/painted/frames') : args.png;
    const workers = +(args.workers || 3), start = Date.now();
    let next = 0;
    await Promise.all(Array.from({ length: workers }, async (_, wi) => {
      const page = await openPage('#' + wi);
      while (next < n) { const i = next++; write(`${dir}/f${String(i).padStart(5, '0')}.png`, await frameOf(page, a + i / fps)); }
    }));
    console.log(`${n} frames → ${dir}  (${((Date.now() - start) / Math.max(1, n)).toFixed(0)} ms/frame)`);
    if (args.clip) {
      const out = args.out || 'out/painted/film.mp4', line = ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', `${dir}/f%05d.png`, '-c:v', 'libx264', '-crf', '17', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out];
      if (hasFfmpeg()) { mkdirSync(dirname(resolve(out)), { recursive: true }); const r = spawnSync('ffmpeg', line, { stdio: 'inherit' }); console.log(r.status === 0 ? `wrote ${out}` : 'ffmpeg failed'); }
      else console.log(`ffmpeg is not installed: the PNG frames are in ${dir}. To encode later:\n  ffmpeg ${line.join(' ')}`);
    }
  } else {
    console.log('nothing to do: see the usage notes at the top of scripts/painted/render.mjs');
  }
} finally {
  await browser.close();
}
if (errors.length) { console.log(`${errors.length} page error(s)`); process.exitCode = 1; }
