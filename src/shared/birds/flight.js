// createFlightController(bird): moves a bird through the world and poses it —
// perched on a (swaying) perch, take-off, flapping in its species' style
// (bounding, direct, flap-glide, soaring, buoyant), gliding and banking into
// turns, hovering (hummingbird figure-eight, kingfisher), landing (flare, feet
// forward, wings braking, grip), hopping on the ground or along the branch.
// Maths: biomech.js (pure). Gait states: biomech.js GAIT.
//
//   const fc = createFlightController(bird, { perch });   // perch.at(out) → frame (or a frame)
//   fc.takeOff();  fc.wander({ centre, radius, height });  fc.land(perch);  fc.hover(point);
//   each frame: fc.update(dt)
//
// A perch frame: { point (top of the perch, world), up (unit), tangent (along it), radius }.
import * as THREE from 'three';
import { FLIGHT_STYLES, flapCycle, hoverCycle, bankAngle, createBurstSchedule, takeoffProfile, landingProfile, hopProfile, createGait, GRAVITY } from './biomech.js';
import { createPerchBehaviour } from './perch.js';
import { clamp, lerp, smoothstep, damp, dampAngle, noise1, wrapAngle } from './math.js';
import { headAngles } from './rig.js';

const D = Math.PI / 180;
const UP = new THREE.Vector3(0, 1, 0);
/** how high the foot bone sits over the perch's top, in toe radii (the sole's pad under it) */
const FOOT_LIFT = 1.25;

/** Read a perch (object with at(out), or a plain frame) into `out`. */
export function perchFrame(perch, out = { point: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0), tangent: new THREE.Vector3(1, 0, 0), radius: 0.02 }) {
  if (!perch) return null;
  if (typeof perch.at === 'function') return perch.at(out) ?? null;
  out.point.copy(perch.point);
  out.up.copy(perch.up ?? UP);
  out.tangent.copy(perch.tangent ?? new THREE.Vector3(1, 0, 0));
  out.radius = perch.radius ?? 0.02;
  return out;
}

/**
 * Where a perched bird's root sits relative to its grip point, in the bird's
 * heading frame (x left, y up, z forward), and its body pitch: the hips above
 * the feet with the legs bent, the belly clear of the perch.
 */
export function perchedOffset(bird, perchRadius = 0.02) {
  // the species' stance (rig.js perchStance): the belly `legs.show` tarsi above the grip, the
  // feet under the centre of mass
  const st = bird.rig.stance;
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -st.pitch);
  return { offset: new THREE.Vector3(0, st.rootY + perchRadius * 0.15, st.rootZ), pitch: st.pitch, q };
}

