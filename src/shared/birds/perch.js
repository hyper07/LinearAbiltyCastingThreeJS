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
import { envelopeAt } from './calls.js';

const D = Math.PI / 180;

/**
 * How far a perched bird turns its head each way (degrees from its heading): `behaviour.headYaw`,
 * else by kind — owls 135 (the famous 270° in all), raptors 150 (a deliberate look back over the
 * shoulder), parrots 130, the rest 120 (most songbirds turn about 110–130°).
 */
export function headYawLimit(sp) {
  if (sp.behaviour?.headYaw != null) return sp.behaviour.headYaw;
  if (sp.legs.feet === 'raptor') return (sp.eye.forward ?? 0) > 0.8 ? 135 : 150;
  if (sp.legs.feet === 'zygodactyl') return 130;
  return 120;
}

/**
 * How a species holds itself while it calls (the calling pose): raise = head up (deg), open = the
 * bill at the call's loudest (0…1 of the jaw's travel), throat = how far the throat feathers
 * puff, wings = a lift/quiver of the folded wings, tail = a flick/fan on loud notes, crest.
 * Songbirds sing with the head up and the throat swelling; an eagle throws its head back with the
 * bill wide; an owl screams with the head level, bill half open; a macaw squawks with the wings a
 * little raised and the tail fanned; a jay bobs and raises its crest. `song.pose` overrides.
 */
export function callStyle(sp) {
  const base = { raise: 26, open: 0.75, throat: 0.8, wings: 0, quiver: 0, tail: 0.3, crest: 0, bob: 0 };
  const k = sp.song?.kind;
  const by = {
    chip: { raise: 16, open: 0.5, throat: 0.5, tail: 0.5 },
    warble: { raise: 30, open: 0.8, throat: 1, tail: 0.25, wings: 0.05 },
    chirp: { raise: 22, open: 0.75, throat: 0.8, wings: 0.12, quiver: 0.6, tail: 0.5 },
    whistle: { raise: 18, open: 0.6, throat: 0.5, tail: 0.6, bob: 4 },
    jay: { raise: 10, open: 0.75, throat: 0.6, tail: 0.4, crest: 1, bob: 7 },
    twitter: { raise: 24, open: 0.7, throat: 1, wings: 0.12, quiver: 1, tail: 0.3 },
    squawk: { raise: 12, open: 0.7, throat: 0.4, wings: 0.25, tail: 0.6, bob: 5 },
    screech: { raise: 6, open: 0.55, throat: 0.3, tail: 0.1 },
    chatter: { raise: 42, open: 0.95, throat: 0.5, wings: 0.12, tail: 0.2 },
  };
  return { ...base, ...(by[k] ?? {}), ...(sp.song?.pose ?? {}) };
}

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
    callT: -1,
    callDur: 0,
    callEnv: null,
    callRate: 100,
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
      return st.singT >= 0 || st.callT >= 0;
    },
    /**
     * Perform a real call: `env` its loudness envelope (calls.js callEnvelope, `rate` per second)
     * over `duration` s. The bird takes its calling pose (callStyle) and opens and closes its bill
     * with the sound, the throat feathers puffing on the loud notes. `delay` s before the sound starts.
     */
    call(env, { rate = 100, duration = env ? env.length / rate : 1.5, delay = 0 } = {}) {
      st.callEnv = env;
      st.callRate = rate;
      st.callDur = duration;
      st.callT = -Math.max(0, delay) - 1e-6;
      st.callDelay = Math.max(0, delay);
      st.preenT = -1;
      st.singT = -1;
    },
    get calling() {
      return st.callT >= -st.callDelay - 1e-3 && st.callEnv != null && st.callT < st.callDur + 0.35;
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
          let deliberate = false;
          // now and then the thing it is interested in (the camera, the pointer)
          if (st.attention && rng() < st.interest) {
            deliberate = true;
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
          // the head turns as far as the species' neck allows (headYawLimit): idle glances stay
          // well inside it; only a deliberate look (at the camera) goes to the limit
          const maxYaw = headYawLimit(sp) * D * (deliberate ? 1 : 0.8);
          st.to = { yaw: clamp(yaw, -maxYaw, maxYaw), pitch: clamp(pitch, -40 * D, 35 * D), roll: (rng() - 0.5) * 0.4 * (Math.abs(pitch) > 15 * D ? 1 : 0.3) };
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
      } else if (st.callEnv && st.callT < st.callDur + 0.35 && st.callT > -st.callDelay - 0.01) {
        // a real call: the calling pose, the bill following the sound's envelope
        st.callT += dt;
        const C = callStyle(sp);
        const t = st.callT;
        const k = smoothstep(-0.25, 0.05, t) * (1 - smoothstep(st.callDur, st.callDur + 0.35, t));
        const e = envelopeAt(st.callEnv, st.callRate, t);
        P.jaw = k * C.open * (0.06 + 0.94 * e);
        pitch = lerp(pitch, (C.raise + C.bob * e) * D, k);
        yaw = lerp(yaw, yaw * 0.3, k);
        roll *= 1 - k;
        P.throat = k * C.throat * (0.35 + 0.65 * e);
        P.fluff = Math.max(P.fluff, k * 0.12);
        const q = C.quiver ? Math.sin(st.t * 55) * C.quiver * e : 0;
        P.wingL.lift += k * (C.wings * (0.5 + 0.5 * e) + 0.06 * q);
        P.wingR.lift += k * (C.wings * (0.5 + 0.5 * e) + 0.06 * q);
        P.tail.pitch += k * C.tail * e * 0.35;
        P.tail.fan += k * C.tail * e * 0.5;
        if (C.crest) P.crest = Math.max(P.crest, k * C.crest);
        if (t >= st.callDur + 0.35) { st.callEnv = null; st.callT = -1; P.throat = 0; }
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
      if (!st.callEnv) P.throat = damp(P.throat ?? 0, 0, 10, dt);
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
      if (B.crestUp != null) P.crest = Math.max(lerp(B.crestUp * 0.5, 1, sched.alert), st.callEnv ? callStyle(sp).crest : 0);
      return P;
    },
  };
  return layer;
}
