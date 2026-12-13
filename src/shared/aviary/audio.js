// The aviary's sound: a soft meadow ambience (breeze through leaves, water
// lapping by the lake, far-off birds of the other species now and then) and
// the hero bird's own song. The ambience is synthesised (WebAudio); the mating calls are real
// recordings (public/assets/birds/calls/, credited in the page), with the synthesised song as the
// fallback when a file can't be loaded. Started on the first click or key.
import { createBirdSong } from '../birds/song.js';
import { createBirdCalls } from '../birds/calls.js';
import { SPECIES } from '../birds/species.js';

export function createAviaryAudio() {
  let ctx = null, master = null, song = null, calls = null, wind = null, water = null, windGain = null, waterGain = null;
  let muted = localStorage.getItem('aviary.muted') === '1';
  let nextFar = 2;
  let lakeAmount = 0;
  function start() {
    if (ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.8;
    // a touch of room: a short feedback delay
    const delay = ctx.createDelay(0.5);
    delay.delayTime.value = 0.11;
    const fb = ctx.createGain();
    fb.gain.value = 0.18;
    const wet = ctx.createGain();
    wet.gain.value = 0.22;
    delay.connect(fb).connect(delay);
    delay.connect(wet).connect(ctx.destination);
    master.connect(ctx.destination);
    master.connect(delay);
    song = createBirdSong(ctx, master);
    calls = createBirdCalls(ctx);
    // breeze: pink-ish noise through a slow-swept band-pass
    const buf = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < d.length; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + w * 0.099;
      b1 = 0.963 * b1 + w * 0.2965;
      b2 = 0.57 * b2 + w * 1.0526;
      d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.12;
    }
    const src = (gainV, f, q) => {
      const s = ctx.createBufferSource();
      s.buffer = buf;
      s.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = f;
      bp.Q.value = q;
      const g = ctx.createGain();
      g.gain.value = gainV;
      s.connect(bp).connect(g).connect(master);
      s.start(0, Math.random() * 2);
      return { s, bp, g };
    };
    wind = src(0.22, 700, 0.6);
    windGain = wind.g;
    water = src(0, 380, 1.4);
    waterGain = water.g;
  }
  const api = {
    get ctx() {
      return ctx;
    },
    start,
    get muted() {
      return muted;
    },
    setMuted(m) {
      muted = m;
      localStorage.setItem('aviary.muted', m ? '1' : '0');
      if (master) master.gain.setTargetAtTime(m ? 0 : 0.8, ctx.currentTime, 0.1);
    },
    /** The hero bird sings a phrase; returns its length (s). */
    sing(species, { gain = 0.13, pan = 0 } = {}) {
      if (!ctx || muted) return 1.2;
      return song.sing(species.song?.kind ?? 'warble', { pitch: species.song?.pitch ?? 4000, gain, pan });
    },
    /** The real recordings (null until start()). */
    get calls() {
      return calls;
    },
    /**
     * The species' real mating / advertising call: resolves to { duration, env, rate, meta } once
     * it plays (the envelope drives the calling pose), or null when there is no recording or it
     * failed — then the caller falls back to sing(). Muted, the call is still returned (the bird
     * still calls) but nothing sounds.
     */
    async call(species, { gain = 0.85, pan = 0 } = {}) {
      if (!ctx || !calls) return null;
      const c = await calls.get(species.id);
      if (!c) return null;
      if (!muted) calls.play(c, master, { gain, pan });
      return c;
    },
    /** A wing whirr for a take-off (louder and lower for big birds). */
    whirr(species) {
      if (!ctx || muted) return;
      const big = Math.min(1, species.size.mass);
      song.hiss(ctx.currentTime + 0.01, 0.25 + big * 0.4, { gain: 0.08 + big * 0.05, f0: 1800 - big * 1300, f1: 900 - big * 600, q: 0.7 });
    },
    setLake(k) {
      lakeAmount = k;
    },
    update(dt, { wind: w = 1 } = {}) {
      if (!ctx || muted) return;
      const t = ctx.currentTime;
      windGain.gain.setTargetAtTime(0.12 + 0.16 * w * (0.5 + 0.5 * Math.sin(t * 0.3) * Math.sin(t * 0.13)), t, 0.5);
      wind.bp.frequency.setTargetAtTime(500 + 400 * (0.5 + 0.5 * Math.sin(t * 0.21)), t, 0.8);
      waterGain.gain.setTargetAtTime(lakeAmount * (0.08 + 0.06 * Math.max(0, Math.sin(t * 2.3) * Math.sin(t * 0.7))), t, 0.2);
      // far-off birds: another species calls now and then, quietly, somewhere to the side
      nextFar -= dt;
      if (nextFar <= 0) {
        const ids = ['robin', 'sparrow', 'swallow', 'bluejay', 'kingfisher'];
        const sp = SPECIES[ids[Math.floor(Math.random() * ids.length)]];
        const pan = Math.random() * 1.6 - 0.8;
        // the real recording, quiet and dulled by distance; the synthesised phrase if it isn't there
        calls.get(sp.id).then((c) => {
          if (muted) return;
          if (c) calls.play(c, master, { gain: 0.06 + Math.random() * 0.05, pan, lowpass: 2600 + Math.random() * 2500 });
          else song.sing(sp.song.kind, { pitch: sp.song.pitch * (0.95 + Math.random() * 0.1), gain: 0.025 + Math.random() * 0.02, pan });
        });
        nextFar = 6 + Math.random() * 10;
      }
    },
  };
  return api;
}
