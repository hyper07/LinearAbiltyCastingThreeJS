/**
 * Unit tests for the gothic kit (src/shared/gothic, after Pendulum Lab) —
 * headless, no renderer: the pendulum's exact swing and precession, the
 * arch curves, daylight, the canvas stained-glass layout, the plan builders,
 * the CPU light bake and the tour all run in node.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ellipticK, jacobiSn, pendulumState, precessionAngle, smallAnglePeriod, loopTimingFor, reach, bobPoint, foucaultState, LATITUDE, SIDEREAL_DAY, GRAVITY
} from '../../src/shared/gothic/physics.js';
import { sunlight, skyIlluminance, kelvinToLinear, ev100ToExposure, sunDirection } from '../../src/shared/gothic/daylight.js';
import { glassAt, renderStainedGlass, shapeTag, shapeBounds, uvForShape, meanTransmission, GLASS_PALETTES, WINDOW_SHAPES, cellNoise } from '../../src/shared/gothic/glass.js';
import { LAB, LAB_SETTINGS, PORTABLE_LOOKS } from '../../src/shared/gothic/settings.js';
import { arch, lancet, buildPlan, createVault, createPier, createTracery, createArch, createNaveBay, AMIENS, CHAPEL } from '../../src/shared/gothic/kit.js';
import { bakeVertexAO, splitByPaint, splitGlassByShape, subdivideLongEdges } from '../../src/shared/gothic/bake.js';

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} ≈ ${b} (±${eps})`);

test('physics: K(k) and sn(u, k) match their known values and limits', () => {
  near(ellipticK(0), Math.PI / 2, 1e-12);
  near(ellipticK(Math.SQRT1_2), 1.8540746773013719, 1e-10); // K(1/√2)
  near(ellipticK(.5), 1.6857503548125961, 1e-10);
  for (const u of [0, .3, 1.1, 2.5]) near(jacobiSn(u, 0), Math.sin(u), 1e-12);
  // sn(K, k) = 1 and sn is odd
  for (const k of [.1, .5, .9]) { near(jacobiSn(ellipticK(k), k), 1, 1e-9); near(jacobiSn(-.7, k), -jacobiSn(.7, k), 1e-12); }
  // sn² + cn² = 1 with cn from the integral: d sn/du = cn dn > 0 below K
  assert.ok(jacobiSn(.5, .8) < jacobiSn(.6, .8));
});

test('physics: the exact swing starts at the far end, keeps its period, and is longer than small-angle', () => {
  const length = 30, amplitude = 5;
  const s0 = pendulumState(0, { length, amplitude });
  near(s0.theta, s0.theta0, 1e-9);
  near(s0.theta0, Math.asin(amplitude / length), 1e-12);
  const T = s0.period;
  assert.ok(T > smallAnglePeriod(length), 'large swings are slower');
  near(T / smallAnglePeriod(length), 2 / Math.PI * ellipticK(Math.sin(s0.theta0 / 2)), 1e-12);
  for (const t of [.37, 2.2, 7.9]) near(pendulumState(t, { length, amplitude }).theta, pendulumState(t + T, { length, amplitude }).theta, 1e-9);
  near(pendulumState(T / 2, { length, amplitude }).theta, -s0.theta0, 1e-9);
  near(pendulumState(T / 4, { length, amplitude }).theta, 0, 1e-9);
  // energy: the swing never exceeds its amplitude
  for (let t = 0; t < T; t += T / 37) assert.ok(Math.abs(pendulumState(t, { length, amplitude }).theta) <= s0.theta0 + 1e-12);
});

test('physics: the plane precesses clockwise at 2π sin φ per sidereal day × earth', () => {
  const rate = -2 * Math.PI * Math.sin(LATITUDE) / SIDEREAL_DAY;
  near(precessionAngle(100, { earth: 1, azimuth: 0 }), rate * 100, 1e-15);
  near(pendulumState(10, { length: 20, amplitude: 2, earth: 2000, azimuth: .3 }).plane, .3 + rate * 2000 * 10, 1e-12);
  // at the equator it does not turn; at the pole once a sidereal day
  near(precessionAngle(5000, { earth: 1, azimuth: 0, latitude: 0 }), 0, 1e-15);
  near(precessionAngle(SIDEREAL_DAY, { earth: 1, azimuth: 0, latitude: Math.PI / 2 }), -2 * Math.PI, 1e-9);
  // Paris: a full turn in about 31.8 hours
  near(-2 * Math.PI / rate / 3600, 31.8, .1);
  assert.equal(GRAVITY, 9.81);
});

test('physics: reach, bob position and the loop timing', () => {
  near(reach(0, 4, 10), 4); near(reach(Math.PI / 2, 4, 10), 10, 1e-9); near(reach(Math.PI / 4, 4, 10), 4 * Math.SQRT2, 1e-9);
  const p = bobPoint([1, 30, 2], 20, 0, 0); near(p[0], 1); near(p[1], 10); near(p[2], 2);
  const s = foucaultState(3, { anchor: [0, 30, 0], length: 29, amplitude: 9, earth: 2000, clear: { halfWidth: 4, halfLength: 20 }, radius: .5 });
  assert.ok(s.amplitude <= 9 && Math.hypot(s.position[0], s.position[2]) <= 9 + 1e-9);
  // the loop: n half-swings with m half-turns, n + m even, near the asked period
  const loop = loopTimingFor(240, { length: 41.75 - .2 - 1, amplitude: 5, earth: 2000 });
  assert.equal((loop.halfSwings + loop.halfTurns) % 2, 0);
  assert.ok(Math.abs(loop.tourSpeed - 1) < .1 && Math.abs(loop.earth / 2000 - 1) < .1, JSON.stringify(loop));
});

test('pendulum.js (the lab) runs on the same maths', async () => {
  const lab = await import('../../src/shared/pendulum/pendulum.js');
  assert.equal(lab.pendulumState, pendulumState);
  assert.equal(lab.ellipticK, ellipticK);
  const loop = lab.loopTiming(240, LAB_SETTINGS);
  assert.equal((loop.halfSwings + loop.halfTurns) % 2, 0);
});

test('arches: a two-centred arch meets its springing and apex, offsets share centres', () => {
  const a = arch(2, 3);
  near(a.y(0), 3, 1e-9); near(a.y(2), 0, 1e-9); near(a.h, 3, 1e-9);
  assert.ok(a.c < 0, 'pointed: centres on the far side');
  const semi = arch(2, 2); near(semi.c, 0, 1e-12); near(semi.rho, 2, 1e-12);
  const o = a.offset(.3); near(o.c, a.c, 1e-12); near(o.rho, a.rho + .3, 1e-12);
  const pts = a.points(10);
  assert.equal(pts.length, 22);
  for (const q of pts) { near(Math.hypot(q.nx, q.ny), 1, 1e-9); near(q.y, a.y(q.x), 1e-9); }
  const outline = lancet(0, 1, 0, 4, 2, 8);
  assert.ok(outline.every(([x, y]) => Math.abs(x) <= 1 + 1e-9 && y >= 0 && y <= 6 + 1e-9));
});

test('daylight: the sun through the air, the sky, colour temperature, exposure', () => {
  const high = sunlight(60), low = sunlight(5), mid = sunlight(35);
  assert.ok(high.illuminance > mid.illuminance && mid.illuminance > low.illuminance);
  assert.ok(mid.illuminance > 70000 && mid.illuminance < 95000, `${mid.illuminance}`);
  assert.equal(sunlight(-3).illuminance, 0);
  assert.ok(low.color.r / low.color.b > high.color.r / high.color.b, 'a low sun is redder');
  near(skyIlluminance(35), (.8 + 15.5 * Math.sqrt(Math.sin(35 * Math.PI / 180))) * 1000, 1e-9);
  const warm = kelvinToLinear(1900), cool = kelvinToLinear(9000);
  near(.2126 * warm.r + .7152 * warm.g + .0722 * warm.b, 1, 1e-3); // unit luminance (less what the gamut clips)
  assert.ok(warm.r > warm.b && cool.b > cool.r);
  near(ev100ToExposure(9.5), LAB.exposure.exposure, 1e-15);
  near(sunDirection({ sunElevation: 90, sunAzimuth: 0 }).y, 1, 1e-12);
  near(sunDirection({ sunElevation: 0, sunAzimuth: 90 }).z, 1, 1e-12);
});

test('settings: the lab\'s numbers and the portable presets are data', () => {
  assert.equal(LAB_SETTINGS.ev100, 9.5); assert.equal(LAB_SETTINGS.sunElevation, 24); assert.equal(LAB_SETTINGS.bakeRays, 16);
  assert.equal(LAB.bake.bounces, 3); near(LAB.bake.bakeScale, 1 / 16);
  for (const [name, p] of Object.entries(PORTABLE_LOOKS)) { assert.ok(p.exposure > 0, name); assert.equal(p.hemisphere.sky.length, 3); }
  assert.ok(Object.isFrozen(LAB) && Object.isFrozen(PORTABLE_LOOKS));
});

test('stained glass: the medallion layout, leads, palettes and seeds', () => {
  const aisle = WINDOW_SHAPES.aisle, tag = shapeTag(aisle);
  assert.deepEqual(tag, [2.1, 13.6, 3.6, 6.8]);
  assert.deepEqual(shapeBounds(tag), [-2.1, 6.8, 2.1, 17.2]);
  assert.deepEqual(uvForShape(0, 6.8, tag), [.5, 0]);
  // outside the outline: negative; the ruby border just inside
  assert.ok(glassAt(2.5, 9, tag).inside < 0);
  const edge = glassAt(2.08, 9.1, tag, { px: .002 });
  assert.ok(edge.inside > 0 && edge.rgb[0] > edge.rgb[2], 'ruby band at the edge');
  // the iron saddle bars every 72 cm are opaque
  assert.equal(glassAt(.3, .72 * 14.5, tag).lead, 1);
  // a rose is round
  const rose = shapeTag(WINDOW_SHAPES.rose);
  assert.ok(glassAt(0, 31.5, rose).inside > 5 && glassAt(5.5, 31.5, rose).inside < 0);
  // seeds and palettes change the glass, deterministically
  const a = renderStainedGlass(WINDOW_SHAPES.chapel, { pxPerMetre: 20, seed: 1 }), b = renderStainedGlass(WINDOW_SHAPES.chapel, { pxPerMetre: 20, seed: 1 }), c = renderStainedGlass(WINDOW_SHAPES.chapel, { pxPerMetre: 20, seed: 2 });
  assert.deepEqual(a.data, b.data);
  assert.notDeepEqual(a.data, c.data);
  assert.equal(a.width, Math.round(2 * 1.1 * 20));
  const rich = meanTransmission(aisle), pale = meanTransmission(aisle, { grisaille: .7 });
  assert.ok(pale > rich, `grisaille lets more through (${pale} > ${rich})`);
  for (const p of Object.values(GLASS_PALETTES)) assert.equal(Object.keys(p).length, 7);
  const h = cellNoise(3, 4, 5); assert.ok(h >= 0 && h < 1); assert.equal(h, cellNoise(3.2, 4.9, 5));
});

test('plans: chapel, basilica and Amiens build, scale and carry their glass', () => {
  const chapel = buildPlan({ plan: 'chapel', bays: 3 });
  near(chapel.crown, CHAPEL.spring + CHAPEL.rise, 1e-9);
  assert.equal(chapel.anchors.length, 3);
  assert.ok(chapel.glass.userData.windows.length >= 11);
  assert.ok(chapel.stone.index.count / 3 > 50000);
  near(chapel.bounds.max.z, 3 * AMIENS.module + AMIENS.module, .8);
  const tall = buildPlan({ plan: 'chapel', bays: 2, height: 25, width: 12 });
  near(tall.crown, 25, 1e-9);
  near(tall.bounds.max.y / chapel.bounds.max.y, 25 / chapel.crown, .02);
  near(tall.scale[0], 12 / 14.6, 1e-12);
  const basilica = buildPlan({ plan: 'basilica', bays: 3 });
  near(basilica.crown, AMIENS.crown, 1e-9);
  assert.ok(basilica.bounds.max.x > 14, 'aisles reach two modules out');
  const nave = buildPlan({ plan: 'basilica', bays: 2, aisles: false, apse: false, windowStyle: 'lancet' });
  assert.ok(nave.bounds.max.x < 9);
  const amiens = buildPlan({ plan: 'amiens' });
  assert.ok(amiens.stone.index.count / 3 > 500000);
  assert.equal(amiens.anchors.length, 2);
});

test('pieces: vaults, piers, tracery, arches and the repeatable nave bay', () => {
  for (const kind of ['quadripartite', 'star']) { const v = createVault({ kind }); v.computeBoundingBox(); near(v.boundingBox.min.y, AMIENS.vaultSpring, .5); near(v.boundingBox.max.y, AMIENS.crown + .05, .1); }
  for (const kind of ['cantonne', 'aisle', 'crossing', 'respond', 'colonnette']) assert.ok(createPier({ kind }).index.count > 0, kind);
  assert.throws(() => createPier({ kind: 'flying' }));
  for (const kind of ['two-light', 'four-light', 'lancet', 'rose']) { const t = createTracery({ kind }); assert.ok(t.glass.index.count > 0, kind); }
  for (const kind of ['archway', 'moulding', 'rib']) assert.ok(createArch({ kind }).index.count > 0, kind);
  const bay = createNaveBay(); bay.stone.computeBoundingBox();
  // a module long, plus the piers' footings round z = 0
  const length = bay.stone.boundingBox.max.z - bay.stone.boundingBox.min.z;
  assert.ok(length > AMIENS.module && length < AMIENS.module + 1.6, `${length}`);
  near(bay.stone.boundingBox.max.z, AMIENS.module, .3);
});

test('bake: long edges split, AO in the vertex colours, groups by paint, glass by shape', async () => {
  const { Mesh, BoxGeometry, PlaneGeometry } = await import('three');
  const plane = new PlaneGeometry(10, 10, 1, 1);
  const split = subdivideLongEdges(plane, 2);
  assert.ok(split.attributes.position.count > plane.attributes.position.count);
  // a box on a floor: the floor next to it is darker than far away
  const floor = new Mesh(new PlaneGeometry(20, 20, 20, 20).rotateX(-Math.PI / 2));
  const box = new Mesh(new BoxGeometry(2, 4, 2).translate(0, 2, 0));
  bakeVertexAO([floor], { occluders: [box], rays: 32, radius: 4, maxEdge: 0 });
  const c = floor.geometry.attributes.color, pos = floor.geometry.attributes.position;
  let nearMin = 1, farMax = 0;
  for (let i = 0; i < pos.count; i++) { const d = Math.hypot(pos.getX(i), pos.getZ(i)); if (d < 2) nearMin = Math.min(nearMin, c.getX(i)); if (d > 8) farMax = Math.max(farMax, c.getX(i)); }
  assert.ok(nearMin < farMax, `occluded ${nearMin} < open ${farMax}`);
  const p = buildPlan({ plan: 'chapel', bays: 1, apse: false });
  const g = splitByPaint(p.stone);
  assert.ok(g.groups.length >= 2 && g.groups.every(gr => gr.materialIndex >= 0 && gr.materialIndex <= 4));
  assert.equal(g.groups.reduce((s, gr) => s + gr.count, 0), g.index.count);
  const shapes = splitGlassByShape(p.glass);
  assert.ok(shapes.length >= 2);
  for (const s of shapes) { const uv = s.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) assert.ok(uv.getX(i) > -1e-6 && uv.getX(i) < 1 + 1e-6 && uv.getY(i) > -1e-6 && uv.getY(i) < 1 + 1e-6); }
});

test('tour: a closed walk at a steady pace, looking ahead', async () => {
  const { createCameraTour } = await import('../../src/shared/gothic/tour.js');
  const tour = createCameraTour([[[0, 1.7, 0], [0, 2, 10]], [[4, 1.7, 10], [0, 2, 20]], [[0, 3, 20], [0, 2, 0]], [[-4, 1.7, 10], [0, 2, 0]]], { speed: 1 });
  assert.ok(tour.period > 30 && tour.period < 80, `${tour.period}`);
  const a = tour.pose(0), b = tour.pose(tour.period);
  near(a.position.distanceTo(b.position), 0, 1e-6);
  const p = tour.pose(5), q = tour.pose(5.1);
  near(p.position.distanceTo(q.position) / .1, 1, .08); // 1 m/s
  near(p.look.distanceTo(p.position), 10, 1e-9);
  assert.ok(Math.abs(tour.nearestTime(tour.pose(12).position) - 12) < .2);
  assert.throws(() => createCameraTour([[[0, 0, 0], [1, 0, 0]]]));
});
