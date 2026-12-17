/**
 * Acting helpers — the classic animation principles as pure functions of time.
 * No DOM, no three.js, no state carried between frames: every value is computed in
 * closed form from `t`, so frames can render in any order (a scrubber, a parallel
 * renderer, a replay) and the same `t` always gives the same pose.
 *
 * Learnt from John Heibel's ClaudeAnimationBase (MIT, vendor/claude-animation-base/,
 * knowledge/painted-animation.md) and written for this repo: the painted 2D kit
 * (src/shared/painted/) builds on it, and three.js scenes use it as-is — feed the
 * numbers to a group's position/scale/rotation or to a plush rig's pose channels.
 *
 *   ease, easeIn, easeOut, easeInOut, backOut, elasticOut   slow in / slow out, overshoot
 *   seg, kf, lerp, clamp, frac, wob, hash                    progress, keyframes, stable randomness
 *   kick, ring                                               damped settles after events (follow-through)
 *   arcPt, jump, take, anticipate, squash                    arcs, hops with anticipation, takes, volume-kept squash
 *   lagged, drag, overlap                                    overlapping action: parts trail the part they hang off
 *   detwin, detwinAll                                        avoid twinning: per-part / per-character offsets
 *   onTwos, spinView, turn                                   held drawings, turns through drawn key views
 *   actedTimeline                                            emotions that ACT their changes (eyes lead, squint,
 *                                                            take, settle with overshoot, parts overlap)
 *
 * dance.js keeps the stateful `spring(s, goal, k, d, dt)` for live rigs; the closed-form
 * spring here is `kick(t, t0)`.
 */

export const TAU = Math.PI * 2;

/* ------------------------------------------------------------------ basics */

export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const lerp = (a, b, k) => a + (b - a) * k;
export const frac = (x) => x - Math.floor(x);
/** 0..1 progress of t through [a, b] (clamped). */
export const seg = (t, a, b) => (b === a ? (t >= b ? 1 : 0) : clamp((t - a) / (b - a)));
/** A sine wobble: freq in Hz, phase in turns. */
export const wob = (t, freq = 1, phase = 0) => Math.sin((t * freq + phase) * TAU);
/** A stable pseudo-random 0..1 per integer (or any number): star positions, tuft heights, per-character seeds. */
export const hash = (i) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/* ------------------------------------------------------------------ easing (slow in, slow out) */

/** Smoothstep: eases out of one pose and into the next. */
export const ease = (x) => {
  x = clamp(x);
  return x * x * (3 - 2 * x);
};
/** Accelerates (a fall, a throw leaving the hand). */
export const easeIn = (x) => clamp(x) ** 3;
/** Decelerates (arriving, settling). */
export const easeOut = (x) => 1 - (1 - clamp(x)) ** 3;
/** Stronger than ease: lingers at both ends. */
export const easeInOut = (x) => {
  x = clamp(x);
  return x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2;
};
/** Overshoots past 1 and settles back (s ≈ 1.9 is a cartoon pop; 1.70158 the textbook value). */
export const backOut = (x, s = 1.9) => {
  x = clamp(x);
  return 1 + (s + 1) * (x - 1) ** 3 + s * (x - 1) ** 2;
};
/** A springy arrival that rings a few times. */
export const elasticOut = (x) => {
  x = clamp(x);
  return x === 0 || x === 1 ? x : 2 ** (-10 * x) * Math.sin((x * 10 - 0.75) * (TAU / 3)) + 1;
};

/**
 * Keyframes: kf(t, [[t0, v0], [t1, v1], ...], easeFn). Values may be numbers or arrays
 * of numbers (positions, colours as triples). Holds the first value before t0 and the
 * last after the final key. The easing runs per span, so every span eases in and out.
 */
export function kf(t, keys, e = ease) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    if (t < keys[i][0]) {
      const [a, va] = keys[i - 1];
      const [b, vb] = keys[i];
      const k = e((t - a) / (b - a));
      return Array.isArray(va) ? va.map((v, j) => lerp(v, vb[j], k)) : lerp(va, vb, k);
    }
  }
  return keys[keys.length - 1][1];
}

/* ------------------------------------------------------------------ follow-through */

/**
 * A damped spring kicked at t0: 0 before, then a wobble that dies away (closed form).
 * For settles and follow-through: a body after landing, a hat that jiggles, an ear that
 * flicks, a stack that sways. k = damping (1/s), w = wobble speed (rad/s).
 */
