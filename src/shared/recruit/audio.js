/**
 * The office's voice, Web Audio only: a room tone under everything, the
 * typing of the voxel crew (short filtered noise clacks on a slow random
 * clock), paper for the section cards and a chime for the bubbles. The
 * AudioContext waits for the first click, tap or key press, as browsers
 * require. Returns { unlock, update(t), chime, paper, toggleMute, get on }.
 */
export function createRecruitSound() {
  let ctx = null, master = null, muted = false;
  let nextClack = 2;

  function ensure() {
    if (ctx) return;
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    // the room tone: noise under a low lowpass, barely there
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 240;
    const g = ctx.createGain();
    g.gain.value = 0.035;
    src.connect(lp).connect(g).connect(master);
    src.start();
  }

  function burst(freq, q, gain, decay, type) {
    const t0 = ctx.currentTime;
    const len = Math.ceil(ctx.sampleRate * decay);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = type || 'bandpass';
    bp.frequency.value = freq;
    bp.Q.value = q;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(bp).connect(g).connect(master);
    src.start(t0);
  }

  /** One key of a mechanical keyboard. */
  const clack = () => burst(1500 + Math.random() * 900, 2.5, 0.05, 0.05);
  /** A section card turning. */
  const paper = () => burst(2600, 0.8, 0.045, 0.22, 'highpass');

  function pluck(f, at, g) {
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.value = f;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, at);
    env.gain.exponentialRampToValueAtTime(g, at + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, at + 0.5);
    o.connect(env).connect(master);
    o.start(at);
    o.stop(at + 0.55);
  }

  return {
    unlock() {
      ensure();
      if (ctx.state === 'suspended') ctx.resume();
    },
    update(t) {
      if (!ctx || muted) return;
      if (t > nextClack) {
        clack();
        if (Math.random() < 0.4) setTimeout(clack, 90 + Math.random() * 120);
        nextClack = t + 1.6 + Math.random() * 4.2;
      }
    },
    chime() {
      if (!ctx) return;
      const t0 = ctx.currentTime;
      pluck(1046.5, t0, 0.05);
      pluck(1318.5, t0 + 0.09, 0.04);
    },
    paper() {
      if (ctx) paper();
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.setTargetAtTime(muted ? 0 : 0.5, ctx.currentTime, 0.2);
      return !muted;
    },
    get on() { return !muted; },
  };
}