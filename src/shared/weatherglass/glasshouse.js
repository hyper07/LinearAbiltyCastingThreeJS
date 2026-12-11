// The glasshouse: a brass frame and a wooden base — the open diorama the
// weather lives in (the glass came out; the frame and base stay). Twelve
// brass edges, corner posts and finials, a plinth with a nameplate.

import * as THREE from 'three';

const BRASS = 0xc9a24a, WOOD = 0x6a4a30;

export function createGlasshouse(scene, W = 40, H = 26, D = 40) {
  const group = new THREE.Group();
  scene.add(group);

  // --- brass frame: edges, posts, finials ---
  const brass = new THREE.MeshStandardMaterial({ color: BRASS, metalness: 0.3, roughness: 0.5 });
  const bar = (sx, sy, sz, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), brass);
    m.position.set(x, y, z);
    m.castShadow = true;
    group.add(m);
    return m;
  };
  const t = 0.42;
  for (const sy of [0.2, H - 0.2]) {
    bar(W + t, t, t, 0, sy, D / 2); bar(W + t, t, t, 0, sy, -D / 2);
    bar(t, t, D + t, W / 2, sy, 0); bar(t, t, D + t, -W / 2, sy, 0);
  }
  for (const sx of [W / 2, -W / 2]) for (const sz of [D / 2, -D / 2]) bar(t * 1.4, H, t * 1.4, sx, H / 2, sz);
  for (const sx of [W / 2, -W / 2]) for (const sz of [D / 2, -D / 2]) {
    const f = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 10), brass);
    f.position.set(sx, H + 0.4, sz);
    group.add(f);
  }

  // --- the wooden base and nameplate ---
  const base = new THREE.Mesh(new THREE.BoxGeometry(W + 3.4, 2.6, D + 3.4), new THREE.MeshStandardMaterial({ color: WOOD, roughness: 0.8 }));
  base.position.y = -1.3;
  base.receiveShadow = true;
  group.add(base);
  const trim = new THREE.Mesh(new THREE.BoxGeometry(W + 3.8, 0.5, D + 3.8), brass);
  trim.position.y = -0.42;
  group.add(trim);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.9, 0.12), brass);
  plate.position.set(0, -1.3, (D + 3.4) / 2 + 0.02);
  group.add(plate);

  return { group };
}