import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import * as THREE from 'three';
import { buildCatalog, CATALOG_FILE } from '../../scripts/viz3d-catalog.mjs';
import * as viz from '../../src/shared/viz3d/index.js';

test('viz3d catalog: the committed file matches the vendored 3dviz records', () => {
  assert.equal(readFileSync(CATALOG_FILE, 'utf8'), buildCatalog(), 'stale: run node scripts/viz3d-catalog.mjs');
});

test('viz3d listKits: 22 kits in five groups, every module and GLB on disk', () => {
  const kits = viz.listKits();
  assert.equal(kits.length, 22);
  assert.deepEqual([...new Set(kits.map((k) => k.group))].sort(), ['buildings', 'creatures', 'gltf', 'nature', 'props']);
  for (const k of viz.KITS) {
    assert.ok(existsSync(k.module), k.module);
    if (k.tiers.T3) assert.ok(existsSync(k.tiers.T3.glb) && existsSync(k.tiers.T3.module), k.id);
  }
  assert.deepEqual(viz.listKits({ group: 'nature' }).map((k) => k.id), ['reeds', 'rock-cluster', 'tree-conifer', 'tree-round']);
  assert.deepEqual(viz.listKits({ tier: 'T3' }).map((k) => k.id), ['iron-lantern', 'stone-guildhall', 'timber-cottage', 'watermill']);
  assert.ok(viz.listKits({ look: 'night-lantern' }).some((k) => k.id === 'lantern-post'));
  assert.ok(viz.listKits({ query: 'cottage' }).some((k) => k.id === 'timber-cottage'));
  assert.equal(viz.kitInfo('knowledge.blueprint-well').id, 'well');
  assert.throws(() => viz.kitInfo('spaceship'));
});

test('viz3d loadKit: every kit has a loader whose module exports its factory', async () => {
  for (const k of viz.KITS) {
    const mod = await viz.loadKit(k.id);
    assert.equal(typeof mod[k.factory], 'function', k.id);
    if (k.tiers.T3) assert.equal(typeof (await viz.loadKit(k.id, { tier: 'T3' })).create, 'function', `${k.id} T3`);
  }
});

test('viz3d buildKit: T0 blockout and T1 modules build in node with sockets and colliders', async () => {
  const box = await viz.buildKit('timber-cottage', {}, { tier: 'T0' });
  assert.equal(box.info.tier, 'T0');
  const cottage = await viz.buildKit('timber-cottage', { width: 5, seed: 3 });
  assert.ok(cottage.group.isGroup && viz.triangleCount(cottage.group) > 1000);
  assert.ok(cottage.sockets.some((s) => s.name === 'door'));
  assert.ok(cottage.colliders.length > 0);
  const mill = await viz.buildKit('watermill');
  assert.equal(mill.animate(0), false);
  assert.equal(mill.animate(0.1), true);
  await assert.rejects(viz.buildKit('crate', {}, { tier: 'T3' }));
});

test('viz3d lookFor: a style record becomes plain numbers', () => {
  const low = viz.lookFor('low-poly');
  assert.equal(low.id, 'knowledge.style-low-poly');
  assert.equal(low.toneMapping.mode, 'ACESFilmic');
  assert.equal(low.toneMapping.exposure, 1.05);
  assert.equal(low.toneMapping.constant, THREE.ACESFilmicToneMapping);
  assert.deepEqual(low.fog, { type: 'FogExp2', color: '#cfe7f2', density: 0.012 });
  const key = low.lights.find((l) => l.role === 'key');
  assert.equal(key.type, 'DirectionalLight');
  assert.equal(key.elevationDeg, 55);
  assert.equal(key.azimuthDeg, 300);
  assert.equal(low.lights.some((l) => l.role === 'rim'), false, 'rim "none" is dropped');
  assert.deepEqual(viz.cameraLimits('low-poly'), { minPolarDeg: 50, maxPolarDeg: 85, minDist: 3, maxDist: 26 });
  assert.equal(viz.lookFor('minimalist').fog, null);
  assert.equal(viz.lookFor('scientific-encoding').lights.length, 0);
  assert.equal(viz.lookFor('neon-noir-rain').toneMapping.constant, THREE.AgXToneMapping);
  assert.equal(viz.lookFor('dark-studio-product').environment.type, 'RoomEnvironment');
  assert.equal(viz.lookFor('night-lantern').practicals[0].type, 'PointLight');
  assert.equal(viz.lookFor('knowledge.lighting-mood-dusk-golden-hour').id, viz.lookFor('dusk-golden-hour').id);
  assert.throws(() => viz.lookFor('no-such-look'));
  assert.ok(viz.listLooks().length >= 40);
  assert.ok(viz.listLooks({ kind: 'lighting-profile' }).every((l) => l.id.includes('lighting-mood')));
  const post = viz.postOptionsFor('dusk-golden-hour');
  assert.equal(typeof post.bloom.threshold, 'number');
  assert.equal(typeof post.vignette, 'number');
});

test('viz3d applyLook: sets tone mapping, fog and lights, and dispose() restores the scene', () => {
  const renderer = { toneMapping: THREE.NoToneMapping, toneMappingExposure: 1, shadowMap: {}, outputColorSpace: THREE.SRGBColorSpace };
  const scene = new THREE.Scene();
  const applied = viz.applyLook(renderer, scene, 'dusk-golden-hour');
  assert.equal(renderer.toneMapping, THREE.ACESFilmicToneMapping);
  assert.equal(renderer.toneMappingExposure, 0.9);
  assert.ok(scene.fog?.isFogExp2);
  assert.ok(applied.lights.key.isDirectionalLight && applied.lights.key.castShadow);
  assert.ok(applied.lights.key.position.y > 0, 'key above the horizon');
  assert.equal(renderer.shadowMap.enabled, true);
  applied.dispose();
  assert.equal(renderer.toneMapping, THREE.NoToneMapping);
  assert.equal(scene.fog, null);
  assert.equal(scene.children.length, 0);
});

test('viz3d CHECKLISTS: 17 visual review prompts and 10 per-frame checks, as data', () => {
  assert.equal(viz.CHECKLISTS.visual.length, 17);
  assert.deepEqual(viz.CHECKLISTS.visual.map((c) => c.n), Array.from({ length: 17 }, (_, i) => i + 1));
  assert.equal(viz.CHECKLISTS.frame.length, 10);
  assert.ok(viz.CHECKLISTS.frameViews.length >= 4);
  for (const c of viz.inspectionPrompts()) assert.ok(c.title && c.text.length > 20 && c.group, JSON.stringify(c));
});
