// The explorer: a hand-rolled clay figure — boots, shorts, a mustard top, a
// packed satchel, a head with a hair cap and a topknot — plus the platformer
// physics: accelerate, friction, a jump you hold to rise
// further, coyote time, and squash-and-stretch so every landing reads as clay.

import * as THREE from 'three';
import { clayBox, clayBlob } from './clay.js';

const SKIN = 0xe8b48c, HAIR = 0x7a4a2a, TOP = 0xd9a83c, SHORTS = 0x8a5a34;
const BOOT = 0x6a4326, SATCHEL = 0xb98d5f;

export function createPlayer(scene) {
  const root = new THREE.Group();
  scene.add(root);
  const body = new THREE.Group();   // squash-and-stretch lives here
  root.add(body);

  const legL = new THREE.Group(), legR = new THREE.Group();
  for (const [leg, sx] of [[legL, -0.16], [legR, 0.16]]) {
    const thigh = clayBox(0.24, 0.34, 0.26, SHORTS, { round: 0.09 });
    thigh.position.y = -0.17;
    const boot = clayBox(0.28, 0.22, 0.4, BOOT, { round: 0.08 });
    boot.position.set(0, -0.42, 0.06);
    leg.add(thigh, boot);
    leg.position.set(sx, 0.56, 0);
    body.add(leg);
  }
  const torso = clayBox(0.62, 0.6, 0.44, TOP, { round: 0.18 });
  torso.position.y = 0.88;
  const bag = clayBox(0.44, 0.5, 0.3, SATCHEL, { round: 0.13 });
  bag.position.set(0, 0.92, -0.32);
  const flap = clayBox(0.46, 0.18, 0.32, 0x9a7248, { round: 0.07 });
  flap.position.set(0, 1.1, -0.33);
  const armL = clayBox(0.18, 0.44, 0.2, TOP, { round: 0.08 });
  armL.position.set(-0.4, 0.9, 0);
  const armR = armL.clone(); armR.position.x = 0.4;
  const head = clayBlob(0.3, SKIN, 4, { wobble: 0.06 });
  head.position.y = 1.46;
  const hair = clayBlob(0.31, HAIR, 11, { wobble: 0.1 });
  hair.position.set(0, 1.56, -0.04);
  hair.scale.set(1, 0.72, 1);
  const knot = clayBlob(0.12, HAIR, 21, { wobble: 0.16 });
  knot.position.set(0, 1.82, -0.06);
  body.add(torso, bag, flap, armL, armR, head, hair, knot);

  const state = {
    pos: new THREE.Vector3(-4, 1, 0),
    vel: new THREE.Vector3(),
    grounded: false,
    coyote: 0,
    jumpHeld: false,
    face: 1,
    runPhase: 0,
    squash: 1,
    onSwing: false,
  };

  const G = 26, MOVE = 7.4, ACC = 46, FRICTION = 34, JUMP = 10.4, HOLD_G = 0.42;

  // Ground under a point: the highest box top or grown knead slope in reach.
  // `from` is the pre-integration height, so a fast fall still catches the
  // top it passed through instead of sinking through the mesa.
  function groundAt(world, x, y, from = y, r = 0.3) {
    const reach = Math.max(y, from) + 0.35;
    let best = -Infinity;
    for (const c of world.colliders) {
      if (x > c.x0 - r && x < c.x1 + r && c.y1 <= reach && c.y1 > best) best = c.y1;
    }
    // A grown ramp is solid clay down to its base: anyone standing over it is
    // on it, so it lifts whoever stands there as it rises and can't be walked
    // under.
    for (const s of world.slopes) {
      if (s.t < 0.98) continue;
      if (x > s.x0 && x < s.x1 && Math.max(y, from) >= s.y0 - 0.1) {
        const t = (x - s.x0) / (s.x1 - s.x0);
        const sy = s.y0 + (s.y1 - s.y0) * t;
        if (sy > best) best = sy;
      }
    }
    const sw = world.swingState;
    if (x > sw.x0 && x < sw.x1 && sw.y1 <= reach && sw.y1 > best) best = sw.y1;
    return best;
  }

  function ceilingAt(world, x, y, r = 0.3) {
    let best = Infinity;
    for (const c of world.colliders) {
      if (x > c.x0 - r && x < c.x1 + r && c.y0 >= y - 0.05 && c.y0 < best) best = c.y0;
    }
    return best;
  }

  let lastSwingMid = null;

  return {
    root, body, state, groundAt,
    reset(at) { state.pos.copy(at); state.vel.set(0, 0, 0); },

    step(world, dt, input) {
      const s = state;
      // horizontal: accelerate toward the stick, friction when idle
      const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      if (dir !== 0) {
        s.vel.x += dir * ACC * dt;
        s.vel.x = THREE.MathUtils.clamp(s.vel.x, -MOVE, MOVE);
        s.face = dir;
      } else {
        const f = FRICTION * dt;
        s.vel.x = Math.abs(s.vel.x) <= f ? 0 : s.vel.x - Math.sign(s.vel.x) * f;
      }
      // jump: variable height — holding the key lightens gravity mid-rise
      if (input.jumpPressed && (s.grounded || s.coyote > 0)) {
        s.vel.y = JUMP;
        s.grounded = false;
        s.coyote = 0;
        s.jumpHeld = true;
        s.squash = 1.25;
        input.jumpPressed = false;
        return { jumped: true };
      }
      if (!input.jump) s.jumpHeld = false;
      const g = s.vel.y > 0 && s.jumpHeld ? G * HOLD_G : G;
      s.vel.y -= g * dt;
      s.vel.y = Math.max(s.vel.y, -22);

      // ride the swing: carry with the log while standing on it
      const mid = (world.swingState.x0 + world.swingState.x1) / 2;
      if (s.onSwing && lastSwingMid !== null) s.pos.x += mid - lastSwingMid;
      lastSwingMid = mid;

      s.pos.x += s.vel.x * dt;
      const prevY = s.pos.y;
      s.pos.y += s.vel.y * dt;

      // side walls: push out of any box taller than the feet
      const r = 0.3;
      for (const c of world.colliders) {
        if (s.pos.y + 0.1 < c.y0 || s.pos.y + 1.6 > c.y1) continue;
        if (s.pos.x + r > c.x0 && s.pos.x - r < c.x1) {
          if (s.vel.x > 0 && s.pos.x < (c.x0 + c.x1) / 2) { s.pos.x = c.x0 - r; s.vel.x = 0; }
          else if (s.vel.x < 0) { s.pos.x = c.x1 + r; s.vel.x = 0; }
        }
      }

      // ground
      const gy = groundAt(world, s.pos.x, s.pos.y, prevY, r);
      const wasGrounded = s.grounded;
      if (s.pos.y <= gy + 0.001 && s.vel.y <= 0) {
        s.pos.y = gy;
        s.vel.y = 0;
        s.grounded = true;
        s.coyote = 0.12;
        s.onSwing = s.pos.x > world.swingState.x0 && s.pos.x < world.swingState.x1
          && Math.abs(s.pos.y - world.swingState.y1) < 0.06;
        if (!wasGrounded) { s.squash = 0.72; return { landed: true }; }
      } else {
        s.grounded = false;
        s.onSwing = false;
        s.coyote = Math.max(0, s.coyote - dt);
      }
      const ceil = ceilingAt(world, s.pos.x, s.pos.y + 1.7, r);
      if (s.pos.y + 1.75 > ceil && s.vel.y > 0) { s.vel.y = 0; s.pos.y = ceil - 1.75; }

      // squash recovers
      s.squash += (1 - s.squash) * Math.min(1, dt * 10);

      // run cycle
      if (s.grounded && Math.abs(s.vel.x) > 0.4) s.runPhase += dt * Math.abs(s.vel.x) * 2.2;
      else if (s.grounded) s.runPhase *= 1 - Math.min(1, dt * 8);

      return {};
    },

    sync() {
      const s = state;
      root.position.copy(s.pos);
      body.rotation.z = THREE.MathUtils.clamp(-s.vel.x * 0.03, -0.2, 0.2);
      body.scale.set(2 - s.squash, s.squash, 2 - s.squash);
      root.scale.x = s.face;
      const sw = Math.sin(s.runPhase) * (s.grounded ? 0.6 : 0.2);
      legL.rotation.x = sw;
      legR.rotation.x = -sw;
      armL.rotation.x = -sw * 0.8;
      armR.rotation.x = sw * 0.8;
      if (!s.grounded) { legL.rotation.x = 0.5; legR.rotation.x = -0.3; }
    },
  };
}