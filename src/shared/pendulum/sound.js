/**
 * The cathedral's voice: a low drone (three detuned sines through a lowpass,
 * the way a nave hums) and a tick-tock fired at each pendulum's extremes.
 * The AudioContext is created lazily on the first M press, so the page never
 * fights the browser's autoplay rule. Returns { toggle(), tick(strength), get on }.
 */
export function createSound() {
  let ctx = null, master = null, on = false;

  function ensure() {
    if (ctx) return;
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 220;
    lp.connect(master);
    for (const [f, g] of [[55, 0.09], [55.4, 0.09], [82.5, 0.045]]) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      const gain = ctx.createGain();
      gain.gain.value = g;
      o.connect(gain);
      gain.connect(lp);
      o.start();
    }
  }

  function toggle() {
    ensure();
    on = !on;
    if (ctx.state === 'suspended') ctx.resume();
    master.gain.setTargetAtTime(on ? 0.5 : 0, ctx.currentTime, 0.4);
    return on;
  }

  /** A wooden tick: a pitched triangle blip, quick decay. Fired at swing extremes. */
  function tick(strength = 1) {
    if (!on || !ctx) return;
    const t0 = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(1400, t0);
    o.frequency.exponentialRampToValueAtTime(500, t0 + 0.05);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.05 * strength, t0 + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.09);
    o.connect(g);
    g.connect(master);
    o.start(t0);
    o.stop(t0 + 0.1);
  }

  return { toggle, tick, get on() { return on; } };
}