export const kick = (t, t0, k = 6, w = 18) => (t < t0 ? 0 : Math.exp(-k * (t - t0)) * Math.sin(w * (t - t0)));
/** One kick per event time, summed. */
export const ring = (t, events, k = 6, w = 18) => events.reduce((s, e) => s + kick(t, e, k, w), 0);

/* ------------------------------------------------------------------ arcs, hops, takes, squash */

/** A point on a thrown or jumping arc from p0 to p1, peaking h above the straight line (y down: h > 0 is up on screen). */
export const arcPt = (p0, p1, h, k) => [lerp(p0[0], p1[0], k), lerp(p0[1], p1[1], k) - h * 4 * k * (1 - k)];

/**
 * A hop that takes off at t0 and lands at t1, h units high: a crouch before (anticipation),
 * a stretch on take-off, round at the top, a squash on landing that springs back.
 * Returns { dy, sq }: dy is negative going up (screen convention); sq > 0 squashes,
 * sq < 0 stretches. For three.js use -dy as lift and squash(sq) for the scale.
 */
export function jump(t, t0, t1, h = 3, { crouch = 0.12, land = 0.22 } = {}) {
  if (t < t0 - crouch) return { dy: 0, sq: 0 };
  if (t < t0) return { dy: 0, sq: 0.18 * ease(seg(t, t0 - crouch, t0)) };
  if (t < t1) {
    const k = (t - t0) / (t1 - t0);
    return { dy: -h * 4 * k * (1 - k), sq: -0.16 * Math.abs(1 - 2 * k) };
  }
  const a = t - t1;
  return { dy: 0, sq: land * Math.exp(-8 * a) * Math.cos(20 * a) };
}

/** A surprise take peaking at t0: a quick squash, then a big stretch up that springs back. amt scales it. */
export function take(t, t0, amt = 1) {
  if (t < t0 - 0.1) return { sq: 0, dy: 0 };
  if (t < t0) return { sq: 0.12 * amt * ease(seg(t, t0 - 0.1, t0)), dy: 0 };
  const a = t - t0;
  return { sq: -0.26 * amt * Math.exp(-6 * a) * Math.cos(16 * a), dy: -1.2 * amt * Math.exp(-7 * a) * Math.max(0, Math.cos(9 * a)) };
}

/**
 * Anticipation for any action at t0: a small move the OPPOSITE way over `lead` seconds,
 * then the action with overshoot. Returns a value that goes 0 → -amt → 1 (+overshoot) → 1.
 * Multiply it into a reach, a throw, a lean, a head turn.
 */
export function anticipate(t, t0, dur = 0.3, { lead = 0.18, amt = 0.2, s = 1.9 } = {}) {
  if (t < t0 - lead) return 0;
  if (t < t0) return -amt * ease(seg(t, t0 - lead, t0));
  return lerp(-amt, 1, backOut(seg(t, t0, t0 + dur), s));
}

/**
 * Volume-kept squash and stretch for sq (> 0 squashes, < 0 stretches; Clawd's convention).
 * 2D keeps the area (sx·sy = 1); 3D keeps the volume (sx·sy·sz = 1).
 */
export function squash(sq, dims = 2) {
  const sy = Math.max(0.3, 1 - sq);
  const side = dims === 3 ? 1 / Math.sqrt(sy) : 1 / sy;
  return { sx: side, sy, sz: dims === 3 ? side : 1 };
}

/* ------------------------------------------------------------------ overlapping action */

/** The same motion, later: a hat, an ear or an arm that follows the body `lag` seconds behind. */
export const lagged = (fn, lag) => (t) => fn(t - lag);

/**
 * Drag: how far a loose part trails behind because the thing it hangs off moved.
 * The difference between where the parent is now and where it was `lag` seconds ago,
 * times k — negative when the parent rises (an ear droops behind a hop), positive when
 * it falls (the ear flings up on landing). Pure: it samples fn twice.
 */
export const drag = (fn, t, lag = 0.08, k = 1) => (fn(t) - fn(t - lag)) * k;

/**
 * Overlap a set of parts: each samples the driving motion `fn` at its own delay, so
 * the eyes lead, the body follows and arms, ears and props settle last.
 * overlap(fn, t, { eyes: -0.08, body: 0, armL: 0.05, armR: 0.09, ear: 0.14 }) → { eyes, body, ... }.
 */
