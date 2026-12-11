// The sky inside the glass: a draggable sun with a flare, the cloud family
// (fluffy clay-soft blobs the hand tool grabs and flings, holds still to
// squeeze rain, shakes for lightning), wind gusts that sweep the land, and
// mist sprites the fog brush leaves in the valley. Clouds drift, damp and
// wrap inside the box; rain is a recycled instanced streak pool under each
// raining cloud.

import * as THREE from 'three';



function blobGeometry(r, seed) {
  const geo = new THREE.IcosahedronGeometry(r, 2);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n = Math.sin(v.x * 2.3 + seed) * Math.cos(v.y * 3.1 + seed * 2) * Math.sin(v.z * 2.7 + seed * 3);
    v.multiplyScalar(1 + n * 0.16);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

export function createSky(scene, BOX = { w: 39, h: 25, d: 39 }) {
  const group = new THREE.Group();
  scene.add(group);

  // --- sun and its flare ---
  const sun = new THREE.Mesh(new THREE.SphereGeometry(0.9, 20, 16), new THREE.MeshBasicMaterial({ color: 0xffe9a8 }));
  const flareCv = document.createElement('canvas');
  flareCv.width = flareCv.height = 128;
  const fg = flareCv.getContext('2d');
  const grad = fg.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,236,180,0.9)');
  grad.addColorStop(0.35, 'rgba(255,214,140,0.35)');
  grad.addColorStop(1, 'rgba(255,214,140,0)');
  fg.fillStyle = grad; fg.fillRect(0, 0, 128, 128);
  const flareTex = new THREE.CanvasTexture(flareCv);
  const flare = new THREE.Sprite(new THREE.SpriteMaterial({ map: flareTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  flare.scale.setScalar(13);
  sun.add(flare);
  group.add(sun);

  // --- clouds ---
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xf7f4ee, roughness: 1, metalness: 0, emissive: 0xa9a49a, emissiveIntensity: 0.4 });
  const rainMat = new THREE.MeshBasicMaterial({ color: 0xbfe0ee, transparent: true, opacity: 0.65 });
  const rainGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.7, 4);
  const clouds = [];
  let seed = 5;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  function makeCloud(x, y, z, scale = 1) {
    const g = new THREE.Group();
    const n = 3 + Math.floor(rnd() * 3);
    for (let k = 0; k < n; k++) {
      const b = new THREE.Mesh(blobGeometry(1 + rnd() * 0.8, k * 3 + scale * 7), cloudMat.clone());
      b.position.set(k * 1.5 - n * 0.75 + rnd() * 0.4, rnd() * 0.5, rnd() * 0.8 - 0.4);
      b.scale.y = 0.72;
      g.add(b);
    }
    g.position.set(x, y, z);
    g.scale.setScalar(scale);
    const rain = new THREE.InstancedMesh(rainGeo, rainMat, 90);
    const drops = [];
    for (let i = 0; i < 90; i++) drops.push({ t: rnd(), ox: (rnd() - 0.5) * 3.4, oz: (rnd() - 0.5) * 2.2, sp: 0.8 + rnd() * 0.5 });
    rain.visible = false;
    g.add(rain);
    group.add(g);
    const c = {
      group: g, rain, drops, scale,
      vel: new THREE.Vector3((rnd() - 0.5) * 0.5, 0, (rnd() - 0.5) * 0.5),
      wet: 0, raining: 0, grabbed: false, still: 0, grow: false,
    };
    clouds.push(c);
    return c;
  }
  makeCloud(-6, 12.5, -2, 1.15);
  makeCloud(4, 13.5, 2, 0.95);
  makeCloud(9, 12, -5, 0.8);

  // --- wind gusts: instanced streaks swept across the land ---
  const gustMat = new THREE.MeshBasicMaterial({ color: 0xe8f0f2, transparent: true, opacity: 0.4, depthWrite: false });
  const gusts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.03, 0.03, 1.6, 4), gustMat, 60);
  gusts.visible = false;
  group.add(gusts);
  const gustState = { t: 1, dir: new THREE.Vector3(1, 0, 0) };

  // --- valley mist sprites ---
  const mistCv = document.createElement('canvas');
  mistCv.width = mistCv.height = 64;
  const mg = mistCv.getContext('2d');
  const mgrad = mg.createRadialGradient(32, 32, 0, 32, 32, 32);
  mgrad.addColorStop(0, 'rgba(238,244,244,0.55)');
  mgrad.addColorStop(1, 'rgba(238,244,244,0)');
  mg.fillStyle = mgrad; mg.fillRect(0, 0, 64, 64);
  const mistTex = new THREE.CanvasTexture(mistCv);
  const mists = [];
  for (let i = 0; i < 26; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: mistTex, transparent: true, depthWrite: false, opacity: 0 }));
    s.scale.setScalar(5 + rnd() * 4);
    s.position.set((rnd() - 0.5) * 30, 2 + rnd() * 3, (rnd() - 0.5) * 30);
    s.userData.life = 0;
    group.add(s);
    mists.push(s);
  }

  // --- lightning ---
  const boltMat = new THREE.LineBasicMaterial({ color: 0xfff6d8, transparent: true, opacity: 0 });
  const boltGeo = new THREE.BufferGeometry();
  boltGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(24), 3));
  const bolt = new THREE.LineSegments(boltGeo, boltMat);
  group.add(bolt);
  let flash = 0;

  const dummy = new THREE.Object3D();

  return {
    group, clouds, sun, mists,
    get flash() { return flash; },
    get raining() { return clouds.filter((c) => c.raining > 0.3).length; },
    get storm() { return clouds.filter((c) => c.wet > 0.85).length; },
    sunAt(elev, azim, radius = 16) {
      sun.position.set(Math.cos(azim) * radius * Math.cos(elev), Math.max(0.6, Math.sin(elev) * radius), Math.sin(azim) * radius * Math.cos(elev) * 0.4 - 4);
      return sun.position;
    },
    condenseAt(x, y, z) {
      if (clouds.length >= 8) {
        const old = clouds.shift();
        old.group.parent.remove(old.group);
      }
      const c = makeCloud(x, y, z, 0.7 + rnd() * 0.5);
      c.group.scale.setScalar(0.01);
      c.grow = true;
      return c;
    },
    gust(dirX, dirZ) {
      gustState.t = 0;
      gustState.dir.set(dirX, 0, dirZ).normalize();
      gusts.visible = true;
      for (const c of clouds) c.vel.addScaledVector(gustState.dir, 1.6);
    },
    clearMistAt(x, z, r = 7) {
      for (const s of mists) {
        if (s.userData.life > 0 && Math.hypot(s.position.x - x, s.position.z - z) < r) s.userData.life = 0;
      }
    },
    mistAt(x, z) {
      const s = mists.find((m) => m.userData.life <= 0);
      if (!s) return;
      s.userData.life = 14;
      s.position.set(x + (rnd() - 0.5) * 3, 0.8 + rnd() * 1.8, z + (rnd() - 0.5) * 3);
    },
    strike(from) {
      const p = boltGeo.attributes.position;
      let x = from.x, y = from.y, z = from.z;
      for (let i = 0; i < 8; i++) {
        const nx = x + (rnd() - 0.5) * 1.6, ny = y - (from.y - 0.4) / 8, nz = z + (rnd() - 0.5) * 1.2;
        p.setXYZ(i * 2, x, y, z); p.setXYZ(i * 2 + 1, nx, ny, nz);
        x = nx; y = ny; z = nz;
      }
      p.needsUpdate = true;
      boltMat.opacity = 1;
      flash = 1;
    },
    update(dt, time, windDir) {
      flash = Math.max(0, flash - dt * 3);
      boltMat.opacity = Math.max(0, boltMat.opacity - dt * 4);
      for (const c of clouds) {
        if (c.grow) {
          const s = c.group.scale.x + dt * 1.4;
          c.group.scale.setScalar(Math.min(c.scale, s));
          if (s >= c.scale) c.grow = false;
        }
        if (!c.grabbed) {
          c.vel.x += (windDir.x * 0.12 - c.vel.x * 0.25) * dt;
          c.vel.z += (windDir.z * 0.12 - c.vel.z * 0.25) * dt;
          c.group.position.addScaledVector(c.vel, dt);
          c.group.position.y += Math.sin(time * 0.6 + c.scale * 9) * 0.002;
          const lim = BOX.w / 2 - 3;
          if (c.group.position.x > lim) c.group.position.x = -lim;
          if (c.group.position.x < -lim) c.group.position.x = lim;
          const limz = BOX.d / 2 - 3;
          if (c.group.position.z > limz) c.group.position.z = -limz;
          if (c.group.position.z < -limz) c.group.position.z = limz;
          c.group.position.y = THREE.MathUtils.clamp(c.group.position.y, 9, BOX.h - 1.5);
        }
        // squeeze: held still, the cloud darkens and rains
        c.raining = THREE.MathUtils.clamp(c.raining + (c.wet > 0.35 ? dt * 0.8 : -dt * 0.5), 0, 1);
        for (const b of c.group.children) {
          if (b.isMesh) b.material.color.setRGB(0.97 - c.raining * 0.35, 0.96 - c.raining * 0.32, 0.93 - c.raining * 0.26);
        }
        if (c.raining > 0.05) {
          c.rain.visible = true;
          const gy = c.group.position.y - 0.6;
          for (let i = 0; i < 90; i++) {
            const d = c.drops[i];
            d.t += dt * d.sp * 1.6;
            if (d.t > 1) d.t -= 1;
            dummy.position.set(c.group.position.x + d.ox * c.scale, gy - d.t * (gy - 0.4), c.group.position.z + d.oz * c.scale);
            dummy.scale.set(1, 1 + d.t, 1);
            dummy.updateMatrix();
            c.rain.setMatrixAt(i, dummy.matrix);
          }
          c.rain.instanceMatrix.needsUpdate = true;
        } else c.rain.visible = false;
      }
      // gust streaks
      if (gustState.t < 1) {
        gustState.t = Math.min(1, gustState.t + dt * 0.8);
        for (let i = 0; i < 60; i++) {
          const a = (i / 60) * 6.28;
          const along = gustState.t * 30 - (i % 12) * 1.4;
          dummy.position.set(
            gustState.dir.x * (along - 15) + Math.cos(a) * 2.2,
            1.5 + (i % 7) * 0.5,
            gustState.dir.z * (along - 15) + Math.sin(a) * 2.2
          );
          dummy.rotation.set(0, 0, Math.atan2(gustState.dir.x, gustState.dir.z) + 1.57);
          dummy.scale.setScalar(0.7 + (i % 5) * 0.2);
          dummy.updateMatrix();
          gusts.setMatrixAt(i, dummy.matrix);
        }
        gusts.instanceMatrix.needsUpdate = true;
        gustMat.opacity = 0.4 * (1 - gustState.t);
        if (gustState.t >= 1) gusts.visible = false;
      }
      // mist fades
      for (const s of mists) {
        if (s.userData.life > 0) {
          s.userData.life -= dt;
          s.material.opacity = Math.min(0.5, s.userData.life * 0.12);
          s.position.x += dt * 0.2;
        } else s.material.opacity = 0;
      }
    },
  };
}