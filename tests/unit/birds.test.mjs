/**
 * Unit tests for the bird kit (src/shared/birds) — the pure parts, in node:
 * wingbeat scaling, the flap / hover cycles, burst schedules (bounding,
 * flap-gliding), the gait state machine, hops, take-off and landing profiles,
 * the perched schedule, the flock rules, the feather shape and pattern maths,
 * and the species presets.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wingbeatHz, flapCycle, hoverCycle, FLIGHT_STYLES, createBurstSchedule, createGait, GAIT, hopProfile, takeoffProfile, landingProfile, bankAngle, turnRadius, createPerchSchedule, saccadeDuration, ruffleProfile, tailFlick, aspectRatio, cruiseSpeed } from '../../src/shared/birds/biomech.js';
import { createFlockSim } from '../../src/shared/birds/flock.js';
import { featherSpec, vaneHalfWidths, rachisPoint, barbCount, featherOutline, polygonArea, patternAt, meanColour, vaneCoverage, FEATHER_TYPES } from '../../src/shared/birds/featherShape.js';
import { SPECIES, SPECIES_IDS, resolveSpecies, rectrixLengths, primaryLengths, lookAt, WING_PLANFORMS, TAIL_SHAPES } from '../../src/shared/birds/species.js';
import { Spring, damp, mulberry32 } from '../../src/shared/birds/math.js';
import * as THREE from 'three';

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} ≈ ${b} (±${eps})`);
const D = Math.PI / 180;

test('wingbeat: Pennycuick scaling gives a robin ~14 Hz and an eagle ~3 Hz', () => {
  const robin = wingbeatHz(0.018, 0.22, 0.0085);
  const eagle = wingbeatHz(4.5, 2.0, 0.6);
  assert.ok(robin > 11 && robin < 17, `robin ${robin}`);
  assert.ok(eagle > 2 && eagle < 4, `eagle ${eagle}`);
  // heavier for the same wing → faster; bigger wing for the same mass → slower
  assert.ok(wingbeatHz(0.04, 0.22, 0.0085) > robin);
  assert.ok(wingbeatHz(0.018, 0.3, 0.012) < robin);
});

test('wingbeat: the presets fall with size — hummingbird ~40–55 Hz, passerines 13–20, eagle 2–3', () => {
  const hz = Object.fromEntries(SPECIES_IDS.map((id) => [id, resolveSpecies(id).flight.hz]));
  assert.ok(hz.hummingbird >= 38 && hz.hummingbird <= 55);
  for (const id of ['robin', 'sparrow', 'kingfisher']) assert.ok(hz[id] >= 13 && hz[id] <= 21, `${id} ${hz[id]}`);
  assert.ok(hz.eagle >= 2 && hz.eagle <= 3.2);
  const byMass = [...SPECIES_IDS].sort((a, b) => SPECIES[a].size.mass - SPECIES[b].size.mass);
  assert.equal(byMass[0], 'hummingbird');
  assert.equal(byMass[byMass.length - 1], 'eagle');
  assert.ok(hz.hummingbird > hz.robin && hz.robin > hz.bluejay && hz.bluejay > hz.macaw && hz.macaw > hz.eagle);
  // the model and the measured value agree within a factor of ~2 for the flapping birds
  for (const id of SPECIES_IDS.filter((i) => i !== 'hummingbird')) {
    const r = resolveSpecies(id);
    assert.ok(r.flight.hz / r.flight.hzModel < 2.2 && r.flight.hz / r.flight.hzModel > 0.45, `${id} ${r.flight.hz} vs ${r.flight.hzModel}`);
  }
});

test('flap cycle: top at phase 0, bottom at the end of the downstroke, continuous, folds only on the upstroke', () => {
  for (const name of Object.keys(FLIGHT_STYLES)) {
    const s = FLIGHT_STYLES[name];
    near(flapCycle(0, s).elev, (s.bias + s.amp) * D, 1e-9);
    near(flapCycle(s.downFrac - 1e-9, s).elev, (s.bias - s.amp) * D, 1e-6);
    // continuity across the stroke reversals
    near(flapCycle(s.downFrac - 1e-7, s).elev, flapCycle(s.downFrac + 1e-7, s).elev, 1e-4);
    near(flapCycle(1 - 1e-7, s).elev, flapCycle(0, s).elev, 1e-4);
    const down = flapCycle(s.downFrac * 0.5, s), up = flapCycle(s.downFrac + (1 - s.downFrac) * 0.5, s);
    assert.ok(down.down && !up.down);
    assert.ok(up.fold >= down.fold, `${name}: the hand folds on the upstroke`);
    assert.ok(down.twist >= 0 && up.twist <= 0, `${name}: pronated down, supinated up`);
  }
  // the downstroke is the slower half (more than half the cycle) except the hummingbird's symmetric stroke
  assert.ok(FLIGHT_STYLES.bounding.downFrac > 0.5 && FLIGHT_STYLES.hover.downFrac === 0.5);
  // passerines fold the hand hard on the upstroke, soarers barely
  assert.ok(FLIGHT_STYLES.bounding.upFold > FLIGHT_STYLES.soar.upFold * 2);
});

test('hover: figure-eight — no fold, the wing inverts on the backstroke, two vertical lobes per beat', () => {
  const f = hoverCycle(0.25), b = hoverCycle(0.75);
  assert.equal(f.fold, 0);
  assert.ok(Math.sign(f.twist) !== Math.sign(b.twist));
  // forward extreme at 0, back extreme at .5
  assert.ok(hoverCycle(0).sweep < 0 && hoverCycle(0.5).sweep > 0);
  // elev crosses zero four times per cycle (two lobes)
  let crossings = 0, prev = hoverCycle(0.001).elev;
  for (let i = 2; i <= 1000; i++) {
    const e = hoverCycle(i / 1000).elev;
    if (Math.sign(e) !== Math.sign(prev) && e !== 0) crossings++;
    prev = e;
  }
  assert.ok(crossings >= 3 && crossings <= 4, `crossings ${crossings}`);
});

test('bounding: bursts of 3–6 beats alternate with closed-wing bounds; forced flapping never pauses', () => {
  const s = createBurstSchedule('bounding', { seed: 4, hz: 16 });
  const dt = 1 / 240;
  let bursts = 0, wasFlapping = true, beatsInBurst = [], pauses = [], pauseT = 0;
  for (let i = 0; i < 240 * 12; i++) {
    const before = s.beat;
    s.step(dt);
    if (!s.flapping && wasFlapping) { bursts++; beatsInBurst.push(before + 1); }
    if (!s.flapping) pauseT += dt;
    if (s.flapping && !wasFlapping) { pauses.push(pauseT); pauseT = 0; }
    wasFlapping = s.flapping;
  }
  assert.ok(bursts >= 5, `bursts ${bursts}`);
  for (const p of pauses) assert.ok(p >= 0.1 && p <= 0.33, `pause ${p}`);
  for (const n of beatsInBurst) assert.ok(n >= 3 && n <= 7, `beats ${n}`);
  const forced = createBurstSchedule('bounding', { seed: 4, hz: 16 });
  for (let i = 0; i < 2400; i++) { forced.step(dt, { forceFlap: true }); assert.ok(forced.flapping); }
  // a direct flier never pauses
  const direct = createBurstSchedule('direct', { hz: 10 });
  for (let i = 0; i < 2400; i++) assert.ok(direct.step(dt).flapping);
});

test('gait: legal moves only, history kept', () => {
  const g = createGait('perched');
  assert.ok(!g.can('landing'));
  assert.equal(g.to('landing'), false);
  assert.ok(g.to('takeoff'));
  assert.ok(g.airborne);
  assert.ok(g.to('flying'));
  assert.ok(g.to('hovering'));
  assert.ok(g.to('landing'));
  assert.ok(g.to('perched'));
  assert.ok(!g.airborne);
  assert.deepEqual(g.history, ['perched', 'takeoff', 'flying', 'hovering', 'landing', 'perched']);
  for (const [from, tos] of Object.entries(GAIT)) for (const to of tos) assert.ok(GAIT[to], `${from}→${to} goes to a known state`);
  assert.throws(() => createGait('swimming'));
});

test('hop: on the perch at both ends, highest mid-air, airborne only in the middle', () => {
  near(hopProfile(0).height, 0);
  near(hopProfile(1).height, 0);
  near(hopProfile(0.5).height, 1, 1e-9);
  assert.ok(!hopProfile(0.1).airborne && hopProfile(0.5).airborne && !hopProfile(0.9).airborne);
  assert.ok(hopProfile(0.1).crouch > 0 && hopProfile(0.95).crouch > 0);
  near(hopProfile(1).forward, 1);
});

test('take-off and landing profiles: crouch before the leap, flare before the grip', () => {
  const t = takeoffProfile;
  assert.ok(t(0.2).crouch > 0.5 && t(0.6).crouch === 0);
  assert.ok(t(0.2).leap === 0 && t(0.6).leap === 1);
  assert.ok(t(0.6).ampBoost > 1.2 && t(1).ampBoost === 1);
  assert.ok(t(1).legsTuck === 1 && t(0.4).legsTuck === 0);
  const l = landingProfile;
  assert.ok(l(0.3).flare === 0 && l(0.9).flare === 1);
  assert.ok(l(0.7).feetForward > 0.5 && l(0.7).grip === 0 && l(1).grip === 1);
  assert.ok(l(0.75).brake > 0.5);
});

test('turns: bank and radius agree (r = v² / g tan φ), wider and faster birds bank less for the same turn', () => {
  const v = 10, w = 0.8;
  const phi = bankAngle(v, w);
  near(turnRadius(v, phi), v / w, 1e-9);
  assert.ok(bankAngle(5, w) < phi);
  assert.ok(aspectRatio(0.33, 0.012) > aspectRatio(0.9, 0.15)); // swallow vs owl
  assert.ok(cruiseSpeed(4.5, 0.6) > cruiseSpeed(0.018, 0.0085));
});

test('perched schedule: saccades scale with angle, blinks and glances come at their rates, seeded', () => {
  near(saccadeDuration(0), 0.038, 1e-12);
  near(saccadeDuration(100), 0.038 + 0.042, 1e-12);
  const run = (seed) => {
    const s = createPerchSchedule({ blinkEvery: [1.8, 5.5] }, { seed });
    const ev = [];
    for (let i = 0; i < 60 * 60; i++) for (const e of s.step(1 / 60)) ev.push({ ...e, t: s.t });
    return ev;
  };
  const a = run(3), b = run(3);
  assert.deepEqual(a.map((e) => e.type), b.map((e) => e.type));
  const blinks = a.filter((e) => e.type === 'blink').length;
  const glances = a.filter((e) => e.type === 'glance');
  assert.ok(blinks >= 10 && blinks <= 60, `blinks ${blinks}`);
  assert.ok(glances.length >= 25, `glances ${glances.length}`);
  for (const g of glances) assert.ok(g.hold >= 0.22 && g.hold <= 1.8 && g.duration < 0.12);
  assert.ok(a.some((e) => e.type === 'tailFlick'));
  // an alert bird holds its gaze for less time
  const hold = (alert) => {
    const s = createPerchSchedule({}, { seed: 9, alert });
    const h = [];
    for (let i = 0; i < 60 * 60; i++) for (const e of s.step(1 / 60)) if (e.type === 'glance') h.push(e.hold);
    return h.reduce((x, y) => x + y, 0) / h.length;
  };
  assert.ok(hold(1) < hold(0));
  const r = ruffleProfile(0.4);
  assert.ok(r.lift > 0.9 && ruffleProfile(1).lift === 0);
  assert.ok(tailFlick(0.08) === 1 && tailFlick(0.5) < 0.05 && tailFlick(-1) === 0);
});

test('flock: separation pushes close pairs apart, speeds stay in range, birds align', () => {
  const sim = createFlockSim({ count: 2, spacing: 2, separation: 6, alignment: 0, cohesion: 0, wander: 0, bounds: 0 });
  sim.pos.set([0, 10, 0, 1, 10, 0]);
  sim.vel.set([0, 0, 6, 0, 0, 6]);
  const f = sim.forces();
  assert.ok(f[0] < 0 && f[3] > 0, 'each is pushed away from the other');
  const flock = createFlockSim({ count: 30, spacing: 1.2, minSpeed: 5, maxSpeed: 10, seed: 2 });
  const pol0 = flock.polarisation();
  for (let i = 0; i < 60 * 20; i++) flock.step(1 / 60);
  for (let i = 0; i < flock.count; i++) {
    const s = Math.hypot(flock.vel[i * 3], flock.vel[i * 3 + 1], flock.vel[i * 3 + 2]);
    assert.ok(s >= 5 - 1e-3 && s <= 10 + 1e-3, `speed ${s}`);
    assert.ok(flock.pos[i * 3 + 1] > 0, 'above the floor');
  }
  let minGap = Infinity;
  for (let i = 0; i < flock.count; i++) minGap = Math.min(minGap, flock.nearest(i));
  assert.ok(minGap > 1.2 * 0.25, `min gap ${minGap}`);
  assert.ok(flock.polarisation() > pol0, 'more aligned than at the start');
  // species spacing: a looser flock keeps bigger gaps on average
  const mean = (sp) => {
    const s = createFlockSim({ count: 20, spacing: sp, seed: 5, minSpeed: 5, maxSpeed: 9 });
    for (let i = 0; i < 60 * 15; i++) s.step(1 / 60);
    let m = 0;
    for (let i = 0; i < s.count; i++) m += s.nearest(i);
    return m / s.count;
  };
  assert.ok(mean(3) > mean(0.6));
});

test('feather shape: bare quill and tip, asymmetric flight vanes, slotted emargination, outline area', () => {
  const p = featherSpec({ type: 'flight', length: 0.1, asymmetry: 0.6 });
  assert.equal(vaneHalfWidths(p, 0.05).inner, 0);
  assert.equal(vaneHalfWidths(p, 1).outer, 0);
  const mid = vaneHalfWidths(p, 0.5);
  assert.ok(mid.outer < mid.inner * 0.5, 'outer vane narrow on an outer primary');
  const slot = featherSpec({ type: 'flight', length: 0.4, asymmetry: 0.6, emargination: 0.9 });
  assert.ok(vaneHalfWidths(slot, 0.8).outer < vaneHalfWidths(p, 0.8).outer * 0.5);
  const sym = featherSpec({ type: 'contour', length: 0.02 });
  const s = vaneHalfWidths(sym, 0.5);
  near(s.inner, s.outer, 1e-12);
  const a1 = Math.abs(polygonArea(featherOutline(featherSpec({ type: 'contour', length: 0.02 }))));
  const a2 = Math.abs(polygonArea(featherOutline(featherSpec({ type: 'contour', length: 0.04 }))));
  near(a2 / a1, 4, 0.05); // area scales with length × width
  assert.ok(barbCount(featherSpec({ type: 'flight', length: 0.2 })) > barbCount(featherSpec({ type: 'flight', length: 0.05 })));
  // the rachis bows down (curvature) and back (sweep) toward the tip
  const r = rachisPoint(featherSpec({ type: 'flight', length: 0.1, curvature: 0.1, sweep: 0.05 }), 1);
  assert.ok(r[2] < 0 && r[0] < 0);
  near(r[1], 0.1, 1e-12);
  assert.ok(vaneCoverage(sym, 0.2, 0.5) > 0.99 && vaneCoverage(sym, 1.2, 0.5) === 0);
  for (const t of FEATHER_TYPES) assert.equal(featherSpec({ type: t }).type, t);
});

test('feather pattern: bars alternate, the tip band and edging take their colour, mean colour', () => {
  const spec = featherSpec({ type: 'tail', length: 0.1, base: 0x0000ff, pattern: [{ kind: 'bars', colour: 0x000000, count: 4, width: 0.4, start: 0, end: 0.8 }, { kind: 'tipBand', colour: 0xffffff, width: 0.12 }] });
  const vals = [];
  for (let v = 0.02; v < 0.8; v += 0.01) vals.push(patternAt(spec, 0, v)[2]);
  assert.ok(Math.min(...vals) < 0.1 && Math.max(...vals) > 0.9, 'dark bars on blue');
  assert.deepEqual(patternAt(spec, 0, 0.995).map((c) => Math.round(c)), [1, 1, 1]);
  const edged = featherSpec({ type: 'flight', length: 0.1, base: 0x000000, pattern: [{ kind: 'edging', colour: 0xffffff, width: 0.2 }] });
  assert.ok(patternAt(edged, 0.98, 0.5)[0] > 0.9 && patternAt(edged, 0, 0.5)[0] < 0.1);
  const eye = featherSpec({ type: 'contour', length: 0.05, base: 0x000000, pattern: [{ kind: 'eyespot', colour: 0xff0000, ring: 0x00ff00, centre: 0.8, size: 0.2 }] });
  assert.ok(patternAt(eye, 0, 0.8)[0] > 0.9);
  const m = meanColour(featherSpec({ type: 'contour', base: 0x808080 }));
  near(m[0], 128 / 255, 1e-6);
});

test('species: complete presets with real proportions, tails and wings by shape', () => {
  assert.ok(SPECIES_IDS.length >= 9);
  for (const id of ['hummingbird', 'robin', 'sparrow', 'kingfisher', 'bluejay', 'swallow', 'macaw', 'barnowl', 'eagle']) assert.ok(SPECIES[id], id);
  for (const id of SPECIES_IDS) {
    const s = SPECIES[id];
    for (const k of ['size', 'body', 'beak', 'eye', 'legs', 'wing', 'tail', 'plumage', 'flight', 'behaviour']) assert.ok(s[k], `${id}.${k}`);
    assert.ok(WING_PLANFORMS[s.wing.planform], `${id} planform`);
    assert.ok(TAIL_SHAPES[s.tail.shape], `${id} tail`);
    // bill + body + tail ≈ the bird's length
    const est = s.body.length + s.beak.length + s.tail.length;
    assert.ok(est / s.size.length > 0.62 && est / s.size.length < 1.35, `${id} length ${est} vs ${s.size.length}`);
    // every region names a look, every look resolves
    for (const r of s.plumage.regions) assert.ok(s.plumage.looks[r.look], `${id} region look ${r.look}`);
    for (let i = 0; i <= 10; i++) for (let j = 0; j <= 10; j++) assert.ok(s.plumage.looks[lookAt(s, i / 10, j / 10)]);
    assert.ok(s.flight.spacing > 0);
  }
  const fork = rectrixLengths(SPECIES.swallow);
  assert.ok(fork[fork.length - 1] > fork[0] * 1.5, 'swallow: outer streamers longest');
  const grad = rectrixLengths(SPECIES.macaw);
  assert.ok(grad[0] > grad[grad.length - 1] * 2, 'macaw: central rectrices longest');
  const pointed = primaryLengths(SPECIES.swallow, 0.15);
  assert.ok(pointed[pointed.length - 2] >= Math.max(...pointed) * 0.99, 'swallow: the outer primaries make the tip');
  const rounded = primaryLengths(SPECIES.robin, 0.1);
  assert.ok(rounded[rounded.length - 1] < Math.max(...rounded), 'robin: P10 short, a rounded tip');
  // looks where they should be: a robin's breast is orange, a jay's back blue, an eagle's head white
  assert.equal(lookAt(SPECIES.robin, 0.7, 0.1), 'breast');
  assert.equal(lookAt(SPECIES.bluejay, 0.5, 0.9), 'back');
  assert.equal(lookAt(SPECIES.eagle, 0.9, 0.8), 'white');
  assert.equal(lookAt(SPECIES.kingfisher, 0.4, 0.95), 'stripe');
});

test('math: seeded random, spring settles, damp is frame-rate independent', () => {
  const r1 = mulberry32(5), r2 = mulberry32(5);
  for (let i = 0; i < 10; i++) assert.equal(r1(), r2());
  const s = new Spring(4, 0.7);
  for (let i = 0; i < 600; i++) s.step(1, 1 / 60);
  near(s.x, 1, 1e-3);
  let a = 0, b = 0;
  for (let i = 0; i < 60; i++) a = damp(a, 1, 3, 1 / 60);
  for (let i = 0; i < 20; i++) b = damp(b, 1, 3, 1 / 20);
  near(a, b, 1e-9);
});

// ---------------------------------------------------------------- the hero coat (Feather Lab's layout, every species)
import { createRig, setBindAngles } from '../../src/shared/birds/rig.js';
import { Loft, restWingDef, LAB_TORSO_RADIUS } from '../../src/shared/birds/loft.js';
import { buildCoat, coatLooks, foldedWingTip, WING_REST_L, WING_REST_R, WING_REAL_L, WING_REAL_R, CH_FUZZ } from '../../src/shared/birds/coat.js';
import { plumageTiles } from '../../src/shared/birds/plumage.js';
import { tileXMax } from '../../src/shared/birds/feather.js';
import { coatPose } from '../../src/shared/birds/bird.js';
import { createPose } from '../../src/shared/birds/rig.js';

/** an atlas without paint (node has no canvas): the tiles' specs and sizes only */
function fakeAtlas(sp, rig) {
  const tiles = {};
  for (const [name, spec0] of Object.entries(plumageTiles(sp, rig))) {
    const spec = featherSpec(spec0);
    tiles[name] = { rect: [0, 0, 1, 1], xMax: tileXMax(spec), spec };
  }
  return { tiles, texture: null };
}
const rigOf = (id) => {
  const rig = createRig(resolveSpecies(id));
  setBindAngles(rig, 'spread');
  return rig;
};

