/**
 * Unit tests for the toon sea kit's pure maths (src/shared/toonsea/math.js,
 * palettes.js, quality.js, islandShape.js) and Lantern Tide's rules — the same
 * functions the browser runs, without a renderer.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildWaves, waveHeight, waveSample, waveNormal, waveMaxHeight, waveUniformData, sharpMean, polarSpeed, trueWindAngle, windSide, stepBoat, boomAngle, wrapAngle, angleDiff, headingVector, vectorHeading, NO_GO_DEG, WAVE_COUNT } from '../../src/shared/toonsea/math.js';
import { PALETTES, paletteAt, mixPalette, hexToRgb, rgbToHex, lightDirection } from '../../src/shared/toonsea/palettes.js';
import { resolveQuality, QUALITY } from '../../src/shared/toonsea/quality.js';
import { makeIslandShape, islandHeight, islandDistance, radiusAt, profileAt, cliffCurve, sectionSamples, sampleRadius } from '../../src/shared/toonsea/islandShape.js';
import { makeArchipelago, seaDistance, phaseAt, squallAt, windAt, resolveShore, nextTarget, pointOfSail, RING_RADIUS, LIGHTHOUSES } from '../../src/shared/lanterntide/rules.js';

const near = (a, b, eps = 1e-6, msg = '') => assert.ok(Math.abs(a - b) <= eps, `${msg} ${a} ≈ ${b}`);

test('angles: wrap, difference and compass vectors round-trip', () => {
  near(wrapAngle(3 * Math.PI), Math.PI);
  near(angleDiff(0.1, -0.1), -0.2, 1e-12);
  near(angleDiff(3.1, -3.1), 2 * Math.PI - 6.2, 1e-9);
  for (const h of [0, 0.7, 2.5, -1.9]) near(vectorHeading(headingVector(h).x, headingVector(h).z), h, 1e-12);
  const north = headingVector(0);
  near(north.x, 0, 1e-12);
  near(north.z, -1, 1e-12); // north is -Z
});

test('swell: sample matches height, gradient matches finite differences, zero mean', () => {
  const waves = buildWaves({ windAngle: 0.8, amplitude: 0.6 });
  assert.equal(waves.length, WAVE_COUNT);
  const e = 1e-3;
  for (const [x, z, t] of [[3, 4, 0.5], [-120, 37, 12.3], [400, -250, 99]]) {
    const s = waveSample(waves, x, z, t);
    near(s.h, waveHeight(waves, x, z, t), 1e-12);
    near(s.dx, (waveHeight(waves, x + e, z, t) - waveHeight(waves, x - e, z, t)) / (2 * e), 1e-5, 'dh/dx');
    near(s.dz, (waveHeight(waves, x, z + e, t) - waveHeight(waves, x, z - e, t)) / (2 * e), 1e-5, 'dh/dz');
    const n = waveNormal(waves, x, z, t);
    near(Math.hypot(n.x, n.y, n.z), 1, 1e-12);
    assert.ok(Math.abs(s.h) <= waveMaxHeight(waves) + 1e-9);
  }
  let sum = 0;
  let n = 0;
  for (let x = -300; x < 300; x += 3.7) for (let z = -300; z < 300; z += 4.1) { sum += waveHeight(waves, x, z, 5); n++; }
  near(sum / n, 0, 0.03, 'mean height');
  near(sharpMean(1), 0.5, 1e-6);
  const { a, b } = waveUniformData(waves);
  assert.equal(a.length, WAVE_COUNT);
  near(a[0][3], waves[0].amp);
  near(b[2][2], waves[2].sharp);
});

test('polar: no-go into the wind, fastest across it, a run slower than a reach', () => {
  assert.equal(polarSpeed(0), 0);
  assert.equal(polarSpeed(30), 0);
  assert.ok(polarSpeed(NO_GO_DEG + 5) > 0.3);
  assert.ok(polarSpeed(95) >= polarSpeed(60));
  assert.ok(polarSpeed(95) > polarSpeed(180));
  near(polarSpeed(95), 1, 1e-9);
  for (let a = 0; a < 95; a += 5) assert.ok(polarSpeed(a + 5) >= polarSpeed(a) - 1e-12, `monotonic at ${a}`);
  near(trueWindAngle(0, Math.PI / 2), Math.PI / 2, 1e-12);
  assert.equal(windSide(0, Math.PI / 2), 1); // wind from the east on a northbound boat: starboard
  assert.equal(windSide(0, -Math.PI / 2), -1);
  assert.ok(boomAngle(Math.PI) > boomAngle(Math.PI / 4));
});

test('stepBoat: beam reach beats close-hauled, trim helps, in irons only drifts', () => {
  const wind = { from: 0, strength: 1 };
  const run = (heading, input) => {
    let b = { heading, speed: 0 };
    for (let i = 0; i < 600; i++) b = stepBoat(b, input, wind, 1 / 60);
    return b.speed;
  };
  const beam = run(Math.PI / 2, { sail: 1 });
  const close = run(0.85, { sail: 1 });
  const irons = run(0.1, { sail: 1 });
  const trimmed = run(Math.PI / 2, { sail: 1, trim: true });
  assert.ok(beam > close, `${beam} > ${close}`);
  assert.ok(irons < 1, `in irons ${irons}`);
  assert.ok(trimmed > beam);
  const b = stepBoat({ heading: Math.PI - 0.01, speed: 5 }, { steer: 1 }, wind, 0.1);
  assert.ok(b.heading <= Math.PI && b.heading > -Math.PI, 'heading wraps');
});

test('palettes: the cycle hits its keys, mixes, and lights from above the horizon by day', () => {
  assert.deepEqual(paletteAt(0).seaDeep, PALETTES.dawn.seaDeep);
  assert.deepEqual(paletteAt(3).skyTop, PALETTES.night.skyTop);
  assert.equal(paletteAt(1.5).seaDeep, mixPalette(PALETTES.day, PALETTES.sunset, 0.5).seaDeep);
  assert.equal(rgbToHex(hexToRgb('#3d8bd6')), '#3d8bd6');
  const m = mixPalette(PALETTES.day, PALETTES.night, 0.5);
  near(m.ambient, (PALETTES.day.ambient + PALETTES.night.ambient) / 2, 1e-12);
  const d = lightDirection(PALETTES.day);
  near(Math.hypot(d.x, d.y, d.z), 1, 1e-12);
  assert.ok(d.y > 0.5);
  for (const p of Object.values(PALETTES)) for (const [k, v] of Object.entries(p)) if (typeof v === 'string') assert.match(v, /^#[0-9a-f]{6}$/, k);
});

test('quality: explicit choices win, weak GPUs get the low tier', () => {
  assert.equal(resolveQuality('high', { gpu: 'SwiftShader' }), QUALITY.high);
  assert.equal(resolveQuality('auto', { gpu: 'Google SwiftShader' }).name, 'low');
  assert.equal(resolveQuality('auto', { gpu: 'Apple M2 Pro', cores: 10 }).name, 'high');
  assert.ok(QUALITY.low.seaSegments < QUALITY.high.seaSegments && QUALITY.low.particles < QUALITY.high.particles && !QUALITY.low.shadows);
});

test('island heightfield: crown above the cliff, sea level at the waterline, sea floor offshore', () => {
  const s = makeIslandShape({ x: 100, z: -50, r: 40, h: 14, seed: 3, beachAt: 1 });
  assert.ok(islandHeight(s, 100, -50) > 14);
  for (const a of [0, 1, 2.2, 4]) {
    const p = profileAt(s, a);
    assert.ok(p.rTop < p.rBase && p.rBase < p.rW, 'section order');
    const at = (d) => islandHeight(s, 100 + Math.sin(a) * d, -50 - Math.cos(a) * d);
    near(at(p.rW), 0, 0.15, 'waterline');
    assert.ok(at(p.rW + 8) < 0, 'offshore');
    assert.ok(at(p.rTop - 0.5) > p.hTop * 0.9, 'cliff top');
    assert.ok(islandDistance(s, 100 + Math.sin(a) * (p.rW + 10), -50 - Math.cos(a) * (p.rW + 10)) > 0);
    near(radiusAt(s, a), p.rW, 1e-12);
  }
  assert.ok(profileAt(s, 1).beach > 0.9, 'the beach asked for is there');
  for (let t = 0; t < 1; t += 0.05) assert.ok(cliffCurve(t + 0.05) >= cliffCurve(t));
  // mesh samples run from the sea to the centre
  const p = profileAt(s, 0.5);
  const radii = sectionSamples(12).map((smp) => sampleRadius(p, smp));
  for (let i = 1; i < radii.length; i++) assert.ok(radii[i] <= radii[i - 1] + 1e-9);
});

test('archipelago: deterministic, six lighthouses, rings and glow-bobs at sea', () => {
  const a = makeArchipelago(7);
  const b = makeArchipelago(7);
  assert.equal(a.lighthouses.length, LIGHTHOUSES);
  near(a.islands[5].x, b.islands[5].x, 0);
  for (const l of a.lighthouses) {
    assert.ok(seaDistance(a.islands, l.ring.x, l.ring.z) > RING_RADIUS, 'ring at sea');
    assert.ok(l.lamp.y > 5, 'lamp on the crown');
    assert.ok(l.pier && seaDistance(a.islands, (l.pier.ax + l.pier.bx) / 2, (l.pier.az + l.pier.bz) / 2) < 0, 'pier is solid');
  }
  for (const p of a.bobs) assert.ok(seaDistance(a.islands, p.x, p.z) >= 16);
  assert.ok(seaDistance(a.islands, a.start.x, a.start.z) > 50);
  const t = nextTarget(a.lighthouses, new Set(), a.start.x, a.start.z);
  assert.ok(t && nextTarget(a.lighthouses, new Set(a.lighthouses.map((l) => l.id)), 0, 0) === null);
  const isl = a.islands[0];
  const out = resolveShore(a.islands, isl.x, isl.z - isl.r * 0.95);
  assert.ok(out.hit && seaDistance(a.islands, out.x, out.z) > 1.5);
});

test('day clock: dawn to night, a squall mid-way, wind backing through it', () => {
  near(phaseAt(0), 0);
  near(phaseAt(1), 3);
  for (let f = 0; f < 1; f += 0.02) assert.ok(phaseAt(f + 0.02) >= phaseAt(f));
  assert.equal(squallAt(0.1), 0);
  assert.equal(squallAt(0.9), 0);
  assert.ok(squallAt(0.5) > 0.95);
  assert.ok(windAt(0.5, 0).strength > windAt(0.1, 0).strength);
  assert.ok(windAt(0.9, 0).from > windAt(0.1, 0).from + 0.5);
  assert.equal(pointOfSail(0.2), 'In irons');
  assert.equal(pointOfSail(Math.PI / 2), 'Beam reach');
});