export function createFlightController(bird, options = {}) {
  const sp = bird.species;
  const F = sp.flight;
  const style = FLIGHT_STYLES[F.style] ?? FLIGHT_STYLES.direct;
  const P = bird.pose;
  const gait = createGait('perched');
  const perchLayer = createPerchBehaviour(bird, { seed: options.seed ?? 7 });
  const sched = createBurstSchedule(style, { seed: options.seed ?? 3, hz: F.hz });
  const L = sp.body.length;
  const size = Math.max(sp.size.span, sp.size.length);
  // state
  const pos = new THREE.Vector3();
  const vel = new THREE.Vector3();
  let yaw = 0, pitchVis = 0, roll = 0, yawRate = 0;
  let perch = options.perch ?? null;
  let facing = 1; // which side of the perch the bird faces (±1 along up × tangent)
  const frame = { point: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0), tangent: new THREE.Vector3(1, 0, 0), radius: 0.02 };
  let perchOff = perchedOffset(bird, 0.02);
  let phase = 0;
  let route = null; // (t, out) → target
  let routeT = 0;
  let target = new THREE.Vector3();
  let hoverAt = null;
  let landing = null; // { perch, t, dur, p0, v0 }
  let takeoff = null; // { t, dur, dir }
  let hop = null; // { t, dur, from, to }
  let ground = null; // y of the ground when on it
  let foldK = 1; // the wings' fold while perched (folds over ~.4 s after landing)
  let tailFanK = 0;
  let carriageK = 1; // the perched neck carriage, 0 in flight (the neck in line, streamlined)
  let timeScale = 1;
  const strobeHz = options.strobeHz ?? 7;
  const blurAbove = options.blurAbove ?? 26;
  const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), q = new THREE.Quaternion(), m4 = new THREE.Matrix4();
  const listeners = {};
  const emit = (e, d) => (listeners[e] ?? []).forEach((f) => f(d));

  // ---------------------------------------------------------------- helpers
  function heading() {
    return tmp2.set(Math.sin(yaw), 0, Math.cos(yaw));
  }
  /** root quaternion from heading yaw, body pitch (nose up +) and roll (left wing down −) */
  function setRootRotation(y, p, r, up = UP) {
    const fwd = new THREE.Vector3(Math.sin(y), 0, Math.cos(y));
    // a perched body leans with the perch's tilt only halfway
    const u = up.clone();
    fwd.addScaledVector(u, -fwd.dot(u)).normalize();
    const left = new THREE.Vector3().crossVectors(u, fwd).normalize();
    m4.makeBasis(left, u, fwd);
    bird.root.quaternion.setFromRotationMatrix(m4);
    bird.root.quaternion.multiply(q.setFromAxisAngle(new THREE.Vector3(1, 0, 0), -p));
    bird.root.quaternion.multiply(q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), r));
  }
  function readPerch() {
    return perch ? perchFrame(perch, frame) : null;
  }
  /** the perched root transform for the current perch frame */
  function perchedRoot(outPos, f = frame) {
    const n = tmp.crossVectors(f.up, f.tangent).normalize().multiplyScalar(facing);
    const y = Math.atan2(n.x, n.z);
    const up = UP.clone().lerp(f.up, 0.5).normalize();
    const o = perchOff.offset;
    const fwdH = new THREE.Vector3(Math.sin(y), 0, Math.cos(y));
    outPos.copy(f.point).addScaledVector(up, o.y).addScaledVector(fwdH, o.z);
    return { yaw: y, up };
  }
  function footTargets(f = frame) {
    // grip points on the perch's top, either side of the body line; into root-local space
    bird.root.updateMatrixWorld(true);
    const inv = m4.copy(bird.root.matrixWorld).invert();
    const spread = Math.abs(bird.rig.legs.L.hip.x) * 1.1 + L * 0.015;
    // the bird's left along the perch (left = up × forward, forward = facing side of the perch)
    const fwd = tmp.crossVectors(f.up, f.tangent).multiplyScalar(facing);
    const side = new THREE.Vector3().crossVectors(f.up, fwd).dot(f.tangent) >= 0 ? 1 : -1;
    // (the foot sits ON the perch: its sole a toe's thickness above the top, so the toes wrap
    // round the outside of the branch instead of sinking into it; the bark is knobbly: a margin)
    const lift = (bird.rig.legs.L.toeRadius ?? 0) * FOOT_LIFT + (f.radius ?? 0) * 0.1;
    P.legs.footL.copy(f.point).addScaledVector(f.tangent, spread * side).addScaledVector(f.up, lift).applyMatrix4(inv);
    P.legs.footR.copy(f.point).addScaledVector(f.tangent, -spread * side).addScaledVector(f.up, lift).applyMatrix4(inv);
    P.legs.up.copy(f.up).transformDirection(inv);
    P.legs.radius = (f.radius ?? 0) * 1.1 + (bird.rig.legs.L.toeRadius ?? 0) * (FOOT_LIFT - 1);
  }
  function resetPose() {
    P.hips.pitch = 0; P.hips.roll = 0; P.hips.crouch = 0;
    P.chest.pitch = 0;
    P.neck.pitch = 0; P.neck.extend = 0;
    P.tail.pitch = 0; P.tail.yaw = 0; P.tail.fan = 0; P.tail.lift = 0;
    for (const w of [P.wingL, P.wingR]) { w.elev = 0; w.sweep = 0; w.twist = 0; w.fan = 0.5; w.lift = 0; w.strokeAxis = null; }
    P.fluff = 0;
    P.shake = 0;
  }
  function headLevel(lookYaw = 0) {
    // the head stays level in flight too (birds stabilise the head in gusts and turns)
    bird.root.updateMatrixWorld();
    const qi = bird.root.getWorldQuaternion(q).invert();
    const d = new THREE.Vector3(Math.sin(yaw + lookYaw), 0, Math.cos(yaw + lookYaw)).applyQuaternion(qi);
    const upL = UP.clone().applyQuaternion(qi);
    const h = headAngles(d, upL);
    P.head.yaw = h.yaw;
    P.head.pitch = h.pitch - P.neck.pitch;
    P.head.roll = h.roll * 0.9;
  }
  function wingsFromCycle(c, ampK = 1, asym = 0) {
    for (const [w, s] of [[P.wingL, 1], [P.wingR, -1]]) {
      w.elev = c.elev * ampK * (1 + asym * s * 0.15);
      w.fold = c.fold;
      w.sweep = c.sweep;
      w.twist = c.twist;
      w.fan = c.fan;
      w.strokeAxis = null;
    }
  }
  function glideWings(kind) {
    // the held wing: soarers flat with fingers apart, swallows swept, bounders shut
    const c = kind === 'closed' ? { elev: -4 * D, fold: 0.97, sweep: 0, twist: 0, fan: 0 } : F.style === 'soar' ? { elev: 6 * D, fold: 0.03, sweep: -2 * D, twist: 2 * D, fan: 1.15 } : F.style === 'flapGlide' ? { elev: 2 * D, fold: 0.2, sweep: 22 * D, twist: 0, fan: 0.2 } : { elev: 3 * D, fold: 0.06, sweep: 4 * D, twist: 2 * D, fan: 0.6 };
    wingsFromCycle({ ...c, down: false });
  }
  function flapPhase(dt, hz) {
    // too fast to see (hummingbirds): the blades strobe slowly and a blur fan shows the stroke
    const fast = hz > blurAbove;
    phase += dt * (fast ? strobeHz : hz);
    bird.blur.amount = fast ? 1 : 0;
    return phase;
  }

  // ---------------------------------------------------------------- states
  function updatePerched(dt) {
    const f = readPerch();
    if (!f) return;
    const r = perchedRoot(pos, f);
    yaw = r.yaw;
    const crouch = P.hips.crouch;
    bird.root.position.copy(pos).addScaledVector(r.up, -crouch);
    setRootRotation(yaw, perchOff.pitch, 0, r.up);
    resetPose();
    foldK = damp(foldK, 1, 7, dt);
    tailFanK = damp(tailFanK, 0, 4, dt);
    for (const w of [P.wingL, P.wingR]) { w.fold = foldK; w.fan = 0.3; w.elev = (1 - foldK) * 25 * D; }
    P.tail.fan = tailFanK;
    P.tail.pitch = (sp.tail.perch ?? (sp.body.perchPitch > 55 ? 4 : -8)) * D;
    P.legs.mode = 'ik';
    P.legs.grip = 1;
    P.legs.spread = 0;
    P.hips.crouch = 0;
    perchLayer.update(dt, { heading: heading().clone() });
    footTargets(f);
    bird.blur.amount = 0;
    vel.set(0, 0, 0);
  }

  function updateTakeoff(dt) {
    const T = takeoff;
    T.t += dt;
    const x = clamp(T.t / T.dur, 0, 1);
    const k = takeoffProfile(x);
    resetPose();
    if (!T.launched && x > 0.3) {
      T.launched = true;
      vel.copy(T.dir).multiplyScalar(T.speed);
      emit('leave', { perch });
      if (perch && options.onPush) options.onPush(frame.point.clone(), sp.size.mass);
    }
    if (!T.launched) {
      // crouch on the perch: the body dips and leans forward, wings begin to open
      const f = readPerch();
      if (f) perchedRoot(pos, f);
      bird.root.position.copy(pos).addScaledVector(UP, -k.crouch * sp.legs.length * 0.6);
      setRootRotation(yaw, perchOff.pitch * (1 - 0.5 * k.crouch), 0, f?.up ?? UP);
      P.legs.mode = 'ik';
      P.legs.grip = 1 - k.leap;
      if (f) footTargets(f);
    } else {
      vel.y -= GRAVITY * 0.25 * dt; // the legs did most of it; the first beats carry on
      vel.y += (F.cruise * 0.35 - vel.y) * dt * 3 * k.flap;
      const sp0 = Math.hypot(vel.x, vel.z);
      const want = F.cruise * 0.7;
      if (sp0 < want) { const h = heading(); vel.x += h.x * dt * 6 * k.flap; vel.z += h.z * dt * 6 * k.flap; }
      pos.addScaledVector(vel, dt);
      bird.root.position.copy(pos);
      pitchVis = lerp(perchOff.pitch * 0.6, Math.atan2(vel.y, Math.max(0.3, sp0)) * 0.8, k.legsTuck);
      setRootRotation(yaw, pitchVis, 0);
      P.legs.mode = k.legsTuck > 0.5 ? 'tuck' : 'hang';
      P.legs.tuck = k.legsTuck;
      P.legs.grip = 0.2;
    }
    // wings: up, then deep fast first beats
    if (k.flap > 0) {
      const ph = flapPhase(dt, F.hz * 1.15);
      const c = F.style === 'hover' ? hoverCycle(ph) : flapCycle(ph, { ...style, amp: Math.max(style.amp, 55) });
      if (F.style === 'hover') hoverWings(c);
      else wingsFromCycle(c, k.ampBoost);
    } else {
      for (const w of [P.wingL, P.wingR]) { w.fold = 1 - k.wingsUp * 0.85; w.elev = k.wingsUp * 50 * D; w.fan = 0.6; }
    }
    P.tail.fan = k.tailFan;
    P.tail.pitch = -12 * D * k.tailFan;
    headLevel();
    if (x >= 1) {
      takeoff = null;
      gait.to(hoverAt ? 'hovering' : 'flying');
    }
  }

  function hoverWings(c) {
    // the stroke turns about the world's vertical, whatever the body's pitch
    bird.root.updateMatrixWorld();
    const axis = UP.clone().applyQuaternion(bird.root.getWorldQuaternion(q).invert()).normalize();
    for (const [w, s] of [[P.wingL, 1], [P.wingR, -1]]) {
      w.strokeAxis = axis.clone();
      w.sweep = c.sweep * s;
      w.elev = c.elev;
      w.twist = c.twist;
      w.fold = c.fold;
      w.fan = c.fan;
    }
  }

  function steer(dt, tgt, { arrive = false } = {}) {
    const to = tmp.copy(tgt).sub(pos);
    const dist = to.length();
    const want = Math.atan2(to.x, to.z);
    const v = Math.max(1, Math.hypot(vel.x, vel.z));
    // turn as fast as a coordinated bank up to ~55° allows (more agile birds bank harder)
    const maxRate = (GRAVITY * Math.tan(Math.min(65, 45 + 10 * (F.agility ?? 1)) * D)) / v;
    const err = wrapAngle(want - yaw);
    const rate = clamp(err * 2.2, -maxRate, maxRate);
    yawRate = damp(yawRate, rate, 4, dt);
    yaw += yawRate * dt;
    let speed = F.cruise * (arrive ? clamp(dist / (F.cruise * 1.2), 0.35, 1) : 1);
    const hs = damp(v, speed, 1.5, dt);
    const vyWant = clamp((tgt.y - pos.y) * 1.2, -hs * 0.45, hs * 0.38);
    vel.x = Math.sin(yaw) * hs;
    vel.z = Math.cos(yaw) * hs;
    vel.y = damp(vel.y, vyWant, 2.5, dt);
    return { dist, err, climb: vyWant / hs };
  }

  function updateFlying(dt) {
    resetPose();
    if (route) {
      routeT += dt;
      route(routeT, target);
    }
    const s = steer(dt, target);
    // flap or hold the wings: the style's burst schedule, but always flap to climb or when slow
    const needFlap = s.climb > 0.12 || Math.hypot(vel.x, vel.z) < F.cruise * 0.6;
    sched.step(dt * (F.hz > blurAbove ? strobeHz / F.hz : 1), { forceFlap: needFlap });
    let undulate = 0;
    if (sched.flapping) {
      const ph = flapPhase(dt, F.hz);
      if (F.style === 'hover') {
        // hummingbirds fly forward on a forward-tilted stroke plane
        const c = flapCycle(ph, { ...style, amp: 70, downFrac: 0.5, upFold: 0, twist: 40, bias: 0 });
        wingsFromCycle(c);
      } else wingsFromCycle(flapCycle(ph, style), 1 + Math.max(0, s.climb) * 0.8, clamp(yawRate * 0.5, -1, 1));
      undulate = style.bound ? 1 : 0;
    } else {
      bird.blur.amount = 0;
      glideWings(style.bound ? 'closed' : 'open');
      undulate = style.bound ? -1 : 0;
      if (!style.bound) vel.y -= (F.cruise / Math.max(2, F.glideRatio)) * dt * 0.5;
    }
    // bounding: up during the burst, a ballistic dip with the wings shut
    if (undulate) vel.y += undulate * GRAVITY * 0.35 * dt;
    pos.addScaledVector(vel, dt);
    const hs = Math.hypot(vel.x, vel.z);
    const bank = bankAngle(hs, yawRate);
    roll = damp(roll, -clamp(bank, -70 * D, 70 * D), 6, dt);
    pitchVis = damp(pitchVis, Math.atan2(vel.y, Math.max(0.5, hs)) * 0.9 + (sched.flapping ? 4 : 0) * D, 5, dt);
    bird.root.position.copy(pos);
    setRootRotation(yaw, pitchVis, roll);
    P.tail.fan = clamp(Math.abs(yawRate) * 0.1 + (hs < F.cruise * 0.7 ? 0.35 : 0), 0, 1);
    P.tail.yaw = clamp(-yawRate * 0.08, -0.3, 0.3);
    P.tail.pitch = clamp(-pitchVis * 0.3, -0.2, 0.2);
    P.legs.mode = 'tuck';
    P.legs.grip = 0.6;
    headLevel(clamp(yawRate * 0.25, -0.5, 0.5));
    if (landing && s.dist < landing.startAt) beginFinal();
  }

  function updateHover(dt) {
    resetPose();
    const t = performance.now() / 1000;
    const goal = tmp.copy(hoverAt);
    goal.x += noise1(t * 0.8, 1) * L * 0.15;
    goal.y += noise1(t * 0.9, 2) * L * 0.15;
    goal.z += noise1(t * 0.7, 3) * L * 0.15;
    // hold position with a soft spring
    vel.lerp(goal.sub(pos).multiplyScalar(3), 1 - Math.exp(-dt * 4));
    pos.addScaledVector(vel, dt);
    bird.root.position.copy(pos);
    const bodyPitch = F.style === 'hover' ? 42 * D : 32 * D;
    pitchVis = damp(pitchVis, bodyPitch, 6, dt);
    if (hoverFace) yaw = dampAngle(yaw, Math.atan2(hoverFace.x - pos.x, hoverFace.z - pos.z), 3, dt);
    setRootRotation(yaw, pitchVis, 0);
    const ph = flapPhase(dt, F.style === 'hover' ? F.hz : F.hz * 1.2);
    if (F.style === 'hover') hoverWings(hoverCycle(ph));
    else hoverWings(hoverCycle(ph, 58));
    P.tail.fan = 0.6 + 0.2 * Math.sin(t * 3);
    P.tail.pitch = -0.25;
    P.legs.mode = 'tuck';
    P.legs.grip = 0.4;
    // the head is still while the body works (a kingfisher's is rock steady over the water)
    headLevel(0);
    P.head.pitch -= F.style === 'hover' ? 0 : 0.5;
    if (landing) beginFinal();
  }
  let hoverFace = null;

  function beginFinal() {
    const f = perchFrame(landing.perch, frame);
    if (!f) return;
    landing.final = true;
    landing.t = 0;
    landing.p0 = pos.clone();
    landing.v0 = vel.clone();
    const end = new THREE.Vector3();
    perchedRoot(end, f);
    const dist = end.distanceTo(pos);
    landing.dur = clamp(dist / Math.max(1, Math.hypot(vel.x, vel.z) * 0.55), 0.5 + size * 0.3, 2.5 + size);
    gait.to('landing');
  }

  function updateLanding(dt) {
    resetPose();
    const Ld = landing;
    Ld.t += dt;
    const x = clamp(Ld.t / Ld.dur, 0, 1);
    const f = perchFrame(Ld.perch, frame);
    const end = new THREE.Vector3();
    const r = perchedRoot(end, f);
    // a Hermite curve: leave with the current velocity, arrive at rest (live end: the perch sways)
    const T = Ld.dur;
    const h00 = 2 * x ** 3 - 3 * x ** 2 + 1, h10 = x ** 3 - 2 * x ** 2 + x, h01 = -2 * x ** 3 + 3 * x ** 2;
    // come in from a little above (birds drop onto a perch)
    const lift = Math.sin(Math.PI * x) * size * 0.25 * (1 - x);
    pos.copy(Ld.p0).multiplyScalar(h00).addScaledVector(Ld.v0, h10 * T).addScaledVector(end, h01);
    pos.y += lift;
    const k = landingProfile(x);
    // heading: along the path, turning to the perched facing at the end
    const d = tmp.copy(end).sub(Ld.p0);
    const pathYaw = Math.atan2(d.x, d.z);
    yaw = dampAngle(yaw, lerp(pathYaw, r.yaw, smoothstep(0.4, 0.95, x)) , 8, dt);
    yaw = dampAngle(yaw, smoothstep(0.55, 1, x) > 0.5 ? r.yaw : yaw, 10 * smoothstep(0.55, 1, x), dt);
    const pitchFlare = lerp(0, perchOff.pitch + 25 * D, k.flare) - lerp(0, 25 * D, smoothstep(0.88, 1, x));
    pitchVis = damp(pitchVis, pitchFlare, 10, dt);
    bird.root.position.copy(pos);
    setRootRotation(yaw, pitchVis, 0, UP.clone().lerp(r.up, smoothstep(0.85, 1, x)));
    // wings: glide in, then swing forward, spread and tilt up as air brakes, with braking beats
    if (k.brake > 0.05) {
      const ph = flapPhase(dt, F.hz * (F.style === 'hover' ? 1 : 0.9));
      const c = F.style === 'hover' ? hoverCycle(ph) : flapCycle(ph, { ...style, amp: style.amp * 1.15, bias: 20, upFold: style.upFold * 0.5 });
      if (F.style === 'hover') hoverWings(c);
      else {
        wingsFromCycle(c, lerp(1, 1.1, k.brake));
        for (const w of [P.wingL, P.wingR]) { w.sweep += -28 * D * k.brake; w.twist += -22 * D * k.brake; w.fan = Math.max(w.fan, 0.9 * k.brake); }
      }
    } else glideWings('open');
    P.tail.fan = k.tailFan;
    P.tail.pitch = -0.35 * k.tailFan;
    // feet forward to meet the perch
    if (k.feetForward > 0.02) {
      P.legs.mode = 'ik';
      bird.root.updateMatrixWorld(true);
      footTargets(f);
      // early on the feet reach out ahead of where they will grip
      const inv = m4.copy(bird.root.matrixWorld).invert();
      const reachOut = tmp.copy(f.point).addScaledVector(heading(), size * 0.08 * (1 - x)).applyMatrix4(inv);
      P.legs.footL.lerp(reachOut, 1 - k.grip);
      P.legs.footR.lerp(reachOut, 1 - k.grip);
      P.legs.grip = k.grip;
      P.legs.spread = (1 - k.grip) * 0.8;
    } else { P.legs.mode = 'tuck'; P.legs.grip = 0.5; }
    headLevel(0);
    if (x >= 1) {
      perch = Ld.perch;
      landing = null;
      gait.to('perched');
      foldK = 0.15;
      tailFanK = 0.8;
      bird.blur.amount = 0;
      emit('land', { perch, mass: sp.size.mass });
      if (options.onPush) options.onPush(frame.point.clone(), sp.size.mass * 2);
    }
  }

  function updateHop(dt) {
    const H = hop;
    H.t += dt;
    const x = clamp(H.t / H.dur, 0, 1);
    const k = hopProfile(x);
    if (H.ground) {
      pos.lerpVectors(H.from, H.to, k.forward);
      pos.y = H.groundY + perchOff.offset.y * 0.8 + k.height * H.height - k.crouch * sp.legs.length * 0.4;
      bird.root.position.copy(pos);
      setRootRotation(yaw, perchOff.pitch * 0.6, 0);
      resetPose();
      for (const w of [P.wingL, P.wingR]) { w.fold = 1 - k.wingFlick * 0.6; w.lift = k.wingFlick * 0.3; }
      P.tail.pitch = k.wingFlick * 0.4;
      P.legs.mode = 'ik';
      bird.root.updateMatrixWorld(true);
      const inv = m4.copy(bird.root.matrixWorld).invert();
      const spread = Math.abs(bird.rig.legs.L.hip.x) * 1.4;
      const left = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
      const feetAt = new THREE.Vector3().lerpVectors(H.from, H.to, k.airborne ? k.forward : x < 0.5 ? 0 : 1);
      feetAt.y = H.groundY + k.height * H.height * 0.6;
      P.legs.footL.copy(feetAt).addScaledVector(left, spread).applyMatrix4(inv);
      P.legs.footR.copy(feetAt).addScaledVector(left, -spread).applyMatrix4(inv);
      P.legs.up.copy(UP).transformDirection(inv);
      P.legs.grip = 0.1;
      perchLayer.update(dt, { heading: heading().clone() });
    } else {
      // along the perch: the grip point slides along the tangent with a little hop
      perch.offsetAlong = lerp(H.fromAlong, H.toAlong, k.forward);
      updatePerched(dt);
      bird.root.position.addScaledVector(frame.up, k.height * H.height);
      for (const w of [P.wingL, P.wingR]) { w.fold = 1 - k.wingFlick * 0.5; w.lift += k.wingFlick * 0.3; }
      P.tail.pitch += k.wingFlick * 0.3;
    }
    if (x >= 1) {
      hop = null;
      gait.to(H.ground ? 'ground' : 'perched');
    }
  }

  // ---------------------------------------------------------------- API
  const api = {
    bird,
    gait,
    perchLayer,
    pos,
    vel,
    get state() {
      return gait.state;
    },
    get yaw() {
      return yaw;
    },
    get speed() {
      return vel.length();
    },
    /** Wingbeat frequency (Hz) this species flaps at. */
    get hz() {
      return F.hz;
    },
    get flapping() {
      return gait.state === 'hovering' || (gait.state === 'flying' && sched.flapping) || gait.state === 'takeoff';
    },
    set timeScale(v) {
      timeScale = v;
    },
    get timeScale() {
      return timeScale;
    },
    on(e, f) {
      (listeners[e] ??= []).push(f);
      return api;
    },
    /** Sit on a perch now (facing: ±1, which side). */
    perchAt(p, { facing: fc = 1 } = {}) {
      perch = p;
      facing = fc;
      const f = readPerch();
      perchOff = perchedOffset(bird, f?.radius ?? 0.02);
      gait.state = 'perched';
      gait.time = 0;
      foldK = 1;
      route = null;
      hoverAt = null;
      landing = null;
      takeoff = null;
      updatePerched(0);
      return api;
    },
    /** Stand on flat ground at height y (hopping birds forage there). */
    standOn(point, headingYaw = 0) {
      ground = point.y;
      pos.copy(point);
      yaw = headingYaw;
      perch = { point: point.clone(), up: UP.clone(), tangent: new THREE.Vector3(Math.cos(headingYaw), 0, -Math.sin(headingYaw)), radius: 0 };
      facing = 1;
      perchOff = perchedOffset(bird, 0);
      perchOff.pitch *= 0.6;
      gait.state = 'ground';
      return api;
    },
    /** Take off from the perch or the ground toward a direction (world, optional). */
    takeOff({ toward = null, climb = 0.6 } = {}) {
      if (!gait.can('takeoff')) return false;
      if (toward) yaw = Math.atan2(toward.x, toward.z);
      const dir = new THREE.Vector3(Math.sin(yaw), climb, Math.cos(yaw)).normalize();
      const dur = clamp(0.22 + 0.16 * Math.log10(sp.size.mass * 1000 + 1), 0.25, 0.85);
      takeoff = { t: 0, dur, dir, speed: clamp(2 + Math.sqrt(size) * 1.5, 2, 4.5), launched: false };
      gait.to('takeoff');
      phase = 0;
      emit('takeoff', {});
      return true;
    },
    /** Fly a route: fn(t, out) writes the target at time t. */
    follow(fn) {
      route = fn;
      routeT = 0;
      hoverAt = null;
      if (gait.state === 'hovering') gait.to('flying');
      return api;
    },
    /** Loop around a centre at a radius and height (a lazy circuit; soarers circle). */
    wander({ centre = new THREE.Vector3(), radius = 6, height = 3, speed = 1 } = {}) {
      const w = (F.cruise / radius) * 0.9 * speed;
      return api.follow((t, out) => out.set(centre.x + Math.cos(t * w) * radius * 1.15, centre.y + height + Math.sin(t * w * 1.7) * radius * 0.08, centre.z + Math.sin(t * w) * radius * 0.85));
    },
    flyTo(point) {
      route = null;
      target.copy(point);
      if (gait.state === 'hovering') gait.to('flying');
      return api;
    },
    /** Hover at a point (hummingbirds, kingfishers), facing a point. */
    hover(point, face = null) {
      hoverAt = point.clone();
      hoverFace = face ? face.clone() : null;
      if (gait.state === 'flying') gait.to('hovering');
      return api;
    },
    /** Land on a perch: approach, flare, feet forward, grip. */
    land(p, { facing: fc = facing } = {}) {
      if (!gait.airborne) return false;
      facing = fc;
      const f = perchFrame(p, frame);
      perchOff = perchedOffset(bird, f?.radius ?? 0.02);
      landing = { perch: p, t: 0, final: false, startAt: Math.max(2.5, size * 4 + F.cruise * 0.7) };
      // aim at a point behind and above the perch along the final facing
      const end = new THREE.Vector3();
      perchedRoot(end, f);
      const n = new THREE.Vector3().crossVectors(f.up, f.tangent).normalize().multiplyScalar(facing);
      route = null;
      target.copy(end).addScaledVector(n, -landing.startAt * 0.5).addScaledVector(UP, size * 0.6);
      if (gait.state === 'hovering') beginFinal();
      return true;
    },
    /** Hop along the perch by d metres (or on the ground toward a point). */
    hopBy(d) {
      if (gait.state === 'perched' && perch && 'offsetAlong' in perch) {
        hop = { t: 0, dur: 0.3 + size * 0.15, fromAlong: perch.offsetAlong, toAlong: perch.offsetAlong + d, height: L * 0.25, ground: false };
        gait.to('hopping');
        return true;
      }
      if (gait.state === 'ground') {
        const from = pos.clone();
        const to = from.clone().add(new THREE.Vector3(Math.sin(yaw) * d, 0, Math.cos(yaw) * d));
        hop = { t: 0, dur: 0.24 + size * 0.1, from, to, height: L * 0.45, ground: true, groundY: ground };
        gait.to('hopping');
        return true;
      }
      return false;
    },
    turnTo(y) {
      yaw = y;
    },
    /** Step the controller and write the bird's pose. */
    update(dtIn) {
      const dt = Math.min(dtIn, 1 / 20) * timeScale;
      gait.step(dt);
      switch (gait.state) {
        case 'perched': updatePerched(dt); break;
        case 'takeoff': updateTakeoff(dt); break;
        case 'flying': updateFlying(dt); break;
        case 'hovering': updateHover(dt); break;
        case 'landing': updateLanding(dt); break;
        case 'hopping': updateHop(dt); break;
        case 'ground': {
          resetPose();
          bird.root.position.set(pos.x, ground + perchOff.offset.y * 0.8, pos.z);
          setRootRotation(yaw, perchOff.pitch, 0);
          P.legs.mode = 'ik';
          bird.root.updateMatrixWorld(true);
          const inv = m4.copy(bird.root.matrixWorld).invert();
          const spread = Math.abs(bird.rig.legs.L.hip.x) * 1.4;
          const left = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
          const at = new THREE.Vector3(pos.x, ground, pos.z);
          P.legs.footL.copy(at).addScaledVector(left, spread).applyMatrix4(inv);
          P.legs.footR.copy(at).addScaledVector(left, -spread).applyMatrix4(inv);
          P.legs.up.copy(UP).transformDirection(inv);
          P.legs.grip = 0.1;
          perchLayer.update(dt, { heading: heading().clone() });
          break;
        }
      }
      // the neck's perched S: raised on the perch, stretched in line in the air (zero-sum over
      // the neck and head, so the head-level angles above stay right)
      const st = gait.state;
      const carTarget = st === 'perched' || st === 'hopping' || st === 'ground' || (st === 'landing' && landing && landing.t / landing.dur > 0.8) || (st === 'takeoff' && takeoff && !takeoff.launched) ? 1 : 0;
      carriageK = damp(carriageK, carTarget, carTarget > carriageK ? 5 : 8, dt);
      P.neck.carriage = carriageK * (sp.body.carriage ?? 0) * D;
      bird.applyPose();
    },
    setPosition(p) {
      pos.copy(p);
      bird.root.position.copy(p);
    },
  };
  if (perch) api.perchAt(perch);
  return api;
}

