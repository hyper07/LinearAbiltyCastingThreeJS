// Synthesised bird calls (WebAudio): a small phrase generator per song kind —
// no samples, no speech. createBirdSong(ctx, destination) → sing(kind, { pitch, gain, seed }).
//   chip      hummingbird: high dry chips
//   warble    robin: tumbling liquid phrases, rising and falling sweeps
//   chirp     sparrow: repeated "cheep" notes
//   whistle   kingfisher: thin shrill whistles
//   jay       blue jay: harsh descending "jay" calls
//   twitter   swallow: fast twittering
//   squawk    macaw: raucous squawks
//   screech   barn owl: a long hissing screech
//   chatter   eagle: high thin chattering
import { mulberry32 } from './math.js';

export function createBirdSong(ctx, destination = ctx.destination) {
  let noiseBuf = null;
  const noise = () => {
    if (noiseBuf) return noiseBuf;
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return noiseBuf;
  };
  /** one tone: frequency path [[t, hz], …] (seconds from start), gain envelope, waveform */
  function tone(at, path, { gain = 0.2, type = 'sine', dur, vibrato = 0, vibHz = 30, pan = 0, harsh = 0 } = {}) {
    const o = ctx.createOscillator();
    o.type = type;
    const g = ctx.createGain();
    const end = at + (dur ?? path[path.length - 1][0]);
    o.frequency.setValueAtTime(path[0][1], at);
    for (const [t, f] of path.slice(1)) o.frequency.exponentialRampToValueAtTime(Math.max(40, f), at + t);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(gain, at + Math.min(0.012, (end - at) * 0.2));
    g.gain.setValueAtTime(gain, Math.max(at + 0.012, end - Math.min(0.03, (end - at) * 0.35)));
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    let node = o;
    if (vibrato) {
      const lfo = ctx.createOscillator();
      const lg = ctx.createGain();
      lfo.frequency.value = vibHz;
      lg.gain.value = vibrato;
      lfo.connect(lg).connect(o.frequency);
      lfo.start(at);
      lfo.stop(end + 0.05);
    }
    if (harsh) {
      const sh = ctx.createWaveShaper();
      const c = new Float32Array(256);
      for (let i = 0; i < 256; i++) { const x = (i / 255) * 2 - 1; c[i] = Math.tanh(x * (1 + harsh * 6)); }
      sh.curve = c;
      node = node.connect(sh);
    }
    const p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (p) { p.pan.value = pan; node.connect(g).connect(p).connect(destination); } else node.connect(g).connect(destination);
    o.start(at);
    o.stop(end + 0.05);
  }
  function hiss(at, dur, { gain = 0.15, f0 = 3000, f1 = 3000, q = 2, pan = 0 } = {}) {
    const s = ctx.createBufferSource();
    s.buffer = noise();
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = q;
    bp.frequency.setValueAtTime(f0, at);
    bp.frequency.exponentialRampToValueAtTime(f1, at + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(gain, at + dur * 0.15);
    g.gain.setValueAtTime(gain, at + dur * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    const p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (p) { p.pan.value = pan; s.connect(bp).connect(g).connect(p).connect(destination); } else s.connect(bp).connect(g).connect(destination);
    s.start(at, Math.random());
    s.stop(at + dur + 0.05);
  }

  /** Sing one phrase. Returns its length in seconds. */
  function sing(kind, { pitch = 4000, gain = 0.12, seed = Math.random() * 1e9, pan = 0, at = ctx.currentTime + 0.02 } = {}) {
    const r = mulberry32(seed | 0);
    const R = (a, b) => a + (b - a) * r();
    let t = at;
    const P = pitch;
    switch (kind) {
      case 'chip': {
        const n = 3 + Math.floor(r() * 4);
        for (let i = 0; i < n; i++) { tone(t, [[0, P * R(1, 1.15)], [0.03, P * R(0.85, 0.95)]], { gain, type: 'triangle', pan }); t += R(0.09, 0.16); }
        break;
      }
      case 'warble': {
        const n = 6 + Math.floor(r() * 7);
        for (let i = 0; i < n; i++) {
          const f = P * R(0.6, 1.6), d = R(0.05, 0.16);
          const shape = r();
          const path = shape < 0.33 ? [[0, f], [d, f * R(1.2, 1.6)]] : shape < 0.66 ? [[0, f * 1.4], [d, f * 0.75]] : [[0, f], [d * 0.5, f * 1.3], [d, f * 0.9]];
          tone(t, path, { gain: gain * R(0.6, 1), vibrato: r() < 0.3 ? f * 0.05 : 0, vibHz: R(25, 60), pan });
          t += d + R(0.01, 0.06);
        }
        break;
      }
      case 'chirp': {
        const n = 2 + Math.floor(r() * 4);
        for (let i = 0; i < n; i++) { tone(t, [[0, P * 0.85], [0.03, P * 1.15], [0.09, P * 0.9]], { gain, type: 'triangle', pan, harsh: 0.2 }); t += R(0.18, 0.3); }
        break;
      }
      case 'whistle': {
        const n = 1 + Math.floor(r() * 3);
        for (let i = 0; i < n; i++) { tone(t, [[0, P], [0.18, P * 1.05]], { gain, pan, vibrato: P * 0.01 }); t += R(0.3, 0.5); }
        break;
      }
      case 'jay': {
        const n = 2 + Math.floor(r() * 2);
        for (let i = 0; i < n; i++) { tone(t, [[0, P * 1.15], [0.22, P * 0.7]], { gain: gain * 0.7, type: 'sawtooth', pan, harsh: 0.6, vibrato: P * 0.04, vibHz: 70 }); hiss(t, 0.22, { gain: gain * 0.25, f0: P * 1.4, f1: P, q: 3, pan }); t += 0.32; }
        break;
      }
      case 'twitter': {
        const n = 10 + Math.floor(r() * 10);
        for (let i = 0; i < n; i++) { const f = P * R(0.8, 1.5); tone(t, [[0, f], [0.035, f * R(0.7, 1.3)]], { gain: gain * R(0.5, 1), type: 'triangle', pan }); t += R(0.04, 0.08); }
        break;
      }
      case 'squawk': {
        const n = 1 + Math.floor(r() * 2);
        for (let i = 0; i < n; i++) { tone(t, [[0, P * 0.9], [0.08, P * 1.25], [0.32, P * 0.8]], { gain: gain * 0.8, type: 'sawtooth', harsh: 1, vibrato: P * 0.06, vibHz: 45, pan }); hiss(t, 0.32, { gain: gain * 0.35, f0: P * 2, f1: P * 1.4, q: 1.5, pan }); t += 0.5; }
        break;
      }
      case 'screech':
        hiss(t, 1.4, { gain: gain * 1.4, f0: P * 1.4, f1: P * 0.9, q: 4, pan });
        tone(t, [[0, P * 1.3], [1.4, P * 0.95]], { gain: gain * 0.15, type: 'sawtooth', harsh: 0.8, pan });
        t += 1.5;
        break;
      case 'chatter': {
        const n = 4 + Math.floor(r() * 5);
        for (let i = 0; i < n; i++) { tone(t, [[0, P * 1.2], [0.06, P * 0.9]], { gain: gain * 0.8, type: 'triangle', pan, vibrato: P * 0.02 }); t += R(0.08, 0.13); }
        break;
      }
      default:
        tone(t, [[0, P], [0.1, P * 1.2]], { gain, pan });
        t += 0.12;
    }
    return t - at;
  }
  return { sing, tone, hiss };
}
