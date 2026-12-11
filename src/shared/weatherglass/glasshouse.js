// The glasshouse: a brass-and-glass box on a wooden base — the terrarium the
// weather lives in. Twelve brass edges, corner posts and finials, a plinth
// with a nameplate, and a condensation pane inside the front glass: a canvas
// the fog brush fills, the wipe tool erases, and winter freezes into fern.

import * as THREE from 'three';

const BRASS = 0xc9a24a, WOOD = 0x6a4a30;

export function createGlasshouse(scene, W = 30, H = 17, D = 30) {
  const group = new THREE.Group();
  scene.add(group);

  // --- glass ---
  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(W, H, D),
    new THREE.MeshPhysicalMaterial({
      color: 0xe8f4f0, transmission: 0.95, thickness: 0.35, roughness: 0.08,
      metalness: 0, ior: 1.5, transparent: true, opacity: 1, side: THREE.DoubleSide,
    })
  );
  glass.position.y = H / 2;
  group.add(glass);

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
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), brass);
  finial.position.y = H + 0.5;
  group.add(finial);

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

  // --- the condensation pane: fog fills it, the wipe erases it ---
  const CW = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = CW;
  const g = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv);
  const pane = new THREE.Mesh(
    new THREE.PlaneGeometry(W - 1.2, H - 1.2),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.35, depthWrite: false })
  );
  pane.position.set(0, H / 2, D / 2 - 0.5);
  group.add(pane);

  let fogAmount = 0.25, frost = 0;
  function fogBlob(x, y, r, a) {
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, `rgba(244,248,248,${a})`);
    grad.addColorStop(1, 'rgba(244,248,248,0)');
    g.fillStyle = grad;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  return {
    group, pane,
    get fogAmount() { return fogAmount; },
    // humidity rain raises the fog; sun and time clear it
    setFog(v) { fogAmount = Math.min(1, Math.max(0, v)); },
    setFrost(v) { frost = v; },
    // the fog brush paints soft blobs where the pointer drags
    brush(u, v, strength = 0.16) {
      fogBlob(u * CW, (1 - v) * CW, 26 + strength * 40, strength);
      tex.needsUpdate = true;
    },
    // the wipe tool clears a circle off the glass
    wipe(u, v, r = 30) {
      g.save();
      g.globalCompositeOperation = 'destination-out';
      const grad = g.createRadialGradient(u * CW, (1 - v) * CW, 0, u * CW, (1 - v) * CW, r);
      grad.addColorStop(0, 'rgba(0,0,0,0.5)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grad;
      g.beginPath(); g.arc(u * CW, (1 - v) * CW, r, 0, Math.PI * 2); g.fill();
      g.restore();
      tex.needsUpdate = true;
    },
    // slow redraw: the haze regrows toward fogAmount, winter ferns over it
    update(dt) {
      g.globalCompositeOperation = 'destination-over';
      g.fillStyle = `rgba(238,244,244,${fogAmount * 0.04})`;
      g.fillRect(0, 0, CW, CW);
      if (frost > 0.05) {
        g.strokeStyle = `rgba(250,252,255,${frost * 0.5})`;
        g.lineWidth = 1;
        for (let i = 0; i < 3; i++) {
          const x = (Math.sin(i * 7.3 + fogAmount * 40) * 0.5 + 0.5) * CW;
          const y = (Math.cos(i * 5.1) * 0.5 + 0.5) * CW;
          g.beginPath();
          for (let k = 0; k < 5; k++) {
            const a = k / 5 * Math.PI * 2 + i;
            g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 14, y + Math.sin(a) * 14);
          }
          g.stroke();
        }
      }
      g.globalCompositeOperation = 'source-over';
      tex.needsUpdate = true;
    },
  };
}