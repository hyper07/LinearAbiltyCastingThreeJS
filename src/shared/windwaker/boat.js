/**
 * The boat: a Wind Waker skiff — planked hull with a raked bow, mast, a
 * curved sail and a pennant — with arcade sailing physics (throttle, reverse,
 * speed-scaled rudder) and a hull that rides the sea's wave function: pitch
 * from the bow/stern height difference, roll from the beam difference, the
 * same waves the shader draws.
 */
import * as THREE from 'three';
import { heightAt } from './sea.js';

const lambert = (color, opts) => new THREE.MeshLambertMaterial({ color, ...opts });

export function createBoat(scene) {
  const group = new THREE.Group();

  // the reference's skiff: a red hull with a white stripe and a cream gunwale
  const hull = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.5, 4.0), lambert(0xb8483a));
  hull.position.y = 0.3;
  hull.castShadow = true;
  group.add(hull);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.15, 4.06), lambert(0xf4efe2));
  stripe.position.y = 0.44;
  group.add(stripe);
  const bow = new THREE.Mesh(new THREE.ConeGeometry(0.85, 1.5, 4), lambert(0xb8483a));
  bow.rotation.set(Math.PI / 2, Math.PI / 4, 0);
  bow.position.set(0, 0.3, 2.7);
  bow.castShadow = true;
  group.add(bow);
  const gunwale = new THREE.Group();
  const railMat = lambert(0xefe4cc);
  for (const rx of [-0.78, 0.78]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 4.1), railMat);
    rail.position.set(rx, 0.6, 0);
    gunwale.add(rail);
  }
  const sternRail = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.16, 0.12), railMat);
  sternRail.position.set(0, 0.6, -2.0);
  gunwale.add(sternRail);
  group.add(gunwale);

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 3.4, 6), lambert(0x3f9a52));
  mast.position.set(0, 2.2, 0.2);
  mast.castShadow = true;
  group.add(mast);
  // the yellow spar across the sail's head
  const yard = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.3, 6), lambert(0xe8c440));
  yard.rotation.z = Math.PI / 2;
  yard.position.set(0, 3.5, 0.45);
  group.add(yard);

  // the sail: a plane curved by pushing its middle out, two-sided, carrying
  // the teal swirl drawn on a canvas (the reference's banner mark)
  const sailGeo = new THREE.PlaneGeometry(1.9, 2.3, 8, 8);
  const sp = sailGeo.attributes.position;
  for (let i = 0; i < sp.count; i++) {
    const u = (sp.getX(i) / 1.9 + 0.5);
    sp.setZ(i, Math.sin(u * Math.PI) * 0.42);
  }
  sailGeo.computeVertexNormals();
  const swirl = document.createElement('canvas');
  swirl.width = swirl.height = 256;
  const sc = swirl.getContext('2d');
  sc.fillStyle = '#f2ead6';
  sc.fillRect(0, 0, 256, 256);
  sc.strokeStyle = '#2a8a80';
  sc.lineWidth = 14;
  sc.lineCap = 'round';
  sc.beginPath();
  for (let a = 0; a < Math.PI * 2.6; a += 0.08) {
    const r = 4 + a * 9;
    const x = 128 + Math.cos(a) * r * 0.7, y = 128 + Math.sin(a) * r;
    a === 0 ? sc.moveTo(x, y) : sc.lineTo(x, y);
  }
  sc.stroke();
  const sailTex = new THREE.CanvasTexture(swirl);
  sailTex.colorSpace = THREE.SRGBColorSpace;
  // the reference's sail is flat cel cream from every angle: an unlit material
  // with the swirl map, no shading to grey it
  const sail = new THREE.Mesh(sailGeo, new THREE.MeshBasicMaterial({ map: sailTex, side: THREE.DoubleSide }));
  sail.position.set(0, 2.35, 0.45);
  sail.rotation.y = Math.PI / 2;
  sail.castShadow = true;
  group.add(sail);

  const flag = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.7, 3), lambert(0xd86868));
  flag.rotation.z = Math.PI / 2;
  flag.position.set(0, 3.85, 0.2);
  group.add(flag);

  // Link at the tiller: green tunic, skin head, pointed cap
  const link = new THREE.Group();
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.42, 0.26), lambert(0x3f8f4a));
  torso.position.y = 0.21;
  link.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), lambert(0xf0c8a0));
  head.position.y = 0.56;
  link.add(head);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.4, 8), lambert(0x3f8f4a));
  cap.position.set(0, 0.72, -0.06);
  cap.rotation.x = -0.5;
  link.add(cap);
  link.position.set(0, 0.62, -1.3);
  group.add(link);

  // the yellow bird riding the bow
  const bird = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), lambert(0xf2c230));
  bird.add(body);
  const headB = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), lambert(0xf2c230));
  headB.position.set(0, 0.16, 0.1);
  bird.add(headB);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.12, 5), lambert(0xe08030));
  beak.rotation.x = Math.PI / 2;
  beak.position.set(0, 0.15, 0.22);
  bird.add(beak);
  const crest = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.14, 5), lambert(0xd85040));
  crest.position.set(0, 0.28, 0.06);
  bird.add(crest);
  bird.position.set(0, 0.82, 1.85);
  group.add(bird);

  // bow splash: white puffs that swell with the speed
  const splash = new THREE.Group();
  const splashMat = lambert(0xf6fbfc, { flatShading: true });
  for (let i = 0; i < 5; i++) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.14 + (i % 3) * 0.07, 6, 5), splashMat);
    m.position.set((i - 2) * 0.16, 0.1 + (i % 2) * 0.12, (i % 3) * 0.1);
    splash.add(m);
  }
  splash.position.set(0, 0.3, 3.0);
  splash.visible = false;
  group.add(splash);

  scene.add(group);

  let speed = 0;
  let heading = 0;
  let rudderVis = 0;
  const pos = new THREE.Vector3(0, 0, 0);
  const MAX = 14;

  function update(dt, input, t) {
    const throttle = input.up ? 1 : 0;
    const brake = input.down ? 1 : 0;
    const steer = (input.left ? 1 : 0) - (input.right ? 1 : 0);
    if (throttle) speed += 4.5 * dt;
    if (brake) speed -= (speed > 0 ? 6 : 3) * dt;
    if (!throttle && !brake) speed -= speed * 0.5 * dt;
    speed = THREE.MathUtils.clamp(speed, -5, MAX);

    const grip = THREE.MathUtils.clamp(Math.abs(speed) / 4, 0, 1) * Math.sign(speed || 1);
    rudderVis = THREE.MathUtils.lerp(rudderVis, steer * 0.5, 1 - Math.exp(-dt * 6));
    heading += rudderVis * grip * dt * 1.1;
    pos.x += Math.sin(heading) * speed * dt;
    pos.z += Math.cos(heading) * speed * dt;

    // ride the waves: pitch from bow/stern, roll from beam
    const fx = Math.sin(heading), fz = Math.cos(heading);
    const hC = heightAt(pos.x, pos.z, t);
    const hB = heightAt(pos.x + fx * 2.0, pos.z + fz * 2.0, t);
    const hS = heightAt(pos.x - fx * 2.0, pos.z - fz * 2.0, t);
    const hL = heightAt(pos.x - fz * 1.0, pos.z + fx * 1.0, t);
    const hR = heightAt(pos.x + fz * 1.0, pos.z - fx * 1.0, t);
    pos.y = hC + 0.12;
    group.position.copy(pos);
    group.rotation.set(0, heading, 0);
    group.rotateX(-(hB - hS) / 4.0 * 0.9);
    group.rotateZ((hR - hL) / 2.0 * 0.5);
    sail.rotation.y = Math.PI / 2 + rudderVis * 0.25;
    // the splash swells with speed and pulses like thrown water
    const fast = Math.abs(speed);
    splash.visible = fast > 3;
    if (splash.visible) {
      splash.scale.setScalar(0.5 + fast / MAX + Math.sin(t * 22) * 0.18);
      splash.position.y = 0.3 + Math.sin(t * 17) * 0.06;
    }
    bird.position.y = 0.82 + Math.sin(t * 3.1) * 0.03;
    return { speed };
  }

  function resetTo(x, z) {
    pos.set(x, 0, z);
    heading = 0;
    speed = 0;
  }

  return { group, update, resetTo, pos, get speed() { return speed; }, get heading() { return heading; } };
}