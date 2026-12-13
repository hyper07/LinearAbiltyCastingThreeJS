// Real recordings of each species' advertising / courtship call (public/assets/birds/calls/,
// listed with recordist, source and licence in calls.json — credit them wherever they play),
// and the loudness envelope a calling pose follows (the bill opens with the sound).
//
//   const calls = createBirdCalls(ctx);              // after a user gesture made the AudioContext
//   const c = await calls.get('robin');              // { buffer, env, rate, duration, meta } or null
//   calls.play(c, destination, { gain, pan });       // → the AudioBufferSourceNode
//   bird's perch layer: fc.perchLayer.call(c.env, { rate: c.rate, duration: c.duration });
//
// `callEnvelope(samples, sampleRate)` is pure (node-testable). A file that fails to load or
// decode gives null: fall back to the synthesised song (song.js).
import { clamp } from './math.js';

/** where the recordings live (Vite serves public/ at the root) */
export const CALLS_BASE = '/assets/birds/calls/';

/**
 * The loudness envelope of a call: RMS over short windows (`rate` per second), a fast attack and
 * a ~45 ms release (a bill can't flutter faster than that), normalised to the call's loud notes
 * (the 95th percentile) and gated, so silence closes the bill. Returns a Float32Array 0…1.
 */
export function callEnvelope(samples, sampleRate, rate = 100) {
  const hop = Math.max(1, Math.round(sampleRate / rate));
  const n = Math.max(1, Math.floor(samples.length / hop));
  const raw = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    const a = i * hop, b = Math.min(samples.length, a + hop * 2);
    for (let j = a; j < b; j++) s += samples[j] * samples[j];
    raw[i] = Math.sqrt(s / Math.max(1, b - a));
  }
  const sorted = Array.from(raw).sort((x, y) => x - y);
  const loud = sorted[Math.floor(sorted.length * 0.95)] || 1e-6;
  const floor = sorted[Math.floor(sorted.length * 0.2)] || 0;
  const env = new Float32Array(n);
  const rel = Math.exp(-1 / (0.045 * rate));
  let e = 0;
  for (let i = 0; i < n; i++) {
    const x = clamp((raw[i] - floor * 1.5) / Math.max(loud - floor * 1.5, 1e-6), 0, 1.2);
    e = x > e ? x : x + (e - x) * rel;
    env[i] = clamp((e - 0.08) / 0.92, 0, 1);
  }
  return env;
}

/** The envelope's value at t seconds (linear between samples, 0 outside). */
export function envelopeAt(env, rate, t) {
  if (!env || t < 0) return 0;
  const x = t * rate;
  const i = Math.floor(x);
  if (i >= env.length - 1) return i === env.length - 1 ? env[i] : 0;
  return env[i] + (env[i + 1] - env[i]) * (x - i);
}

/**
 * The recordings for an AudioContext. `get(id)` loads and decodes a species' call once (cached)
 * and resolves to { buffer, env, rate, duration, meta } — or null if there is none or it fails.
 * `credits()` resolves to calls.json's list.
 */
export function createBirdCalls(ctx, { base = CALLS_BASE, rate = 100 } = {}) {
  let index = null;
  const cache = new Map();
  const list = () => (index ??= fetch(`${base}calls.json`).then((r) => (r.ok ? r.json() : { calls: [] })).then((j) => j.calls ?? []).catch(() => []));
  async function load(id) {
    const meta = (await list()).find((c) => c.species === id);
    if (!meta) return null;
    try {
      const res = await fetch(base + meta.file);
      if (!res.ok) return null;
      const buffer = await ctx.decodeAudioData(await res.arrayBuffer());
      return { buffer, env: callEnvelope(buffer.getChannelData(0), buffer.sampleRate, rate), rate, duration: buffer.duration, meta };
    } catch {
      return null;
    }
  }
  return {
    credits: list,
    get(id) {
      if (!cache.has(id)) cache.set(id, load(id));
      return cache.get(id);
    },
    /** Play a loaded call into `destination` now (or `at`); returns the source node. */
    play(call, destination, { gain = 0.8, pan = 0, at = ctx.currentTime + 0.02, lowpass = 0 } = {}) {
      const src = ctx.createBufferSource();
      src.buffer = call.buffer;
      const g = ctx.createGain();
      g.gain.value = gain;
      let node = src;
      if (lowpass > 0) {
        // far away: the air takes the highs
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = lowpass;
        node = node.connect(lp);
      }
      node = node.connect(g);
      if (ctx.createStereoPanner) {
        const p = ctx.createStereoPanner();
        p.pan.value = pan;
        node = node.connect(p);
      }
      node.connect(destination);
      src.start(at);
      return src;
    },
  };
}
