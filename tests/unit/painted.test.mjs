/**
 * Unit tests for the painted-animation kit's pure parts (src/shared/motion/acting.js,
 * src/shared/painted/{boil,timeline,character}.js): easing, springs and arcs, hops and
 * squash, key views, de-twinning, the shot lookup and holds, the acted emotion timeline
 * and boil seeding determinism.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ease, easeIn, easeOut, easeInOut, backOut, elasticOut, kf, seg, kick, ring, arcPt, jump, take, anticipate, squash,
  drag, overlap, detwin, detwinAll, onTwos, spinView, turn, actedTimeline,
} from '../../src/shared/motion/acting.js';
import { createBoil, seedFor, boilFrame, mulberry32, fnv1a } from '../../src/shared/painted/boil.js';
import { shotAt, holdAt, createFilm } from '../../src/shared/painted/timeline.js';
import { feel, emotions, EMO, EMOTIONS, move } from '../../src/shared/painted/character.js';

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} ≈ ${b} (±${eps})`);

test('easing: ends pinned, symmetric smoothstep, monotone ease-in/out', () => {
  for (const f of [ease, easeIn, easeOut, easeInOut, backOut, elasticOut]) { near(f(0), 0); near(f(1), 1); }
  near(ease(0.5), 0.5);
  near(easeInOut(0.5), 0.5);
  assert.ok(easeIn(0.3) < 0.3 && easeOut(0.3) > 0.3, 'ease-in starts slow, ease-out starts fast');
  for (let x = 0; x < 1; x += 0.05) { assert.ok(easeOut(x + 0.05) >= easeOut(x)); assert.ok(easeIn(x + 0.05) >= easeIn(x)); }
  assert.ok(Math.max(...Array.from({ length: 50 }, (_, i) => backOut(i / 49))) > 1.05, 'backOut overshoots');
  near(ease(-3), 0); near(ease(7), 1);
});

test('kf interpolates numbers and arrays per span, holding the ends', () => {
  const keys = [[0, 0], [1, 10], [3, 10]];
  near(kf(-1, keys), 0); near(kf(0.5, keys), 5); near(kf(2, keys), 10); near(kf(9, keys), 10);
  assert.deepEqual(kf(0.5, [[0, [0, 100]], [1, [10, 0]]]), [5, 50]);
  near(seg(5, 4, 6), 0.5); near(seg(3, 4, 6), 0); near(seg(9, 4, 6), 1);
});

test('kick and ring: zero before the event, a decaying wobble after', () => {
  near(kick(0.9, 1), 0);
  const early = Math.max(...Array.from({ length: 20 }, (_, i) => Math.abs(kick(1 + i * 0.01, 1))));
  const late = Math.max(...Array.from({ length: 20 }, (_, i) => Math.abs(kick(2 + i * 0.01, 1))));
  assert.ok(early > 0.3 && late < early * 0.05, `settles (${early} → ${late})`);
  near(ring(1.3, [1, 5]), kick(1.3, 1));
});

test('arcPt: ends on the endpoints, peaks h above the chord at the middle', () => {
  assert.deepEqual(arcPt([0, 100], [200, 100], 50, 0), [0, 100]);
  assert.deepEqual(arcPt([0, 100], [200, 100], 50, 1), [200, 100]);
  assert.deepEqual(arcPt([0, 100], [200, 100], 50, 0.5), [100, 50]);
});

test('jump: crouch before take-off, apex h up at mid-flight, squash on landing', () => {
  assert.ok(jump(0.95, 1, 2, 3).sq > 0.05, 'anticipation crouch');
  near(jump(0.95, 1, 2, 3).dy, 0);
  near(jump(1.5, 1, 2, 3).dy, -3);
  assert.ok(jump(1.05, 1, 2, 3).sq < 0, 'stretch on take-off');
  assert.ok(jump(2.01, 1, 2, 3).sq > 0.15, 'squash on landing');
  assert.deepEqual(jump(0, 1, 2, 3), { dy: 0, sq: 0 });
  assert.ok(take(0.97, 1).sq > 0.05 && take(1.02, 1).sq < 0 && take(1.1, 1).dy < 0, 'a take squashes, then stretches and pops up');
  assert.ok(anticipate(0.95, 1) < 0 && anticipate(1.15, 1) > 1, 'anticipation goes the other way, then overshoots');
});

test('squash keeps area (2D) and volume (3D)', () => {
  for (const s of [-0.3, -0.1, 0, 0.2, 0.4]) {
    const a = squash(s), v = squash(s, 3);
    near(a.sx * a.sy, 1, 1e-12);
    near(v.sx * v.sy * v.sz, 1, 1e-12);
  }
  assert.ok(squash(0.2).sy < 1 && squash(-0.2).sy > 1);
});

test('overlap and drag: parts sample the motion later; drag trails a rise', () => {
  const f = (t) => t * 2;
  const o = overlap(f, 1, { eyes: -0.1, body: 0, ear: 0.2 });
  near(o.eyes, 2.2); near(o.body, 2); near(o.ear, 1.6);
  assert.ok(drag((t) => -t, 1, 0.1) < 0, 'rising (y up negative) drags the ear behind');
});

test('detwin: stable per seed, different between seeds; the lead keeps plain timing', () => {
  assert.deepEqual(detwin(3), detwin(3));
  assert.notDeepEqual(detwin(3), detwin(4));
  const all = detwinAll(4, 7);
  assert.deepEqual(all[0], { phase: 0, delay: 0, amp: 1, rate: 1 });
  assert.equal(new Set(all.map((d) => d.phase.toFixed(6))).size, 4);
  const paws = move('bounce', 0.4);
  assert.notEqual(paws.aL, -paws.aR - 0.6, 'the two paws are not mirror copies');
});

test('drawn key views: headings snap to eighths, turns smear only mid-turn', () => {
  assert.deepEqual(spinView(0), { view: 'front', flip: false });
  assert.deepEqual(spinView(0.25), { view: 'side', flip: false });
  assert.deepEqual(spinView(0.5), { view: 'back', flip: false });
  assert.deepEqual(spinView(-0.25), { view: 'side', flip: true });
  assert.deepEqual(spinView(0.13), { view: 'q', flip: false });
  near(turn(0.9, 1, 1.2, 0, 0.25).smear, 0);
  assert.ok(turn(1.1, 1, 1.2, 0, 0.25).smear > 0.4);
  assert.equal(turn(1.3, 1, 1.2, 0, 0.25).view, 'side');
  near(onTwos(0.07), 0);
  near(onTwos(0.09), 1 / 12);
  near(onTwos(0.16), 1 / 12);
});

test('shotAt: finds the shot, its local time and length; holdAt freezes a stretch', () => {
  const shots = [[0, 'a'], [3.9, 'b'], [7.9, 'c']];
  assert.deepEqual(shotAt(shots, 0, 12), { index: 0, t0: 0, lt: 0, dur: 3.9 });
  const b = shotAt(shots, 5, 12);
  assert.equal(b.index, 1); near(b.lt, 1.1, 1e-12); near(b.dur, 4, 1e-12);
  assert.equal(shotAt(shots, 11.9, 12).index, 2);
  assert.equal(shotAt(shots, 3.9, 12).index, 1, 'a shot starts exactly at its time');
  assert.equal(shotAt([], 1, 2), null);
  near(holdAt(1, [[2, 0.5]]), 1);
  near(holdAt(2.3, [[2, 0.5]]), 2);
  near(holdAt(3, [[2, 0.5]]), 2.5);
  const seen = [];
  const film = createFilm({ duration: 4, shots: [[2, (t, lt, d) => seen.push(['B', lt, d])], [0, (t, lt, d) => seen.push(['A', lt, d])]] });
  film.draw(1); film.draw(3);
  assert.deepEqual(seen, [['A', 1, 2], ['B', 1, 2]]);
});

test('acted timeline: eyes lead, squint over the swap, a take, an overshooting settle, the emote pops', () => {
  const table = {
    neutral: { eyes: 'normal', take: 0.3, look: 0, body: () => ({ lookX: 0, arm: 0 }) },
    curious: { eyes: 'wide', emote: '?', take: 1, body: () => ({ lookX: 1, arm: 1 }) },
    surprised: { eyes: 'wide', emote: '!', fade: true, take: 1.3, body: () => ({ arm: 2 }) },
  };
  const act = actedTimeline(table, { base: { lookX: 0, arm: 0, sq: 0, dy: 0 }, lags: { arm: 0.1 } });
  const keys = [[0, 'neutral'], [2, 'curious'], [5, 'surprised']];
  // 1. the eyes move toward the next emotion's look before the key, the rest of the face doesn't
  const lead = act(1.95, keys);
  assert.ok(lead.lookX > 0.2 && lead.lookX < 1, `gaze leads (${lead.lookX})`);
  assert.equal(lead.eyes, 'normal');
  near(act(1.5, keys).lookX, 0);
  // 2. squint closes before the swap and reopens after
  assert.ok(act(1.96, keys).squint > 0.3);
  assert.ok(act(2.0, keys).squint > 0.95);
  near(act(2.3, keys).squint, 0);
  // 3. the swap happens at the key
  assert.equal(act(2.0, keys).eyes, 'wide');
  // 4. a take: anticipation squash before the key, a stretch after
  assert.ok(act(1.95, keys).sq > 0.03);
  assert.ok(act(2.03, keys).sq < -0.05);
  // 5. settle: the arm lags, overshoots past 1, then lands on 1
  near(act(2.05, keys).arm, 0, 1e-9);
  const arms = Array.from({ length: 60 }, (_, i) => act(2 + i * 0.01, keys).arm);
  assert.ok(Math.max(...arms) > 1.02, 'overshoot');
  near(act(3, keys).arm, 1, 1e-9);
  // 6. the emote pops in after the swap; a one-off fades out
  near(act(2.0, keys).emoteK, 0);
  near(act(2.5, keys).emoteK, 1);
  near(act(7.5, keys).emoteK, 0);
  assert.equal(act(3, keys).name, 'curious');
  assert.equal(act(3, keys).prev, 'neutral');
});

test('Dumpling: every emotion is alive and acted changes settle onto the emotion', () => {
  assert.ok(EMOTIONS.length >= 30);
  for (const name of EMOTIONS) {
    const a = feel(name, 0.13), b = feel(name, 0.61);
    assert.ok(a.eyes, `${name} has eyes`);
    const moves = Object.keys(a).some((k) => typeof a[k] === 'number' && Math.abs(a[k] - (b[k] ?? a[k])) > 1e-4);
    assert.ok(moves, `${name} moves on its own`);
  }
  const keys = [[0, 'asleep'], [2.78, 'surprised']];
  assert.equal(emotions(1, keys).eyes, EMO.asleep.eyes);
  const later = emotions(3.6, keys), f = feel('surprised', 3.6);
  assert.equal(later.eyes, f.eyes);
  near(later.aL, f.aL, 1e-9);
  assert.equal(typeof emotions(2.85, keys).col, 'string', 'colour cross-fades during the change');
});

test('boil: seeded by key and boil frame — deterministic, and immune to what was drawn before', () => {
  assert.equal(seedFor('sky', 3), seedFor('sky', 3));
  assert.notEqual(seedFor('sky', 3), seedFor('sky', 4));
  assert.notEqual(seedFor('sky', 3), seedFor('hill', 3));
  assert.equal(fnv1a(''), 2166136261);
  assert.equal(boilFrame(0.49, 12), 5);
  assert.equal(boilFrame(1 / 12, 12), 1);
  const r = mulberry32(7), r2 = mulberry32(7);
  for (let i = 0; i < 5; i++) assert.equal(r(), r2());
  // two frames inside one boil drawing draw the same; the next boil drawing differs
  const b = createBoil(12);
  const sample = (t, before) => { b.setTime(t); for (let i = 0; i < before; i++) b.random(); b.seed('hill'); return [b.random(), b.jit(5)]; };
  assert.deepEqual(sample(1.0, 0), sample(1.04, 0), 'holds for the boil drawing (on twos at 24 fps)');
  assert.notDeepEqual(sample(1.0, 0), sample(1.09, 0), 're-boils at the next drawing');
  // the jitter bug: a moving thing drawn first uses more randomness — boilSeed makes that irrelevant
  assert.deepEqual(sample(1.0, 3), sample(1.0, 17));
});
