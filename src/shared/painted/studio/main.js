/**
 * Painted Studio: the painted kit's proof page. Plays and scrubs "The Lantern Seed" and shows
 * Dumpling's model sheets. The page also exposes window.paintedStudio for the review tool
 * (scripts/painted/render.mjs): renderAt(t), renderSheet(times, …), setLoop(name), length().
 *
 * Keys: Space play/pause · ← → one frame · Home/End · 1 film · 2 emotions sheet · 3 views sheet · H how to use.
 */
import { createPaintedStage, onTwos } from '../index.js';
import { film, DURATION } from './film.js';
import { LOOPS } from './sheets.js';

film.loops = LOOPS;

const view = document.getElementById('view');
const scrub = document.getElementById('scrub');
const clock = document.getElementById('clock');
const playBtn = document.getElementById('play');
const help = document.getElementById('help');
const tabs = [...document.querySelectorAll('[data-loop]')];
const params = new URLSearchParams(location.search);
const FPS = 24;

// the visible stage renders at half size (draft while playing); a full-size stage serves renderAt / sheets
const preview = createPaintedStage(view, { w: 1920, h: 1080, fps: FPS, bpm: 120, scale: params.has('render') ? 1 : 0.5 });
let full = null;
const fullStage = () => (full ??= createPaintedStage(document.createElement('canvas'), { w: 1920, h: 1080, fps: FPS, bpm: 120, scale: 1 }));

const drawFn = (t) => {
  const L = film.loop && LOOPS[film.loop];
  if (L) return L(t);
  return film.draw(t);
};

let T = +(params.get('t') || 0), playing = false, last = 0, ms = 0;
function length() { return film.loop && LOOPS[film.loop] ? LOOPS[film.loop].len : DURATION; }
function show(t, quality = 'high') {
  preview.quality = quality;
  ms = preview.render(t, drawFn);
  scrub.value = String(t);
  clock.textContent = `${t.toFixed(2)} s · ${Math.round(ms)} ms/frame${film.loop ? ` · ${film.loop} sheet` : ''}`;
}
function setLoop(name) {
  film.loop = name && LOOPS[name] ? name : null;
  scrub.max = String(length());
  tabs.forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.loop || null) === (film.loop || null) || (!film.loop && b.dataset.loop === ''))));
  T = Math.min(T, length());
  show(T);
}
function tick(now) {
  if (!playing) return;
  const dt = last ? (now - last) / 1000 : 0;
  last = now;
  T += dt;
  if (T >= length()) T = film.loop ? T % length() : 0;
  show(onTwos(T, FPS), 'draft');   // playback is drawn on twos: 12 drawings a second, like the boil
  requestAnimationFrame(tick);
}
function setPlaying(p) {
  playing = p;
  playBtn.textContent = p ? 'Pause' : 'Play';
  playBtn.setAttribute('aria-pressed', String(p));
  last = 0;
  if (p) requestAnimationFrame(tick);
  else show(T);
}

scrub.addEventListener('input', () => { setPlaying(false); T = +scrub.value; show(T); });
playBtn.addEventListener('click', () => setPlaying(!playing));
tabs.forEach((b) => b.addEventListener('click', () => { setPlaying(false); setLoop(b.dataset.loop || null); }));
document.getElementById('helpBtn').addEventListener('click', () => help.toggleAttribute('hidden'));
window.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement && e.key !== ' ') return;
  const k = e.key.toLowerCase();
  if (k === ' ') { e.preventDefault(); setPlaying(!playing); }
  else if (k === 'arrowright') { setPlaying(false); T = Math.min(length(), T + 1 / FPS); show(T); }
  else if (k === 'arrowleft') { setPlaying(false); T = Math.max(0, T - 1 / FPS); show(T); }
  else if (k === 'home') { setPlaying(false); T = 0; show(T); }
  else if (k === 'end') { setPlaying(false); T = length() - 1 / FPS; show(T); }
  else if (k === '1') setLoop(null);
  else if (k === '2') setLoop('emotions');
  else if (k === '3') setLoop('views');
  else if (k === 'h') help.toggleAttribute('hidden');
});

/* ---------------- the review tool's hooks ---------------- */
function toDataURL(canvas, type, q) {
  if (canvas.toDataURL) return canvas.toDataURL(type, q);
  throw new Error('no toDataURL');
}
window.paintedStudio = {
  ready: true,
  duration: DURATION,
  fps: FPS,
  length,
  setLoop: (name) => { setLoop(name); return film.loop; },
  /** One full-size frame as a data URL. */
  renderAt(t, type = 'image/png', q = 0.92) {
    const s = fullStage();
    s.render(t, drawFn);
    return toDataURL(s.canvas, type, q);
  },
  /** A contact sheet: { url, ms }. crop / at = [x, y, w, h] (at follows a world point through the camera). */
  renderSheet(times, cols = 3, w = 640, crop = null, at = null) {
    const s = fullStage();
    const { canvas, ms } = s.renderSheet(times, drawFn, { cols, cellW: w, crop, at });
    const out = document.createElement('canvas');
    out.width = canvas.width; out.height = canvas.height;
    out.getContext('2d').drawImage(canvas, 0, 0);
    return { url: out.toDataURL('image/jpeg', 0.9), ms };
  },
};

scrub.max = String(length());
setLoop(params.get('loop'));
if (params.has('play')) setPlaying(true);
