/**
 * Lantern Tide — synthesised sound (WebAudio, no files): sea wash, wind that
 * rises with speed and the squall, water rushing past the hull, rope and
 * timber creaks, a bell chime when a lighthouse lights, glints for glow-bobs,
 * thunder, a soft bump on the rocks and a quiet music pad.
 */
export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;
  const n = {};
  let creakT = 2;
  let padT = 0;
  let chord = 0;

  function noiseBuffer(c, seconds = 2) {
    const b = c.createBuffer(1, c.sampleRate * seconds, c.sampleRate);
    const d = b.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i++) {
      const w = Math.random() * 2 - 1;
      last = last * 0.6 + w * 0.4; // a little pinker than white
      d[i] = last;
    }
    return b;
  }
  function loopNoise(buf, filterType, freq, q, gain) {
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = ctx.createBiquadFilter();
    f.type = filterType;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(f).connect(g).connect(master);
    src.start();
    return { src, f, g };
  }

  function start() {
    if (ctx) {
      ctx.resume?.();
      return;
    }
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.9;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp).connect(ctx.destination);
    const buf = noiseBuffer(ctx, 3);
    n.sea = loopNoise(buf, 'lowpass', 420, 0.3, 0.16);
    n.wind = loopNoise(buf, 'bandpass', 700, 0.9, 0.04);
    n.whistle = loopNoise(buf, 'bandpass', 1300, 9, 0.0);
    n.rush = loopNoise(buf, 'bandpass', 380, 1.2, 0.0);
    n.rain = loopNoise(buf, 'highpass', 2500, 0.5, 0.0);
    // music pad: four soft voices through a low-pass
    n.padBus = ctx.createGain();
    n.padBus.gain.value = 0.0;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 900;
    n.padBus.connect(lp).connect(master);
    n.pad = [0, 1, 2, 3].map(() => {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      const o2 = ctx.createOscillator();
      o2.type = 'sine';
      o2.detune.value = 7;
      const g = ctx.createGain();
      g.gain.value = 0.25;
      o.connect(g);
      o2.connect(g);
      g.connect(n.padBus);
      o.start();
      o2.start();
      return { o, o2 };
    });
    setChord(0, 0.01);
  }

  const CHORDS = [
    [146.83, 220, 277.18, 369.99], // D maj7-ish
    [123.47, 185, 246.94, 293.66], // B m7
    [98, 196, 246.94, 369.99], // G maj7
    [110, 220, 277.18, 329.63] // A
  ];
  function setChord(i, glide = 2.5) {
    if (!ctx) return;
    const t = ctx.currentTime;
    CHORDS[i % CHORDS.length].forEach((f, k) => {
      n.pad[k].o.frequency.setTargetAtTime(f, t, glide);
      n.pad[k].o2.frequency.setTargetAtTime(f * 2, t, glide);
    });
  }

  function env(g, t, a, peak, d) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }

  /** A bell: inharmonic partials with long decays. `step` raises the note for each light. */
  function chime(step = 0) {
    if (!ctx) return;
    const scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66];
    const t0 = ctx.currentTime;
    [0, 2, 4].forEach((k, j) => {
      const f0 = scale[(step + k) % scale.length] * (step + k >= scale.length ? 2 : 1);
      [1, 2.76, 5.4].forEach((m, p) => {
        const o = ctx.createOscillator();
        o.type = 'sine';
        o.frequency.value = f0 * m;
        const g = ctx.createGain();
        o.connect(g).connect(master);
        const t = t0 + j * 0.16;
        env(g, t, 0.005, [0.16, 0.05, 0.025][p], [3.2, 1.6, 0.8][p]);
        o.start(t);
        o.stop(t + 3.5);
      });
    });
  }
  function glint() {
    if (!ctx) return;
    const t0 = ctx.currentTime;
    [1318.5, 1760, 2349.3].forEach((f, j) => {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = f;
      const g = ctx.createGain();
      o.connect(g).connect(master);
      env(g, t0 + j * 0.06, 0.004, 0.08, 0.35);
      o.start(t0 + j * 0.06);
      o.stop(t0 + j * 0.06 + 0.5);
    });
  }
  function burst(type, freq, q, peak, attack, decay, delay = 0) {
    if (!ctx) return;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(ctx, attack + decay + 0.2);
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    src.connect(f).connect(g).connect(master);
    const t = ctx.currentTime + delay;
    env(g, t, attack, peak, decay);
    src.start(t);
    return f;
  }
  /** Thunder after a strike `dist` metres away. */
  function thunder(dist = 300) {
    const delay = Math.min(2.5, dist / 343);
    burst('highpass', 1800, 0.7, 0.12, 0.005, 0.25, delay);
    const f = burst('lowpass', 160, 0.8, 0.5, 0.08, 3.8, delay + 0.05);
    f?.frequency.setTargetAtTime(70, ctx.currentTime + delay + 0.3, 1.2);
    burst('lowpass', 90, 0.5, 0.35, 0.3, 4.5, delay + 0.4);
  }
  function bump() {
    burst('lowpass', 220, 1.5, 0.35, 0.01, 0.4);
    burst('bandpass', 900, 2, 0.1, 0.005, 0.25);
  }
  function splash(power = 1) {
    burst('bandpass', 1200, 0.6, 0.12 * power, 0.01, 0.5);
  }
  function creak(intensity = 1) {
    if (!ctx) return;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 700 + Math.random() * 500;
    f.Q.value = 8;
    const g = ctx.createGain();
    o.connect(f).connect(g).connect(master);
    const t = ctx.currentTime;
    const f0 = 90 + Math.random() * 60;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.linearRampToValueAtTime(f0 * (0.75 + Math.random() * 0.2), t + 0.35);
    env(g, t, 0.06, 0.05 * intensity, 0.32);
    o.start(t);
    o.stop(t + 0.5);
  }

  /**
   * @param {number} dt
   * @param {object} s { speed (m/s), wind (0..1.5), storm (0..1), turn (-1..1), night (0..1), playing }
   */
  function update(dt, { speed = 0, wind = 0.7, storm = 0, turn = 0, night = 0, playing = true } = {}) {
    if (!ctx) return;
    const t = ctx.currentTime;
    const sp = Math.min(1.5, speed / 10);
    n.sea.g.gain.setTargetAtTime(0.13 + 0.05 * Math.sin(t * 0.7) + storm * 0.08, t, 0.4);
    n.wind.g.gain.setTargetAtTime(0.025 + wind * 0.04 + sp * 0.05 + storm * 0.12, t, 0.5);
    n.wind.f.frequency.setTargetAtTime(520 + sp * 400 + storm * 300 + Math.sin(t * 0.5) * 80, t, 0.6);
    n.whistle.g.gain.setTargetAtTime(storm * 0.035 + Math.max(0, sp - 0.8) * 0.02, t, 0.8);
    n.whistle.f.frequency.setTargetAtTime(1100 + Math.sin(t * 0.9) * 250, t, 0.3);
    n.rush.g.gain.setTargetAtTime(sp * 0.12, t, 0.3);
    n.rain.g.gain.setTargetAtTime(storm * 0.07, t, 0.8);
    n.padBus.gain.setTargetAtTime(playing ? 0.05 * (1 - storm * 0.6) : 0.035, t, 1.5);
    padT += dt;
    if (padT > 9) {
      padT = 0;
      chord = (chord + 1) % CHORDS.length;
      setChord(chord);
    }
    creakT -= dt * (0.6 + Math.abs(turn) * 2 + storm * 1.5);
    if (creakT <= 0) {
      creakT = 2.5 + Math.random() * 4;
      if (playing) creak(0.6 + Math.abs(turn) + storm);
    }
  }

  function setMuted(m) {
    muted = m;
    if (master) master.gain.setTargetAtTime(m ? 0 : 0.9, ctx.currentTime, 0.05);
  }

  return { start, update, chime, glint, thunder, bump, splash, creak, setMuted, get muted() { return muted; }, get ctx() { return ctx; } };
}
