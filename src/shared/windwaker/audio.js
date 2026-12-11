/**
 * The ocean's sound, synthesised: wind over the water, a slow water burble,
 * gull cries (a falling two-note whistle), the rupee chime on a pickup and a
 * little fanfare when the rupee game ends. M mutes; the context starts on a
 * gesture (the mode buttons).
 */

export function createOceanSound() {
  let ctx = null;
  let master = null;
  let muted = false;
  let nextGull = 0;

  function noiseBuffer(seconds) {
    const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  function ensure() {
    if (ctx) return;
    ctx = new (window.AudioContext ?? window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.8;
    master.connect(ctx.destination);
    const wind = ctx.createBufferSource();
    wind.buffer = noiseBuffer(2.5);
    wind.loop = true;
    const wf = ctx.createBiquadFilter();
    wf.type = 'lowpass';
    wf.frequency.value = 340;
    const wg = ctx.createGain();
    wg.gain.value = 0.05;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.09;
    const lg = ctx.createGain();
    lg.gain.value = 0.022;
    lfo.connect(lg).connect(wg.gain);
    wind.connect(wf).connect(wg).connect(master);
    wind.start();
    lfo.start();
    const water = ctx.createBufferSource();
    water.buffer = noiseBuffer(2);
    water.loop = true;
    const bf = ctx.createBiquadFilter();
    bf.type = 'bandpass';
    bf.frequency.value = 620;
    bf.Q.value = 0.7;
    const bg = ctx.createGain();
    bg.gain.value = 0.02;
    water.connect(bf).connect(bg).connect(master);
    water.start();
    nextGull = ctx.currentTime + 3;
  }

  function gull() {
    const t0 = ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      const at = t0 + i * 0.28;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1500 - i * 300, at);
      osc.frequency.exponentialRampToValueAtTime(900 - i * 200, at + 0.22);
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(0.035, at + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.26);
      osc.connect(g).connect(master);
      osc.start(at);
      osc.stop(at + 0.3);
    }
  }

  return {
    unlock() {
      ensure();
      if (ctx.state === 'suspended') ctx.resume();
    },
    update(t) {
      if (!ctx || muted) return;
      if (t > nextGull) {
        gull();
        nextGull = t + 4 + Math.random() * 7;
      }
    },
    chime() {
      if (!ctx) return;
      const t0 = ctx.currentTime;
      for (const [freq, at] of [[880, 0], [1174.7, 0.08]]) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        g.gain.setValueAtTime(0.0001, t0 + at);
        g.gain.exponentialRampToValueAtTime(0.07, t0 + at + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + 0.5);
        osc.connect(g).connect(master);
        osc.start(t0 + at);
        osc.stop(t0 + at + 0.6);
      }
    },
    fanfare() {
      if (!ctx) return;
      const t0 = ctx.currentTime;
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.value = freq;
        const at = t0 + i * 0.14;
        g.gain.setValueAtTime(0.0001, at);
        g.gain.exponentialRampToValueAtTime(0.06, at + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, at + 0.9);
        osc.connect(g).connect(master);
        osc.start(at);
        osc.stop(at + 1);
      });
    },
    toggleMute() {
      muted = !muted;
      ensure();
      master.gain.value = muted ? 0 : 0.8;
      return muted;
    },
    get muted() { return muted; },
  };
}