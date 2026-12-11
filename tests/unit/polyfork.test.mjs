import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { catalogFrom, rowToModel } from '../../src/shared/polyfork/catalog.js';

const json = JSON.parse(readFileSync(new URL('../../knowledge/polyfork.json', import.meta.url), 'utf8'));
const cat = catalogFrom(json);

test('polyfork index: columns are append-only, rows match them', () => {
  assert.deepEqual(json.columns.slice(0, 5), ['id', 'title', 'type', 'kit', 'triangles'], 'older readers take the first five columns');
  for (const row of json.models) assert.ok(row.length <= json.columns.length && typeof row[0] === 'string' && row[0], row[0]);
  assert.ok(cat.all.filter((m) => !m.gone).length >= 4000);
  assert.equal(new Set(json.models.map((m) => m[0])).size, json.models.length, 'ids are unique');
});

test('polyfork rowToModel: flags become booleans, links are built from the id', () => {
  const m = rowToModel(['x-1', 'X', 'character', 'k', 100, 'skn', [1, 2, 3], 50, 0], json.columns, { k: { title: 'Kit K' } });
  assert.equal(m.skeleton, true); assert.equal(m.knobs, true); assert.equal(m.night, true); assert.equal(m.legs, false);
  assert.equal(m.kitTitle, 'Kit K');
  assert.equal(m.glb, 'https://polyfork.dev/cdn/x-1.glb');
  assert.equal(m.library, 'library/polyfork/x-1.glb');
});

test('polyfork search: every word must match; filters narrow', () => {
  const lamps = cat.search('lamp post');
  assert.ok(lamps.length > 0 && lamps.every((m) => /lamp/i.test(`${m.title} ${m.id}`) && /post/i.test(`${m.title} ${m.id}`)));
  const light = cat.search('', { type: 'prop', maxTriangles: 300, limit: 20 });
  assert.ok(light.length === 20 && light.every((m) => m.type === 'prop' && m.triangles <= 300));
  assert.ok(cat.search('', { has: 'night', limit: 10 }).every((m) => m.night));
  assert.ok(cat.search('', { has: ['s'], limit: 10 }).every((m) => m.skeleton));
});

test('polyfork kits: found by words of the title; parts share the kit', () => {
  const id = cat.kitId('medieval village');
  assert.ok(id && /medieval-village/.test(id));
  const parts = cat.kit('medieval village');
  assert.ok(parts.length >= 50 && parts.every((m) => m.kit === id));
  const kits = cat.listKits();
  assert.ok(kits.length >= 50 && kits[0].complete);
});

test('polyfork characters and walkers carry their flags', () => {
  const chars = cat.characters({ limit: 30 });
  assert.ok(chars.length === 30 && chars.every((m) => m.skeleton));
  assert.ok(cat.walkers({ limit: 10 }).every((m) => m.legs));
});

test('polyfork credits: one CC BY 4.0 line per model, duplicates folded', () => {
  const [a] = cat.search('barrel', { limit: 1 });
  const lines = cat.credits([a.id, a.id, 'no-such-model']);
  assert.equal(lines.length, 1);
  assert.match(lines[0].text, /polyfork\.dev.*CC BY 4\.0/);
  assert.equal(lines[0].page, `https://polyfork.dev/asset/${a.id}`);
});
