// createBird(species, options): a whole bird on the generic avian rig — body
// loft, bare parts, eyes and every feather, skinned to one skeleton that the
// movement controllers drive through bird.pose.
//
//   const bird = createBird('robin', { lod: 'hero' });
//   scene.add(bird.root);
//   const fc = createFlightController(bird);  fc.perchAt(perch);  …  fc.update(dt);
//
// Options:
//   lod      'hero' | 'mid' | 'far' (the LOD shown first)
//   lods     LODs to build (default [lod]); bird.setLod(name) switches among them
//   quality  'high' | 'low' (low: smaller atlas tiles, fewer contour feathers)
//   atlas    reuse a feather atlas (birds of one species in a flock share one)
//   shadows  cast shadows (default true)
//   flash    iridescence gain (1)
//   plumage  'lab' (default): the hero LOD wears Feather Lab's coat (coat.js + plumageMaterial.js:
//            odometer rows, gorget arcs, fuzz shells, per-barb glints, barb-level alpha cut,
//            the folded wing as feathers on the body); 'atlas': the cheaper atlas cards
//            (plumage.js) at every LOD (the GLB exporter bakes these). mid/far are always atlas.
//   coverage true (default): the coat's barbs are cut by alpha-to-coverage, which needs a
//            multisampled target (an antialiased canvas or a render target with samples);
//            false: alpha-tested outlines for a scene that has no multisampling.
import * as THREE from 'three';
import { resolveSpecies } from './species.js';
import { clamp } from './math.js';
import { createRig, createPose, applyPose, setBindAngles } from './rig.js';
import { buildBodyGeometry, buildEyeGeometry, createEyeMaterial, lookColours } from './body.js';
import { createPlumage, plumageTiles } from './plumage.js';
import { createFeatherAtlas } from './feather.js';
import { createPlumageMaterial, applyPlumage } from './iridescence.js';
import { buildCoat } from './coat.js';
import { createCoatMaterial, createCoatDepthMaterial } from './plumageMaterial.js';

const atlasCache = new Map();

/** A species' feather atlas (cached per species and tile size). */
export function speciesAtlas(species, rig, { tileW = 128, tileH = 512 } = {}) {
  const key = `${species.id}:${tileW}x${tileH}`;
  if (!atlasCache.has(key)) atlasCache.set(key, createFeatherAtlas(plumageTiles(species, rig), { tileW, tileH }));
  return atlasCache.get(key);
}

const lodCache = new Map();