test('coat loft: lab s lands on the same landmarks of every species, the torso normalised to the lab girth', () => {
  for (const id of SPECIES_IDS) {
    const rig = rigOf(id);
    const loft = new Loft(rig);
    near(loft.toLab(rig.stations.chest), 4.1, 1e-6);
    near(loft.toLab(rig.stations.head), 6.55, 1e-6);
    near(loft.toLab(rig.eyes.L.s), 7.8, 1e-6);
    for (const x of [0.05, 0.3, 0.6, 0.9]) near(loft.toKit(loft.toLab(x)), x, 1e-9);
    const f = rig.profile.frame(rig.profile.bodyEnd * 0.55, {});
    near(((f.w + (f.rd + f.rv) / 2) / 2) * loft.unit, LAB_TORSO_RADIUS, 1e-9);
    // the belly line runs tail → bill, and the surface normal points out of the body
    const sfc = { p: new THREE.Vector3(), n: new THREE.Vector3(), t: new THREE.Vector3() };
    loft.setRest(restWingDef(rig, loft));
    loft.surface(3, Math.PI / 2, sfc);
    assert.ok(sfc.n.x > 0.5, `${id} left flank normal ${sfc.n.x}`);
    assert.ok(sfc.t.z < 0, `${id} feathers lie toward the tail`);
  }
});

