// Bird flight and gait biomechanics: pure functions and small state machines,
// node-importable (no three.js). The controllers in flight.js / perch.js turn
// these numbers into a pose; tests/unit/birds.test.mjs checks them.
//
// Angles are radians unless a name ends in Deg. Wing pose fields (per wing):
//   elev   stroke angle about the body's long axis (+ up)
//   fold   0 spread … 1 folded against the body
//   sweep  + swept back (about the body's vertical axis)
//   twist  + leading edge down (pronation, the downstroke's angle of attack)
//   fan    0 closed … 1 primaries fanned / slotted
import { clamp, lerp, smoothstep, saturate, mulberry32, randSkew, rand } from './math.js';

export const GRAVITY = 9.81;
export const AIR_DENSITY = 1.225;
const D = Math.PI / 180;

/**
 * Wingbeat frequency from size (Pennycuick 1996, flapping birds in cruising flight):
 *   f = m^(3/8) · g^(1/2) · b^(-23/24) · S^(-1/3) · ρ^(-3/8)
 * massKg, spanM, areaM2 → Hz. A robin (18 g, 0.22 m, 0.0085 m²) gives ≈ 14 Hz;
 * a bald eagle (4.5 kg, 2 m, 0.6 m²) ≈ 3 Hz. Hummingbirds hover well above it (≈ 2×):
 * use a species' measured value when there is one.
 */
export function wingbeatHz(massKg, spanM, areaM2) {
  return Math.pow(massKg, 3 / 8) * Math.sqrt(GRAVITY) * Math.pow(spanM, -23 / 24) * Math.pow(areaM2, -1 / 3) * Math.pow(AIR_DENSITY, -3 / 8);
}

/** Aspect ratio b²/S. */
export const aspectRatio = (spanM, areaM2) => (spanM * spanM) / areaM2;
/** Wing loading N/m². */
export const wingLoading = (massKg, areaM2) => (massKg * GRAVITY) / areaM2;
/** Minimum-power-ish cruise speed from wing loading (m/s): V ≈ k·√(W/S / ρ). */
export const cruiseSpeed = (massKg, areaM2) => 1.1 * Math.sqrt(wingLoading(massKg, areaM2) / AIR_DENSITY);

/**
 * Flight styles. Each is the stroke shape (degrees), the share of the cycle that
 * is downstroke, how much the hand folds on the upstroke, and how the bird
 * strings beats together.
 *   hover      hummingbird: near-horizontal figure-eight stroke, wing inverts on the backstroke, no fold
 *   bounding   small passerines: a burst of beats, then wings shut tight, a ballistic bound
 *   direct     steady beats (kingfisher, parrots): whirring, no glides
 *   flapGlide  swallows, jays: beats then short swooping glides with wings half-open
 *   soar       eagles: wings held out and slotted, a few slow deep beats now and then
 *   buoyant    owls: slow, soft, deep beats and long glides, quartering
 */
export const FLIGHT_STYLES = {
  hover: { amp: 62, bias: 0, downFrac: 0.5, upFold: 0, sweepUp: 0, twist: 55, fanDown: 0.4, glide: false },
  bounding: { amp: 58, bias: 8, downFrac: 0.56, upFold: 0.72, sweepUp: 25, twist: 14, fanDown: 0.55, glide: false, bound: { flaps: [3, 6], pause: [0.12, 0.3] } },
  direct: { amp: 52, bias: 6, downFrac: 0.55, upFold: 0.45, sweepUp: 18, twist: 12, fanDown: 0.5, glide: false },
  flapGlide: { amp: 50, bias: 10, downFrac: 0.57, upFold: 0.5, sweepUp: 24, twist: 12, fanDown: 0.45, glide: true, bursts: { flaps: [2, 5], glide: [0.4, 1.2] } },
  soar: { amp: 38, bias: 10, downFrac: 0.6, upFold: 0.22, sweepUp: 12, twist: 8, fanDown: 1, glide: true, bursts: { flaps: [2, 4], glide: [3, 7] } },
  buoyant: { amp: 48, bias: 12, downFrac: 0.6, upFold: 0.35, sweepUp: 15, twist: 10, fanDown: 0.7, glide: true, bursts: { flaps: [3, 6], glide: [0.8, 2] } },
};

/**
 * One wingbeat. phase in [0, 1): 0 = top of the stroke, the downstroke runs to
 * downFrac (the slower, power half), the upstroke back to 1. Returns a wing pose.
 * Downstroke: extended, pronated, primaries closed into one surface.
 * Upstroke: the hand folds and sweeps back (passerines strongly), supinated.
 */
