/**
 * "The Lantern Seed" — the painted kit's proof film (12 s, original, no text).
 *
 * STORYBOARD (written before any scene code, as the guide asks)
 *   Logline: Dumpling wants the glowing seed that woke it, but it floats out of reach, so it
 *            sits still with its paws open and the seed comes to it.
 *   World:   one night meadow of dandelion clocks; indigo and violet at night → rose and ochre at
 *            dawn (the colour arc follows the mood: asleep → longing → content).
 *   Motif:   the glowing dandelion seed (and the clocks it came from); asleep in an iris, twice.
 *   Arc:     asleep → surprised → curious → (jump) → sad → hopeful → love → sleepy → asleep.
 *   Shots (video time):
 *     A 0.0–3.9  [in: iris opening on Dumpling]  wide-medium, u 22, slow push.
 *        reads 0.0–1.3  a plush bun asleep in a night meadow (zzz, breathing)
 *              1.2–2.55 a glowing seed drifts in from the top left (the only bright, moving thing)
 *              2.55–2.75 it bumps Dumpling's head: the floppy ear flicks
 *              2.75–3.6 Dumpling wakes with a take (!), the seed bobs up and away to the right
 *        [out: brush wipe in night colours]
 *     B 3.9–7.9  medium, u 26.  EVENT: the jump that misses.
 *        reads 0.0–0.5  (wipe) Dumpling still surprised, seed upper right
 *              0.5–1.45 curious: the eyes go to the seed first, then the head tilts
 *              1.45–2.2 crouch (anticipation), jump with both paws up — the seed lifts just out of reach
 *              2.2–2.6  lands with a squash, still looking up at it (the miss lands first)
 *              2.62–3.35 sad: turns back to us, ears droop, a little rain cloud
 *              3.4–4.0  hopeful: sits still, paws open; the seed starts to sink toward it
 *        [cut on action: the seed keeps sinking across the cut]
 *     C 7.9–12.0 close-up, u 50.  EVENT: the seed comes home.
 *        reads 0.0–0.75 the seed sinks into the open paws (a flare when it lands)
 *              0.95–2.1 love: hearts, a hug; the glow spreads and the sky warms to dawn
 *              2.3–3.0  sleepy: a yawn
 *              3.0–4.1  asleep again, now at dawn and holding the light — rhymes with the opening
 *        [out: iris closing on the seed]
 */
import {
  paint, inkLine, glow, PAL, mixCol, rectPts, ellPts, starPts, boilSeed, camBegin, camEnd, toScreen, iris, brushWipe,
  WIPES, kf, seg, clamp, lerp, ease, easeIn, easeOut, backOut, hash, wob, kick, arcPt, jump, dumpling, emotions,
  push, pop, translate, rotate, jit, createFilm, turn,
} from '../index.js';

export const DURATION = 12;
const NIGHT = { sky: PAL.night, glow: PAL.violet, far: mixCol(PAL.teal, PAL.night, 0.55), near: mixCol(PAL.sap, PAL.night, 0.45) };
const DAWN = { sky: mixCol(PAL.rose, PAL.ochre, 0.35), glow: PAL.cream, far: mixCol(PAL.teal, PAL.rose, 0.4), near: mixCol(PAL.sap, PAL.ochre, 0.25) };
const SEED_GLOW = '#FFD96A';

/* ------------------------------------------------------------------ set pieces */

function sky(t, dawn = 0) {
  boilSeed('sky');
  const col = mixCol(NIGHT.sky, DAWN.sky, dawn);
  paint(rectPts(-700, -500, 1920 + 1400, 1080 + 1000), { wash: col, ink: null });
  paint(ellPts(960, 1020, 1500, 520, 30, 10), { fill: mixCol(NIGHT.glow, PAL.ochre, dawn), fillOp: 110, bleed: 0.3, tex: 0.6, ink: null });
  paint(ellPts(520, 160, 700, 260, 24, 10), { fill: mixCol(PAL.indigo, PAL.rose, dawn), fillOp: 80, bleed: 0.3, tex: 0.5, ink: null });
  if (dawn > 0.05) glow(1500, 880, 700 * dawn, '#FFB070', 0.8 * dawn);
  const starK = 1 - ease(dawn * 1.4);
  if (starK > 0.02) for (let i = 0; i < 36; i++) {   // stars: stable places (hash), each on its own clock and seed
    boilSeed('star' + i);
    const x = hash(i) * 2400 - 240, y = hash(i + 100) * 560 - 80;
    const tw = 0.55 + 0.45 * Math.sin(t * (2 + 2 * hash(i + 300)) + i);
    paint(starPts(x, y, (3 + 5 * hash(i + 200)) * tw, 0.35, 4), { wash: PAL.cream, washOp: (150 + 100 * tw) * starK, ink: null });
  }
  boilSeed('moon');
  if (dawn < 0.9) paint(ellPts(1560, 190, 62, 62, 24, 1.5), { wash: mixCol(PAL.cream, DAWN.sky, ease(dawn)), fill: PAL.ochre, fillOp: 40 * (1 - dawn), ink: dawn < 0.5 ? PAL.ink : null, sw: 0.8 });
}

