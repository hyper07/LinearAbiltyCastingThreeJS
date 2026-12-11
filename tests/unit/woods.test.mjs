import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WORLD, mulberry32, groundY, treeLayout, fernLayout, rockLayout, puddleLayout, wispLayout } from '../../src/shared/woods/forest.js';
import { wrapY } from '../../src/shared/woods/rain.js';

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} ≈ ${b}`);

test('mulberry32: deterministic and in [0, 1)', () => {
  const a = mulberry32(42);
  const b = mulberry32(42);
  for (let i = 0; i < 50; i++) {
    const x = a(), y = b();
    assert.equal(x, y);
    assert.ok(x >= 0 && x < 1, `${x} in [0,1)`);
  }
  assert.notEqual(mulberry32(42)(), mulberry32(43)());
});

test('groundY: smooth, bounded, and the same everywhere it is read', () => {
  for (let x = -120; x <= 120; x += 7) {
    for (let z = -120; z <= 120; z += 7) {
      const y = groundY(x, z);
      assert.ok(y > -1.1 && y < 1.1, `groundY(${x},${z}) = ${y} bounded`);
      // continuity: a step of 0.5 in x or z moves the ground by less than 0.1
      assert.ok(Math.abs(groundY(x + 0.5, z) - y) < 0.1);
      assert.ok(Math.abs(groundY(x, z + 0.5) - y) < 0.1);
    }
  }
});

test('treeLayout: the requested count, spaced, clear of the clearing and path', () => {
  const trees = treeLayout(20261210, 200);
  assert.equal(trees.length, 200);
  for (const t of trees) {
    const rad = Math.hypot(t.x, t.z);
    assert.ok(rad > WORLD.clearing, `trunk at ${rad.toFixed(1)} outside the clearing`);
    assert.ok(rad < WORLD.radius, 'trunk inside the world');
    near(t.y, groundY(t.x, t.z), 1e-9);
    assert.ok(t.r > 0.2 && t.r < 0.45 && t.h > 5 && t.h < 10.5);
  }
  for (let i = 0; i < trees.length; i++) {
    for (let j = i + 1; j < trees.length; j++) {
      const d = Math.hypot(trees[i].x - trees[j].x, trees[i].z - trees[j].z);
      assert.ok(d > 4.39, `trunks ${i},${j} only ${d.toFixed(2)} apart`);
    }
  }
  // deterministic: the same seed lays the same woods
  const again = treeLayout(20261210, 200);
  near(trees[7].x, again[7].x, 1e-12);
  near(trees[123].h, again[123].h, 1e-12);
});

test('fernLayout / rockLayout: inside the world, on the ground', () => {
  const ferns = fernLayout(5, 120);
  assert.equal(ferns.length, 120);
  for (const f of ferns) {
    assert.ok(Math.hypot(f.x, f.z) < WORLD.radius);
    near(f.y, groundY(f.x, f.z), 1e-9);
  }
  const rocks = rockLayout(5, 40);
  assert.equal(rocks.length, 40);
  for (const r of rocks) {
    assert.ok(Math.hypot(r.x, r.z) < WORLD.radius);
    near(r.y, groundY(r.x, r.z), 1e-9);
  }
});

test('puddleLayout: only in the dips, never on a hill', () => {
  const puddles = puddleLayout(11, 12);
  assert.ok(puddles.length > 0);
  for (const p of puddles) assert.ok(groundY(p.x, p.z) <= -0.119, `puddle on high ground (${groundY(p.x, p.z)})`);
});

test('wispLayout: seven wisps, spaced, hovering above the ground', () => {
  const wisps = wispLayout(20261210);
  assert.equal(wisps.length, 7);
  for (const w of wisps) {
    assert.ok(w.y > groundY(w.x, w.z) + 0.9, 'wisp hovers');
    assert.ok(w.hover > 0.2 && w.hover < 0.4);
  }
  for (let i = 0; i < wisps.length; i++) {
    for (let j = i + 1; j < wisps.length; j++) {
      assert.ok(Math.hypot(wisps[i].x - wisps[j].x, wisps[i].z - wisps[j].z) > 6, 'wisps apart');
    }
  }
});

test('wrapY: falls wrap into [0, H) for any sign or magnitude', () => {
  for (const y of [-95, -30.5, -0.001, 0, 0.5, 29.999, 30, 95.25]) {
    const w = wrapY(y, 30);
    assert.ok(w >= 0 && w < 30, `wrapY(${y}) = ${w}`);
  }
  near(wrapY(-30, 30), 0, 1e-9);
  near(wrapY(45, 30), 15, 1e-9);
});