export function flapCycle(phase, style, out = {}) {
  const s = typeof style === 'string' ? FLIGHT_STYLES[style] : style;
  const p = phase - Math.floor(phase);
  const amp = s.amp * D;
  const bias = s.bias * D;
  if (p < s.downFrac) {
    const u = p / s.downFrac;
    out.elev = bias + amp * Math.cos(Math.PI * u);
    out.fold = 0.04;
    out.sweep = -4 * D * Math.sin(Math.PI * u);
    out.twist = s.twist * D * Math.sin(Math.PI * u);
    out.fan = s.fanDown;
    out.down = true;
  } else {
    const u = (p - s.downFrac) / (1 - s.downFrac);
    const k = Math.sin(Math.PI * u);
    out.elev = bias - amp * Math.cos(Math.PI * u);
    out.fold = 0.04 + s.upFold * k;
    out.sweep = s.sweepUp * D * k;
    out.twist = -s.twist * 0.6 * D * k;
    out.fan = s.fanDown * (1 - 0.6 * k);
    out.down = false;
  }
  return out;
}

/**
 * Hummingbird hover: the wing sweeps forward and back in a near-horizontal plane
 * (the body is pitched up ~45° so that plane is tilted on the body), tracing a
 * figure-eight; it turns upside down on the backstroke so both halves lift.
 */
export function hoverCycle(phase, ampDeg = 62, out = {}) {
  const p = phase - Math.floor(phase);
  const a = 2 * Math.PI * p;
  out.sweep = -ampDeg * D * Math.cos(a); // forward (−) at p=0 … back (+) at p=.5
  out.elev = 9 * D * Math.sin(2 * a); // the figure-eight: two vertical lobes per stroke
  out.twist = 60 * D * Math.sin(a); // forward stroke pronated, backstroke inverted
  out.fold = 0;
  out.fan = 0.35;
  out.down = p < 0.5;
  return out;
}

/** Bank angle for a coordinated turn: tan φ = v·ω / g. */
export function bankAngle(speed, turnRate) {
  return Math.atan((speed * turnRate) / GRAVITY);
}

/** Turn radius from speed and bank: r = v² / (g tan φ). */
export function turnRadius(speed, bank) {
  return (speed * speed) / (GRAVITY * Math.max(1e-6, Math.tan(Math.abs(bank))));
}

/** Gliding sink rate (m/s) at airspeed v with a glide ratio L/D. */
export const sinkRate = (speed, glideRatio) => speed / Math.max(1, glideRatio);

/**
 * Bounding / flap-gliding schedule: alternate bursts of beats with closed-wing
 * bounds (bounding) or open-wing glides (flapGlide, soar, buoyant).
 * createBurstSchedule(style, { seed, hz }) → step(dt) → { flapping, phase, beat, glideT }
 */
export function createBurstSchedule(style, { seed = 1, hz = 10 } = {}) {
  const s = typeof style === 'string' ? FLIGHT_STYLES[style] : style;
  const rng = mulberry32(seed);
  const plan = s.bound ?? s.bursts ?? null;
  const state = { flapping: true, phase: rng(), beat: 0, beats: 0, glideT: 0, glideFor: 0, closed: !!s.bound, hz };
  const pickBeats = () => (plan ? Math.round(rand(rng, plan.flaps[0], plan.flaps[1])) : Infinity);
  const pickPause = () => (plan ? rand(rng, ...(s.bound ? plan.pause : plan.glide)) : 0);
  state.beats = pickBeats();
  state.step = (dt, { forceFlap = false } = {}) => {
    if (state.flapping) {
      const before = state.phase;
      state.phase += dt * state.hz;
      const done = Math.floor(state.phase) - Math.floor(before);
      state.beat += done;
      // a burst ends at the top of a stroke
      if (!forceFlap && plan && state.beat >= state.beats) {
        state.flapping = false;
        state.phase = Math.ceil(before) % 1;
        state.glideT = 0;
        state.glideFor = pickPause();
      }
    } else {
      state.glideT += dt;
      if (forceFlap || state.glideT >= state.glideFor) {
        state.flapping = true;
        state.beat = 0;
        state.beats = pickBeats();
        state.phase = 0;
      }
    }
    return state;
  };
  return state;
}

/**
 * Take-off (normalised time 0…1 over `duration`, ≈ 0.25–0.6 s by size):
 *   0 – .3   crouch: legs bend, body drops and pitches forward, wings start to lift
 *   .3 – .55 leap: legs straighten hard (most of the first lift on small birds), wings up
 *   .55 – 1  first beats, deep and fast, tail fanned and down; feet let go and tuck
 */