function meadow(t, dawn = 0) {
  boilSeed('farhill');
  const far = mixCol(NIGHT.far, DAWN.far, dawn), near = mixCol(NIGHT.near, DAWN.near, dawn);
  paint(ellPts(1500, 1000, 1200, 330, 40, 2), { wash: far, fill: mixCol(far, PAL.night, 0.35), fillOp: 80, bleed: 0.08, tex: 0.6, ink: PAL.ink, sw: 0.9 });
  boilSeed('nearhill');
  paint(ellPts(700, 1190, 1700, 330, 44, 2), { wash: near, fill: mixCol(near, PAL.night, 0.3), fillOp: 90, bleed: 0.08, tex: 0.6, ink: PAL.ink, sw: 1 });
  // dandelion clocks: the motif. Stable positions, each sways on its own phase (never in unison).
  for (let i = 0; i < 9; i++) {
    boilSeed('clock' + i);
    const x = -150 + i * 270 + hash(i + 40) * 120, base = 905 + hash(i + 50) * 60, h = 120 + hash(i + 60) * 90;
    if (x > 760 && x < 1260) continue;   // keep the stage clear around Dumpling
    const sway = wob(t, 0.25 + 0.1 * hash(i), hash(i + 7)) * 14;
    const top = [x + sway, base - h];
    inkLine([[x, base], [x + sway * 0.4, base - h * 0.5], top], 0.7, mixCol(near, PAL.cream, 0.3), 'inkfine', 0.5);
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2 + hash(i * 13 + k) * 0.3, r = 24 + 6 * hash(i + k);
      inkLine([top, [top[0] + Math.cos(a) * r, top[1] + Math.sin(a) * r]], 0.35, mixCol(PAL.cream, near, 0.25), 'inkfine', 0);
    }
    paint(ellPts(top[0], top[1], 7, 7, 10), { wash: mixCol(PAL.cream, near, 0.2), ink: null });
  }
  // grass tufts along the ground line, swaying, each its own phase
  for (let i = 0; i < 26; i++) {
    boilSeed('tuft' + i);
    const x = -180 + i * 92 + hash(i + 3) * 40, y = 905 + hash(i + 9) * 70, sw = wob(t, 0.45, hash(i) * 3) * 5;
    for (const k of [-1, 0, 1]) inkLine([[x + k * 7, y], [x + k * 11 + sw, y - 20 - 10 * hash(i + k)]], 0.6, mixCol(near, PAL.cream, 0.35), 'inkfine', 0.4);
  }
}

/** The lantern seed: a glowing core under a fluffy pappus. r = size, g = glow 0..1. */
function seed(x, y, r, g = 1, spin = 0, light = 1) {
  boilSeed('seed');
  glow(x, y, r * (3.4 + 1.4 * g), SEED_GLOW, (0.45 + 0.55 * g) * light);
  glow(x, y + r * 1.1, r * 1.2, '#FFF1C0', 0.6 * g * light);
  push(); translate(x, y); rotate(spin);
  inkLine([[0, 0], [jit(r * 0.02), r * 1.1]], clamp(r / 40, 0.35, 1.1), mixCol(PAL.cream, PAL.ochre, 0.5), 'inkfine', 0);
  for (let k = 0; k < 14; k++) {
    const a = -Math.PI / 2 + (k / 13 - 0.5) * 2.6, L = r * (1.4 + 0.2 * hash(k));
    inkLine([[0, -r * 0.1], [Math.cos(a) * L, Math.sin(a) * L]], clamp(r / 50, 0.35, 1.3), mixCol(PAL.ochre, PAL.ink, 0.35), 'inkfine', 0);
    inkLine([[0, -r * 0.1], [Math.cos(a) * L, Math.sin(a) * L]], clamp(r / 80, 0.25, 0.8), PAL.cream, 'inkfine', 0);
    paint(ellPts(Math.cos(a) * L, Math.sin(a) * L, r * 0.09, r * 0.09, 6), { wash: PAL.cream, ink: null });
  }
  paint(ellPts(0, r * 1.1, r * 0.32, r * 0.42, 12), { wash: mixCol('#FFE27A', PAL.cream, 0.3), ink: PAL.ink, sw: clamp(r / 60, 0.35, 1) });
  pop();
}
const sparkle = (x, y, r, k) => { if (k > 0 && k < 1) paint(starPts(x, y, r * backOut(k) * (1 - k * 0.6), 0.25, 4, k * 2), { wash: PAL.cream, washOp: 255 * (1 - k * k), ink: null }); };

