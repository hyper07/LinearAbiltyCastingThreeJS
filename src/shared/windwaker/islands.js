/**
 * The isles: sand cones under flat-shaded green domes, palms leaning off the
 * summits, and the rupees — spinning green octahedrons that the boat collects
 * by sailing into them (the site's two modes both use them: free exploration
 * and the timed rupee game). Rupees spin and bob; taken ones hide.
 */
import * as THREE from 'three';

const lambert = (color, opts) => new THREE.MeshLambertMaterial({ color, ...opts });

function palm(x, y, z, lean, scale) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.09 * scale, 0.14 * scale, 1.6 * scale, 5), lambert(0x9a7048));
  trunk.position.y = 0.8 * scale;
  trunk.rotation.z = lean;
  trunk.castShadow = true;
  g.add(trunk);
  const top = new THREE.Vector3(Math.sin(lean) * 1.5 * scale, Math.cos(lean) * 1.55 * scale, 0);
  for (let i = 0; i < 6; i++) {
    const frond = new THREE.Mesh(new THREE.ConeGeometry(0.16 * scale, 1.5 * scale, 4), lambert(0x3a9a58, { flatShading: true }));
    const a = (i / 6) * Math.PI * 2;
    frond.position.set(top.x + Math.cos(a) * 0.6 * scale, top.y, top.z + Math.sin(a) * 0.6 * scale);
    frond.rotation.set(Math.sin(a) * 1.15, 0, Math.cos(a) * -1.15);
    frond.castShadow = true;
    g.add(frond);
  }
  g.position.set(x, y, z);
  return g;
}

// the reference's rocky isles: grey cliffs, a wooden hut, a watchtower
function cliff(x, z, s) {
  const g = new THREE.Group();
  const rock = lambert(0x9a9aa2, { flatShading: true });
  for (let i = 0; i < 3; i++) {
    const r = (1.6 + (i % 2) * 0.9) * s;
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), rock);
    m.position.set(x + (i - 1) * r * 0.8, r * 0.55 + i * 0.4 * s, z + (i % 2) * r * 0.5);
    m.scale.set(1, 1.5 + (i % 2) * 0.5, 1);
    m.rotation.y = i * 1.3;
    m.castShadow = true;
    g.add(m);
  }
  return g;
}

function hut() {
  const g = new THREE.Group();
  const walls = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.2, 1.5), lambert(0x8a6a44));
  walls.position.y = 0.6;
  walls.castShadow = true;
  g.add(walls);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(1.5, 1.0, 4), lambert(0x6a4a30, { flatShading: true }));
  roof.rotation.y = Math.PI / 4;
  roof.position.y = 1.7;
  roof.castShadow = true;
  g.add(roof);
  return g;
}

function tower() {
  const g = new THREE.Group();
  const leg = lambert(0x7a5a3a);
  for (const [lx, lz] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.2, 5), leg);
    m.position.set(lx, 1.6, lz);
    m.castShadow = true;
    g.add(m);
  }
  const deck = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.16, 1.6), lambert(0x8a6a44));
  deck.position.y = 3.2;
  g.add(deck);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(1.3, 0.9, 4), lambert(0x6a4a30, { flatShading: true }));
  roof.rotation.y = Math.PI / 4;
  roof.position.y = 4.0;
  roof.castShadow = true;
  g.add(roof);
  return g;
}

export function createIslands(scene, count = 7) {
  const rupees = [];
  const spots = [
    [34, -26, 9], [-48, 18, 12], [16, 52, 10], [-30, -58, 13],
    [66, 30, 11], [-70, -20, 14], [40, 78, 12],
  ];
  for (let i = 0; i < count; i++) {
    const [x, z, r] = spots[i % spots.length];
    const g = new THREE.Group();
    const sand = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.72, r * 1.15, 1.6, 9), lambert(0xe8d8a8, { flatShading: true }));
    sand.position.y = 0.4;
    sand.receiveShadow = true;
    g.add(sand);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(r * 0.75, 9, 6, 0, Math.PI * 2, 0, Math.PI / 2), lambert(0x6aa860, { flatShading: true }));
    dome.scale.y = 0.62;
    dome.position.y = 1.0;
    dome.castShadow = true;
    g.add(dome);
    // every other isle is rocky: cliffs and a hut (and a watchtower on the
    // first), the green dome shrunk to a cap behind them
    if (i % 2 === 0) {
      dome.scale.set(0.55, 0.4, 0.55);
      dome.position.set(r * 0.3, 1.0, -r * 0.25);
      g.add(cliff(-r * 0.15, r * 0.1, r * 0.22));
      const h = hut();
      h.position.set(-r * 0.1, 1.4, r * 0.15);
      g.add(h);
      if (i % 4 === 0) {
        const tw = tower();
        tw.position.set(r * 0.45, 0.8, -r * 0.3);
        g.add(tw);
      }
    }
    const palms = 2 + (i % 3);
    for (let p = 0; p < palms; p++) {
      const a = (p / palms) * Math.PI * 2 + i;
      g.add(palm(Math.cos(a) * r * 0.35, 1.6, Math.sin(a) * r * 0.35, 0.25 + (p % 2) * 0.2, 0.9 + (p % 3) * 0.2));
    }
    // rupees on and around the isle
    const rupeeSpots = [[0, 3.4, 0], [r * 0.5, 1.4, r * 0.3], [-r * 0.4, 1.2, -r * 0.4]];
    for (const [rx, ry, rz] of rupeeSpots) {
      const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), lambert(0x48c878, { emissive: 0x14402a }));
      mesh.scale.set(0.6, 1, 0.35);
      mesh.position.set(rx, ry, rz);
      mesh.castShadow = true;
      g.add(mesh);
      rupees.push({ mesh, taken: false, phase: Math.random() * 6, base: ry });
    }
    g.position.set(x, 0, z);
    scene.add(g);
  }

  return {
    rupees,
    update(t) {
      for (const r of rupees) {
        if (r.taken) continue;
        r.mesh.rotation.y = t * 2.2 + r.phase;
        r.mesh.position.y = r.base + Math.sin(t * 1.8 + r.phase) * 0.12;
      }
    },
    /** World position of a rupee (they live inside island groups). */
    worldPos(r, out) {
      return r.mesh.getWorldPosition(out);
    },
    reset() {
      for (const r of rupees) {
        r.taken = false;
        r.mesh.visible = true;
      }
    },
  };
}