export function overlap(fn, t, lags) {
  const out = {};
  for (const [part, lag] of Object.entries(lags)) out[part] = fn(t - lag);
  return out;
}

/* ------------------------------------------------------------------ avoid twinning */

/**
 * Per-part or per-character offsets so copies never move in unison: a phase (turns), a
 * delay (s), an amplitude and a rate multiplier, all stable for a seed. spread scales them.
 * Use the phase on idles and dances, the delay on reactions, amp/rate on wobbles.
 */
export function detwin(seed, spread = 1) {
  return {
    phase: hash(seed * 3.1 + 0.7) * spread,
    delay: (0.03 + 0.09 * hash(seed * 5.3 + 1.9)) * spread,
    amp: 1 + (hash(seed * 7.7 + 2.3) - 0.5) * 0.35 * spread,
    rate: 1 + (hash(seed * 9.1 + 4.1) - 0.5) * 0.16 * spread,
  };
}
/** detwin for n characters or parts; the first keeps the plain timing (the lead), the rest vary. */
export const detwinAll = (n, seed = 1, spread = 1) => Array.from({ length: n }, (_, i) => (i === 0 ? { phase: 0, delay: 0, amp: 1, rate: 1 } : detwin(seed * 101 + i, spread)));

/* ------------------------------------------------------------------ drawings */

/** Hold each drawing for two frames (12 a second), like hand-drawn animation on twos. */
export const onTwos = (t, fps = 24) => Math.floor((t * fps) / 2 + 1e-6) / (fps / 2);

/** The eight drawn key views of a turn, as [view, flip]: front → 3/4 → side → 3/4 back → back → mirrored. */
export const KEY_VIEWS = [['front', 0], ['q', 0], ['side', 0], ['qback', 0], ['back', 0], ['qback', 1], ['side', 1], ['q', 1]];
/**
 * The key view for a heading in turns: 0 = front, .25 = facing right, .5 = back, −.25 = facing left.
 * Snaps to the nearest eighth — a drawn turn steps through drawings, it never rotates in 3D.
 * Also good for 8-direction billboards in 3D.
 */
export function spinView(a, views = KEY_VIEWS) {
  const n = views.length;
  const [view, f] = views[(((Math.round(a * n) % n) + n) % n)];
  return { view, flip: !!f };
}
/** A turn from heading a0 to a1 between t0 and t1: steps through the key views, smearing the in-betweens. */
export function turn(t, t0, t1, a0, a1, views = KEY_VIEWS) {
  const k = ease(seg(t, t0, t1));
  return { ...spinView(lerp(a0, a1, k), views), smear: t > t0 && t < t1 ? 0.55 * Math.sin(k * Math.PI) : 0, smearDir: 0 };
}

/* ------------------------------------------------------------------ acted emotion timeline */

/**
 * Emotions that ACT their changes instead of snapping. Engine-agnostic: the table says
 * what each emotion is, in whatever fields your character has.
 *
 *   const act = actedTimeline(TABLE, { base: { lookX: 0, lookY: 0, aL: .2, aR: .2, dy: 0, sq: 0 } });
 *   const pose = act(t, [[0, 'sleepy'], [2.8, 'surprised', { lookX: .8 }], [4, 'happy']]);
 *
 * TABLE[name] = { take?: 0..1.3 (reaction size), fade?: bool (the emote is a one-off),
 *                 lead?: { lookX, lookY } (where the eyes go first), body?(t) → numeric pose offsets,
 *                 ...any other fields (numbers blend, everything else swaps under the squint) }.
 *
 * Around each key at tc, in order:
 *   1. eyes lead — from tc − lead the gaze moves to the new emotion's look (or its `lead`);
 *   2. anticipation — from tc − 0.1 the eyes squeeze shut and the body squashes (a take's wind-up);
 *   3. the swap — non-numeric fields (eyes, mouth, emote…) change under the closed eyes at tc;
 *   4. the take — a squash-stretch sized to the new emotion's `take`, reopening the eyes over 0.14 s;
 *   5. the settle — numeric fields blend from the old emotion with backOut overshoot over `settle`
 *      seconds, each part `lags[field]` later than the body (arms, ears and hats overlap);
 *   6. the emote pops in (emoteK 0 → 1) after the swap; one-off emotes fade out after ~1.5 s.
 *
 * Returns the pose for t: the current emotion's fields plus squint, sq/dy with the takes added,
 * emoteK, emoteAge, and { name, prev, age, index, k } describing where it is.
 */