/* ------------------------------------------------------------------ shot A: the seed arrives */

const A = { x: 1060, y: 860, u: 22 };
const CONTACT = 2.55;
function seedPathA(t) {
  if (t < CONTACT) {
    const k = easeOut(seg(t, 1.15, CONTACT));
    const p0 = [260, 260], p1 = [A.x + 1.4 * A.u, A.y - 8.7 * A.u];
    return [lerp(p0[0], p1[0], k) + wob(t, 0.6) * 30 * (1 - k), lerp(p0[1], p1[1], k) + wob(t, 0.9, 0.3) * 18 * (1 - k)];
  }
  // a bump, then it bobs up and away to the right on an arc
  const k = easeOut(seg(t, CONTACT, 3.9));
  const p = arcPt([A.x + 1.4 * A.u, A.y - 8.7 * A.u], [1420, 430], 160, k);
  return [p[0], p[1] + wob(t, 0.7) * 10 * k];
}

function shotA(t, lt, dur) {
  camBegin(kf(t, [[0, 1010], [3.9, 1050]]), kf(t, [[0, 640], [3.9, 620]]), kf(t, [[0, 1.18], [3.9, 1.32]]));
  sky(t, 0);
  meadow(t, 0);
  const mood = emotions(t, [[0, 'asleep'], [2.78, 'surprised', { lookX: 0.5, lookY: -0.6 }]]);
  const flick = kick(t, CONTACT, 5, 24);
  dumpling(A.x, A.y, A.u, { ...mood, earR: (mood.earR || 0) - 0.9 * flick, earL: (mood.earL || 0) - 0.25 * kick(t, CONTACT + 0.05, 6, 20), seed: 1 });
  if (t > 1.05) {
    const [sx, sy] = seedPathA(t);
    seed(sx, sy, 26, 0.9 + 0.1 * Math.sin(t * 5), wob(t, 0.5) * 0.25);
    const a = t - CONTACT;
    if (a > 0 && a < 0.6) for (let i = 0; i < 5; i++) { const ang = -Math.PI / 2 + (i - 2) * 0.5; sparkle(A.x + 1.4 * A.u + Math.cos(ang) * 70 * seg(a, 0, 0.5), A.y - 8.7 * A.u + Math.sin(ang) * 60 * seg(a, 0, 0.5), 12, seg(a, i * 0.03, 0.45 + i * 0.03)); }
  }
  const at = toScreen(A.x, A.y - 4.5 * A.u);
  camEnd();
  if (lt < 0.9) iris(at[0], at[1], lerp(30, 1500, ease(lt / 0.9) ** 1.6));
  if (lt > dur - 0.3) brushWipe((lt - (dur - 0.3)) / 0.6, WIPES.night);
}

/* ------------------------------------------------------------------ shot B: the jump that misses */

const B = { x: 880, y: 880, u: 26 };
const T_JUMP = 1.6, T_LAND = 2.18;
function seedB(lt) {
  // hovering upper right; lifts away as Dumpling jumps; then sinks toward the open paws (on through the cut)
  const lift = ease(seg(lt, 1.55, 2.0)) * 120 - ease(seg(lt, 2.9, 3.5)) * 40;
  const sink = easeIn(seg(lt, 3.5, 4.7));
  const hx = lerp(1180, B.x + 0.4 * B.u, sink), hy = lerp(440 - lift, B.y - 10.5 * B.u, sink);
  return [hx + wob(lt, 0.5) * 18 * (1 - sink), hy + wob(lt, 0.8, 0.2) * 12];
}

function shotB(t, lt, dur) {
  const hop = jump(lt, T_JUMP, T_LAND, 3.4);
  camBegin(kf(lt, [[0, 1000], [4, 970]]), kf(lt, [[0, 620], [1.6, 610], [2.0, 580], [2.6, 620]]), kf(lt, [[0, 1.22], [4, 1.3]]));
  sky(t, 0);
  meadow(t, 0);
  const mood = emotions(lt, [
    [0, 'surprised', { lookX: 0.6, lookY: -0.7 }],
    [0.5, 'curious', { lookX: 0.8, lookY: -0.8 }],
    [2.62, 'sad'],
    [3.4, 'hopeful', { lookX: 0.4, lookY: -0.9 }],
  ]);
  // the reach: both paws up through the jump, the right one a beat behind (no twinning)
  const reach = ease(seg(lt, 1.45, 1.65)) * (1 - ease(seg(lt, 2.2, 2.55)));
  const reachR = ease(seg(lt, 1.5, 1.72)) * (1 - ease(seg(lt, 2.3, 2.6)));
  const earsDrag = -(hop.dy - jump(lt - 0.08, T_JUMP, T_LAND, 3.4).dy) * 0.25;   // ears trail the hop (drag)
  dumpling(B.x, B.y, B.u, {
    ...mood,
    dy: mood.dy + hop.dy, sq: mood.sq + hop.sq,
    aL: lerp(mood.aL, 1.35, reach), aR: lerp(mood.aR, 1.2, reachR),
    lookX: lerp(mood.lookX ?? 0, 0.7, reach), lookY: lerp(mood.lookY ?? 0, -1, reach),
    earL: (mood.earL || 0) + earsDrag, earR: (mood.earR || 0) + earsDrag * 1.3,
    ...(lt < 1.6 ? turn(lt, 0.85, 1.0, 0, 0.125) : turn(lt, 2.45, 2.6, 0.125, 0)), seed: 1,   // drawn turns, never a pop
  });
  const [sx, sy] = seedB(lt);
  seed(sx, sy, 24, 0.85 + 0.15 * Math.sin(t * 5), wob(lt, 0.5) * 0.25);
  camEnd();
  if (lt < 0.3) brushWipe(0.5 + lt / 0.6, WIPES.night);
}

