/**
 * Lantern Tide — the ready-made models (polyfork, CC BY 4.0), loaded from
 * ./library/polyfork/ (loadModel falls back to polyfork's CDN), turned toon
 * (toonifyModel), with night lamps from polyfork's night maps. When the CDN is
 * out of reach (offline), the night maps below and a vertex-colour tint stand
 * in for params() and the knobbed module, so the game still plays and lights.
 */
import * as THREE from 'three';
import { loadModel, createAsset, params, applyNight, credits } from '../polyfork/index.js';
import { toonifyModel, remapVertexColors } from '../toonsea/toon.js';

export const IDS = {
  seaStack: 'sea-stack-369791',
  boulder: 'large-coastal-boulder-a2cab1',
  outcrop: 'rock-outcrop-158ac3',
  palm: 'palm-tree-a307da',
  sapling: 'palm-sapling-ef7ae4',
  pierDeck: 'pier-deck-section-7047d7',
  pierHead: 'pier-head-platform-63662b',
  pierRail: 'pier-rope-railing-616f5d',
  striped: 'striped-river-lighthouse-90d74d',
  mole: 'mole-lighthouse-c690b4',
  old: 'old-lighthouse-48ca6c',
  buoy: 'dive-marker-buoy-21beb7',
  hull: 'painted-rowing-boat-ca5c1a',
  sailor: 'pirate-deckhand-98a6e7'
};

/** Night maps (zone albedo → glow), as polyfork publishes them, for when params() can't be fetched. */
const NIGHT_FALLBACK = {
  [IDS.striped]: { night: { lens: { color: '#ffd98a', intensity: 1, albedo: '#dcc7a9' }, windowGlass: { color: '#ffcf8a', intensity: 0.45, albedo: '#417b90' } } },
  [IDS.mole]: { night: { lens: { color: '#e6eeff', intensity: 1.6, albedo: '#f8f6ef' } } },
  [IDS.old]: { night: { glass: { color: '#ffd98a', intensity: 1, albedo: '#d2cfbc' }, window: { color: '#ffc77a', intensity: 0.45, albedo: '#3f4c58' } } }
};

/** Lighthouse looks: model, height in metres, and a tint so no two islands match. */
export const LIGHTHOUSE_LOOKS = {
  striped: { id: IDS.striped, height: 15, tint: [] },
  'striped-teal': { id: IDS.striped, height: 14, tint: [['#b35c3e', '#2e6b6e']] },
  mole: { id: IDS.mole, height: 11.5, tint: [] },
  'mole-red': { id: IDS.mole, height: 11, tint: [['#4678a8', '#a8463c']] },
  old: { id: IDS.old, height: 17, tint: [] },
  'old-green': { id: IDS.old, height: 16, tint: [['#8f2f33', '#2f5d45']] }
};

const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);

async function nightParams(id) {
  try {
    const p = await withTimeout(params(id), 2500);
    if (p?.night && Object.keys(p.night).length) return p;
  } catch {
    /* offline */
  }
  return NIGHT_FALLBACK[id] ?? { night: {} };
}

/** Where a model's night zones sit (average of their vertices, model space), or null. */
function lampPoint(object, nightJson) {
  const zones = Object.values(nightJson.night ?? {}).filter((z) => z.albedo && (z.intensity ?? 1) >= 0.9).map((z) => new THREE.Color(z.albedo));
  if (!zones.length) return null;
  const sum = new THREE.Vector3();
  let n = 0;
  const v = new THREE.Vector3();
  object.updateMatrixWorld(true);
  object.traverse((o) => {
    const c = o.isMesh && o.geometry.attributes.color;
    if (!c) return;
    const p = o.geometry.attributes.position;
    for (let i = 0; i < c.count; i++) {
      if (zones.some((z) => Math.abs(z.r - c.getX(i)) + Math.abs(z.g - c.getY(i)) + Math.abs(z.b - c.getZ(i)) < 0.05)) {
        sum.add(v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld));
        n++;
      }
    }
  });
  return n ? sum.divideScalar(n) : null;
}

/**
 * A lighthouse ready to place: toon, its night zones on a dimmer, and the lamp point.
 * @returns {{ object, night: { setAmount }, lamp: THREE.Vector3, height }}
 */
export async function makeLighthouse(look) {
  const L = LIGHTHOUSE_LOOKS[look] ?? LIGHTHOUSE_LOOKS.striped;
  const { object } = await loadModel(L.id, { height: L.height });
  // clones share geometry: give this copy its own before tinting it
  object.traverse((o) => o.isMesh && (o.geometry = o.geometry.clone()));
  if (L.tint.length) remapVertexColors(object, L.tint, 0.12);
  const nj = await nightParams(L.id);
  const night = applyNight(object, nj, 0);
  toonifyModel(object, { rim: 0.2 });
  const lamp = lampPoint(object, nj) ?? new THREE.Vector3(0, L.height * 0.8, 0);
  return { object, night, lamp, height: L.height, id: L.id };
}

/**
 * The boat's hull: polyfork's painted rowing boat, recoloured cream / teal /
 * brick, oars off, scaled to a 5.4 m catboat. Tries the knobbed module first
 * (online); otherwise the GLB with its colours remapped.
 */
export async function makeHull(length = 5.4) {
  const knobs = { hull: '#f2e7cf', band: '#2d5f63', accent: '#8e3b26', wood: '#b98a55', oars: 'none', whitewash: 0.1 };
  let object = null;
  let source = 'module';
  try {
    object = await withTimeout(createAsset(IDS.hull, knobs), 3500);
  } catch {
    source = 'glb';
    ({ object } = await loadModel(IDS.hull));
    object.traverse((o) => o.isMesh && (o.geometry = o.geometry.clone()));
    object.traverse((o) => {
      if (/oar/i.test(o.name)) o.visible = false;
    });
    remapVertexColors(object, [['#4678a8', knobs.band], ['#4e1a1e', knobs.accent], ['#eceae3', knobs.hull]], 0.14);
  }
  const box = new THREE.Box3().setFromObject(object);
  const size = box.getSize(new THREE.Vector3());
  object.scale.multiplyScalar(length / size.z);
  object.rotation.y = Math.PI; // polyfork bows face +Z; the boat's bow is -Z
  toonifyModel(object, { rim: 0.22 });
  const box2 = new THREE.Box3().setFromObject(object);
  return { object, source, gunwale: box2.max.y, keel: box2.min.y, beam: box2.max.x - box2.min.x, length };
}

/** Load every model the game shows (in parallel); any that fails is null. */
export async function loadModels() {
  const one = (id, opt = {}) => loadModel(id, opt).then((m) => m.object).catch((e) => (console.warn(e.message), null));
  const [seaStack, boulder, outcrop, palm, sapling, pierDeck, pierHead, pierRail, buoy] = await Promise.all([
    one(IDS.seaStack), one(IDS.boulder), one(IDS.outcrop), one(IDS.palm), one(IDS.sapling), one(IDS.pierDeck), one(IDS.pierHead), one(IDS.pierRail), one(IDS.buoy)
  ]);
  return { seaStack, boulder, outcrop, palm, sapling, pierDeck, pierHead, pierRail, buoy };
}

/** Credit lines for every model shown. */
export async function modelCredits() {
  try {
    return await credits(Object.values(IDS));
  } catch {
    return [];
  }
}