test('coat: the folded wingtips meet behind the tail root (a hummingbird about half down its tail)', () => {
  for (const id of SPECIES_IDS) {
    const rig = rigOf(id);
    const tip = foldedWingTip(rig);
    assert.ok(tip.z < rig.tail.userData.bind.z, `${id} wingtip ${tip.z} behind tail root ${rig.tail.userData.bind.z}`);
  }
  const rig = rigOf('hummingbird');
  const reach = (rig.tail.userData.bind.z - foldedWingTip(rig).z) / rig.species.tail.length;
  assert.ok(reach > 0.3 && reach < 0.9, `hummingbird reach ${reach}`);
});

test('coat looks: patterned looks carry their atlas tile, scales are fine, the gorget lies in arcs', () => {
  const sp = resolveSpecies('hummingbird');
  const looks = coatLooks(sp, fakeAtlas(sp, rigOf('hummingbird')));
  assert.ok(looks.gorget.arcs && looks.gorget.fine && looks.gorget.channel === 'gorget');
  assert.ok(looks.crown.fine && looks.crown.channel === 'crown');
  assert.equal(looks.back.tile, null);
  const spar = resolveSpecies('sparrow');
  const sl = coatLooks(spar, fakeAtlas(spar, rigOf('sparrow')));
  assert.ok(sl.back.tile, 'the streaked back takes its tile');
  // soft feathers are dark at the root (as the lab's): the root is darker than the tip
  const lum = (hex) => ((hex >> 16) & 255) + ((hex >> 8) & 255) + (hex & 255);
  assert.ok(lum(sl.belly.base) < lum(sl.belly.tip));
});

