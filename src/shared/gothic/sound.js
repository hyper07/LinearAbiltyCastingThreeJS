// The organ soundscape, from Pendulum Lab's soundscape.js (Web Audio only):
// a 7-second stone reverb (noise under a falling envelope and cut-off, early
// reflections, balanced channels), soft organ chords from the gallery (an 8'
// principal in two ranks 1.4 cents apart, a 4' flute, a 16' under the bass,
// a 4.8 Hz tremulant, a 3D panner where the case stands), the rush of air
// round each swinging ball, a low room tone. Chords change every three
// half-swings (the pendulum's clock). start() after a user gesture.
import { createSoundscape, CHORDS, ORGAN, REVERB, LEVEL } from '../pendulum/soundscape.js';

export { CHORDS as AMIENS_CHORDS, ORGAN as AMIENS_ORGAN, REVERB as AMIENS_REVERB };

/** MIDI note → Hz. */
export const midiToHz = note => 440 * 2 ** ((note - 69) / 12);

/**
 * organ: [x, y, z] of the organ case; chords: MIDI chords (D Dorian, the
 * lab's thirteen, by default); reverb: seconds (7 for a great church, 2–3
 * for a chapel); level (.9). Returns { start(context?, balls), setEnabled(on),
 * update(camera, clock, halfSwing, ballPositions), suspend(), resume(), context }.
 */
export function createOrganSoundscape({ organ = ORGAN, chords = CHORDS, reverb = REVERB, level = LEVEL } = {}) {
  return createSoundscape({ organ, chords, reverb, level });
}
