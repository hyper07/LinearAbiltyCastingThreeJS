// createPerchBehaviour(bird): the perched bird's life — breathing, glances made
// of fast saccades and still holds with the head stabilised in the world while
// the branch sways, blinks, tail flicks (and a robin's bob), ruffle-and-shake,
// preening bouts, a jay's crest. Timings follow Feather Lab's hummingbird
// (src/shared/feather/bird/motion/*), scaled by each species' `behaviour`.
// The schedule itself is pure (biomech.js createPerchSchedule).
//
// It writes onto bird.pose (head, neck, blink, tail, fluff, shake, jaw, crest,
// wing lifts, chest breath) on top of the perched base pose the flight
// controller sets; call layer.update(dt, { heading, attention }) after it.
import * as THREE from 'three';
import { createPerchSchedule, ruffleProfile, tailFlick, breath } from './biomech.js';
import { clamp, lerp, smoothstep, noise1, damp, mulberry32 } from './math.js';
import { headAngles } from './rig.js';

const D = Math.PI / 180;

export function createPerchBehaviour(bird, { seed = 7, alert = 0.3 } = {}) {
  const sp = bird.species;
  const B = sp.behaviour ?? {};
  const sched = createPerchSchedule(B, { seed, alert });
  const rng = mulberry32(seed * 31 + 5);
  const st = {
    breathPhase: 0,
    gaze: { yaw: 0, pitch: 0, roll: 0 },
    from: { yaw: 0, pitch: 0, roll: 0 },
    to: { yaw: 0, pitch: 0, roll: 0 },
    sacT: 1,
    sacDur: 0.05,
    blinkT: -1,
    blinkDur: 0.15,
    flickT: -1,
    flickS: 1,
    ruffleT: -1,
    ruffleDur: 1.5,
    preenT: -1,
    preenDur: 3,
    preenSide: 1,
    preenSpot: 'wing',
    singT: -1,
    singDur: 1,
    t: 0,
    attention: null,
    interest: 0.35,
  };
  const qInv = new THREE.Quaternion();
  const dir = new THREE.Vector3();
  const layer = {
    schedule: sched,
    state: st,
    /** 0 calm … 1 alert: shorter holds, wider glances, faster breathing. */
    set alert(v) {
      sched.alert = clamp(v, 0, 1);
    },
    get alert() {
      return sched.alert;
    },
    /** Something to look at now and then (world point), or null. interest 0…1: how often. */
    setAttention(point, interest = 0.35) {
      st.attention = point;
      st.interest = interest;
    },
    startle() {
      sched.alert = Math.min(1, sched.alert + 0.5);
      st.flickT = 0;
      st.flickS = 1;
      st.blinkT = 0;
    },
    ruffle() {
      st.ruffleT = 0;
      st.ruffleDur = 1.5;
    },
    /** Open the bill in time with a phrase of song (seconds). */
    sing(duration = 1.5) {
      st.singT = 0;
      st.singDur = duration;
    },
    get singing() {
      return st.singT >= 0;
    },
    preen(side = 1) {
      st.preenT = 0;
      st.preenSide = side;
      st.preenDur = 3;
    },
    get busy() {
      return st.ruffleT >= 0 || st.preenT >= 0;
    },
    /**
     * Layer the idle life onto bird.pose. heading: the bird's facing in the world
     * (unit vector, horizontal). The head is held level in the world: whatever the
     * body does (sway, bob), the eyes stay put — as a real bird's do.
     */
    update(dt, { heading = null } = {}) {
      const P = bird.pose;
      st.t += dt;
      sched.alert = damp(sched.alert, B.calm ?? 0.3, 0.05, dt);
      for (const ev of sched.step(dt)) {
        if (ev.type === 'blink') { st.blinkT = 0; st.blinkDur = ev.duration; }
        else if (ev.type === 'glance') {
          st.from = { ...st.gaze };
          let { yaw, pitch } = ev;
          // now and then the thing it is interested in (the camera, the pointer)
          if (st.attention && rng() < st.interest) {
            bird.root.updateMatrixWorld();
            const head = bird.headPosition(new THREE.Vector3());
            dir.copy(st.attention).sub(head);
            const h = heading ?? new THREE.Vector3(0, 0, 1).applyQuaternion(bird.root.quaternion).setY(0).normalize();
            const yawW = Math.atan2(dir.x, dir.z) - Math.atan2(h.x, h.z);
            yaw = Math.atan2(Math.sin(yawW), Math.cos(yawW));
            // one eye or both: a bird looks side-on as often as bill-on
            if (rng() < 0.5) yaw += (rng() < 0.5 ? -1 : 1) * 55 * D * (sp.eye.forward > 0.8 ? 0 : 1);
            pitch = Math.atan2(dir.y, Math.hypot(dir.x, dir.z));
          }
          const maxYaw = (sp.eye.forward > 0.8 ? 120 : 105) * D;
          st.to = { yaw: clamp(yaw, -maxYaw, maxYaw), pitch: clamp(pitch, -50 * D, 45 * D), roll: (rng() - 0.5) * 0.5 * (Math.abs(pitch) > 15 * D ? 1 : 0.3) };
          st.sacT = 0;
          st.sacDur = ev.duration;
        } else if (ev.type === 'tailFlick') { st.flickT = 0; st.flickS = ev.strength; }
        else if (ev.type === 'ruffle') { st.ruffleT = 0; st.ruffleDur = ev.duration; }
        else if (ev.type === 'preen') { st.preenT = 0; st.preenDur = ev.duration; st.preenSide = ev.side; st.preenSpot = ev.spot; }
      }
      // saccade: fast, then the head holds still
      st.sacT += dt;
      const k = smoothstep(0, 1, clamp(st.sacT / Math.max(0.02, st.sacDur), 0, 1));
      st.gaze.yaw = lerp(st.from.yaw, st.to.yaw, k);
      st.gaze.pitch = lerp(st.from.pitch, st.to.pitch, k);
      st.gaze.roll = lerp(st.from.roll, st.to.roll, k);
      // micro-drift while holding (tiny, the head is nearly locked)
      const drift = 0.6 * D;
      let yaw = st.gaze.yaw + noise1(st.t * 0.7, 3) * drift;
      let pitch = st.gaze.pitch + noise1(st.t * 0.6, 9) * drift;
      let roll = st.gaze.roll;
      // preening: the head swings round to the wing or down to the breast and nibbles
      let preenK = 0;
      if (st.preenT >= 0) {
        st.preenT += dt;
        const x = st.preenT / st.preenDur;
        preenK = smoothstep(0, 0.12, x) * (1 - smoothstep(0.85, 1, x));
        const wing = st.preenSpot === 'wing';
        yaw = lerp(yaw, st.preenSide * (wing ? 150 : 35) * D, preenK);
        pitch = lerp(pitch, (wing ? -25 : -75) * D, preenK);
        roll = lerp(roll, st.preenSide * (wing ? 0.5 : 0.2), preenK);
        P.jaw = preenK * (0.25 + 0.25 * Math.max(0, Math.sin(st.preenT * 22)));
        if (x >= 1) st.preenT = -1;
      } else if (st.singT >= 0) {
        // song: bill open and quivering, head up, the throat swelling
        st.singT += dt;
        const x = st.singT / st.singDur;
        const k = smoothstep(0, 0.08, x) * (1 - smoothstep(0.9, 1, x));
        P.jaw = k * (0.3 + 0.35 * Math.abs(Math.sin(st.singT * 34)) * (0.5 + 0.5 * Math.sin(st.singT * 7)));
        pitch = lerp(pitch, 22 * D, k);
        P.fluff = Math.max(P.fluff, k * 0.25);
        if (x >= 1) st.singT = -1;
      } else P.jaw = damp(P.jaw, 0, 12, dt);
      // head stabilisation: the angles above are in the world (heading frame, level);
      // take the body's own orientation out
      bird.root.updateMatrixWorld();
      const hdg = heading ?? new THREE.Vector3(0, 0, 1).applyQuaternion(bird.root.quaternion).setY(0).normalize();
      const baseYaw = Math.atan2(hdg.x, hdg.z);
      dir.set(Math.sin(baseYaw + yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(baseYaw + yaw) * Math.cos(pitch));
      qInv.copy(bird.root.getWorldQuaternion(new THREE.Quaternion())).invert();
      dir.applyQuaternion(qInv);
      // the body's own roll and tilt, taken out so the horizon stays level for the eyes
      const upL = new THREE.Vector3(0, 1, 0).applyQuaternion(qInv);
      const h = headAngles(dir, upL);
      P.head.yaw = h.yaw;
      P.head.pitch = h.pitch - P.neck.pitch;
      P.head.roll = h.roll + roll;
      // breathing
      st.breathPhase += dt * sched.breathHz();
      P.chest.breath = breath(st.breathPhase) * (1 + preenK * 0.3);
      // blink
      if (st.blinkT >= 0) {
        st.blinkT += dt;
        const x = st.blinkT / st.blinkDur;
        P.blink = x < 0.4 ? smoothstep(0, 0.4, x) : 1 - smoothstep(0.4, 1, x);
        if (x >= 1) { st.blinkT = -1; P.blink = 0; }
      }
      // tail flick (+ a robin's bob: the body dips and the wings flick with it)
      let flick = 0;
      if (st.flickT >= 0) {
        st.flickT += dt;
        flick = tailFlick(st.flickT, st.flickS);
        if (st.flickT > 0.7) st.flickT = -1;
      }
      P.tail.pitch += flick * 0.5;
      P.tail.fan += flick * 0.35;
      if (B.bob) {
        P.hips.crouch += flick * bird.species.legs.length * 0.25;
        P.wingL.lift += flick * 0.12;
        P.wingR.lift += flick * 0.12;
      }
      // ruffle and shake
      if (st.ruffleT >= 0) {
        st.ruffleT += dt;
        const r = ruffleProfile(st.ruffleT / st.ruffleDur);
        P.fluff = Math.max(P.fluff, r.lift);
        P.shake = r.shake * 0.35;
        P.wingL.lift += r.wings * 0.3;
        P.wingR.lift += r.wings * 0.3;
        P.tail.fan += r.wings * 0.6;
        if (st.ruffleT >= st.ruffleDur) { st.ruffleT = -1; P.shake = 0; }
      } else P.shake = 0;
      // a preened wing lifts a little off the body
      if (preenK > 0 && st.preenSpot === 'wing') (st.preenSide > 0 ? P.wingL : P.wingR).lift += preenK * 0.25;
      if (B.crestUp != null) P.crest = lerp(B.crestUp * 0.5, 1, sched.alert);
      return P;
    },
  };
  return layer;
}