test('coat: a robin is fully built — rows of contour feathers, a resting wing on the body, a real wing on its bones, fuzz', () => {
  const rig = rigOf('robin');
  const c = buildCoat(rig, { atlas: fakeAtlas(rig.species, rig), fuzz: { layers: 2, rings: 30, segs: 20 } });
  assert.ok(c.counts.contour > 2500 && c.counts.contour < 9000, `contour ${c.counts.contour}`);
  assert.ok(c.counts.restWing > 60, `rest wing ${c.counts.restWing}`);
  assert.equal(c.counts.flight, 2 * (rig.nP + rig.nS + rig.nT + 3));
  const g = c.feathers;
  for (const a of ['position', 'normal', 'uv', 'aRoot', 'aHinge', 'aData', 'aIriN', 'aBase', 'aTip', 'aIri', 'aIri2', 'aTuv', 'skinIndex', 'skinWeight']) assert.ok(g.attributes[a], a);
  const pos = g.attributes.position.array;
  for (let i = 0; i < pos.length; i++) assert.ok(Number.isFinite(pos[i]));
  // metres: inside a box the bird's size
  g.computeBoundingBox();
  const size = g.boundingBox.getSize(new THREE.Vector3());
  assert.ok(size.x < rig.species.size.span * 1.05 && size.z < rig.species.size.length * 1.6, `${size.toArray()}`);
  const ids = new Set();
  const d = g.attributes.aData;
  for (let i = 0; i < d.count; i++) ids.add(Math.round(d.getY(i) > 1 ? d.getY(i) : 0));
  for (const id of [WING_REST_L, WING_REST_R, WING_REAL_L, WING_REAL_R]) assert.ok(ids.has(id), `wing id ${id}`);
  assert.equal(c.fuzz.attributes.aData.getW(0), CH_FUZZ);
  // the resting wing's swing frame: unit axes
  near(c.wing.span.length(), 1, 1e-6);
  near(c.wing.chord.length(), 1, 1e-6);
});