export function takeoffProfile(t) {
  const x = clamp(t, 0, 1);
  return {
    crouch: smoothstep(0, 0.25, x) * (1 - smoothstep(0.3, 0.45, x)),
    leap: smoothstep(0.3, 0.5, x),
    wingsUp: smoothstep(0.1, 0.4, x),
    flap: smoothstep(0.45, 0.6, x),
    ampBoost: 1.3 - 0.3 * smoothstep(0.6, 1, x),
    tailFan: 1 - 0.6 * smoothstep(0.7, 1, x),
    legsTuck: smoothstep(0.65, 1, x),
  };
}

/**
 * Landing (normalised over the last approach):
 *   0 – .5   approach glide, slowing
 *   .5 – .85 flare: body pitches up (≈ 50–70°), wings swing forward, spread and twist up
 *            as air brakes, tail fans and drops, feet reach forward
 *   .85 – 1  touch: feet grip, a last brake beat, wings fold over ~.4 s after
 */
export function landingProfile(t) {
  const x = clamp(t, 0, 1);
  return {
    flare: smoothstep(0.45, 0.82, x),
    brake: smoothstep(0.6, 0.85, x) * (1 - smoothstep(0.95, 1, x) * 0.5),
    feetForward: smoothstep(0.5, 0.8, x),
    tailFan: smoothstep(0.4, 0.75, x),
    grip: smoothstep(0.9, 1, x),
  };
}

/** Distance needed to slow from v0 to v1 at deceleration a (m). */
export const brakingDistance = (v0, v1, a) => Math.max(0, (v0 * v0 - v1 * v1) / (2 * Math.max(1e-6, a)));

// --------------------------------------------------------------- gait state machine

/**
 * The locomotion states and the moves between them. A bird is always in one;
 * the controllers ask to change, the machine says whether it may.
 *   perched → hopping | takeoff | preening*
 *   ground  → hopping | takeoff
 *   takeoff → flying
 *   flying  → hovering | landing | flying
 *   hovering→ flying | landing
 *   landing → perched | ground
 * (*preening etc. are perched activities, not gait states)
 */
export const GAIT = {
  perched: ['hopping', 'takeoff'],
  ground: ['hopping', 'takeoff'],
  hopping: ['perched', 'ground', 'takeoff'],
  takeoff: ['flying', 'hovering'],
  flying: ['hovering', 'landing'],
  hovering: ['flying', 'landing'],
  landing: ['perched', 'ground', 'flying'],
};

export function createGait(initial = 'perched') {
  if (!GAIT[initial]) throw new Error(`unknown gait ${initial}`);
  const g = {
    state: initial,
    time: 0,
    history: [initial],
    can(next) {
      return GAIT[g.state].includes(next);
    },
    to(next) {
      if (!g.can(next)) return false;
      g.state = next;
      g.time = 0;
      g.history.push(next);
      if (g.history.length > 32) g.history.shift();
      return true;
    },
    step(dt) {
      g.time += dt;
      return g.state;
    },
    get airborne() {
      return g.state === 'flying' || g.state === 'hovering' || g.state === 'takeoff' || g.state === 'landing';
    },
  };
  return g;
}

/**
 * A two-footed hop (passerines on the ground or along a branch): the body
 * crouches, springs, flies a low parabola with the wings flicked, lands and
 * settles. t 0…1; returns height (fraction of hop height), forward fraction,
 * crouch and a small wing flick.
 */
export function hopProfile(t) {
  const x = clamp(t, 0, 1);
  const air = clamp((x - 0.2) / 0.6, 0, 1);
  return {
    height: x < 0.2 || x > 0.8 ? 0 : 4 * air * (1 - air),
    forward: smoothstep(0.2, 0.8, x),
    crouch: smoothstep(0, 0.2, x) * (1 - smoothstep(0.2, 0.3, x)) + smoothstep(0.8, 0.88, x) * (1 - smoothstep(0.88, 1, x)) * 0.7,
    wingFlick: Math.sin(Math.PI * air) * 0.35,
    airborne: x > 0.2 && x < 0.8,
  };
}

// ------------------------------------------------------------ perched behaviour

/**
 * The perched bird's own schedule (the Feather Lab hummingbird's timings, scaled
 * per species): fixations held for a skewed time, saccades whose length grows
 * with the angle (a + b·deg, the lab's 0.038 s + 0.42 ms/deg), blinks, a ruffle
 * now and then, tail flicks, preening bouts. Returns a scheduler whose step(dt)
 * gives the events that fire this frame.
 */
export const PERCH_DEFAULTS = {
  breathHz: [0.9, 1.6],
  holdCalm: [0.4, 1.8],
  holdAlert: [0.22, 0.9],
  saccade: [0.038, 0.00042],
  blinkEvery: [1.8, 5.5],
  ruffleEvery: [40, 90],
  tailEvery: [3, 9],
  preenEvery: [14, 40],
  glanceRange: [70, 30], // yaw, pitch degrees
};

