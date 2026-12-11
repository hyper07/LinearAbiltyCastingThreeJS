import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NAVE, COLUMN_Z, columnLayout, windowLayout, archPoints, lancetHole } from '../../src/shared/pendulum/cathedral.js';
import { G, swingEnvelope, swingAngle } from '../../src/shared/pendulum/pendulum.js';

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} ≈ ${b}`);

test('archPoints: springing, apex and ends of a pointed arch', () => {
  const pts = archPoints(15, 8, 24);
  near(pts[0].x, -7.5); near(pts[0].y, 0);                      // left springing
  near(pts[pts.length - 1].x, 7.5); near(pts[pts.length - 1].y, 0); // right springing
  const apex = pts[24];                                          // the join of the two arcs
  near(apex.x, 0, 1e-9); near(apex.y, 8, 1e-9);
  // monotone rise to the apex, then monotone fall
  for (let i = 1; i <= 24; i++) assert.ok(pts[i].y >= pts[i - 1].y - 1e-9);
  for (let i = 25; i < pts.length; i++) assert.ok(pts[i].y <= pts[i - 1].y + 1e-9);
});

test('archPoints: the equilateral arch — centres at the opposite springings, radius = span', () => {
  const span = 6, rise = span * Math.sqrt(3) / 2;
  const pts = archPoints(span, rise, 32);
  near(pts[32].x, 0, 1e-9); near(pts[32].y, rise, 1e-9);
  // every point lies on one of the two circles of radius `span` centred at (±span/2, 0)
  for (const p of pts) {
    const dLeft = Math.hypot(p.x + span / 2, p.y);
    const dRight = Math.hypot(p.x - span / 2, p.y);
    assert.ok(Math.abs(dLeft - span) < 1e-9 || Math.abs(dRight - span) < 1e-9, `on a circle: ${dLeft}, ${dRight}`);
  }
});

test('columnLayout: 18 columns, two rows on the 6 m stations', () => {
  const cols = columnLayout();
  assert.equal(cols.length, 18);
  assert.deepEqual(COLUMN_Z, [-24, -18, -12, -6, 0, 6, 12, 18, 24]);
  const xs = new Set(cols.map(c => c.x));
  assert.deepEqual([...xs].sort((a, b) => a - b), [-NAVE.columnX, NAVE.columnX]);
  for (const z of COLUMN_Z) {
    assert.equal(cols.filter(c => c.z === z).length, 2);
  }
});

test('windowLayout: 16 clerestory lancets, eight per side, one per bay', () => {
  const wins = windowLayout();
  assert.equal(wins.length, 16);
  for (const x of [-NAVE.halfWidth, NAVE.halfWidth]) {
    const side = wins.filter(w => w.x === x);
    assert.equal(side.length, 8);
    assert.deepEqual(side.map(w => w.z), [-21, -15, -9, -3, 3, 9, 15, 21]);
  }
  for (const w of wins) {
    assert.equal(w.w, NAVE.windowW);
    assert.equal(w.y0, NAVE.windowY0);
    assert.equal(w.y1, NAVE.windowY1);
  }
});

test('lancetHole: a closed path with a pointed head, centred on cx', () => {
  const hole = lancetHole(2, 12, 18.5, 6);
  const pts = hole.getPoints(8);
  assert.ok(pts.length > 4);
  const xs = pts.map(p => p.x);
  near(Math.min(...xs), 5, 1e-9);   // cx − w/2
  near(Math.max(...xs), 7, 1e-9);   // cx + w/2
  assert.ok(Math.max(...pts.map(p => p.y)) <= 18.5 + 1e-9);
  assert.ok(Math.min(...pts.map(p => p.y)) >= 12 - 1e-9);
});

test('swingEnvelope: 1 at a re-kick, decaying to the floor, repeating every period', () => {
  near(swingEnvelope(0), 1);
  near(swingEnvelope(40), 1);            // re-energised
  near(swingEnvelope(-40), 1);           // and for negative t
  assert.ok(swingEnvelope(20) < swingEnvelope(0));
  assert.ok(swingEnvelope(20) > swingEnvelope(39.9));
  near(swingEnvelope(1e6, { rekick: 40, decay: 0.055, floor: 0.3 }), swingEnvelope(0), 1e-3);
});

test('swingAngle: bounded by the amplitude, at the pendulum rate √(g/L)', () => {
  const opts = { amplitude: 0.42, length: 12, phase: 0 };
  near(swingAngle(0, opts), 0.42);       // cos(0) = 1, envelope 1
  for (let t = 0; t < 200; t += 0.37) {
    const a = swingAngle(t, opts);
    assert.ok(Math.abs(a) <= 0.42 + 1e-9, `|θ| ≤ amp at t=${t}: ${a}`);
  }
  // one full cosine period is 2π/ω = 2π·√(L/g) ≈ 6.94 s for L = 12
  const period = 2 * Math.PI * Math.sqrt(opts.length / G);
  near(swingAngle(period, opts), swingAngle(0, opts) * swingEnvelope(period) / swingEnvelope(0), 1e-9);
  // a phase shift flips the sign at t = 0
  near(swingAngle(0, { ...opts, phase: Math.PI }), -0.42);
});