// ------------------------------------------------------------------ flocks

/**
 * createFlock(makeBird, sim, options): put a bird on every boid of a flock
 * simulation (flock.js createFlockSim) and pose each with a light flight driver
 * (no per-bird controller: phase, burst schedule, bank from turn rate). LOD by
 * distance: options.lodNear (m) hero/mid switch, lodFar mid/far.
 *   const sim = createFlockSim({ count: 30, spacing: sp.flight.spacing, minSpeed: … });
 *   const flock = createFlock((i) => createBird(id, { lods: ['mid', 'far'], lod: 'mid' }), sim);
 *   scene.add(flock.group);  …  flock.update(dt, camera);
 */
export function createFlock(makeBird, sim, { lodNear = 6, lodFar = 18, timeScale = 1 } = {}) {
  const group = new THREE.Group();
  group.name = 'flock';
  const members = [];
  for (let i = 0; i < sim.count; i++) {
    const bird = makeBird(i);
    const sp = bird.species;
    const style = FLIGHT_STYLES[sp.flight.style] ?? FLIGHT_STYLES.direct;
    group.add(bird.root);
    members.push({ bird, style, sched: createBurstSchedule(style, { seed: i * 7 + 1, hz: sp.flight.hz }), yaw: 0, yawRate: 0, roll: 0, pitch: 0, phase: Math.random() });
  }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), cam = new THREE.Vector3();
  const X = new THREE.Vector3(1, 0, 0), Zv = new THREE.Vector3(0, 0, 1);
  return {
    group,
    members,
    sim,
    timeScale,
    update(dtIn, camera = null) {
      const dt = Math.min(dtIn, 1 / 20) * this.timeScale;
      sim.step(dt);
      if (camera) camera.getWorldPosition(cam);
      for (let i = 0; i < members.length; i++) {
        const M = members[i];
        const b = M.bird, P = b.pose, sp = b.species;
        const vx = sim.vel[i * 3], vy = sim.vel[i * 3 + 1], vz = sim.vel[i * 3 + 2];
        b.root.position.set(sim.pos[i * 3], sim.pos[i * 3 + 1], sim.pos[i * 3 + 2]);
        const yaw = Math.atan2(vx, vz);
        const rate = wrapAngle(yaw - M.yaw) / Math.max(dt, 1e-4);
        M.yaw = yaw;
        M.yawRate = damp(M.yawRate, clamp(rate, -4, 4), 5, dt);
        const hs = Math.hypot(vx, vz);
        M.roll = damp(M.roll, -clamp(bankAngle(hs, M.yawRate), -1.1, 1.1), 5, dt);
        M.pitch = damp(M.pitch, Math.atan2(vy, Math.max(0.5, hs)), 5, dt);
        b.root.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw).multiply(q.setFromAxisAngle(X, -M.pitch)).multiply(q.setFromAxisAngle(Zv, M.roll));
        // pose: wings by the style's schedule
        const climbing = vy > hs * 0.12;
        M.sched.step(dt, { forceFlap: climbing });
        for (const w of [P.wingL, P.wingR]) { w.strokeAxis = null; w.lift = 0; }
        const fast = sp.flight.hz > 26;
        if (M.sched.flapping) {
          M.phase += dt * (fast ? 7 : sp.flight.hz);
          const c = flapCycle(M.phase, sp.flight.style === 'hover' ? { ...M.style, amp: 70, downFrac: 0.5, upFold: 0, twist: 40, bias: 0 } : M.style);
          for (const w of [P.wingL, P.wingR]) { w.elev = c.elev; w.fold = c.fold; w.sweep = c.sweep; w.twist = c.twist; w.fan = c.fan; }
          b.blur.amount = fast ? 1 : 0;
        } else {
          const closed = !!M.style.bound;
          for (const w of [P.wingL, P.wingR]) {
            w.elev = closed ? -4 * D : (sp.flight.style === 'soar' ? 6 : 3) * D;
            w.fold = closed ? 0.97 : sp.flight.style === 'flapGlide' ? 0.2 : 0.05;
            w.sweep = sp.flight.style === 'flapGlide' ? 22 * D : 3 * D;
            w.twist = 0;
            w.fan = sp.flight.style === 'soar' ? 1.15 : 0.5;
          }
          b.blur.amount = 0;
        }
        P.tail.fan = clamp(Math.abs(M.yawRate) * 0.3, 0, 1);
        P.tail.yaw = clamp(-M.yawRate * 0.08, -0.3, 0.3);
        P.legs.mode = 'tuck';
        P.head.yaw = clamp(M.yawRate * 0.2, -0.4, 0.4);
        P.head.pitch = -M.pitch * 0.8;
        P.head.roll = -M.roll * 0.8;
        // LOD by distance
        if (camera) {
          const d = cam.distanceTo(b.root.position) / Math.max(0.2, b.size);
          const want = d < lodNear ? 'hero' : d < lodFar ? 'mid' : 'far';
          if (b.lod !== want && !b.setLod(want)) b.setLod(want === 'hero' ? 'mid' : want === 'far' ? 'far' : 'mid');
        }
        b.applyPose();
      }
    },
    dispose() {
      for (const M of members) M.bird.dispose();
    },
  };
}
