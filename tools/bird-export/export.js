// Bakes the bird kit's species into standalone GLB files (dev tool:
// `npm run bird:export` with the dev server up; scripts/bird-export.mjs drives
// this page). Each GLB: one skinned bird on the generic avian rig, perched pose
// at rest (feet at the origin, facing +Z), MeshStandardMaterial with vertex
// colours and the feather atlas (alpha-tested), and animation clips sampled
// from the kit's controllers:
//   Perch      idle on a perch: breathing, glances, blinks, tail flicks (6 s)
//   Fly        its flight style in place (bounding birds: a burst and a bound)
//   Glide      wings held (soarers, owls, swallows, jays, parrots)
//   Hover      hummingbird / kingfisher hover in place
//   TakeOff    crouch, leap, first beats (root motion)
//   Land       approach, flare, feet forward, grip (root motion, ends on the perch)
// Structural colour can't travel in a stock glTF material: it is baked as a
// colour shift toward the head-on hue (catalog: iridescence note).
// window.birdExport.list() → ids; build(id) → { files: [{ path, base64 }], info }.
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { createBird, createFlightController, SPECIES_IDS, resolveSpecies, createFeather, plumageTiles, createFeatherAtlas } from '../../src/shared/birds/index.js';

const exporter = new GLTFExporter();
const params = new URLSearchParams(location.search);
const LOD = params.get('lod') || 'hero';
const TILE = params.get('tile') === 'high' ? 'high' : 'low';
const toBase64 = (buffer) => { let s = ''; const b = new Uint8Array(buffer); for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode.apply(null, b.subarray(i, i + 32768)); return btoa(s); };
async function canvasFile(canvas, path, type = 'image/png', quality = 0.9) {
  const blob = canvas.convertToBlob ? await canvas.convertToBlob({ type, quality }) : await new Promise((r) => canvas.toBlob(r, type, quality));
  return { path, base64: toBase64(await blob.arrayBuffer()) };
}

/** Bake the per-vertex structural colour into the vertex colour (a stock material can't do the lobe). */
function bakeIridescence(geo, amount = 0.45) {
  const iri = geo.attributes.aIri, col = geo.attributes.color;
  if (iri && col) {
    for (let i = 0; i < col.count; i++) {
      const k = Math.min(1, iri.getW(i) * amount);
      if (k <= 0) continue;
      // tint toward the head-on hue, keeping the luminance about where it was
      const r = col.getX(i), g = col.getY(i), b = col.getZ(i);
      const ir = iri.getX(i), ig = iri.getY(i), ib = iri.getZ(i);
      const lum = Math.max(1e-3, 0.2126 * ir + 0.7152 * ig + 0.0722 * ib);
      const s = Math.min(3, 0.6 / lum);
      col.setXYZ(i, r * (1 - k) + ir * s * k, g * (1 - k) + ig * s * k, b * (1 - k) + ib * s * k);
    }
  }
  // (aFeath drives the live body's feather pattern: a stock material can't draw it)
  for (const a of ['aIri', 'aIri2', 'aLift', 'aFeath']) geo.deleteAttribute(a);
  return geo;
}

function sampleClip(name, bird, fc, seconds, fps, step, { rootMotion = false, origin = null, inPlaceY = 0 } = {}) {
  const bones = bird.rig.list;
  const n = Math.max(2, Math.round(seconds * fps) + 1);
  const times = new Float32Array(n);
  const q = bones.map(() => new Float32Array(n * 4));
  const p = bones.map(() => new Float32Array(n * 3));
  const dt = 1 / fps;
  const o = origin ?? new THREE.Vector3();
  for (let f = 0; f < n; f++) {
    if (f > 0) step(dt, f);
    times[f] = f * dt;
    bones.forEach((b, i) => {
      if (b.name === 'root') {
        // the bird's own transform rides on the root bone (in place unless rootMotion)
        const pos = bird.root.position.clone().sub(o);
        if (!rootMotion) pos.set(0, inPlaceY, 0);
        p[i].set(pos.toArray(), f * 3);
        q[i].set(bird.root.quaternion.toArray(), f * 4);
      } else {
        q[i].set(b.quaternion.toArray(), f * 4);
        p[i].set(b.position.toArray(), f * 3);
      }
    });
  }
  const tracks = [];
  bones.forEach((b, i) => {
    // drop tracks that never move (most of the per-frame data on a still clip)
    const qa = q[i];
    let moves = false;
    for (let k = 4; k < qa.length && !moves; k++) if (Math.abs(qa[k] - qa[k % 4]) > 1e-4) moves = true;
    if (moves || b.name === 'root') tracks.push(new THREE.QuaternionKeyframeTrack(`${b.name}.quaternion`, times, qa));
    const pa = p[i];
    let pm = false;
    for (let k = 3; k < pa.length && !pm; k++) if (Math.abs(pa[k] - pa[k % 3]) > 1e-5) pm = true;
    if (pm || b.name === 'root') tracks.push(new THREE.VectorKeyframeTrack(`${b.name}.position`, times, pa));
  });
  return new THREE.AnimationClip(name, seconds, tracks);
}

