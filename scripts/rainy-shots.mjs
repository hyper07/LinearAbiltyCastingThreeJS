/**
 * Rainy Woods screenshots: node scripts/rainy-shots.mjs (with `npm run dev`
 * running) opens /rainy-woods.html in headless Chromium with the GPU on, waits
 * for the first frame, then takes four moments — the clearing at spawn, deep
 * in the trees, a wisp up close, and the win (window.rainyWoods.litAll() then
 * a wait for the rain to stop) — into /tmp/woods-1..4.png. The same launch
 * args the e2e runs use (tests/e2e/lib.mjs). ?webgl=1 in the URL forces the
 * WebGL2 backend.
 */
import { chromium } from 'playwright';

const args = ['--enable-gpu', '--ignore-gpu-blocklist'];
if (process.platform === 'darwin') args.push('--use-angle=metal');

const browser = await chromium.launch({ args });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on('pageerror', (e) => console.log('[pageerror]', String(e).slice(0, 300)));
page.on('console', (m) => { if (m.type() === 'error') console.log('[console]', m.text().slice(0, 300)); });

await page.goto('http://127.0.0.1:5173/rainy-woods.html');
await page.waitForSelector('#status.done', { timeout: 90000 });
await page.waitForTimeout(2500);
console.log('badge:', await page.textContent('#badge'));

const shot = (n) => page.screenshot({ path: `/tmp/woods-${n}.png` });

await shot(1);                                                   // the clearing at spawn

await page.evaluate(() => window.rainyWoods.place(16, -6, 2.4, -0.02));
await page.waitForTimeout(1200);
await shot(2);                                                   // deep in the trees

await page.evaluate(() => window.rainyWoods.place(0, 3.2, 0, -0.06));
await page.waitForTimeout(1200);
await shot(3);                                                   // a wisp up close

await page.evaluate(() => window.rainyWoods.litAll());
await page.waitForTimeout(9000);
console.log('state:', await page.evaluate(() => window.rainyWoods.state()));
await shot(4);                                                   // the rain stops

await browser.close();
console.log('done');