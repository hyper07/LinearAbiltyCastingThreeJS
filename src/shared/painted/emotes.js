/**
 * Emotes: painted reaction marks, never lettering — after ClaudeAnimationBase's emotes (MIT).
 *   ! ? !! !? zzz sweat spark heart hearts anger steam bulb dots scribble music swirl stars cloud
 * emote(kind, x, y, s, k, age): k = 0..1 pop-in (with overshoot), age = seconds since it appeared
 * (drives the looping ones). EMOTE_TOP ones sit over the head, the rest by its top corner.
 * Also good as HUD reactions over a 3D character: paint one into a small stage and use the canvas
 * as a sprite texture.
 */
import { paint, inkLine, glow, PAL, push, pop, translate, rotate, scale, jit, mixCol, ellPts, rectPts, starPts, heartPts, ribbon, now, pulse } from './stage.js';
import { clamp, frac, backOut, arcPt, hash, TAU } from '../motion/acting.js';

export const EMOTES = ['!', '?', '!!', '!?', 'zzz', 'sweat', 'spark', 'heart', 'hearts', 'anger', 'steam', 'bulb', 'dots', 'scribble', 'music', 'swirl', 'stars', 'cloud'];
export const EMOTE_TOP = ['steam', 'stars', 'cloud', 'bulb', 'scribble'];

