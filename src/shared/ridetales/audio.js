/**
 * Ride Tales' voice, Web Audio only: an engine that follows the tach (a
 * sawtooth through a lowpass, its pitch the car's rpm), wind that rises with
 * speed, the gem chime, a drift-charge tick and the mission fanfare. The
 * AudioContext waits for the first click, tap or key press. Returns
 * { unlock, update(speed, rpm, throttle, drifting), chime, fanfare,
 * toggleMute, get on }.
 */
export function createRideSound() {
  let ctx = null, master = null, muted = false;
  let engGain = null, engFilter = null, engOsc = null, engOsc2 = null;
  let windGain = null;
  let nextTick = 0;

  function ensure() {
    if (ctx) return;
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);

    engOsc = ctx.createOscillator();
    engOsc.type = 'sawtooth';
    engOsc.frequency.value = 60;
    engOsc2 = ctx.createOscillator();
    engOsc2.type = 'square';
    engOsc2.frequency.value = 30;
    engFilter = ctx.createBiquadFilter();
    engFilter.type = 'lowpass';
    engFilter.frequency.value = 400;
    engGain = ctx.createGain();
    engGain.gain.value = 0;
    engOsc.connect(engFilter);
    engOsc2.connect(engFilter);
    engFilter.connect(engGain).connect(master);
    engOsc.start();
    engOsc2.start();

    // wind: looping noise under a lowpass
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 700;
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    src.connect(lp).connect(windGain).connect(master);
    src.start();
  }

  function blip(f, at, g, type) {
    const o = ctx.createOscillator();
    o.type = type || 'triangle';
    o.frequency.value = f;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, at);
    env.gain.exponentialRampToValueAtTime(g, at + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, at + 0.55);
    o.connect(env).connect(master);
    o.start(at);
    o.stop(at + 0.6);
  }

  return {
    unlock() {
      ensure();
      if (ctx.state === 'suspended') ctx.resume();
    },
    update(speed, rpm, throttle, drifting, t) {
      if (!ctx || muted) return;
      const rev = 55 + rpm * 150 + (throttle > 0 ? 12 : 0);
      engOsc.frequency.setTargetAtTime(rev, ctx.currentTime, 0.06);
      engOsc2.frequency.setTargetAtTime(rev * 0.5, ctx.currentTime, 0.06);
      engFilter.frequency.setTargetAtTime(300 + rpm * 900, ctx.currentTime, 0.08);
      engGain.gain.setTargetAtTime(0.05 + rpm * 0.06, ctx.currentTime, 0.1);
      windGain.gain.setTargetAtTime(Math.min(0.09, speed * 0.0022), ctx.currentTime, 0.2);
      if (drifting && t > nextTick) {
        blip(1800 + Math.random() * 500, ctx.currentTime, 0.02, 'square');
        nextTick = t + 0.12;
      }
    },
    chime() {
      if (!ctx) return;
      const t0 = ctx.currentTime;
      blip(1046.5, t0, 0.06);
      blip(1568, t0 + 0.09, 0.05);
    },
    fanfare() {
      if (!ctx) return;
      const t0 = ctx.currentTime;
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => blip(f, t0 + i * 0.11, 0.06));
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.setTargetAtTime(muted ? 0 : 0.5, ctx.currentTime, 0.2);
      return !muted;
    },
    get on() { return !muted; },
  };
}