test('coat: the hummingbird gorget is laid in arcs, the barn owl wears its facial disc as feathers', () => {
  const hum = rigOf('hummingbird');
  const h = buildCoat(hum, { atlas: fakeAtlas(hum.species, hum), fuzz: false });
  assert.ok(h.counts.gorget > 150 && h.counts.gorget < 2000, `gorget ${h.counts.gorget}`);
  const owl = rigOf('barnowl');
  const o = buildCoat(owl, { atlas: fakeAtlas(owl.species, owl), fuzz: false });
  assert.ok(o.counts.disc > 200, `disc ${o.counts.disc}`);
  assert.equal(o.fuzz, null);
});

test('coat pose: folded the resting wing shows, opened the real one; the wing lift hinges the resting feathers', () => {
  const u = { uFluff: { value: 0 }, uWingSpread: { value: new THREE.Vector2() }, uWingLift: { value: new THREE.Vector2() }, uWingOut: { value: new THREE.Vector4() } };
  const P = createPose();
  P.wingL.fold = P.wingR.fold = 1;
  coatPose(u, P);
  assert.equal(u.uWingSpread.value.x, 0);
  P.wingL.fold = 0.97;
  coatPose(u, P);
  assert.ok(u.uWingSpread.value.x < 0.1, 'a bounding bird’s shut wings stay the resting wing');
  P.wingL.fold = 0.2;
  P.wingR.lift = 0.3;
  coatPose(u, P);
  assert.equal(u.uWingSpread.value.x, 1);
  assert.ok(u.uWingLift.value.y > 0 && u.uWingOut.value.z > 0);
});

test('markings: a soft border never dithers off the belly line (phi 0) into the default look', () => {
  const sp = resolveSpecies('robin');
  for (const j of [-1, -0.5, 0, 0.5, 1]) assert.equal(lookAt(sp, 0.75, 0, j), 'breast');
});

// ---------------------------------------------------------------- close-up quality: tousle, eyes, the owl's disc
import { tousleAt, TOUSLE_SLEEK, clipShaft } from '../../src/shared/birds/coat.js';
import { discFrame, discPoint, discPolar, discHeart, discDepthAt, EYE_DEPTH, bodyProfile } from '../../src/shared/birds/rig.js';
import { eyeSpec } from '../../src/shared/birds/body.js';

test('tousle: sleek by default, the lab’s ragged crown only on the hummingbird, regions override', () => {
  const k = resolveSpecies('kingfisher');
  const t = tousleAt(k, 0.5, 0.8);
  assert.equal(t.crown, 0);
  assert.ok(t.jitter < 0.5 && t.stray < 0.2 && t.scapular === 0, JSON.stringify(t));
  const h = tousleAt(resolveSpecies('hummingbird'), 0.95, 0.9);
  assert.equal(h.crown, 1);
  assert.equal(h.jitter, 1);
  assert.equal(h.crownMix, 'face');
  // the robin's breast is fluffier than its back
  const r = resolveSpecies('robin');
  assert.ok(tousleAt(r, 0.4, 0.2).jitter > tousleAt(r, 0.4, 0.9).jitter);
  // a species with no tousle at all is sleek
  const bare = { plumage: {} };
  assert.deepEqual({ ...tousleAt(bare, 0.5, 0.5), crownMix: undefined }, { ...TOUSLE_SLEEK, crownMix: undefined });
});

test('eye clearance: a shaft stops where it first comes within reach of the eye; one passing wide is untouched', () => {
  const root = new THREE.Vector3(0, 0, 0);
  const dir = new THREE.Vector3(1, 0, 0);
  // straight over an eye 1 unit ahead: stops at its rim
  near(clipShaft(root, dir, 3, new THREE.Vector3(1.5, 0, 0), 0.5), 1, 1e-9);
  // passing 0.6 beside an eye of reach 0.5: whole
  near(clipShaft(root, dir, 3, new THREE.Vector3(1.5, 0.6, 0), 0.5), 3, 1e-9);
  // the eye behind the root: whole; the root inside the reach: nothing
  near(clipShaft(root, dir, 3, new THREE.Vector3(-1, 0, 0), 0.5), 3, 1e-9);
  assert.equal(clipShaft(root, dir, 3, new THREE.Vector3(0.2, 0, 0), 0.5), 0);
  // too short to reach it: whole
  near(clipShaft(root, dir, 0.8, new THREE.Vector3(1.5, 0, 0), 0.5), 0.8, 1e-9);
});