export function emote(kind, x, y, s, k = 1, age = now()) {
  const p = backOut(k);
  if (p < 0.02 || !kind) return;
  const sw = clamp(s / 15, 0.4, 2), P = (pts) => pts.map(([a, b]) => [a * s, b * s]);
  const dot = (dx, col) => paint(ellPts(dx, 1.25 * s, 0.42 * s, 0.42 * s, 12), { wash: col, ink: PAL.ink, sw: sw * 0.7 });
  const bang = (dx, col) => {
    push(); translate(dx, 0); rotate(0.1 + 0.08 * Math.sin(age * 16) * Math.exp(-age * 3));
    paint(P([[-0.62, -2.3], [0.62, -2.3], [0.22, 0.45], [-0.22, 0.45]]), { wash: col, ink: PAL.ink, sw: sw * 0.8, curv: 0.25 });
    dot(0, col);
    pop();
  };
  const quest = (dx, col) => {
    push(); translate(dx, 0); rotate(-0.08 + 0.08 * Math.sin(age * 12) * Math.exp(-age * 3));
    paint(ribbon(P([[-1, -1.3], [-0.55, -2.15], [0.35, -2.3], [1, -1.6], [0.7, -0.75], [0.05, -0.3], [0, 0.4]]), 0.75 * s, 0.5 * s), { wash: col, ink: PAL.ink, sw: sw * 0.8 });
    dot(0, col);
    pop();
  };
  push(); translate(x, y); scale(p);
  switch (kind) {
    case '!': bang(0, PAL.ochre); break;
    case '?': quest(0, PAL.sky); break;
    case '!!': bang(-0.8 * s, PAL.ochre); bang(0.9 * s, PAL.ochre); break;
    case '!?': bang(-0.9 * s, PAL.ochre); quest(1 * s, PAL.sky); break;
    case 'zzz':
      for (let i = 0; i < 3; i++) {   // painted Z shapes drifting up and away (shapes, not a font)
        const ph = frac(age * 0.4 + i / 3), a = Math.sin(ph * Math.PI), zs = (0.8 + ph * 0.7) * s * Math.min(1, a * 1.6);
        if (a < 0.3) continue;   // a just-born Z is all outline: skip it until it has size
        const Z = [[-0.6, -0.6], [0.6, -0.6], [0.6, -0.28], [-0.12, 0.3], [0.6, 0.3], [0.6, 0.6], [-0.6, 0.6], [-0.6, 0.28], [0.12, -0.3], [-0.6, -0.3]];
        push(); translate(ph * 2.6 * s, -ph * 4.2 * s); rotate(-0.15 + 0.1 * Math.sin(age * 2 + i));
        paint(Z.map(([a2, b]) => [a2 * zs, b * zs]), { wash: PAL.cream, ink: PAL.ink, sw: sw * 0.7 * Math.min(1, zs / s) });
        pop();
      }
      break;
    case 'sweat':
      for (const [dx, dy, r] of [[0, 0, 1], [1.6, 1.4, 0.7]]) paint(P([[dx, dy - 1.6 * r], [dx + 0.9 * r, dy + 0.2], [dx, dy + 0.9 * r], [dx - 0.9 * r, dy + 0.2]]), { wash: PAL.sky, ink: PAL.ink, sw: sw * 0.6, curv: 0.7 });
      break;
    case 'spark': {
      const tw = 1 + 0.15 * Math.sin(age * 12);
      paint(starPts(0, 0, 1.6 * s * tw), { wash: PAL.cream, fill: PAL.ochre, fillOp: 80, ink: PAL.ink, sw: sw * 0.5 });
      paint(starPts(1.9 * s, 1.2 * s, (0.8 * s) / tw), { wash: PAL.ochre, ink: PAL.ink, sw: sw * 0.4 });
      break;
    }
    case 'heart': paint(heartPts(0, 0, s * 1.8 * (1 + 0.12 * pulse(age))), { wash: '#E2476E', ink: PAL.ink, sw: sw * 0.6 }); break;
    case 'hearts':
      for (let i = 0; i < 3; i++) {
        const ph = frac(age * 0.55 + i / 3), a = Math.sin(ph * Math.PI);
        if (a < 0.1) continue;
        paint(heartPts((Math.sin(ph * 6 + i * 2) * 0.7 + i * 0.7 - 0.7) * s, -ph * 3.8 * s, s * (0.5 + 0.6 * a)), { wash: '#E2476E', ink: PAL.ink, sw: sw * 0.5 });
      }
      break;
    case 'anger': {   // the comic vein pop: four curved strokes bowed toward the centre
      const b = 1 + 0.15 * pulse(age, 8);
      for (let i = 0; i < 4; i++) {
        push(); rotate((i * Math.PI) / 2 + Math.PI / 4); scale(b);
        inkLine(P([140, 160, 180, 200, 220].map((d) => [2.1 + 1.3 * Math.cos((d * Math.PI) / 180), 1.3 * Math.sin((d * Math.PI) / 180)])), sw * 1.1, '#D8394E', 'ink', 0.6);
        pop();
      }
      break;
    }
    case 'steam':
      for (const sd of [-1, 1]) for (let j = 0; j < 2; j++) {
        const ph = frac(age / 0.7 + j * 0.5 + (sd > 0 ? 0.25 : 0)), r = (0.55 + ph * 0.9) * s, cx = sd * (3.2 + ph * 1.8) * s, cy = (1 - ph * 3) * s;
        const puff = [];
        for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU, bump = 1 + 0.22 * Math.abs(Math.sin(a * 2.5)); puff.push([cx + Math.cos(a) * r * bump, cy + Math.sin(a) * r * 0.8 * bump]); }
        paint(puff, { wash: PAL.cream, washOp: 255 * (1 - ph * 0.8), ink: ph < 0.6 ? PAL.ink : null, sw: sw * 0.5 });
      }
      break;
    case 'bulb': {
      const gl = 0.5 + 0.5 * Math.sin(age * 10);
      glow(0, -1.4 * s, 4.5 * s, '#FFD27A', 0.75 + 0.25 * gl);
      for (let i = 0; i < 7; i++) {
        const a = -Math.PI / 2 + (i - 3) * 0.45, r0 = 1.6 * s, r1 = (2.2 + 0.4 * gl) * s;
        inkLine([[Math.cos(a) * r0, -1.4 * s + Math.sin(a) * r0], [Math.cos(a) * r1, -1.4 * s + Math.sin(a) * r1]], sw * 0.8, PAL.ochre, 'ink', 0);
      }
      paint(ellPts(0, -1.4 * s, 1.15 * s, 1.2 * s, 16), { wash: '#FFE68A', ink: PAL.ink, sw: sw * 0.7 });
      paint(rectPts(-0.5 * s, -0.3 * s, s, 0.8 * s), { wash: '#9A93A8', ink: PAL.ink, sw: sw * 0.6 });
      break;
    }
    case 'dots':
      for (let i = 0; i < 3; i++) {
        const ph = frac(age / 1.8), q = backOut(clamp((ph - i * 0.22) * 6));
        if (q < 0.02) continue;
        paint(ellPts((i - 1) * 1.3 * s, 0, 0.42 * s * q, 0.42 * s * q, 10), { wash: PAL.ink, ink: null });
      }
      break;
    case 'scribble': {
      const pts = [];
      for (let i = 0; i < 34; i++) { const a = i * 0.95, r = (1.1 + 0.5 * Math.sin(i * 1.7)) * s; pts.push([Math.cos(a) * r * 1.5 + jit(0.2 * s), Math.sin(a) * r * 0.8 + jit(0.2 * s)]); }
      inkLine(pts, sw * 0.8, PAL.ink, 'ink', 0.7);
      break;
    }
    case 'music': {
      const b = Math.sin(age * 5) * 0.3 * s;
      push(); translate(0, b); rotate(0.1 * Math.sin(age * 5));
      paint(ellPts(0, 1.2 * s, 0.7 * s, 0.5 * s, 12, 0, -0.3), { wash: PAL.ink, ink: null });
      inkLine(P([[0.6, 1.1], [0.6, -1.6], [1.6, -1]]), sw * 0.8, PAL.ink, 'ink', 0);
      pop();
      const b2 = Math.sin(age * 5 + 2) * 0.3 * s;
      paint(ellPts(2.2 * s, 2.2 * s + b2, 0.45 * s, 0.33 * s, 10, 0, -0.3), { wash: PAL.ink, ink: null });
      inkLine([[2.6 * s, 2.15 * s + b2], [2.6 * s, 0.6 * s + b2]], sw * 0.6, PAL.ink, 'ink', 0);
      break;
    }
    case 'swirl': {
      const sp = [];
      for (let i = 0; i < 18; i++) { const a = i * 0.6 + age * 5, r = i * 0.09 * s; sp.push([Math.cos(a) * r, Math.sin(a) * r]); }
      inkLine(sp, sw * 0.7, PAL.violet, 'inkfine', 0.6);
      break;
    }
    case 'stars':
      for (let i = 0; i < 3; i++) {   // little stars circling the head
        const a = age * 5 + (i * TAU) / 3, d = 0.75 + 0.25 * Math.sin(a);
        paint(starPts(Math.cos(a) * 4.2 * s, Math.sin(a) * s, 0.75 * s * d, 0.45, 5, age * 3), { wash: PAL.ochre, ink: PAL.ink, sw: sw * 0.5 });
      }
      break;
    case 'cloud': {   // a little rain cloud of its own
      const bob = Math.sin(age * 2) * 0.15 * s, c = [];
      for (let i = 0; i < 40; i++) {
        const a = (i / 40) * TAU, up = Math.sin(a) < 0, r = up ? 1 + 0.38 * Math.abs(Math.sin(a * 3)) ** 0.6 : 1;
        c.push([Math.cos(a) * 2.8 * s * (up ? r * 0.92 : 1), bob - 0.2 * s + Math.sin(a) * (up ? 1.35 : 0.7) * s * r]);
      }
      for (let i = 0; i < 6; i++) {
        const ph = frac(age * 2.4 + hash(i)), rx = (-2 + i * 0.8) * s, ry = (0.7 + ph * 2) * s;
        inkLine([[rx, ry], [rx - 0.12 * s, ry + 0.7 * s]], sw * 1.1, mixCol(PAL.sky, PAL.indigo, 0.3), 'ink', 0);
      }
      paint(c, { wash: '#A3A8C4', ink: PAL.ink, sw: sw * 0.8, curv: 0.4 });
      break;
    }
    default: break;
  }
  pop();
}

/** A tear or drop flicking off on an arc (used by the cry eyes; handy for splashes). */
export function flickDrop(p0, p1, h, ph, r) {
  const p = arcPt(p0, p1, h, ph);
  paint(ellPts(p[0], p[1], r * (1 - ph * 0.5), r * 1.35 * (1 - ph * 0.5), 8), { wash: PAL.sky, ink: PAL.ink, sw: 0.35 });
}