export function saccadeDuration(degrees, saccade = PERCH_DEFAULTS.saccade) {
  return saccade[0] + saccade[1] * Math.abs(degrees);
}

export function createPerchSchedule(behaviour = {}, { seed = 7, alert = 0.3 } = {}) {
  const B = { ...PERCH_DEFAULTS, ...behaviour };
  const rng = mulberry32(seed);
  const next = { glance: 0.2, blink: rand(rng, ...B.blinkEvery), ruffle: rand(rng, B.ruffleEvery[0] * 0.3, B.ruffleEvery[1] * 0.5), tail: rand(rng, ...B.tailEvery), preen: rand(rng, ...B.preenEvery) };
  const s = {
    B,
    alert,
    t: 0,
    busyUntil: 0,
    gaze: { yaw: 0, pitch: 0 },
    step(dt) {
      s.t += dt;
      const ev = [];
      if (s.t >= next.blink) {
        ev.push({ type: 'blink', duration: 0.12 + rng() * 0.08 });
        next.blink = s.t + rand(rng, ...B.blinkEvery) * (rng() < 0.15 ? 0.15 : 1); // now and then a double blink
      }
      if (s.t >= next.glance && s.t >= s.busyUntil) {
        const [yr, pr] = B.glanceRange;
        const yaw = (rng() * 2 - 1) * yr * D * (0.4 + 0.6 * s.alert);
        const pitch = ((rng() * 2 - 1) * pr - 4) * D;
        const deg = Math.hypot(yaw - s.gaze.yaw, pitch - s.gaze.pitch) / D;
        const hold = lerp(randSkew(rng, ...B.holdCalm), randSkew(rng, ...B.holdAlert), s.alert);
        const dur = saccadeDuration(deg, B.saccade);
        s.gaze = { yaw, pitch };
        ev.push({ type: 'glance', yaw, pitch, duration: dur, hold });
        // a head turn of more than ~25° takes a blink with it (birds blink with saccades)
        if (deg > 25 && rng() < 0.5) ev.push({ type: 'blink', duration: 0.1 });
        next.glance = s.t + dur + hold;
      }
      if (s.t >= next.tail && s.t >= s.busyUntil) {
        ev.push({ type: 'tailFlick', strength: 0.5 + rng() * 0.5 });
        next.tail = s.t + rand(rng, ...B.tailEvery);
      }
      if (s.t >= next.ruffle && s.t >= s.busyUntil) {
        const dur = 1.3 + rng() * 0.5;
        ev.push({ type: 'ruffle', duration: dur });
        s.busyUntil = s.t + dur;
        next.ruffle = s.t + rand(rng, ...B.ruffleEvery);
      } else if (s.t >= next.preen && s.t >= s.busyUntil) {
        const dur = 2.2 + rng() * 2.5;
        ev.push({ type: 'preen', duration: dur, side: rng() < 0.5 ? 1 : -1, spot: rng() < 0.6 ? 'wing' : 'breast' });
        s.busyUntil = s.t + dur;
        next.preen = s.t + rand(rng, ...B.preenEvery);
      }
      return ev;
    },
    /** breaths per second now */
    breathHz() {
      return lerp(B.breathHz[0], B.breathHz[1], s.alert);
    },
  };
  return s;
}

/** A ruffle-and-shake (lab: ~1.5 s): feathers lift, a fast body shake, settle. t 0…1. */
export function ruffleProfile(t) {
  const x = clamp(t, 0, 1);
  const lift = smoothstep(0, 0.2, x) * (1 - smoothstep(0.65, 1, x));
  const shakeEnv = smoothstep(0.2, 0.3, x) * (1 - smoothstep(0.5, 0.62, x));
  return { lift, shake: shakeEnv * Math.sin(x * 2 * Math.PI * 9), wings: smoothstep(0.15, 0.3, x) * (1 - smoothstep(0.55, 0.7, x)) * 0.5 };
}

/** A tail flick (robins and chats flick and fan): up fast, down slow. t in seconds since the flick. */
export function tailFlick(t, strength = 1) {
  if (t < 0 || t > 0.6) return 0;
  return strength * (t < 0.08 ? t / 0.08 : Math.exp(-(t - 0.08) * 9));
}

/** Breathing: a slightly asymmetric chest swell (inhale shorter than exhale). */
export function breath(phase) {
  const p = phase - Math.floor(phase);
  return p < 0.4 ? smoothstep(0, 0.4, p) : 1 - smoothstep(0.4, 1, p);
}

export const _internal = { saturate };