export function createBird(speciesIn, options = {}) {
  const sp = resolveSpecies(speciesIn);
  const { lod = 'hero', quality = 'high', shadows = true, flash = 1, plumage = 'lab', coverage = true } = options;
  const lods = options.lods ?? [lod];
  const rig = createRig(sp);
  setBindAngles(rig, 'spread');
  const tile = quality === 'low' ? { tileW: 64, tileH: 256 } : { tileW: 128, tileH: 512 };
  const atlas = options.atlas ?? speciesAtlas(sp, rig, tile);
  const root = new THREE.Group();
  root.name = `Bird: ${sp.name}`;
  root.add(rig.root);
  rig.root.userData.isBirdRoot = true;

  const featherMat = createPlumageMaterial({ map: atlas.texture, flash });
  // (both sides, as the lab's skin: through the throat hole, between the throat feathers, the
  // inside of the neck shows its own plumage colour, not black)
  const bodyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0, side: THREE.DoubleSide });
  bodyMat.name = 'Skin and bare parts';
  applyPlumage(bodyMat, { flash, fluff: false, rim: 1.2, specular: 0.55, scales: true, bare: true, key: 'bird-body-v3' });
  // the eye: Feather Lab's wet black bead (clearcoat over a dark base) with one sharp catch-light
  const eyeMat = createEyeMaterial(sp);

  const bound = new THREE.Sphere(new THREE.Vector3(), Math.max(sp.size.span, sp.size.length) * 0.75);
  const meshes = {};
  const bindIdentity = new THREE.Matrix4();
  const skinned = (geometry, material, name) => {
    const m = new THREE.SkinnedMesh(geometry, material);
    m.name = name;
    m.bind(rig.skeleton, bindIdentity);
    m.boundingSphere = bound.clone();
    m.castShadow = shadows;
    m.receiveShadow = true;
    m.frustumCulled = true;
    root.add(m);
    return m;
  };
  const densityK = { high: 1, low: 0.75 }[quality] ?? 1;
  let coat = null;
  for (const L of lods) {
    const lab = L === 'hero' && plumage === 'lab';
    const key = `${sp.id}:${L}:${tile.tileW}:${densityK}${lab ? ':coat' : ''}`;
    let geos = lodCache.get(key);
    if (!geos) {
      if (lab) {
        // the hero coat: Feather Lab's layout and material (coat.js); low quality: bigger feathers, thinner fuzz
        const c = buildCoat(rig, { atlas, density: densityK, fuzz: quality === 'low' ? { layers: 2, rings: 80, segs: 56 } : {} });
        geos = { body: buildBodyGeometry(rig, { lod: L, armTubes: false, throatHole: [c.loft.toKit(4.3), c.loft.toKit(9.0)] }), feathers: c.feathers, fuzz: c.fuzz, eyes: buildEyeGeometry(rig, { lod: L }), coat: { unit: 1 / c.unit, wing: c.wing, counts: c.counts } };
      } else {
        geos = {
          body: buildBodyGeometry(rig, { lod: L }),
          feathers: createPlumage(rig, { lod: L, atlas, density: densityK }).geometry,
          eyes: buildEyeGeometry(rig, { lod: L }),
        };
      }
      if (options.cache !== false) lodCache.set(key, geos);
    }
    if (lab) {
      coat ??= createCoat(geos.coat, atlas, coverage);
      meshes[L] = {
        body: skinned(geos.body, bodyMat, `${sp.id}.body.${L}`),
        feathers: skinned(geos.feathers, coat.material, `${sp.id}.feathers.${L}`),
        fuzz: skinned(geos.fuzz, coat.material, `${sp.id}.fuzz.${L}`),
        eyes: skinned(geos.eyes, eyeMat, `${sp.id}.eyes.${L}`),
      };
      meshes[L].feathers.customDepthMaterial = coat.depth;
      // (the fuzz is hair over the coat: it receives shadows but casts none)
      meshes[L].fuzz.castShadow = false;
      meshes[L].feathers.userData.counts = geos.coat.counts;
    } else {
      meshes[L] = {
        body: skinned(geos.body, bodyMat, `${sp.id}.body.${L}`),
        feathers: skinned(geos.feathers, featherMat, `${sp.id}.feathers.${L}`),
        eyes: skinned(geos.eyes, eyeMat, `${sp.id}.eyes.${L}`),
      };
    }
    meshes[L].eyes.castShadow = false;
  }
  let current = lods.includes(lod) ? lod : lods[0];
  const setLod = (name) => {
    if (!meshes[name]) return false;
    current = name;
    for (const [k, m] of Object.entries(meshes)) for (const mesh of Object.values(m)) mesh.visible = k === name;
    return true;
  };
  setLod(current);

  const pose = createPose();
  const uniforms = featherMat.userData.plumage;
  const coatU = coat?.uniforms ?? null;
  const blur = createWingBlur(sp, rig);
  rig.bones.chest.add(blur.group);

  const bird = {
    species: sp,
    root,
    rig,
    pose,
    atlas,
    meshes,
    materials: { feathers: featherMat, coat: coat?.material ?? null, body: bodyMat, eyes: eyeMat, blur: blur.material },
    uniforms,
    /** the hero coat's uniforms (plumageMaterial.js): uFlash, uGlint are free to tune; the rest follow the pose */
    coatUniforms: coatU,
    blur,
    get lod() {
      return current;
    },
    setLod,
    /** Write the pose into the bones (controllers call this after they set the pose). */
    applyPose() {
      applyPose(rig, pose);
      uniforms.uFluff.value = pose.fluff;
      if (coatU) coatPose(coatU, pose);
      blur.update(pose);
    },
    /** Body length × some, for cameras: the bird's size in metres. */
    size: Math.max(sp.size.length, sp.size.span * 0.6),
    /** World-space head position. */
    headPosition(out = new THREE.Vector3()) {
      // (the head bone pivots at the back of the skull: report the middle of the head)
      const h = rig.bones.head;
      h.updateWorldMatrix(true, false);
      return out.copy(rig.headCentre).sub(h.userData.bind).applyMatrix4(h.matrixWorld);
    },
    dispose() {
      for (const m of Object.values(meshes)) for (const mesh of Object.values(m)) root.remove(mesh);
      featherMat.dispose();
      coat?.material.dispose();
      coat?.depth.dispose();
      bodyMat.dispose();
      eyeMat.map?.dispose();
      eyeMat.dispose();
      blur.dispose();
    },
  };
  // a resting pose to start from
  pose.legs.mode = 'tuck';
  bird.applyPose();
  return bird;
}

/** The hero coat's material and shadow material, its resting-wing frame set once. */
function createCoat(info, atlas, coverage) {
  const { material, uniforms } = createCoatMaterial({ atlas, coverage, unit: info.unit });
  uniforms.uWingPivot.value.copy(info.wing.pivot);
  uniforms.uWingSpan.value.copy(info.wing.span);
  uniforms.uWingChord.value.copy(info.wing.chord);
  return { material, uniforms, depth: createCoatDepthMaterial(uniforms) };
}

/**
 * The pose, as the coat's shader reads it. Each wing: folded (fold ≥ .98) the resting wing
 * shows, feathers on the body; as it opens (by fold .78) the real wing grows out of the body
 * and the resting one sinks into it — the swap happens while the bone wing still lies
 * against the flank. A wing flick or a preen (pose lift) lifts the resting wing's feathers
 * and swings it a little off the flank.
 */
