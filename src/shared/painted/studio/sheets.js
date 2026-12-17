/**
 * Dumpling's model sheets as standalone loops: every emotion alive, the five key views, the
 * motion helpers and the hats. Reference, not film — the one place labels are fine (drawn as
 * plain type on the canvas, outside the painting rules).
 */
import { dumpling, feel, move, EMOTIONS, HATS, inkLine, PAL, mixCol, currentStage, jump, take, seg, spinView, TAU, VIEW_NAMES } from '../index.js';

function label(txt, x, y, size = 20) {
  const s = currentStage();
  if (!s) return;
  const c = s.ctx;
  c.save();
  c.font = `600 ${size}px Georgia, 'Iowan Old Style', serif`;
  c.textAlign = 'center';
  c.fillStyle = 'rgba(43,34,51,.8)';
  c.fillText(txt, x, y);
  c.restore();
}
const floor = (y) => inkLine([[40, y + 6], [960, y + 4], [1880, y + 7]], 0.6, mixCol(PAL.paper, PAL.ink, 0.35), 'inkfine', 0.5);

/** Every emotion, alive (8 a row). */
export function emotionsSheet(t) {
  const cols = 8, rows = Math.ceil(EMOTIONS.length / cols), cw = 1920 / cols, ch = 1080 / rows;
  EMOTIONS.forEach((name, i) => {
    const cx = cw * (i % cols) + cw / 2, gy = ch * Math.floor(i / cols) + ch - 44;
    dumpling(cx, gy, 10, feel(name, t, { seed: i }));
    label(name, cx, gy + 30, 18);
  });
  for (let r = 0; r < rows; r++) floor(ch * r + ch - 44);
}
emotionsSheet.len = 4;

/** The five key views, the motion helpers and the hats. */
export function viewsSheet(t) {
  VIEW_NAMES.forEach((v, i) => { const x = 240 + i * 360; dumpling(x, 400, 17, { ...feel('neutral', t, { seed: i }), view: v }); label(v, x, 450, 22); });
  floor(400);
  const y2 = 720, u2 = 12;
  const row = [
    ['walk (side)', (x) => dumpling(x, y2, u2, { ...move('walk', t), view: 'side' })],
    ['turn / spinView', (x) => dumpling(x, y2, u2, { ...feel('happy', t), ...spinView(Math.floor(t * 2) / 8) })],
    ['smear', (x) => dumpling(x, y2, u2, { ...feel('excited', t), view: 'side', smear: 0.8, smearDir: 1, dx: Math.sin((t * TAU) / 2) * 0.3 })],
    ['jump', (x) => { const k = t % 1.5; dumpling(x, y2, u2, { ...feel('happy', t), ...jump(k, 0.35, 0.95, 3) }); }],
    ['take', (x) => dumpling(x, y2, u2, { ...feel('surprised', t), ...take(t % 2, 0.5, 1.2), emoteAge: (t % 2) - 0.5, emoteK: seg(t % 2, 0.5, 0.7) })],
    ['puff + ears', (x) => dumpling(x, y2, u2, { ...feel('furious', t), puff: 0.5 + 0.5 * Math.abs(Math.sin(t * 3)) })],
  ];
  row.forEach(([name, f], i) => { const x = 180 + i * 312; f(x); label(name, x, y2 + 36, 18); });
  floor(y2);
  HATS.forEach((h, i) => { const x = 90 + i * 158; dumpling(x, 990, 7.5, { ...feel('neutral', t, { seed: i }), hat: h }); label(h, x, 1022, 16); });
  floor(990);
}
viewsSheet.len = 4;

export const LOOPS = { emotions: emotionsSheet, views: viewsSheet };
