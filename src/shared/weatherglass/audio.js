// The soundscape, synthesised: a wind bed that swells with the breeze, rain
// hiss under a raining cloud, thunder after a strike, the river's burble, and
// a soft chime when the season turns. M mutes.

export function createWeatherAudio() {
  let ctx = null, master = null, windGain = null, rainGain = null, burbleGain = null, muted = false;

  function noiseBuffer(seconds) {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  function init() {
    if (ctx) return;
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    const buf = noiseBuffer(2);

    const wind = ctx.createBufferSource();
    wind.buffer = buf; wind.loop = true;
    const wlp = ctx.createBiquadFilter();
    wlp.type = 'lowpass'; wlp.frequency.value = 380;
    windGain = ctx.createGain(); windGain.gain.value = 0.05;
    wind.connect(wlp).connect(windGain).connect(master);
    wind.start();
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.09;
    const lg = ctx.createGain(); lg.gain.value = 160;
    lfo.connect(lg).connect(wlp.frequency);
    lfo.start();

    const rain = ctx.createBufferSource();
    rain.buffer = buf; rain.loop = true;
    const rbp = ctx.createBiquadFilter();
    rbp.type = 'bandpass'; rbp.frequency.value = 2600; rbp.Q.value = 0.6;
    rainGain = ctx.createGain(); rainGain.gain.value = 0;
    rain.connect(rbp).connect(rainGain).connect(master);
    rain.start();

    const burble = ctx.createBufferSource();
    burble.buffer = buf; burble.loop = true;
    const blp = ctx.createBiquadFilter();
    blp.type = 'highpass'; blp.frequency.value = 900;
    burbleGain = ctx.createGain(); burbleGain.gain.value = 0.012;
    burble.connect(blp).connect(burbleGain).connect(master);
    burble.start();
  }

  return {
    start() { init(); if (ctx.state === 'suspended') ctx.resume(); },
    toggleMute() { muted = !muted; if (master) master.gain.value = muted ? 0 : 0.5; return muted; },
    get muted() { return muted; },
    wind(v) { if (windGain) windGain.gain.linearRampToValueAtTime(0.04 + v * 0.1, ctx.currentTime + 0.4); },
    rain(v) { if (rainGain) rainGain.gain.linearRampToValueAtTime(v * 0.09, ctx.currentTime + 0.5); },
    thunder() {
      if (!ctx) return;
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer(1.4);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(900, ctx.currentTime);
      lp.frequency.exponentialRampToValueAtTime(90, ctx.currentTime + 1.2);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.3, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1.3);
      src.connect(lp).connect(g).connect(master);
      src.start();
    },
    chime() {
      if (!ctx) return;
      for (const [f, w] of [[523, 0], [784, 0.12], [1046, 0.24]]) {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine'; o.frequency.value = f;
        g.gain.setValueAtTime(0.12, ctx.currentTime + w);
        g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + w + 0.7);
        o.connect(g).connect(master);
        o.start(ctx.currentTime + w); o.stop(ctx.currentTime + w + 0.75);
      }
    },
    /** Leaves and needles brushed: a short band of filtered noise with a few crackles. */
    rustle(v = 1) {
      if (!ctx || muted) return;
      const now = ctx.currentTime, dur = 0.25 + v * 0.45;
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer(dur + 0.05);
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2600 + Math.random() * 1800; bp.Q.value = 0.8;
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 900;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.05 + v * 0.09, now + 0.04);
      for (let i = 1; i < 5; i++) g.gain.linearRampToValueAtTime((0.02 + Math.random() * 0.08) * v, now + dur * i / 5);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      src.connect(bp).connect(hp).connect(g).connect(master);
      src.start(now); src.stop(now + dur + 0.05);
    },
    click() {
      if (!ctx) return;
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'triangle'; o.frequency.value = 660;
      g.gain.setValueAtTime(0.08, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.09);
      o.connect(g).connect(master);
      o.start(); o.stop(ctx.currentTime + 0.1);
    },
  };
}