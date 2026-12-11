/**
 * The afternoon's sound, synthesised (no audio files): a low wind bed and a
 * band-passed sea/cicada shimmer under random bird chirps, footsteps as short
 * filtered noise bursts on the walk cycle, and a two-note chime when a
 * postcard is found. M mutes; the context only starts on a first gesture.
 */

export function createSummerSound() {
  let ctx = null;
  let master = null;
  let muted = false;
  let nextChirp = 0;

  function noiseBuffer(seconds) {
    const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  function bed(type, frequency, q, gain, lfoHz, lfoDepth) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(2.5);
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    const g = ctx.createGain();
    g.gain.value = gain;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = lfoHz;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = lfoDepth;
    lfo.connect(lfoGain).connect(g.gain);
    src.connect(filter).connect(g).connect(master);
    src.start();
    lfo.start();
  }

  function ensure() {
    if (ctx) return;
    ctx = new (window.AudioContext ?? window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.9;
    master.connect(ctx.destination);
    bed('lowpass', 320, 0.7, 0.05, 0.07, 0.02);          // wind in the wires
    bed('bandpass', 2600, 1.4, 0.016, 0.11, 0.008);      // sea / cicada shimmer
    nextChirp = ctx.currentTime + 2;
  }

  function chirp() {
    const t0 = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const notes = 2 + Math.floor(Math.random() * 3);
    const base = 2200 + Math.random() * 1400;
    osc.type = 'sine';
    for (let i = 0; i < notes; i++) {
      const t = t0 + i * 0.14;
      osc.frequency.setValueAtTime(base * (1 + Math.random() * 0.3), t);
      osc.frequency.exponentialRampToValueAtTime(base * (0.7 + Math.random() * 0.5), t + 0.1);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.05, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    }
    osc.connect(g).connect(master);
    osc.start(t0);
    osc.stop(t0 + notes * 0.14 + 0.1);
  }

  function step() {
    if (!ctx) return;
    const t0 = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(0.09);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 700 + Math.random() * 250;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.09, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.09);
    src.connect(filter).connect(g).connect(master);
    src.start(t0);
  }

  function chime() {
    if (!ctx) return;
    const t0 = ctx.currentTime;
    for (const [freq, at] of [[659.25, 0], [987.77, 0.12]]) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t0 + at);
      g.gain.exponentialRampToValueAtTime(0.12, t0 + at + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + 0.6);
      osc.connect(g).connect(master);
      osc.start(t0 + at);
      osc.stop(t0 + at + 0.7);
    }
  }

  return {
    /** Call from any pointerdown/keydown: browsers want a gesture first. */
    unlock() {
      ensure();
      if (ctx.state === 'suspended') ctx.resume();
    },
    update(t) {
      if (!ctx || muted) return;
      if (t > nextChirp) {
        chirp();
        nextChirp = t + 2.5 + Math.random() * 5;
      }
    },
    step,
    chime,
    toggleMute() {
      muted = !muted;
      ensure();
      master.gain.value = muted ? 0 : 0.9;
      return muted;
    },
    get muted() { return muted; },
  };
}