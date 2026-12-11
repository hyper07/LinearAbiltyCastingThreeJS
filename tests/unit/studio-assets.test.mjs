import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createAssetCatalog, LOW_GPU_TRIANGLES, isFreeLicence } from '../../server/studio/assets.js';

/** A throwaway library with two polyfork GLBs on disk and one listed but not fetched. */
function fixture({ withCatalog = false } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'studio-assets-'));
  const library = join(root, 'library');
  mkdirSync(join(library, 'polyfork'), { recursive: true });
  mkdirSync(join(root, 'knowledge'));
  mkdirSync(join(root, 'public'));
  for (const id of ['lamp-post-a1', 'farmer-b2']) writeFileSync(join(library, 'polyfork', `${id}.glb`), 'glTF');
  writeFileSync(join(root, 'knowledge', 'polyfork.json'), JSON.stringify({
    columns: ['id', 'title', 'type', 'kit', 'triangles', 'flags', 'size', 'mass', 'gone'],
    kits: { 'medieval-village-kit-ca0b43': { title: 'Medieval Village Kit', parts: 60, complete: true } },
    models: [
      ['lamp-post-a1', 'Lamp Post', 'prop', 'medieval-village-kit-ca0b43', 478, 'nk', [0.3, 2.2, 0.6], 20, 0],
      ['farmer-b2', 'Farmer', 'character', null, 3827, 'sk', [0.6, 1.8, 0.4], 70, 0],
      ['not-fetched-c3', 'Cart', 'vehicle', null, 900, 'k', null, null, 0],
    ],
  }));
  if (withCatalog) writeFileSync(join(library, 'catalog.json'), JSON.stringify({ models: [
    { id: 'polyfork/farmer-b2', name: 'farmer-b2', category: 'character', file: 'polyfork/farmer-b2.glb', license: 'CC-BY-4.0', triangles: 3827, animations: ['Idle'] },
    { id: 'kaykit/tree', name: 'tree', category: 'tree', file: 'kaykit/tree.glb', license: 'CC0-1.0', triangles: 200 },
  ] }));
  return createAssetCatalog({ libraryRoot: library, publicDir: join(root, 'public') });
}

test('studio assets: every fetched polyfork model is a free, credited asset — no library catalogue needed', () => {
  const assets = fixture();
  const models = assets.list({ kind: 'model', limit: 96 }).items;
  const lamp = models.find((m) => m.id === 'lib:model/polyfork/lamp-post-a1');
  assert.ok(lamp, 'the lamp is offered');
  assert.equal(lamp.name, 'Lamp Post');
  assert.equal(lamp.file, 'polyfork/lamp-post-a1.glb');
  assert.ok(isFreeLicence(lamp.licence) && lamp.licenceLabel.includes('credit'));
  assert.equal(lamp.url, 'https://polyfork.dev/asset/lamp-post-a1');
  assert.ok(lamp.tags.includes('medieval') && lamp.tags.includes('night-lights'));
  assert.ok(!models.some((m) => m.id.endsWith('not-fetched-c3')), 'a model not on disk is not offered');
  const people = assets.list({ kind: 'character', limit: 96 }).items;
  assert.ok(people.some((m) => m.id === 'lib:model/polyfork/farmer-b2' && m.animated), 'rigged people go to the Characters tab');
  assert.deepEqual(assets.get('lib:model/polyfork/lamp-post-a1')?.author, 'polyfork.dev');
  assert.equal(assets.libraryInstalled(), true);
});

test('studio assets: polyfork entries replace the library catalogue’s bare copies; others stay', () => {
  const assets = fixture({ withCatalog: true });
  const people = assets.list({ kind: 'character', limit: 96 }).items.filter((m) => m.id === 'lib:model/polyfork/farmer-b2');
  assert.equal(people.length, 1);
  assert.equal(people[0].name, 'Farmer');
  assert.ok(assets.list({ kind: 'model', limit: 96 }).items.some((m) => m.id === 'lib:model/kaykit/tree'));
});

test('studio assets: the light filter keeps low-GPU models only, lightest first', () => {
  const assets = fixture({ withCatalog: true });
  const light = assets.list({ kind: 'model', light: true, limit: 96 }).items;
  assert.ok(light.length >= 2 && light.every((m) => m.triangles <= LOW_GPU_TRIANGLES && m.lowGpu));
  assert.deepEqual(light.map((m) => m.triangles), [...light.map((m) => m.triangles)].sort((a, b) => a - b));
  assert.ok(!assets.list({ kind: 'character', light: true, limit: 96 }).items.some((m) => m.id.endsWith('farmer-b2')), 'a 3,827-triangle character is not light');
  assert.ok(assets.list({ kind: 'character', light: true }).items.some((m) => m.id.startsWith('own:character/')), 'our own presets stay');
});
