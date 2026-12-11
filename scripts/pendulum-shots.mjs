/**
 * Pendulum lab screenshots: node scripts/pendulum-shots.mjs (with `npm run dev`
 * running) opens /pendulum-lab.html in headless Chromium with the GPU on, waits
 * for the tour to reach four moments (the nave, the crossing, the east end, a
 * walked frame) and writes /tmp/pendulum-1..4.png. The same launch args the
 * e2e runs use (tests/e2e/lib.mjs). ?webgl=1 in the URL forces the WebGL2
 * backend; window.pendulumLab exposes the scene for probes.
 */
import { chromium } from 'playwright';

const args = ['--enable-gpu', '--ignore-gpu-blocklist'];
if (process.platform === 'darwin') args.push('--use-angle=metal');
const browser = await chromium.launch({ args });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(`[${m.type()}]`, m.text().slice(0, 300)); });
page.on('pageerror', (e) => console.log('[pageerror]', String(e).slice(0, 500)));
await page.goto('http://127.0.0.1:5173/pendulum-lab.html');
await page.waitForSelector('#status.done', { timeout: 60000 });
console.log('badge:', await page.textContent('#badge'));
await page.waitForTimeout(2500);
await page.screenshot({ path: '/tmp/pendulum-1.png' });   // down the nave from the west door
await page.waitForTimeout(22000);
await page.screenshot({ path: '/tmp/pendulum-2.png' });   // the crossing, pendulums overhead
await page.waitForTimeout(40000);
await page.screenshot({ path: '/tmp/pendulum-3.png' });   // east end, the great lancets
// walk mode: press W and drag, then shoot
await page.keyboard.down('KeyW');
await page.waitForTimeout(1200);
await page.keyboard.up('KeyW');
await page.mouse.move(640, 400);
await page.mouse.down();
await page.mouse.move(760, 430, { steps: 8 });
await page.mouse.up();
await page.waitForTimeout(800);
await page.screenshot({ path: '/tmp/pendulum-4.png' });
console.log('timer:', await page.textContent('#tour-time'));
await browser.close();