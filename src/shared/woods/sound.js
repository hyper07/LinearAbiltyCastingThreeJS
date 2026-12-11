/**
 * The woods' voice — all synthesised, no samples: a filtered-noise rain bed,
 * a wind band whose gain wanders on a slow LFO, thunder every half minute or
 * so, drips under the canopy, and a two-oscillator hum that swells as the
 * walker nears an unlit wisp. Lighting a wisp plays its note of a pentatonic
 * run, so seven lights make a small chord.
 *
 * The AudioContext is created on the first gesture (`start()`), because
 * browsers refuse to start one before that; `toggle()` mutes everything.
 */

const PENTATONIC = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66];

function noiseBuffer(ctx, seconds = 2) {
  const buf = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

export function createWoodsSound() {
  let ctx = null;
  let master = null;
  let rainGain = null;
  let windGain = null;
  let humGain = null;
  let muted = false;
  let started = false;
  let thunderTimer = 0;
  let dripTimer = 0;

  function start() {
    if (started) return;
    const AC = window.AudioContext ?? window.webkitAudioContext;
    if (!AC) return;
    started = true;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.9;
    master.connect(ctx.destination);

    // Rain: white noise through a lowpass, the classic rain bed.
    const rain = ctx.createBufferSource();
    rain.buffer = noiseBuffer(ctx, 3);
    rain.loop = true;
    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'lowpass';
    rainFilter.frequency.value = 1100;
    rainFilter.Q.value = 0.4;
    rainGain = ctx.createGain();
    rainGain.gain.value = 0.10;
    rain.connect(rainFilter).connect(rainGain).connect(master);
    rain.start();

    // Wind: the same noise, band-passed, with its gain on a slow LFO.
    const wind = ctx.createBufferSource();
    wind.buffer = noiseBuffer(ctx, 4);
    wind.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 280;
    windFilter.Q.value = 0.8;
    windGain = ctx.createGain();
    windGain.gain.value = 0.05;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.06;
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.value = 0.035;
    lfo.connect(lfoDepth).connect(windGain.gain);
    wind.connect(windFilter).connect(windGain).connect(master);
    wind.start();
    lfo.start();

    // The wisp hum: two detuned triangles, silent until something is near.
    humGain = ctx.createGain();
    humGain.gain.value = 0;
    [220, 331].forEach((f) => {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = f;
      o.connect(humGain);
      o.start();
    });
    humGain.connect(master);

    scheduleThunder();
    scheduleDrip();
  }

  function scheduleThunder() {
    thunderTimer = setTimeout(() => {
      thunder(0.5 + Math.random() * 0.5);
      scheduleThunder();
    }, 16000 + Math.random() * 26000);
  }

  /** Distant thunder: a noise burst through a deep lowpass, plus a sub rumble. */
  function thunder(k = 0.8) {
    if (!ctx) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(ctx, 2.6);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 150;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.22 * k, now + 0.12);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 2.4);
    src.connect(f).connect(g).connect(master);
    src.start(now);
    src.stop(now + 2.6);
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(52, now);
    sub.frequency.exponentialRampToValueAtTime(30, now + 2.2);
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.0001, now);
    sg.gain.exponentialRampToValueAtTime(0.12 * k, now + 0.2);
    sg.gain.exponentialRampToValueAtTime(0.0001, now + 2.2);
    sub.connect(sg).connect(master);
    sub.start(now);
    sub.stop(now + 2.3);
  }

  function scheduleDrip() {
    dripTimer = setTimeout(() => {
      drip();
      scheduleDrip();
    }, 2500 + Math.random() * 5000);
  }

  /** A drop landing: a fast pitch-falling sine, very quiet. */
  function drip() {
    if (!ctx || muted) return;
    const now = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'sine';
    const f0 = 700 + Math.random() * 500;
    o.frequency.setValueAtTime(f0, now);
    o.frequency.exponentialRampToValueAtTime(f0 * 0.4, now + 0.09);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.035, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    o.connect(g).connect(master);
    o.start(now);
    o.stop(now + 0.2);
  }

  /** A wisp lit: its note of the pentatonic run, with a soft fifth under it. */
  function chime(index) {
    if (!ctx) return;
    const now = ctx.currentTime;
    const f = PENTATONIC[index % PENTATONIC.length];
    [[f, 0.09], [f * 1.5, 0.03]].forEach(([freq, peak]) => {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(peak, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.6);
      o.connect(g).connect(master);
      o.start(now);
      o.stop(now + 1.7);
    });
  }

  /** Proximity hum: k in 0..1, the closer the unlit wisp, the louder. */
  function setProximity(k) {
    if (!humGain) return;
    const clamped = Math.max(0, Math.min(1, k));
    humGain.gain.setTargetAtTime(0.045 * clamped, ctx.currentTime, 0.25);
  }

  /** The win: the rain bed fades out, the wind stays. */
  function setRain(k) {
    if (!rainGain) return;
    rainGain.gain.setTargetAtTime(0.10 * k, ctx.currentTime, 0.8);
  }

  function toggle() {
    muted = !muted;
    if (master) master.gain.setTargetAtTime(muted ? 0 : 0.9, ctx.currentTime, 0.1);
    return !muted;
  }

  function dispose() {
    clearTimeout(thunderTimer);
    clearTimeout(dripTimer);
    ctx?.close();
  }

  return { start, toggle, thunder, drip, chime, setProximity, setRain, dispose, get muted() { return muted; } };
}