test('eyes: set EYE_DEPTH radii under the skin, so only a cap shows; species openings and pupils', () => {
  for (const id of SPECIES_IDS) {
    const rig = rigOf(id);
    for (const S of ['L', 'R']) {
      const E = rig.eyes[S];
      assert.ok(Number.isFinite(E.centre.x + E.centre.y + E.centre.z), `${id} eye`);
      near(E.gaze.length(), 1, 1e-6);
      near(E.axis.dot(E.gaze), 0, 1e-6);
    }
    const es = eyeSpec(rig.species);
    assert.ok(es.opening[0] >= es.opening[1] && es.opening[1] > 15, `${id} opening ${es.opening}`);
    assert.ok(es.pupil > 0.2 && es.pupil < es.iris, `${id} pupil`);
  }
  assert.ok(EYE_DEPTH > 0.4 && EYE_DEPTH < 0.8);
  // a robin's ring is thin; the eagle's pupil small in a pale iris
  assert.ok(eyeSpec(resolveSpecies('robin')).ringWidth < 0.25);
  assert.ok(eyeSpec(resolveSpecies('eagle')).pupil < eyeSpec(resolveSpecies('robin')).pupil);
});

test('owl disc: a heart (notch over the bill, point at the chin), polar round trip, the eyes in its hollows', () => {
  assert.ok(discHeart(Math.PI / 2) < 0.8, 'notch at the top');
  near(discHeart(0), 1, 1e-9);
  const rig = rigOf('barnowl');
  const D0 = rig.disc;
  assert.ok(D0 && D0.W > 0 && D0.H > 0);
  for (const [r, a] of [[0.3, 0.4], [0.7, 2.5], [0.95, -1.2]]) {
    const p = discPoint(D0, r, a);
    const q = discPolar(D0, p.x, p.y);
    near(q.r, r, 1e-9);
    near(Math.atan2(Math.sin(q.a - a), Math.cos(q.a - a)), 0, 1e-9);
  }
  // each eye's centre lies EYE_DEPTH radii behind the dish in front of it: only its front shows
  for (const S of ['L', 'R']) {
    const E = rig.eyes[S];
    near(discDepthAt(D0, E.centre.x, E.centre.y) - E.centre.z, E.radius * EYE_DEPTH, 1e-9);
  }
  // frame from the eyes: between them, a little below
  const f = discFrame(rig.species, rig.eyes);
  near(f.c.x, 0, 1e-9);
  assert.ok(f.c.y < rig.eyes.L.centre.y);
});

test('the coat keeps the eyes clear and the owl wears a dense disc, a ridge and a ruff', () => {
  const owl = rigOf('barnowl');
  const o = buildCoat(owl, { atlas: fakeAtlas(owl.species, owl), fuzz: false });
  assert.ok(o.counts.disc > 2000, `disc ${o.counts.disc}`);
  // no feather root inside either eye
  const g = o.feathers, R = g.attributes.aRoot;
  for (const S of ['L', 'R']) {
    const E = owl.eyes[S];
    for (let i = 0; i < R.count; i += 7) {
      const d = Math.hypot(R.getX(i) - E.centre.x, R.getY(i) - E.centre.y, R.getZ(i) - E.centre.z);
      assert.ok(d > E.radius * 0.9, `root in the ${S} eye`);
    }
  }
});

test('body profile (generic, no outline): a raptor’s head is longer than tall, a thick neck carries the girth up', () => {
  const e = resolveSpecies('eagle');
  // the numbers-only profile, for species written without a keyed outline
  const body = { length: 0.46, width: 0.31, depth: 0.52, neck: 0.12, head: 0.18, perchPitch: 60 };
  const p = bodyProfile({ ...e, body: { ...body, neckFill: 0.7, headLength: 0.25, crown: 0.86 } });
  const plain = bodyProfile({ ...e, body });
  assert.ok(!p.keyed && p.headStart < plain.headStart, 'longer head');
  const neck = (pp) => pp.frame(pp.neckS, {}).w;
  assert.ok(neck(p) > neck(plain), 'thicker neck');
});

import { pchip } from '../../src/shared/birds/math.js';
import { outlineCurves, perchStance, applyPose, CARRIAGE, loftPoint } from '../../src/shared/birds/rig.js';
import { perchedOffset } from '../../src/shared/birds/flight.js';

test('pchip: passes every key, monotone between keys (no overshoot), clamped ends', () => {
  const xs = [0, 0.1, 0.4, 0.5, 1], ys = [0, 1, 1, 0.2, 0.2];
  const f = pchip(xs, ys);
  for (let i = 0; i < xs.length; i++) near(f(xs[i]), ys[i], 1e-12);
  // a flat run stays flat, a fall never dips below its lower key
  for (let x = 0.1; x <= 0.4; x += 0.01) near(f(x), 1, 1e-9);
  for (let x = 0.4; x <= 0.5; x += 0.005) assert.ok(f(x) <= 1 + 1e-9 && f(x) >= 0.2 - 1e-9);
  for (let x = 0; x <= 0.1; x += 0.005) assert.ok(f(x) >= -1e-9 && f(x) <= 1 + 1e-9);
  near(f(-1), 0); near(f(2), 0.2);
});

test('keyed outlines: every preset is keyed, landmarks in order, the profile follows its keys', () => {
  for (const id of SPECIES_IDS) {
    const sp = resolveSpecies(id);
    const O = sp.body.outline;
    assert.ok(O, `${id} outline`);
    for (let i = 1; i < O.s.length; i++) assert.ok(O.s[i] > O.s[i - 1], `${id} stations rise`);
    assert.equal(O.s[0], 0); assert.equal(O.s[O.s.length - 1], 1);
    assert.ok(O.bodyEnd < (O.neck ?? 1) && (O.neck ?? 0) < O.headStart && O.headStart < 1, `${id} landmarks`);
    const cv = outlineCurves(O);
    const p = bodyProfile(sp);
    assert.ok(p.keyed);
    const L = sp.body.length;
    for (let i = 1; i < O.s.length - 1; i++) {
      const f = p.frame(O.s[i], {});
      near(f.rd / L, O.rd[i], 0.012); near(f.rv / L, O.rv[i], 0.012); near(f.w / L, O.w[i], 0.012);
      near(cv.rd(O.s[i]), O.rd[i], 1e-12);
    }
    // the head is the head: a section there is smaller than the torso's widest
    const head = p.frame((O.headStart + 1) / 2, {});
    assert.ok(head.w < p.W && head.rd + head.rv < p.rd0 + p.rv0, `${id} head smaller than the body`);
  }
  // the robin's head is bigger for its body than the eagle's; the owl's nearly as wide as its body
  const ratio = (id) => { const p = bodyProfile(resolveSpecies(id)); return p.H / p.W; };
  assert.ok(ratio('robin') > ratio('eagle'), 'robin big-headed');
  assert.ok(ratio('barnowl') > 0.8, `owl head ${ratio('barnowl')}`);
  assert.throws(() => outlineCurves({ s: [0, 1], rd: [1], rv: [1, 1], w: [1, 1] }));
});