async function build(id) {
  const sp = resolveSpecies(id);
  // (the stock-material bake: the atlas cards at every LOD — the hero coat's lab shader can't travel in a glTF)
  const bird = createBird(id, { lod: LOD, quality: TILE, cache: false, plumage: 'atlas' });
  const perch = { point: new THREE.Vector3(0, 0, 0), up: new THREE.Vector3(0, 1, 0), tangent: new THREE.Vector3(1, 0, 0), radius: sp.legs.toe * 0.55 };
  const fc = createFlightController(bird, { perch, seed: 7 });
  fc.perchAt(perch, { facing: -1 });
  const clips = [];
  const fps = sp.flight.hz > 12 ? 60 : 30;
  // Perch idle (pose settles first)
  for (let i = 0; i < 30; i++) fc.update(1 / 30);
  clips.push(sampleClip('Perch', bird, fc, 6, 15, (dt) => fc.update(dt), { rootMotion: true }));
  // flight clips play in place, a little above the perch
  const airY = bird.root.position.y + sp.size.length * 0.4;
  // TakeOff (root motion from the perch)
  fc.perchAt(perch, { facing: -1 });
  fc.update(1 / 60);
  fc.takeOff({ toward: new THREE.Vector3(0, 0, 1), climb: 0.5 });
  fc.follow((t, out) => out.set(0, 3 + t, 20 + t * 10));
  clips.push(sampleClip('TakeOff', bird, fc, 0.9, 30, (dt) => fc.update(dt), { rootMotion: true }));
  // Fly: in place, level, a few beats (bounding: a whole burst and its bound)
  for (let i = 0; i < 60; i++) fc.update(1 / 60);
  const flySeconds = sp.flight.style === 'bounding' ? 1.4 : sp.flight.style === 'hover' ? 0.5 : Math.min(3, Math.max(0.8, 3 / sp.flight.hz));
  fc.follow((t, out) => out.set(bird.root.position.x, bird.root.position.y, bird.root.position.z + 50));
  clips.push(sampleClip('Fly', bird, fc, flySeconds, fps, (dt) => fc.update(dt), { inPlaceY: airY }));
  // Glide: the held wing (birds that glide)
  if (sp.flight.style !== 'hover' && sp.flight.style !== 'direct') {
    const P = bird.pose;
    clips.push(sampleClip('Glide', bird, fc, 1, 10, () => {
      fc.update(0);
      for (const w of [P.wingL, P.wingR]) { w.elev = (sp.flight.style === 'soar' ? 6 : 3) * Math.PI / 180; w.fold = sp.flight.style === 'flapGlide' ? 0.2 : sp.flight.style === 'bounding' ? 0.97 : 0.05; w.sweep = sp.flight.style === 'flapGlide' ? 0.38 : 0.05; w.twist = 0; w.fan = sp.flight.style === 'soar' ? 1.15 : 0.5; }
      bird.applyPose();
    }, { inPlaceY: airY }));
  }
  // Hover in place
  if (sp.flight.hover) {
    fc.hover(bird.root.position.clone(), bird.root.position.clone().add(new THREE.Vector3(0, 0, 5)));
    for (let i = 0; i < 30; i++) fc.update(1 / 60);
    clips.push(sampleClip('Hover', bird, fc, sp.flight.style === 'hover' ? 0.5 : 1, 60, (dt) => fc.update(dt), { inPlaceY: airY }));
  }
  // Land: come in from behind and above, flare, grip; ends perched at the origin
  fc.follow(null);
  const start = new THREE.Vector3(0, Math.max(0.6, sp.size.span * 0.8), -Math.max(2.5, sp.size.span * 3));
  fc.setPosition(start);
  fc.turnTo(0);
  fc.vel.set(0, -0.3, sp.flight.cruise * 0.6);
  fc.land(perch, { facing: -1 });
  let landT = 0;
  const landClip = sampleClip('Land', bird, fc, 3.5, 30, (dt) => { fc.update(dt); landT += dt; }, { rootMotion: true });
  clips.push(landClip);
  // rest pose: perched (the clips animate from it)
  fc.perchAt(perch, { facing: -1 });
  for (let i = 0; i < 20; i++) fc.update(1 / 30);
  bird.pose.blink = 0;
  bird.applyPose();
  // export tree: the root bone carries the bird's transform; no blur fans
  bird.blur.group.parent?.remove(bird.blur.group);
  const rootBone = bird.rig.root;
  rootBone.position.copy(bird.root.position);
  rootBone.quaternion.copy(bird.root.quaternion);
  bird.root.position.set(0, 0, 0);
  bird.root.quaternion.identity();
  bird.root.updateMatrixWorld(true);
  const lod = bird.meshes[LOD];
  for (const [k, m] of Object.entries(lod)) {
    m.geometry = bakeIridescence(m.geometry.clone(), k === 'feathers' ? 0.5 : 0.35);
    // (the live eye is a clearcoat bead with a shader iris and catch-light; the GLB keeps a stock
    // glossy material over its painted iris. The bare-part shading tags are live-only too)
    if (k === 'eyes') m.material = new THREE.MeshStandardMaterial({ map: m.material.map, roughness: 0.12, metalness: 0 });
    else m.material = m.material.clone();
    if (m.geometry.getAttribute('aBare')) m.geometry.deleteAttribute('aBare');
    m.material.onBeforeCompile = () => {};
    m.material.name = k === 'feathers' ? 'Feathers' : k === 'eyes' ? 'Eyes' : 'Skin and bill';
    // matte: the live material damps feather specular in its shader patch; a stock one can't,
    // so the GLB carries the roughness instead (no grey sheen over the plumage)
    if (k !== 'eyes') m.material.roughness = 1;
    m.name = `${sp.name} ${k}`;
  }
  lod.feathers.material.alphaTest = 0.42;
  lod.feathers.material.side = THREE.DoubleSide;
  bird.root.name = sp.name;
  const glb = await exporter.parseAsync(bird.root, { binary: true, animations: clips, onlyVisible: true, includeCustomExtensions: false });
  const geo = lod.feathers.geometry;
  const tris = Object.values(lod).reduce((n, m) => n + (m.geometry.index ? m.geometry.index.count / 3 : 0), 0);
  return {
    files: [{ path: `${id}.glb`, base64: toBase64(glb) }],
    info: {
      species: sp.name, latin: sp.latin, bytes: glb.byteLength, triangles: Math.round(tris), vertices: Object.values(lod).reduce((n, m) => n + m.geometry.attributes.position.count, 0),
      bones: bird.rig.list.length, lod: LOD, perchRadius: +perch.radius.toFixed(4), atlas: `${bird.atlas.size[0]}×${bird.atlas.size[1]}`,
      clips: clips.map((c) => ({ name: c.name, seconds: +c.duration.toFixed(2), tracks: c.tracks.length })),
      size: { length: sp.size.length, span: sp.size.span, mass: sp.size.mass }, wingbeatHz: +sp.flight.hz.toFixed(1), flight: sp.flight.style,
      iridescent: Object.values(sp.plumage.looks).some((l) => l.iridescence) ? 'baked as a colour shift toward the head-on hue; for the live lobe use createBird() (applyPlumage)' : null,
      featherVertices: geo.attributes.position.count,
    },
  };
}

/** Feather textures: each species' atlas (PNG, alpha) and one showcase feather per wing group. */
async function textures(id) {
  const sp = resolveSpecies(id);
  const bird = createBird(id, { lod: 'far', quality: 'high', cache: false });
  const files = [await canvasFile(bird.atlas.canvas, `textures/${id}-atlas.png`)];
  const info = { atlas: `textures/${id}-atlas.png`, tiles: Object.fromEntries(Object.entries(bird.atlas.tiles).map(([k, t]) => [k, { rect: t.rect.map((x) => +x.toFixed(5)), type: t.spec.type, lengthM: +t.spec.length.toFixed(4) }])) };
  const tiles = plumageTiles(sp, bird.rig);
  for (const name of ['wing.primary', 'tail.central']) {
    const f = createFeather(tiles[name], { resolution: 128 });
    files.push(await canvasFile(f.userData.texture.image, `textures/${id}-${name.replace('.', '-')}.png`));
    info[name] = `textures/${id}-${name.replace('.', '-')}.png`;
  }
  return { files, info };
}

window.birdExport = { list: () => [...SPECIES_IDS], build, textures, lod: LOD };
document.getElementById('status').textContent = 'ready';