export function coatPose(u, pose) {
  const spread = (w) => clamp((0.98 - w.fold) / 0.2, 0, 1);
  u.uFluff.value = pose.fluff * 0.35;
  // a calling bird's throat swells: the coat's lift wave along the body (0 bill … 7 tail root),
  // strongest over the throat and the front of the neck
  const th = clamp(pose.throat ?? 0, 0, 1.5) * 0.34;
  const L = u.uLift?.value;
  if (L) { L[0] = th * 0.25; L[1] = th; L[2] = th * 0.7; L[3] = th * 0.15; L[4] = L[5] = L[6] = L[7] = 0; }
  u.uWingSpread.value.set(spread(pose.wingL), spread(pose.wingR));
  const lL = Math.max(0, pose.wingL.lift), lR = Math.max(0, pose.wingR.lift);
  u.uWingLift.value.set(lL, lR);
  u.uWingOut.value.set(lL * 0.6, 0, lR * 0.6, 0);
}

/**
 * Hummingbird wings beat ~40–50 Hz: a 60 fps frame can't show them, so they are
 * drawn as a blur fan over the stroke (densest at the turning points, where the
 * wing slows) while the blades themselves strobe slowly. Small passerines can
 * use it at low opacity too.
 */
function createWingBlur(sp, rig) {
  const group = new THREE.Group();
  group.name = 'wing blur';
  const cols = lookColours(sp);
  const c = cols['wing.primary']?.colour ?? [0.2, 0.2, 0.2];
  const material = new THREE.MeshBasicMaterial({ color: new THREE.Color(c[0] * 1.4, c[1] * 1.4, c[2] * 1.4), transparent: true, vertexColors: true, side: THREE.DoubleSide, depthWrite: false, opacity: 0.0 });
  material.name = 'Wing blur';
  const meshes = {};
  const chest = rig.bones.chest.userData.bind;
  for (const S of ['L', 'R']) {
    const side = S === 'L' ? 1 : -1;
    const geo = new THREE.BufferGeometry();
    const W = rig.wings[S];
    const sh = W.shoulder.clone().sub(chest);
    const span = W.lengths.humerus + W.lengths.ulna + W.lengths.manus + W.primaries[W.primaries.length - 1].userData.feather.length * 0.92;
    const pos = [], col = [], idx = [];
    const nA = 24, nR = 5;
    for (let i = 0; i <= nA; i++) {
      const x = (i / nA) * 2 - 1;
      // a wing slows at each end of the stroke: it is there longer, the blur is denser
      const dwell = Math.min(2.2, 1 / Math.sqrt(Math.max(0.04, 1 - x * x)));
      for (let j = 0; j <= nR; j++) {
        const r = 0.22 + 0.78 * (j / nR);
        pos.push(sh.x + side * r * span, sh.y, sh.z + x * 0.001);
        const a = 0.12 * dwell * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, r * 1.05)));
        col.push(1, 1, 1, Math.min(0.55, a));
      }
    }
    for (let i = 0; i < nA; i++) for (let j = 0; j < nR; j++) {
      const a = i * (nR + 1) + j;
      idx.push(a, a + 1, a + nR + 1, a + 1, a + nR + 2, a + nR + 1);
    }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
    geo.setIndex(idx);
    geo.userData = { nA, nR, sh, span, side };
    const m = new THREE.Mesh(geo, material);
    m.renderOrder = 2;
    m.visible = false;
    group.add(m);
    meshes[S] = m;
  }
  const q = new THREE.Quaternion(), v = new THREE.Vector3();
  return {
    group,
    material,
    meshes,
    amount: 0,
    /** Shape the fan to the stroke (sweep amplitude about strokeAxis) each frame. */
    update(pose) {
      const on = this.amount > 0.01;
      for (const S of ['L', 'R']) {
        const m = meshes[S];
        m.visible = on;
        if (!on) continue;
        const w = S === 'L' ? pose.wingL : pose.wingR;
        const g = m.geometry, d = g.userData, p = g.attributes.position;
        const amp = this.amp ?? 1;
        const axis = w.strokeAxis ?? v.set(0, 1, 0);
        for (let i = 0; i <= d.nA; i++) {
          const x = (i / d.nA) * 2 - 1;
          q.setFromAxisAngle(axis, x * amp * d.side * -1);
          for (let j = 0; j <= d.nR; j++) {
            const r = 0.22 + 0.78 * (j / d.nR);
            const k = i * (d.nR + 1) + j;
            v.set(d.side * r * d.span, 0, 0).applyQuaternion(q).add(d.sh);
            p.setXYZ(k, v.x, v.y, v.z);
          }
        }
        p.needsUpdate = true;
      }
      material.opacity = Math.min(1, this.amount);
    },
    dispose() {
      for (const m of Object.values(meshes)) m.geometry.dispose();
      material.dispose();
    },
  };
}