export function actedTimeline(table, {
  base = {},
  take: takeScale = 1,
  lead = 0.16,
  squintIn = 0.1,
  squintOut = 0.14,
  settle = 0.4,
  lags = {},
  colourFields = [],
  mix = null,
  fallback = 'neutral',
} = {}) {
  const entry = (name) => table[name] ?? table[fallback] ?? {};
  const feel = (name, t, over) => {
    const E = entry(name);
    const out = {};
    for (const [k, v] of Object.entries(E)) if (k !== 'body' && k !== 'take' && k !== 'fade' && k !== 'lead') out[k] = v;
    return Object.assign(out, E.body ? E.body(t) : {}, over ?? {});
  };
  return function act(t, keys, o = {}) {
    const tk = o.take ?? takeScale;
    let i = 0;
    while (i + 1 < keys.length && t >= keys[i + 1][0]) i++;
    const [tc, name, over] = keys[i];
    const age = t - tc;
    const cur = feel(name, t, over);
    const E = entry(name);
    const next = i + 1 < keys.length ? keys[i + 1] : null;
    const tn = next ? next[0] : Infinity;
    const prev = i > 0 ? feel(keys[i - 1][1], t, keys[i - 1][2]) : null;

    // 2/4: squint shut before the swap, open after it
    let squint = cur.squint ?? 0;
    if (tn - t < squintIn) squint = Math.max(squint, 1 - (tn - t) / squintIn);
    if (prev && age < squintOut) squint = Math.max(squint, 1 - age / squintOut);

    // 5: settle numeric fields from the old emotion, each part on its own lag
    if (prev && age < settle + Math.max(0, ...Object.values(lags))) {
      const keysAll = new Set([...Object.keys(base), ...Object.keys(prev), ...Object.keys(cur)]);
      for (const f of keysAll) {
        const a = prev[f] ?? base[f];
        const b = cur[f] ?? base[f];
        if (colourFields.includes(f) && mix && typeof a === 'string' && typeof b === 'string') {
          cur[f] = mix(a, b, ease(seg(age - (lags[f] ?? 0), 0, settle * 0.75)));
        } else if (typeof a === 'number' && typeof b === 'number') {
          cur[f] = lerp(a, b, backOut(seg(age - (lags[f] ?? 0), 0, settle)));
        }
      }
    }

    // 1: the eyes lead into the next emotion before anything else moves
    if (next && tn - t < lead) {
      const nx = feel(next[1], t, next[2]);
      const want = { ...nx, ...(entry(next[1]).lead ?? {}) };
      const k = ease(1 - (tn - t) / lead);
      for (const f of ['lookX', 'lookY']) {
        const a = cur[f] ?? base[f] ?? 0;
        const b = want[f] ?? base[f] ?? 0;
        cur[f] = lerp(a, b, k);
      }
    }

    // 2/4: the takes — this key's, plus the wind-up of the next one
    const t1 = prev ? take(t, tc, (E.take ?? 0.6) * tk) : { sq: 0, dy: 0 };
    const En = next ? entry(next[1]) : null;
    const t2 = En ? take(t, tn, (En.take ?? 0.6) * tk) : { sq: 0, dy: 0 };
    cur.sq = (cur.sq ?? base.sq ?? 0) + t1.sq + t2.sq;
    cur.dy = (cur.dy ?? base.dy ?? 0) + t1.dy + t2.dy;
    cur.squint = squint;

    // 6: the emote pops in after the swap (carries on when unchanged); one-offs fade
    const same = prev && prev.emote === cur.emote;
    const oneOff = E.fade && !(over && over.emote);
    cur.emoteK = same ? 1 : seg(age, 0.06, 0.32) * (oneOff ? 1 - seg(age, 1.4, 1.8) : 1);
    cur.emoteAge = age;
    cur.name = name;
    cur.prev = i > 0 ? keys[i - 1][1] : null;
    cur.age = age;
    cur.index = i;
    cur.k = prev ? seg(age, 0, settle) : 1;
    return cur;
  };
}