/* ------------------------------------------------------------------ shot C: the seed comes home */

const C = { x: 960, y: 1010, u: 50 };
function shotC(t, lt, dur) {
  const dawn = ease(seg(lt, 0.9, 2.8));
  camBegin(960, kf(lt, [[0, 600], [4.1, 640]]), kf(lt, [[0, 1.0], [4.1, 1.06]]));
  sky(t, dawn);
  meadow(t, dawn);
  const mood = emotions(lt, [
    [0, 'hopeful', { lookX: 0.1, lookY: -0.9 }],
    [0.95, 'love'],
    [2.3, 'sleepy', { mouth: 'yawn', emote: null }],
    [3.0, 'asleep'],
  ]);
  // the seed sinks from above into the paws (continuing shot B's sink), lands at 0.75 s
  const R = 46, land = 0.75, held = [C.x + 0.3 * C.u, C.y - 2.0 * C.u - 1.1 * R];
  const k = easeOut(seg(lt, 0, land));
  // it drops past the right of the head first, then sweeps in to the belly: it never crosses the face
  const kx = easeIn(seg(lt, 0, land)), ky = easeOut(seg(lt, 0, land));
  const sx = lerp(C.x + 360, held[0], kx) + wob(lt, 0.6) * 16 * (1 - k), sy = lerp(C.y - 13 * C.u, held[1], ky);
  // paws: open and up while it sinks, then they close round it into a hug (left first, right after)
  const hugL = ease(seg(lt, land - 0.05, land + 0.35)), hugR = ease(seg(lt, land + 0.05, land + 0.45));
  const settle = kick(lt, land, 7, 16) * 0.12;
  const bright = lt > land ? 1 + 0.6 * Math.exp(-(lt - land) * 3) : 0.9;
  // the eyes follow the seed down (they lead the viewer's eye to where it will land)
  const track = 1 - ease(seg(lt, land + 0.1, land + 0.4));
  const lookX = lerp(mood.lookX ?? 0, clamp((sx - C.x) / 260, -1, 1), track);
  const lookY = lerp(mood.lookY ?? 0, clamp((sy - (C.y - 5.5 * C.u)) / 200, -1, 1), track);
  dumpling(C.x, C.y, C.u, {
    ...mood, lookX, lookY,
    aL: lerp(0.35, -2.5, hugL) + settle, aR: lerp(0.15, -2.55, hugR) - settle,
    sq: mood.sq + 0.06 * kick(lt, land, 6, 18), seed: 1, noShadow: true,
    // the seed sits in front of the belly and behind the hugging paws
    hold: () => seed(sx, sy, R, bright, wob(lt, 0.4) * 0.2 * (1 - k) + 0.5 * ease(seg(lt, land - 0.2, land + 0.3)), lerp(0.75, 0.35, k)),   // it tips its fluff away from the face as it settles
  });
  if (lt > land) {
    const a = lt - land;
    glow(held[0], held[1], 160 + 420 * ease(seg(a, 0, 2)), SEED_GLOW, 0.22 * (1 - 0.4 * ease(seg(a, 1, 3))));
    for (let i = 0; i < 7; i++) { const ang = -Math.PI / 2 + (i - 3) * 0.42, q = seg(a, i * 0.03, 0.5 + i * 0.03); sparkle(held[0] + Math.cos(ang) * 230 * q, held[1] + Math.sin(ang) * 190 * q, 20, q); }
  }
  const at = toScreen(held[0], held[1]);
  camEnd();
  if (lt > dur - 0.75) iris(at[0], at[1], lerp(1500, 0, ease(seg(lt, dur - 0.75, dur - 0.08))), PAL.ink);
}

export const film = createFilm({ duration: DURATION, shots: [[0, shotA], [3.9, shotB], [7.9, shotC]] });
