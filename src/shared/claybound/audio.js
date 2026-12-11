// The soundscape, synthesised: a dry wind bed over the canyon, a wet squish
// on every jump, a soft thud on every landing, a two-note chime per bead, a
// low rumble while the clay is kneaded, and a three-note fanfare at the goal.

export function createClayAudio() {
  let ctx = null, master = null, windGain = null, rumbleGain = null, muted = false;

  function init() {
    if (ctx) return;
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);

    // wind: looped noise through a wandering lowpass
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf; src.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 420; lp.Q.value = 0.4;
    windGain = ctx.createGain(); windGain.gain.value = 0.05;
    src.connect(lp).connect(windGain).connect(master);
    src.start();
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain(); lfoGain.gain.value = 180;
    lfo.connect(lfoGain).connect(lp.frequency);
    lfo.start();

    // knead rumble: noise through a low lowpass, gated by a gain we drive
    const src2 = ctx.createBufferSource();
    src2.buffer = buf; src2.loop = true;
    const lp2 = ctx.createBiquadFilter();
    lp2.type = 'lowpass'; lp2.frequency.value = 140;
    rumbleGain = ctx.createGain(); rumbleGain.gain.value = 0;
    src2.connect(lp2).connect(rumbleGain).connect(master);
    src2.start();
  }

  const now = () => ctx.currentTime;

  function blip(freq, dur, type = 'sine', gain = 0.2, when = 0) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(gain, now() + when);
    g.gain.exponentialRampToValueAtTime(0.001, now() + when + dur);
    o.connect(g).connect(master);
    o.start(now() + when); o.stop(now() + when + dur + 0.02);
  }

  function noiseBurst(dur, freq, gain = 0.2) {
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = freq;
    const g = ctx.createGain(); g.gain.value = gain;
    src.connect(f).connect(g).connect(master);
    src.start();
  }

  return {
    start() { init(); if (ctx.state === 'suspended') ctx.resume(); },
    toggleMute() { muted = !muted; if (master) master.gain.value = muted ? 0 : 0.5; return muted; },
    get muted() { return muted; },
    jump() { if (!ctx) return; noiseBurst(0.16, 900, 0.16); blip(240, 0.18, 'sine', 0.12); },
    land() { if (!ctx) return; noiseBurst(0.12, 300, 0.22); blip(90, 0.12, 'sine', 0.14); },
    bead() { if (!ctx) return; blip(880, 0.14, 'sine', 0.14); blip(1320, 0.2, 'sine', 0.1, 0.07); },
    flower() { if (!ctx) return; blip(660, 0.16, 'triangle', 0.14); blip(990, 0.22, 'triangle', 0.11, 0.09); blip(1320, 0.3, 'triangle', 0.08, 0.18); },
    knead(on) { if (!ctx) return; rumbleGain.gain.linearRampToValueAtTime(on ? 0.16 : 0, now() + 0.15); },
    goal() { if (!ctx) return; blip(523, 0.24, 'triangle', 0.16); blip(659, 0.24, 'triangle', 0.16, 0.16); blip(784, 0.5, 'triangle', 0.16, 0.32); },
    hurt() { if (!ctx) return; noiseBurst(0.2, 500, 0.2); blip(160, 0.3, 'sawtooth', 0.1); },
  };
}