test('perched stance: feet under the centre of mass, belly clear by `legs.show` tarsi, the heel tucked, the legs reach', () => {
  for (const id of SPECIES_IDS) {
    const sp = resolveSpecies(id);
    const rig = createRig(sp);
    const st = rig.stance;
    near(st.pitch, sp.body.perchPitch * D, 1e-9);
    // lowest belly point once pitched sits show × tarsus above the grip
    near(st.rootY + st.low, (sp.legs.show ?? 0.6) * sp.legs.length, 1e-9);
    // hip → heel → grip is exactly the two bones
    const grip = new THREE.Vector3(0, -st.rootY, -st.rootZ);
    const hipP = st.hip.clone().applyQuaternion(st.q);
    // (the drumstick reaches the heel exactly, unless floored at half a tarsus)
    if (st.tibio > sp.legs.length * 0.5) near(hipP.distanceTo(st.heel), st.tibio, 1e-9);
    near(new THREE.Vector3(st.hip.x, grip.y, grip.z).distanceTo(st.heel), sp.legs.length, 1e-9);
    assert.ok(st.heel.y > grip.y, `${id} heel above the grip`);
    // the controller's perched offset is this stance
    const o = perchedOffset({ species: sp, rig }, 0);
    near(o.offset.y, st.rootY, 1e-12); near(o.pitch, st.pitch, 1e-12);
  }
  // a robin shows its legs, a kingfisher sits on its belly
  const show = (id) => createRig(resolveSpecies(id)).stance.show;
  assert.ok(show('robin') > 3 * show('kingfisher'));
});

test('neck carriage: zero-sum over the neck, so the head keeps its angle and only moves up and back', () => {
  assert.ok(Math.abs(CARRIAGE.reduce((a, b) => a + b, 0)) < 1e-12);
  const rig = createRig(resolveSpecies('robin'));
  const pose = createPose();
  const headOf = () => {
    rig.root.updateMatrixWorld(true);
    const q = rig.bones.head.getWorldQuaternion(new THREE.Quaternion());
    // (the middle of the head: the head bone itself pivots low at the back of the skull)
    return { q, p: rig.headCentre.clone().sub(rig.bones.head.userData.bind).applyMatrix4(rig.bones.head.matrixWorld) };
  };
  applyPose(rig, pose);
  const a = headOf();
  pose.neck.carriage = 25 * D;
  applyPose(rig, pose);
  const b = headOf();
  assert.ok(a.q.angleTo(b.q) < 1e-6, `head angle kept (${a.q.angleTo(b.q)})`);
  // (round 4: the head turns on the atlas at the back of the skull, so bending it back down swings
  // its middle a touch forward; it must still rise and stay over the breast)
  const L = rig.profile.L;
  assert.ok(b.p.y > a.p.y + 0.03 * L && b.p.z < a.p.z + 0.02 * L, 'the head rises and stays over the breast');
});

test('folded wings and tails by species: wingtip reach, a shallow raptor wedge, the closed fan', () => {
  for (const id of SPECIES_IDS) {
    const rig = rigOf(id);
    const sp = rig.species;
    if (sp.wing.foldTip == null) continue;
    const reach = (rig.tail.userData.bind.z - foldedWingTip(rig).z) / sp.tail.length;
    near(reach, sp.wing.foldTip, 1e-9);
  }
  const ft = (id) => resolveSpecies(id).wing.foldTip;
  assert.ok(ft('barnowl') > 1 && ft('eagle') > 0.8 && ft('robin') < 0.4 && ft('macaw') < 0.3, 'owls past the tail, eagles near the tip, robins and macaws short');
  const w = rectrixLengths(SPECIES.eagle);
  assert.ok(w[w.length - 1] / w[0] > 0.72 && w[w.length - 1] / w[0] < 0.85, 'a shallow wedge');
  // a closed eagle tail fans wider than the default
  assert.ok(SPECIES.eagle.tail.closedFan > 1.5);
});

// ------------------------------------------------------------------ round 4: neck, legs, calls
import { spineSkin } from '../../src/shared/birds/body.js';
import { toeLayout, NECK_SHARE } from '../../src/shared/birds/rig.js';
import { headYawLimit, callStyle } from '../../src/shared/birds/perch.js';
import { callEnvelope, envelopeAt } from '../../src/shared/birds/calls.js';
import { readFileSync, statSync } from 'node:fs';

test('neck: a head turn is spread over the neck; the skin binds two or three bones, the throat lagging toward the neck', () => {
  for (const k of ['yaw', 'pitch', 'roll', 'neck']) assert.ok(Math.abs(NECK_SHARE[k].reduce((a, b) => a + b, 0) - 1) < 1e-9, k);
  assert.ok(Math.max(...NECK_SHARE.yaw) < 0.42, 'no one joint takes most of the turn');
  const rig = createRig(resolveSpecies('eagle'));
  const pv = rig.stations.pivot;
  assert.ok(pv.head > rig.profile.headStart && pv.head < rig.eyes.L.s, 'the head pivots at the back of the skull');
  for (let s = 0; s <= 1; s += 0.01) {
    const w = spineSkin(rig, s, 0).reduce((a, [, x]) => a + x, 0);
    assert.ok(Math.abs(w - 1) < 1e-6, `weights sum to 1 at ${s}`);
  }
  const mid = (pv.neck2 + pv.head) / 2;
  const headW = (v) => spineSkin(rig, mid, v).find(([b]) => b === rig.index.head)?.[1] ?? 0;
  assert.ok(headW(-1) < headW(1) - 0.1, 'the throat follows the head less than the nape does');
  assert.equal(spineSkin(rig, 0.99, -1).find(([b]) => b === rig.index.head)?.[1], 1, 'the face is rigid with the head');
});

