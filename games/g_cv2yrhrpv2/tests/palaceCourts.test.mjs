import test from 'node:test';
import assert from 'node:assert/strict';
import { COURTS, SKIP_IN } from '../palaceCourts.js';
import { SKYLINE } from '../skyline.js';

const palace = SKYLINE.find((l) => l.id === 'gyeongbokgung');
const inside = ([x, z], [x0, z0, x1, z1]) => x > x0 && x < x1 && z > z0 && z < z1;

test('the palace axis runs south to north: wall, stream, Heungnyemun, Geunjeongmun, throne hall', () => {
  const zs = [COURTS.wall.z, COURTS.stream.z, COURTS.heungnyemun.z, COURTS.geunjeongmun.z, palace.hall.z];
  for (let i = 1; i < zs.length; i++) assert.ok(zs[i] < zs[i - 1], `${i}: z ${zs[i]} is north of ${zs[i - 1]}`);
  assert.equal(COURTS.wall.z, palace.gate.z, "the south wall runs through Gwanghwamun's own line");
  assert.ok(COURTS.lines.north < palace.hall.z - 30, 'the throne court reaches well north of the hall');
});

test('the gates stand in the register\'s places, and the register\'s blocks there are the ones left out', () => {
  assert.ok(Math.abs(COURTS.heungnyemun.x + 92) < 6 && Math.abs(COURTS.heungnyemun.z + 1186) < 6);
  assert.ok(Math.abs(COURTS.geunjeongmun.x + 88) < 6 && Math.abs(COURTS.geunjeongmun.z + 1273) < 6);
  for (const g of [COURTS.heungnyemun, COURTS.geunjeongmun]) assert.ok(SKIP_IN.some((r) => inside([g.x, g.z], r)), 'its register block is skipped');
});

test('the yards sit between the corridors, the gates in the corridor lines', () => {
  const { sides, floors, lines, heungnyemun: h, geunjeongmun: g } = COURTS;
  for (const f of [floors.second, floors.court]) {
    assert.ok(f[0] > sides.west + 4 - 1e-6 && f[1] < sides.east - 4 + 1e-6, 'a yard is clear of the side corridors');
  }
  assert.ok(floors.second[2] > lines.third && floors.second[3] < lines.second, 'the second yard is between the second gate and the third');
  assert.ok(floors.court[2] > lines.north && floors.court[3] < lines.third, "the throne court is between the third gate and the court's north side");
  assert.ok(h.x - h.wide / 2 > sides.west && h.x + h.wide / 2 < sides.east, 'Heungnyemun is between the side corridors');
  assert.ok(g.x - g.wide / 2 > sides.west && g.x + g.wide / 2 < sides.east, 'Geunjeongmun is too');
});

test('the stream crosses the forecourt with its bridge on the axis, over the paving', () => {
  const { stream: s, floors } = COURTS;
  for (const f of Object.values(floors)) assert.ok(f[0] < f[1] && f[2] < f[3], 'each paving is given west to east, north to south (z rising)');
  assert.ok(s.z > floors.fore[2] && s.z < floors.fore[3], 'the stream is across the forecourt');
  assert.ok(s.bridge.x > s.x0 && s.bridge.x < s.x1);
  assert.ok(Math.abs(s.bridge.x - COURTS.heungnyemun.x) < 6, "the bridge is on Heungnyemun's axis");
  assert.ok(s.z + s.bridge.long / 2 + 4 < COURTS.wall.z && s.z - s.bridge.long / 2 - 4 > COURTS.lines.second, 'with room for its steps between the wall and the second gate (north is −z)');
});

test('the stone path joins the second gate to the throne hall', () => {
  const { path, heungnyemun: h } = COURTS;
  assert.ok(path.from[1] < h.z && path.to[1] > palace.hall.z, 'from Heungnyemun\'s north door to the hall\'s steps');
  assert.ok(Math.abs(path.from[0] - h.x) < 3 && Math.abs(path.to[0] - palace.hall.x) < 3);
});

test('the wall leaves the gate\'s width free, and stays off the museum to the west', () => {
  assert.ok(COURTS.wall.west[1] <= palace.gate.x - 18 && COURTS.wall.east[0] >= palace.gate.x + 18, 'the model gate fills the middle');
  assert.ok(COURTS.wall.west[0] > -300, 'it stops east of the National Palace Museum (x −308 … −213)');
});
