// The animals: two bears that patrol between their cave on the mountain, the
// river bank and the lake shore, and three rabbits that hop between the trees.
// Clay-built like everything else here — body blobs, sphere heads, ear cones —
// with a walk bob and a hop arc; `ground` maps world x/z to the island's
// surface height so they stay on the terraces.

import * as THREE from 'three';

const FUR = 0x6a4326, FUR_DARK = 0x4a2e1a, RABBIT = 0xb9a894, RABBIT_BELLY = 0xe8ded0;

function bear(scale = 1) {
  const g = new THREE.Group();
  const fur = new THREE.MeshStandardMaterial({ color: FUR, flatShading: true, roughness: 0.95 });
  const dark = new THREE.MeshStandardMaterial({ color: FUR_DARK, flatShading: true, roughness: 0.95 });
  const body = new THREE.Mesh(new THREE.IcosahedronGeometry(0.85, 1), fur);
  body.scale.set(1.25, 0.95, 0.9);
  body.position.y = 1.05;
  const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 1), fur);
  head.position.set(0.95, 1.5, 0);
  const snout = new THREE.Mesh(new THREE.IcosahedronGeometry(0.24, 1), dark);
  snout.position.set(1.35, 1.38, 0);
  const earL = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.3, 6), fur);
  earL.position.set(0.85, 1.95, 0.3);
  const earR = earL.clone(); earR.position.z = -0.3;
  const legs = [];
  for (const [lx, lz] of [[0.6, 0.42], [0.6, -0.42], [-0.6, 0.42], [-0.6, -0.42]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.8, 7), dark);
    leg.position.set(lx, 0.4, lz);
    leg.castShadow = true;
    legs.push(leg);
    g.add(leg);
  }
  body.castShadow = head.castShadow = true;
  g.add(body, head, snout, earL, earR);
  g.scale.setScalar(scale);
  return { group: g, legs, body };
}

function rabbit(scale = 1) {
  const g = new THREE.Group();
  const fur = new THREE.MeshStandardMaterial({ color: RABBIT, flatShading: true, roughness: 0.95 });
  const belly = new THREE.MeshStandardMaterial({ color: RABBIT_BELLY, flatShading: true, roughness: 0.95 });
  const body = new THREE.Mesh(new THREE.IcosahedronGeometry(0.4, 1), fur);
  body.scale.set(1.2, 0.9, 0.9);
  body.position.y = 0.42;
  const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.26, 1), fur);
  head.position.set(0.42, 0.62, 0);
  const earL = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.42, 6), belly);
  earL.position.set(0.34, 1.0, 0.12);
  const earR = earL.clone(); earR.position.z = -0.12;
  const tail = new THREE.Mesh(new THREE.IcosahedronGeometry(0.14, 1), belly);
  tail.position.set(-0.45, 0.45, 0);
  body.castShadow = head.castShadow = true;
  g.add(body, head, earL, earR, tail);
  g.scale.setScalar(scale);
  return { group: g };
}

export function createAnimals(scene, ground) {
  const group = new THREE.Group();
  scene.add(group);
  const walkers = [];

  const add = (rig, path, speed, hop) => {
    group.add(rig.group);
    walkers.push({
      rig, path, speed, hop,
      at: 0, t: 0, wait: 1 + Math.random() * 2, started: false,
      from: new THREE.Vector3(), to: new THREE.Vector3(),
    });
    const p = path[0];
    rig.group.position.set(p[0], ground(p[0], p[1]), p[1]);
  };

  const caveMouth = [-4.2, 1.4];
  const riverBank = [1.5, 0.5];
  const lakeShore = [7.5, 3.0];
  const meadow = [-1.5, 6.5];

  add(bear(1.0), [caveMouth, riverBank, meadow, caveMouth], 1.5, false);
  add(bear(0.8), [lakeShore, meadow, riverBank, lakeShore], 1.2, false);
  add(rabbit(0.9), [meadow, riverBank, caveMouth], 2.6, true);
  add(rabbit(0.8), [lakeShore, meadow], 2.4, true);
  add(rabbit(0.85), [riverBank, lakeShore, meadow], 2.8, true);

  const a = new THREE.Vector3(), b = new THREE.Vector3();
  return {
    group,
    update(dt, time) {
      for (const w of walkers) {
        const r = w.rig;
        if (w.wait > 0) {
          w.wait -= dt;
          // idle sway so they are never statues
          r.group.rotation.z = Math.sin(time * 1.4 + w.at) * 0.03;
          continue;
        }
        const pa = w.path[w.at], pb = w.path[(w.at + 1) % w.path.length];
        if (!w.started) {
          w.from.set(pa[0], 0, pa[1]); w.to.set(pb[0], 0, pb[1]);
          w.started = true;
        }
        w.t += dt * w.speed / Math.max(0.001, w.from.distanceTo(w.to));
        if (w.t >= 1) {
          w.at = (w.at + 1) % w.path.length;
          w.t = 0;
          w.started = false;
          w.wait = 1.5 + Math.random() * 3;
          const p = w.path[w.at];
          r.group.position.set(p[0], ground(p[0], p[1]), p[1]);
          continue;
        }
        a.copy(w.from); b.copy(w.to);
        const x = a.x + (b.x - a.x) * w.t, z = a.z + (b.z - a.z) * w.t;
        let y = ground(x, z);
        if (w.hop) y += Math.abs(Math.sin(w.t * Math.PI * 3)) * 0.5;
        r.group.position.set(x, y, z);
        r.group.rotation.y = Math.atan2(-(b.z - a.z), b.x - a.x);
        r.group.rotation.z = w.hop ? Math.sin(w.t * Math.PI * 6) * 0.12 : Math.sin(time * 7 + w.at) * 0.05;
        if (r.legs) {
          const sw = Math.sin(time * 8 + w.at) * 0.35;
          r.legs[0].rotation.x = sw; r.legs[3].rotation.x = sw;
          r.legs[1].rotation.x = -sw; r.legs[2].rotation.x = -sw;
        }
      }
    },
  };
}