test('head turns: each species within its real range', () => {
  assert.equal(headYawLimit(resolveSpecies('barnowl')), 135);
  assert.equal(headYawLimit(resolveSpecies('eagle')), 150);
  for (const id of ['robin', 'sparrow', 'swallow', 'bluejay', 'kingfisher', 'hummingbird']) {
    const y = headYawLimit(resolveSpecies(id));
    assert.ok(y >= 110 && y <= 130, `${id} ${y}`);
  }
});

test('feet: toe layouts by kind, and gripping toes wrap round the perch', () => {
  assert.deepEqual(toeLayout(resolveSpecies('macaw')).yaw.map((y) => Math.abs(y) > 90), [false, false, true, true], 'zygodactyl: two forward, two back');
  assert.ok(toeLayout(resolveSpecies('barnowl')).yaw[2] > 90, "an owl's outer toe turned back");
  assert.ok(toeLayout(resolveSpecies('robin')).yaw.filter((y) => Math.abs(y) > 90).length === 1, 'anisodactyl: one hallux behind');
  const rig = createRig(resolveSpecies('robin'));
  assert.equal(rig.legs.L.toes[1].userData.toe.bones.length, 3, 'three phalanges');
  const pose = createPose();
  pose.legs.grip = 1;
  pose.legs.radius = 0.006;
  applyPose(rig, pose);
  rig.root.updateMatrixWorld(true);
  const tip = rig.legs.L.toes[1].userData.toe.bones[2].getWorldPosition(new THREE.Vector3());
  const foot = rig.legs.L.foot.getWorldPosition(new THREE.Vector3());
  assert.ok(tip.y < foot.y - 0.004, 'the middle toe curls down the front of the perch');
});

test('calls: the envelope follows the sound; every recording is freely licensed, small and credited', () => {
  const sr = 8000;
  const x = new Float32Array(sr);
  for (let i = 4000; i < 6000; i++) x[i] = Math.sin(i * 0.3) * 0.5;
  const env = callEnvelope(x, sr, 100);
  assert.ok(envelopeAt(env, 100, 0.2) < 0.05, 'quiet: the bill closed');
  assert.ok(envelopeAt(env, 100, 0.6) > 0.8, 'loud: open');
  assert.ok(envelopeAt(env, 100, 0.95) < 0.2, 'closes again after the note');
  const doc = JSON.parse(readFileSync(new URL('../../public/assets/birds/calls/calls.json', import.meta.url)));
  let total = 0;
  for (const id of SPECIES_IDS) {
    const c = doc.calls.find((k) => k.species === id);
    assert.ok(c, `${id} has a call`);
    assert.ok(/^(CC0|CC BY(-SA)? [\d.]+|Public domain)$/.test(c.licence) && !/NC|ND/.test(c.licence), `${id}: ${c.licence}`);
    assert.ok(c.recordist && /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/.test(c.source) && c.call, `${id} credited`);
    const size = statSync(new URL(`../../public/assets/birds/calls/${c.file}`, import.meta.url)).size;
    assert.ok(size < 200_000, `${id} ${size} bytes`);
    total += size;
    assert.ok(callStyle(resolveSpecies(id)).open > 0.3, `${id} opens its bill to call`);
  }
  assert.ok(total < 3_000_000);
});

// ---------------------------------------------------------------- round 5: the eagle's head
import { buildBodyGeometry, bareDist } from '../../src/shared/birds/body.js';

test('hook bill: it grows out of the face (its base is the face ring, no step), the hook overhangs the lower mandible', () => {
  const rig = rigOf('eagle');
  const g = buildBodyGeometry(rig, { lod: 'hero' });
  const pos = g.attributes.position, bare = g.attributes.aBare;
  const ring = [];
  const P = new THREE.Vector3();
  for (let k = 0; k < 720; k++) ring.push(loftPoint(rig.profile, 1, (k / 720) * Math.PI * 2, new THREE.Vector3()));
  let worst = 0, upperLow = Infinity, lowerLow = Infinity, bases = 0;
  for (let i = 0; i < pos.count; i++) {
    const kind = bare.getX(i);
    if (kind < 0.5 || kind > 2.5) continue;
    P.fromBufferAttribute(pos, i);
    if (bare.getY(i) < 1e-6 && bare.getZ(i) < 0.99) {
      bases++;
      worst = Math.max(worst, Math.min(...ring.map((r) => r.distanceTo(P))));
    }
    if (kind < 1.5) upperLow = Math.min(upperLow, P.y);
    else lowerLow = Math.min(lowerLow, P.y);
  }
  assert.ok(bases > 20, `base ring vertices ${bases}`);
  assert.ok(worst < 0.0008, `the bill's base lies on the face ring (worst ${worst} m)`);
  assert.ok(upperLow < lowerLow, 'the hook reaches below the lower mandible');
  // the lores: bare in the middle, the coat fading out round them
  const sp = rig.species;
  assert.ok(bareDist(sp, sp.face.at[0], sp.face.at[1]) < 0.01 && sp.face.soft > 0);
});

test('coat: tips are found along the surface — no brown feather is rooted on the eagle\'s head behind the eye', () => {
  const rig = rigOf('eagle');
  const c = buildCoat(rig, { atlas: fakeAtlas(rig.species, rig), fuzz: false });
  const root = c.feathers.attributes.aRoot, tip = c.feathers.attributes.aTip;
  const zEye = rig.eyes.L.centre.z;
  let dark = 0, head = 0;
  for (let i = 0; i < root.count; i += 12) {
    if (root.getZ(i) < zEye - 0.03) continue;
    head++;
    if (tip.getX(i) < 0.4) dark++;
  }
  assert.ok(head > 100, `head feathers ${head}`);
  assert.equal(dark, 0, `${dark} dark feathers on the white head`);
  assert.ok(c.counts.contour > 3000);
});
