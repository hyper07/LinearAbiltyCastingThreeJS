// Species presets for the generic avian rig: real proportions (metres,
// kilograms), colours, markings and flight style. Pure data plus a resolver,
// node-importable. createBird(id | species) (bird.js) builds them.
//
// Body markings live in loft space:
//   s   0 vent / tail root … 1 bill base (along the body)
//   phi 0 belly centre line … .5 the side … 1 back centre line (both sides alike)
//   landmarks: undertail s<.15 · belly .15–.5 · breast .5–.75 · throat .75–.92 (phi<.3)
//              back .25–.72 (phi>.6) · nape .72–.82 · crown .82+ (phi>.7) · face .9+ · eye ≈ (.93, .6)
// Regions (later entries win): { look, band: [s0, s1, phi0, phi1], soft } |
//   { look, blob: [s, phi, rs, rphi], soft } — looks are feather tiles (featherShape.js specs).
// Wing groups name a look each: primary, secondary, tertial, greaterCovert, covert (median +
// lesser), alula; tail: central and outer rectrices (or one look for all).
import { wingbeatHz, FLIGHT_STYLES, cruiseSpeed } from './biomech.js';

/** Wing planforms as fractions of the half-span outboard of the shoulder. */
export const WING_PLANFORMS = {
  // passerines, jays: short arm, rounded tip (P7–P8 longest)
  elliptical: { arm: [0.16, 0.22, 0.14], primary: 0.52, profile: [0.62, 0.66, 0.71, 0.77, 0.84, 0.92, 0.98, 1, 0.96, 0.84], secondary: 0.38, fan: [100, 12], emargination: 0, tip: 'round', aspect: 'low' },
  // swallows, swifts: tiny arm, very long outer primaries, sharp tip
  highAspect: { arm: [0.1, 0.15, 0.13], primary: 0.7, profile: [0.36, 0.4, 0.46, 0.53, 0.61, 0.7, 0.8, 0.9, 1, 0.98], secondary: 0.22, fan: [92, 4], emargination: 0, tip: 'pointed', aspect: 'high' },
  // eagles, vultures: long broad arm, deeply slotted fingers (P5–P10 emarginated)
  slotted: { arm: [0.21, 0.25, 0.12], primary: 0.46, profile: [0.66, 0.7, 0.75, 0.8, 0.88, 0.95, 1, 0.99, 0.93, 0.82], secondary: 0.42, fan: [104, -4], emargination: 0.85, tip: 'round', aspect: 'broad' },
  // parrots, falcons: long and pointed with a fairly long arm
  pointed: { arm: [0.17, 0.22, 0.14], primary: 0.55, profile: [0.5, 0.55, 0.6, 0.67, 0.75, 0.84, 0.92, 0.98, 1, 0.95], secondary: 0.34, fan: [96, 6], emargination: 0.15, tip: 'pointed', aspect: 'medium' },
  // owls: broad, rounded, soft-edged
  owl: { arm: [0.19, 0.23, 0.13], primary: 0.5, profile: [0.7, 0.73, 0.77, 0.82, 0.88, 0.94, 0.99, 1, 0.97, 0.88], secondary: 0.44, fan: [102, 8], emargination: 0.25, tip: 'round', aspect: 'broad' },
  // hummingbirds: tiny arm, a long rigid hand, short secondaries
  hover: { arm: [0.07, 0.09, 0.16], primary: 0.72, profile: [0.44, 0.48, 0.53, 0.59, 0.66, 0.73, 0.81, 0.89, 0.96, 1], secondary: 0.2, fan: [90, 2], emargination: 0, tip: 'pointed', aspect: 'high' },
};

/** Tail shapes: rectrix length by position (0 central … 1 outer), as a fraction of tail length. */
export const TAIL_SHAPES = {
  square: (x) => 1 - 0.03 * x,
  notched: (x) => 0.92 + 0.08 * x,
  rounded: (x) => 1 - 0.22 * x * x,
  // (a raptor's wedge is shallow: the outer pair ~ 78 % of the central)
  wedge: (x) => 1 - 0.22 * x,
  graduated: (x) => 1 - 0.7 * Math.pow(x, 0.8),
  forked: (x) => 0.55 + 0.45 * Math.pow(x, 1.6),
  streamers: (x) => (x > 0.9 ? 1 : 0.38 + 0.2 * x),
};

const look = (base, tip, extra = {}) => ({ type: 'contour', base, tipColour: tip, ...extra });
const flight = (base, extra = {}) => ({ type: 'flight', base, ...extra });
const tailF = (base, extra = {}) => ({ type: 'tail', base, ...extra });
const covert = (base, extra = {}) => ({ type: 'covert', base, ...extra });

export const SPECIES = {
  hummingbird: {
    id: 'hummingbird',
    name: 'Purple-throated mountain-gem',
    latin: 'Lampornis calolaemus',
    note: 'The Feather Lab bird as a generic-rig species: bronze-green iridescent body, violet gorget, teal crown, white eye stripe, needle bill. Hovers.',
    size: { length: 0.105, span: 0.125, mass: 0.006, area: 0.0012 },
    body: {
      length: 0.05, perchPitch: 82, carriage: 3,
      // Feather Lab's own sections (bird/species.ts) by arc length along its curved axis
      outline: {
        s: [0, 0.107, 0.229, 0.378, 0.529, 0.652, 0.737, 0.833, 0.893, 0.957, 1],
        y: [0.054, 0.0215, 0, 0, 0, 0.005, 0.015, 0.03, 0.035, 0.03, 0.02],
        rd: [0.026, 0.092, 0.141, 0.163, 0.163, 0.159, 0.146, 0.136, 0.112, 0.072, 0.026],
        rv: [0.031, 0.118, 0.181, 0.228, 0.224, 0.187, 0.152, 0.136, 0.112, 0.056, 0.022],
        w: [0.028, 0.096, 0.144, 0.21, 0.207, 0.189, 0.164, 0.12, 0.094, 0.053, 0.024],
        bodyEnd: 0.66, neck: 0.7, headStart: 0.72, eye: [0.88, 0.535],
      },
    },
    beak: { shape: 'needle', length: 0.022, depth: 0.0024, width: 0.0022, curve: 0.02, colour: 0x0b0a0a },
    eye: { colour: 0x120c0a, radius: 0.0022, ring: null, forward: 0.1 },
    legs: { length: 0.005, colour: 0x16110f, feet: 'tiny', toe: 0.005, show: 0.35 },
    wing: { planform: 'hover', primaries: 10, secondaries: 6, tertials: 1 },
    tail: { shape: 'rounded', length: 0.034, rectrices: 10, width: 0.28, perch: -23, roof: 16, stack: 0.005, under: 0.32 },
    plumage: {
      density: 1,
      // the hero coat (coat.js): a ragged crown that stands up and back, half its scales dark
      // feathers; the lab's flank/underside shading and bronze-gold wash
      // (the lab's own numbers: this is the one species they were tuned for)
      tousle: { crown: 1, crownMix: 'face', head: 1, stray: 1, jitter: 1, clump: 1, scapular: 1 },
      shading: { flank: 0.6, under: 0.6, patch: 0.3, gold: 0x5a5a2c, goldAmount: 0.22 },
      looks: {
        // (`lab`: the hero coat takes Feather Lab's own look for this tract, the atlas keeps the kit's)
        back: look(0x2f4a22, 0x4a6a2a, { iridescence: { colour: 0x3a9a3a, graze: 0x8a6a1c, strength: 0.9 }, lab: { base: 0x1f1d26, tip: 0x4a4655, iriStrength: 0.24, iriPower: 7, sparkle: 0.45, fuzz: 0.3 } }),
        belly: look(0x3a3540, 0x6a5c75, { loose: 0.7, iridescence: { colour: 0x6a8a2a, graze: 0x8a6a2a, strength: 0.3 }, lab: { base: 0x28222f, tip: 0x6a5c75, iriStrength: 0.1, iriPower: 5, sparkle: 0.6, loose: 0.75 } }),
        collar: look(0x1f3a2a, 0x2a5a3a, { iridescence: { colour: 0x1fa060, graze: 0x0a5a5a, strength: 1.2 }, lab: { base: 0x121318, tip: 0x24282c, iriStrength: 0.32, iriPower: 12, iriAlign: 0.3, iriAim: [0, 0.1, 1], jitter: 0.55, sparkle: 0.6, round: 1, aspect: 1.45, rowStep: 0.36, spacing: 0.7, fuzz: 0.12, loose: 0.3 } }),
        // arcs: laid out in concentric arcs about the chin (the hero coat), indigo at the chin to magenta at the rim
        gorget: look(0x3a1050, 0x5a1a6a, { tip: 'scale', loose: 0, arcs: true, arcHue: [0x3a34ff, 0xd62cc8], iridescence: { colour: 0x7a30ff, graze: 0xc0308a, strength: 2.2 }, lab: { base: 0x1a0a0e, tip: 0x45171c, iriStrength: 2.0 } }),
        crown: look(0x0a2a28, 0x14403a, { tip: 'scale', loose: 0.1, iridescence: { colour: 0x14e2c4, graze: 0x1a58d8, strength: 2 }, lab: { base: 0x050b0b, tip: 0x0a1c1a, iriStrength: 2.3, sparkle: 0.5 } }),
        face: look(0x0c0a0a, 0x16120f, { loose: 0.6, lab: { base: 0x040303, tip: 0x0f0b09, loose: 0.8, fuzz: 0.7 } }),
        stripe: look(0xd8d6d0, 0xf2f0ea, { loose: 0.9, crisp: true, lab: { base: 0xb4b1aa, tip: 0xecebe5, loose: 0.95, fuzz: 1 } }),
        undertail: look(0x9a948c, 0xd8d0c6, { loose: 0.8, lab: { base: 0x77706c, tip: 0xcfc8be } }),
      },
      regions: [
        { look: 'belly', band: [0, 0.62, 0, 0.5], soft: 0.06 },
        { look: 'back', band: [0, 0.82, 0.5, 1], soft: 0.06 },
        { look: 'undertail', band: [0, 0.14, 0, 0.45] },
        { look: 'collar', band: [0.58, 0.72, 0, 0.55], soft: 0.04 },
        { look: 'back', band: [0.8, 1, 0.45, 1] },
        { look: 'face', band: [0.86, 1, 0.28, 0.62] },
        { look: 'gorget', blob: [0.79, 0, 0.13, 0.36], soft: 0.02 },
        { look: 'crown', blob: [0.93, 1, 0.08, 0.32] },
        { look: 'stripe', blob: [0.84, 0.6, 0.05, 0.05] },
      ],
      wing: { primary: flight(0x2e2430, { iridescence: { colour: 0x6a4a7a, graze: 0x2a2a3a, strength: 0.2 } }), secondary: flight(0x2e2430), tertial: flight(0x2e2430), greaterCovert: covert(0x2e3a28, { iridescence: { colour: 0x3a8a3a, graze: 0x6a5a1a, strength: 0.7 } }), covert: covert(0x2f4a22, { iridescence: { colour: 0x3a9a3a, graze: 0x8a6a1c, strength: 0.8 } }), alula: covert(0x2e2430) },
      tail: { central: tailF(0x1d222c, { iridescence: { colour: 0x2a4a6a, graze: 0x1a1a2a, strength: 0.4 } }), outer: tailF(0x1d222c, { pattern: [{ kind: 'tipBand', colour: 0x4a4e58, width: 0.12 }] }) },
    },
    flight: { style: 'hover', hz: 42, cruise: 8, hover: true, glideRatio: 2, spacing: 1.2, agility: 1.6 },
    behaviour: { breathHz: [3.4, 5.2], holdCalm: [0.4, 1.8], holdAlert: [0.22, 0.9], blinkEvery: [1.8, 5.5], ruffleEvery: [60, 110], tailEvery: [3, 9], preenEvery: [20, 50], glanceRange: [80, 25] },
    song: { kind: 'chip', pitch: 6200 },
  },

  robin: {
    id: 'robin',
    name: 'European robin',
    latin: 'Erithacus rubecula',
    note: 'Round and upright; orange-red face and breast edged with blue-grey, olive-brown back, white belly, big dark eye, thin bill, long legs. Flits and bobs, flicks wings and tail.',
    size: { length: 0.14, span: 0.22, mass: 0.018, area: 0.0085 },
    body: {
      length: 0.088, perchPitch: 36, carriage: 3,
      // a plump ball of a bird: deep round breast, the big round head set straight on it (no neck
      // shows), the throat running smoothly into the breast, the back straight into the tail
      outline: {
        s: [0, 0.08, 0.2, 0.36, 0.52, 0.64, 0.72, 0.79, 0.86, 0.93, 1],
        y: [0.05, 0.036, 0.01, 0, 0, 0.01, 0.03, 0.05, 0.06, 0.05, 0.03],
        rd: [0.05, 0.13, 0.21, 0.25, 0.25, 0.24, 0.221, 0.21, 0.2, 0.147, 0.053],
        rv: [0.048, 0.152, 0.294, 0.389, 0.427, 0.402, 0.341, 0.273, 0.179, 0.105, 0.042],
        w: [0.06, 0.128, 0.216, 0.32, 0.33, 0.31, 0.251, 0.21, 0.189, 0.131, 0.047],
        bodyEnd: 0.66, neck: 0.72, headStart: 0.76, eye: [0.88, 0.6],
      },
    },
    beak: { shape: 'thin', length: 0.0115, depth: 0.0036, width: 0.0038, curve: 0.04, colour: 0x24201c },
    // (a robin's eye ring is faint buff and very thin: only the lip of the bare surround)
    eye: { colour: 0x1a0f09, radius: 0.0034, ring: 0xa08c6c, ringWidth: 0.15, forward: 0.15 },
    legs: { length: 0.026, colour: 0x8f6f60, feet: 'perching', toe: 0.012, show: 0.5 },
    wing: { planform: 'elliptical', primaries: 10, secondaries: 9, tertials: 3, foldTip: 0.32 },
    tail: { shape: 'notched', length: 0.06, rectrices: 12, width: 0.2, perch: -4 },
    plumage: {
      density: 1,
      // a round, soft little bird: the breast and belly a touch fluffed, the back and head smooth
      tousle: { jitter: 0.5, stray: 0.2, clump: 0.4, scapular: 0.4, regions: [{ band: [0, 0.7, 0, 0.5], jitter: 0.7, stray: 0.3 }] },
      looks: {
        back: look(0x6f6142, 0x85744f),
        breast: look(0xc85e2a, 0xe07434, { loose: 0.62 }),
        // (the blue-grey border is a band of small sleek feathers lying flat, not a ruff)
        border: look(0x8a959a, 0xa3acaf, { loose: 0.2, lab: { size: 0.85, tilt: 8 } }),
        belly: look(0xe0dace, 0xefebe2, { loose: 0.85 }),
        flank: look(0xb09c80, 0xc2af92, { loose: 0.78 }),
        undertail: look(0xe2dacb, 0xf0eadf, { loose: 0.88 }),
      },
      regions: [
        { look: 'belly', band: [0, 0.58, 0, 0.42], soft: 0.05 },
        { look: 'flank', band: [0.1, 0.6, 0.38, 0.58], soft: 0.05 },
        { look: 'back', band: [0, 1, 0.55, 1], soft: 0.04 },
        { look: 'undertail', band: [0, 0.12, 0, 0.4] },
        { look: 'border', blob: [0.75, 0.48, 0.19, 0.12], soft: 0.03 },
        { look: 'breast', band: [0.5, 0.98, 0, 0.46], soft: 0.05 },
        { look: 'breast', band: [0.88, 1, 0.2, 0.62] },
        { look: 'border', band: [0.84, 0.99, 0.62, 0.72], soft: 0.02 },
      ],
      wing: { primary: flight(0x5a4a34, { pattern: [{ kind: 'edging', colour: 0x8a7650, width: 0.18 }] }), secondary: flight(0x5e4c35, { pattern: [{ kind: 'edging', colour: 0x8f7a52, width: 0.2 }] }), tertial: flight(0x645036, { pattern: [{ kind: 'edging', colour: 0x9a845a, width: 0.22 }] }), greaterCovert: covert(0x6a573a, { pattern: [{ kind: 'tipBand', colour: 0xc0a46a, width: 0.14 }] }), covert: covert(0x6f6142), alula: covert(0x4a3c2a) },
      tail: { central: tailF(0x6a5234, { pattern: [{ kind: 'edging', colour: 0x8a6c44, width: 0.2 }] }) },
    },
    flight: { style: 'bounding', hz: 18, cruise: 7, glideRatio: 3, spacing: 0.8, agility: 1.2 },
    behaviour: { breathHz: [1.6, 2.6], tailEvery: [1.6, 4.5], blinkEvery: [2, 6], preenEvery: [16, 45], ruffleEvery: [45, 90], glanceRange: [75, 30], bob: true },
    song: { kind: 'warble', pitch: 3800 },
  },

  sparrow: {
    id: 'sparrow',
    name: 'House sparrow (male)',
    latin: 'Passer domesticus',
    note: 'Grey crown, chestnut from the eye round the nape, black bib, pale cheeks, streaked brown-and-black back, white wing bar, stout conical bill. Bounding flight in bursts.',
    size: { length: 0.16, span: 0.24, mass: 0.03, area: 0.0095 },
    body: {
      length: 0.095, perchPitch: 36, carriage: 35,
      // a stocky seed-eater: a full breast, a short thick neck, a round head with a deep cone bill
      outline: {
        s: [0, 0.08, 0.2, 0.36, 0.52, 0.63, 0.7, 0.77, 0.84, 0.92, 1],
        y: [0.05, 0.046, 0.01, 0, 0, 0.01, 0.03, 0.05, 0.06, 0.05, 0.03],
        rd: [0.048, 0.114, 0.199, 0.237, 0.247, 0.231, 0.199, 0.17, 0.16, 0.12, 0.06],
        rv: [0.048, 0.133, 0.257, 0.323, 0.342, 0.308, 0.259, 0.2, 0.14, 0.1, 0.06],
        w: [0.06, 0.12, 0.2, 0.29, 0.3, 0.28, 0.22, 0.18, 0.17, 0.13, 0.06],
        bodyEnd: 0.64, neck: 0.7, headStart: 0.75, eye: [0.87, 0.6],
      },
    },
    beak: { shape: 'cone', length: 0.0115, depth: 0.0085, width: 0.0075, curve: 0.08, colour: 0x24201d },
    eye: { colour: 0x1a120c, radius: 0.0029, ring: null, forward: 0.15 },
    legs: { length: 0.02, colour: 0x9c7d6a, feet: 'perching', toe: 0.012, show: 0.6 },
    wing: { planform: 'elliptical', primaries: 10, secondaries: 9, tertials: 3, foldTip: 0.3 },
    tail: { shape: 'notched', length: 0.058, rectrices: 12, width: 0.2, perch: 10, roof: 32, stack: 0.015 },
    plumage: {
      density: 1,
      tousle: { jitter: 0.45, stray: 0.2, clump: 0.4, scapular: 0.5, regions: [{ band: [0, 0.65, 0, 0.5], jitter: 0.6 }] },
      looks: {
        back: look(0x9a6a3a, 0xa87444, { pattern: [{ kind: 'streak', colour: 0x2a1c12, width: 0.42, amount: 0.85 }, { kind: 'edging', colour: 0xc8a272, width: 0.16, amount: 0.7 }] }),
        mantle: look(0x8a6038, 0x9a6e44, { pattern: [{ kind: 'streak', colour: 0x2a1c12, width: 0.3, amount: 0.7 }] }),
        rump: look(0x8a8070, 0x9a9080),
        crown: look(0x7d7d7a, 0x8f8f8b),
        nape: look(0x8c4a20, 0x9d5628),
        cheek: look(0xc9c7be, 0xdedcd4, { loose: 0.55 }),
        bib: look(0x17130f, 0x241e18, { pattern: [{ kind: 'edging', colour: 0x6a6660, width: 0.12, tipOnly: true, amount: 0.5 }] }),
        belly: look(0xa4a49c, 0xbcbcb4, { loose: 0.78 }),
        undertail: look(0xbdb9ae, 0xd4d0c6, { loose: 0.86 }),
      },
      regions: [
        { look: 'belly', band: [0, 0.8, 0, 0.5], soft: 0.05 },
        { look: 'rump', band: [0, 0.35, 0.5, 1], soft: 0.04 },
        { look: 'back', band: [0.3, 0.74, 0.55, 1], soft: 0.04 },
        { look: 'mantle', band: [0.62, 0.76, 0.62, 1], soft: 0.03 },
        { look: 'undertail', band: [0, 0.12, 0, 0.4] },
        { look: 'nape', band: [0.74, 0.95, 0.5, 0.82], soft: 0.03 },
        { look: 'crown', band: [0.82, 1, 0.76, 1], soft: 0.03 },
        { look: 'cheek', band: [0.78, 0.96, 0.22, 0.52], soft: 0.03 },
        { look: 'bib', blob: [0.75, 0, 0.17, 0.26], soft: 0.03 },
        { look: 'bib', band: [0.92, 1, 0.3, 0.6] },
      ],
      wing: { primary: flight(0x3e3024, { pattern: [{ kind: 'outerVane', colour: 0x8a6a42 }] }), secondary: flight(0x3a2c20, { pattern: [{ kind: 'edging', colour: 0xa47a48, width: 0.3 }] }), tertial: flight(0x2a1e14, { pattern: [{ kind: 'edging', colour: 0xc29a62, width: 0.32 }] }), greaterCovert: covert(0x3a2a1c, { pattern: [{ kind: 'edging', colour: 0xb88a52, width: 0.3 }] }), covert: covert(0x8c4a24, { pattern: [{ kind: 'tipBand', colour: 0xf2eee6, width: 0.3 }] }), alula: covert(0x2a2018) },
      tail: { central: tailF(0x4a3828, { pattern: [{ kind: 'edging', colour: 0x8a6a44, width: 0.18 }] }) },
    },
    flight: { style: 'bounding', hz: 15, cruise: 8, glideRatio: 3, spacing: 0.6, agility: 1 },
    behaviour: { breathHz: [1.4, 2.4], tailEvery: [3, 8], blinkEvery: [2, 6], preenEvery: [14, 40], ruffleEvery: [40, 80], glanceRange: [80, 30] },
    song: { kind: 'chirp', pitch: 4300 },
  },

  kingfisher: {
    id: 'kingfisher',
    name: 'Common kingfisher',
    latin: 'Alcedo atthis',
    note: 'Big head and long black dagger bill on a stubby body; electric-blue back stripe (structural colour), blue-green crown and wings spotted pale blue, orange cheeks and underparts, white throat and neck patch, tiny red feet. Fast whirring flight, hovers to fish.',
    size: { length: 0.17, span: 0.26, mass: 0.04, area: 0.0085 },
    body: {
      length: 0.085, perchPitch: 82, carriage: -1,
      // a big head as deep as the body on no neck at all, a compact body tapering fast to the
      // stubby tail
      outline: {
        s: [0, 0.08, 0.2, 0.34, 0.48, 0.58, 0.65, 0.72, 0.8, 0.9, 1],
        y: [0.04, 0.036, 0.01, 0, 0, 0.01, 0.03, 0.05, 0.06, 0.05, 0.04],
        rd: [0.05, 0.12, 0.2, 0.23, 0.23, 0.22, 0.21, 0.21, 0.21, 0.16, 0.07],
        rv: [0.053, 0.147, 0.273, 0.326, 0.336, 0.3, 0.25, 0.22, 0.18, 0.13, 0.07],
        w: [0.06, 0.112, 0.184, 0.27, 0.27, 0.25, 0.22, 0.2, 0.2, 0.15, 0.06],
        bodyEnd: 0.58, neck: 0.64, headStart: 0.67, eye: [0.86, 0.6],
      },
    },
    beak: { shape: 'dagger', length: 0.04, depth: 0.0095, width: 0.0085, curve: 0, colour: 0x161310 },
    eye: { colour: 0x120b07, radius: 0.0032, ring: null, forward: 0.18 },
    legs: { length: 0.008, colour: 0xe0502a, feet: 'tiny', toe: 0.009, show: 0.15 },
    wing: { planform: 'elliptical', primaries: 10, secondaries: 11, tertials: 2, foldTip: 0.72 },
    tail: { shape: 'rounded', length: 0.032, rectrices: 12, width: 0.24, perch: 2 },
    plumage: {
      density: 1,
      // a sleek diver: every tract lies tight, the back stripe and scapulars flush
      tousle: { jitter: 0.25, stray: 0.03, clump: 0.15, scapular: 0 },
      looks: {
        crown: look(0x1a5a74, 0x1f6c86, { pattern: [{ kind: 'tipBand', colour: 0x5ac8e8, width: 0.16 }], iridescence: { colour: 0x2a9ad0, graze: 0x2a5aa0, strength: 0.8 } }),
        // (the electric blue is structural: a dark pigment, the colour comes from the flash)
        stripe: look(0x135e78, 0x1d86a6, { iridescence: { colour: 0x40e0ff, graze: 0x2a6ae0, strength: 2.6 } }),
        mantle: look(0x1a5a70, 0x1e6a80, { iridescence: { colour: 0x2a9ac0, graze: 0x2a4a9a, strength: 0.8 } }),
        orange: look(0xc25a26, 0xd86e34, { loose: 0.66 }),
        cheek: look(0xd86c2e, 0xe8803e),
        white: look(0xf0ece2, 0xfaf8f2, { loose: 0.6 }),
        moustache: look(0x1a5a74, 0x2a7090, { iridescence: { colour: 0x2a9ad0, graze: 0x2a5aa0, strength: 0.8 } }),
      },
      regions: [
        { look: 'orange', band: [0, 0.9, 0, 0.52], soft: 0.04 },
        { look: 'mantle', band: [0, 0.82, 0.52, 1], soft: 0.03 },
        { look: 'stripe', band: [0, 0.68, 0.86, 1], soft: 0.02 },
        { look: 'crown', band: [0.76, 1, 0.62, 1], soft: 0.03 },
        { look: 'white', band: [0.74, 0.92, 0, 0.22], soft: 0.03 },
        { look: 'cheek', band: [0.84, 1, 0.38, 0.64], soft: 0.02 },
        { look: 'moustache', band: [0.82, 1, 0.24, 0.38], soft: 0.02 },
        { look: 'white', blob: [0.79, 0.6, 0.045, 0.07], soft: 0.01 },
      ],
      wing: { primary: flight(0x1a3a4a, { pattern: [{ kind: 'outerVane', colour: 0x1f6a82 }] }), secondary: flight(0x1a5a72, { iridescence: { colour: 0x2a8ab0, graze: 0x2a4a8a, strength: 0.6 } }), tertial: flight(0x1a5a72), greaterCovert: covert(0x1a6a84, { pattern: [{ kind: 'spots', colour: 0x5ac8e8, count: 1, size: 0.12, start: 0.82, end: 0.82, centre: true }], iridescence: { colour: 0x2a9ad0, graze: 0x2a5aa0, strength: 0.8 } }), covert: covert(0x1a6a84, { pattern: [{ kind: 'spots', colour: 0x66d4f0, count: 1, size: 0.14, start: 0.8, end: 0.8, centre: true }], iridescence: { colour: 0x2a9ad0, graze: 0x2a5aa0, strength: 0.8 } }), alula: covert(0x1a4a5a) },
      tail: { central: tailF(0x1a4a7a, { iridescence: { colour: 0x2a6ad0, graze: 0x2a3a8a, strength: 0.9 } }) },
    },
    flight: { style: 'direct', hz: 19, cruise: 11, hover: true, glideRatio: 3, spacing: 2, agility: 1.1 },
    behaviour: { breathHz: [1.3, 2.2], tailEvery: [5, 12], blinkEvery: [2, 6], preenEvery: [18, 50], ruffleEvery: [50, 100], glanceRange: [60, 35], bob: true },
    song: { kind: 'whistle', pitch: 4800 },
  },

  bluejay: {
    id: 'bluejay',
    name: 'Blue jay',
    latin: 'Cyanocitta cristata',
    note: 'Blue crest, back and wings, wings and tail barred black with white tips, white face and underparts, a black necklace, stout black bill. Steady flaps with short glides.',
    size: { length: 0.28, span: 0.4, mass: 0.085, area: 0.035 },
    body: {
      length: 0.13, perchPitch: 60, carriage: 24,
      // a long-bodied corvid: a full breast, a short visible neck, a crested head
      outline: {
        s: [0, 0.08, 0.2, 0.36, 0.5, 0.6, 0.68, 0.76, 0.84, 0.92, 1],
        y: [0.04, 0.046, 0.01, 0, 0, 0.01, 0.03, 0.05, 0.06, 0.05, 0.03],
        rd: [0.058, 0.128, 0.231, 0.266, 0.277, 0.25, 0.192, 0.16, 0.16, 0.12, 0.05],
        rv: [0.054, 0.14, 0.27, 0.335, 0.346, 0.31, 0.231, 0.17, 0.13, 0.09, 0.05],
        w: [0.06, 0.112, 0.184, 0.27, 0.28, 0.26, 0.2, 0.16, 0.16, 0.12, 0.05],
        bodyEnd: 0.62, neck: 0.69, headStart: 0.74, eye: [0.87, 0.62],
      },
    },
    beak: { shape: 'thin', length: 0.024, depth: 0.009, width: 0.008, curve: 0.06, colour: 0x161616 },
    eye: { colour: 0x0e0b0a, radius: 0.0042, ring: null, forward: 0.15 },
    legs: { length: 0.034, colour: 0x26262a, feet: 'perching', toe: 0.018, show: 0.7 },
    wing: { planform: 'elliptical', primaries: 10, secondaries: 9, tertials: 3, foldTip: 0.3 },
    tail: { shape: 'rounded', length: 0.12, rectrices: 12, width: 0.2, perch: 28, roof: 32, stack: 0.015 },
    crest: { length: 0.03, count: 9, look: 'crest' },
    plumage: {
      density: 1,
      tousle: { jitter: 0.4, stray: 0.12, clump: 0.3, scapular: 0.3 },
      looks: {
        crest: look(0x4e6fb6, 0x6286c8),
        back: look(0x4a6696, 0x5a78aa, { iridescence: { colour: 0x6a9ae8, graze: 0x3a4ab0, strength: 0.6 } }),
        white: look(0xe6e8ec, 0xf4f5f7, { loose: 0.78 }),
        grey: look(0xc4c8d0, 0xd8dbe0, { loose: 0.75 }),
        black: look(0x131416, 0x1c1d20),
        face: look(0xeceef0, 0xf8f8fa),
      },
      regions: [
        { look: 'white', band: [0, 1, 0, 0.5], soft: 0.04 },
        { look: 'grey', band: [0.3, 0.62, 0.25, 0.52], soft: 0.06 },
        { look: 'back', band: [0, 1, 0.52, 1], soft: 0.03 },
        { look: 'face', band: [0.8, 1, 0, 0.6], soft: 0.03 },
        { look: 'black', band: [0.66, 0.73, 0, 0.62], soft: 0.01 },
        { look: 'black', band: [0.72, 0.86, 0.52, 0.66], soft: 0.01 },
        { look: 'black', band: [0.95, 1, 0.38, 0.62] },
        { look: 'crest', band: [0.82, 1, 0.68, 1], soft: 0.02 },
      ],
      wing: { primary: flight(0x2a5cc8, { pattern: [{ kind: 'outerVane', colour: 0x3a7ae0 }, { kind: 'patch', colour: 0x14161c, from: 0, to: 1, side: -1, amount: 0.85 }] }), secondary: flight(0x2e66d0, { pattern: [{ kind: 'bars', colour: 0x101218, count: 5, width: 0.2, start: 0.3, end: 0.85 }, { kind: 'tipBand', colour: 0xf4f6f8, width: 0.15 }] }), tertial: flight(0x3a6ed0, { pattern: [{ kind: 'bars', colour: 0x101218, count: 5, width: 0.2, start: 0.25, end: 0.92 }] }), greaterCovert: covert(0x2e66d0, { pattern: [{ kind: 'bars', colour: 0x101218, count: 3, width: 0.24, start: 0.3, end: 0.8 }, { kind: 'tipBand', colour: 0xf4f6f8, width: 0.2 }] }), covert: covert(0x4a74c0), alula: covert(0x2a4a9a) },
      tail: { central: tailF(0x3a6ac8, { pattern: [{ kind: 'bars', colour: 0x101218, count: 7, width: 0.2, start: 0.2, end: 0.95 }] }), outer: tailF(0x3a6ac8, { pattern: [{ kind: 'bars', colour: 0x101218, count: 7, width: 0.2, start: 0.2, end: 0.85 }, { kind: 'tipBand', colour: 0xf6f7f8, width: 0.2 }] }) },
    },
    flight: { style: 'flapGlide', hz: 8.5, cruise: 9, glideRatio: 5, spacing: 1.6, agility: 0.9 },
    behaviour: { breathHz: [1, 1.8], tailEvery: [4, 10], blinkEvery: [2, 6], preenEvery: [16, 40], ruffleEvery: [40, 90], glanceRange: [80, 35], crestUp: 0.5 },
    song: { kind: 'jay', pitch: 2600 },
  },

  swallow: {
    id: 'swallow',
    name: 'Barn swallow',
    latin: 'Hirundo rustica',
    note: 'Slim, glossy steel-blue above, rusty forehead and throat, dark breast band, cream underparts, long pointed wings and a deep fork with long streamers spotted white. Swooping flap-glide.',
    size: { length: 0.18, span: 0.33, mass: 0.019, area: 0.012 },
    body: {
      length: 0.075, perchPitch: 42, carriage: 4,
      // slim and streamlined, held nearly level: a shallow body, a broad flat head on almost no neck
      outline: {
        s: [0, 0.08, 0.2, 0.36, 0.5, 0.6, 0.68, 0.75, 0.83, 0.92, 1],
        y: [0.02, 0.026, 0.01, 0, 0, 0.01, 0.02, 0.04, 0.05, 0.04, 0.02],
        rd: [0.045, 0.111, 0.19, 0.223, 0.234, 0.22, 0.182, 0.208, 0.213, 0.15, 0.05],
        rv: [0.042, 0.126, 0.231, 0.284, 0.294, 0.271, 0.212, 0.196, 0.164, 0.101, 0.05],
        w: [0.05, 0.104, 0.168, 0.25, 0.26, 0.24, 0.202, 0.233, 0.239, 0.176, 0.075],
        n: [2.3, 2.3, 2.3, 2.3, 2.3, 2.3, 2.4, 2.5, 2.6, 2.5, 2.3],
        bodyEnd: 0.62, neck: 0.68, headStart: 0.73, eye: [0.86, 0.6],
      },
    },
    beak: { shape: 'gape', length: 0.0065, depth: 0.0035, width: 0.006, curve: 0.04, colour: 0x121010 },
    eye: { colour: 0x0e0908, radius: 0.0031, ring: null, forward: 0.2 },
    legs: { length: 0.011, colour: 0x1e1a1a, feet: 'tiny', toe: 0.009, show: 0.25 },
    wing: { planform: 'highAspect', primaries: 9, secondaries: 9, tertials: 2, foldTip: 0.68 },
    tail: { shape: 'forked', length: 0.095, rectrices: 12, width: 0.16, perch: -15, roof: 16, stack: 0.015, under: 0.52 },
    plumage: {
      density: 1,
      tousle: { jitter: 0.25, stray: 0.03, clump: 0.15, scapular: 0 },
      looks: {
        steel: look(0x101a3a, 0x16224a, { iridescence: { colour: 0x2a48b8, graze: 0x5a2aa0, strength: 0.8 } }),
        rust: look(0x9a3a24, 0xb04a2c),
        band: look(0x121c40, 0x18244e, { iridescence: { colour: 0x2a48b8, graze: 0x5a2aa0, strength: 0.6 } }),
        cream: look(0xe6d8c2, 0xf2e8d8, { loose: 0.78 }),
      },
      regions: [
        { look: 'cream', band: [0, 1, 0, 0.5], soft: 0.03 },
        { look: 'steel', band: [0, 1, 0.5, 1], soft: 0.03 },
        { look: 'band', band: [0.66, 0.76, 0, 0.55], soft: 0.02 },
        { look: 'rust', band: [0.76, 1, 0, 0.36], soft: 0.02 },
        { look: 'rust', band: [0.95, 1, 0.55, 0.85] },
      ],
      wing: { primary: flight(0x141a2e, { iridescence: { colour: 0x2a3a8a, graze: 0x3a2a6a, strength: 0.5 } }), secondary: flight(0x161c32, { iridescence: { colour: 0x2a3a8a, graze: 0x3a2a6a, strength: 0.5 } }), tertial: flight(0x161c32), greaterCovert: covert(0x121a36, { iridescence: { colour: 0x2a48b8, graze: 0x5a2aa0, strength: 0.5 } }), covert: covert(0x101a3a, { iridescence: { colour: 0x2a48b8, graze: 0x5a2aa0, strength: 0.6 } }), alula: covert(0x141a2e) },
      tail: { central: tailF(0x161c34, { iridescence: { colour: 0x2a3a8a, graze: 0x3a2a6a, strength: 0.5 } }), outer: tailF(0x161c34, { pattern: [{ kind: 'spots', colour: 0xf2f0ea, count: 1, size: 0.1, start: 0.55, end: 0.55 }] }) },
    },
    flight: { style: 'flapGlide', hz: 8.5, cruise: 11, glideRatio: 7, spacing: 2.6, agility: 2 },
    behaviour: { breathHz: [1.4, 2.4], tailEvery: [5, 12], blinkEvery: [2, 6], preenEvery: [10, 30], ruffleEvery: [40, 90], glanceRange: [70, 30] },
    song: { kind: 'twitter', pitch: 4400 },
  },

  macaw: {
    id: 'macaw',
    name: 'Scarlet macaw',
    latin: 'Ara macao',
    note: 'Big scarlet parrot with yellow wing coverts tipped green, blue flight feathers and rump, a very long pointed red tail, bare white face, ivory-and-black hooked bill, zygodactyl feet. Steady shallow beats.',
    size: { length: 0.84, span: 1.0, mass: 1.0, area: 0.2 },
    body: {
      length: 0.28, perchPitch: 86, carriage: 12,
      // an upright parrot: a long body, a short thick neck, a big deep head behind a massive bill
      outline: {
        s: [0, 0.08, 0.2, 0.34, 0.48, 0.58, 0.65, 0.72, 0.8, 0.9, 1],
        y: [0.01, 0.026, 0.01, 0, 0, 0.01, 0.03, 0.05, 0.06, 0.06, 0.04],
        rd: [0.04, 0.09, 0.16, 0.19, 0.2, 0.19, 0.17, 0.15, 0.16, 0.15, 0.1],
        rv: [0.04, 0.1, 0.21, 0.26, 0.27, 0.25, 0.2, 0.155, 0.14, 0.12, 0.09],
        w: [0.05, 0.088, 0.16, 0.25, 0.26, 0.24, 0.19, 0.16, 0.155, 0.13, 0.07],
        bodyEnd: 0.6, neck: 0.67, headStart: 0.71, eye: [0.88, 0.55],
      },
    },
    beak: { shape: 'parrot', length: 0.052, depth: 0.058, width: 0.03, curve: 0.75, hook: 1, colour: 0xe6dccb, lower: 0x1a1614, edge: 0x1a1614 },
    eye: { colour: 0xe8dc9a, radius: 0.0075, ring: null, forward: 0.15, pupil: 0.28, lid: 0x8a8480 },
    face: { colour: 0xf2ece6, at: [0.92, 0.48], r: [0.085, 0.2] },
    legs: { length: 0.035, colour: 0x5a585c, feet: 'zygodactyl', toe: 0.04, show: 0.35 },
    wing: { planform: 'pointed', primaries: 10, secondaries: 10, tertials: 3, foldTip: 0.22 },
    tail: { shape: 'graduated', length: 0.48, rectrices: 12, width: 0.19, perch: -15, closedFan: 2.8, roof: 16, over: 0.32 },
    plumage: {
      density: 1,
      tousle: { jitter: 0.3, stray: 0.05, clump: 0.2, scapular: 0.2 },
      looks: {
        scarlet: look(0xc41416, 0xd82020),
        rump: look(0x3a7ad0, 0x4a8ae0),
        deep: look(0xaa1012, 0xbc1618),
      },
      regions: [
        { look: 'scarlet', band: [0, 1, 0, 1] },
        { look: 'deep', band: [0, 0.4, 0, 0.45], soft: 0.04 },
        { look: 'rump', band: [0, 0.25, 0.6, 1], soft: 0.03 },
        { look: 'rump', band: [0, 0.1, 0, 0.5], soft: 0.02 },
      ],
      wing: { primary: flight(0x1a3aa8, { pattern: [{ kind: 'outerVane', colour: 0x2a5ac8 }] }), secondary: flight(0x1e4ab8, { pattern: [{ kind: 'gradient', from: 0x1e4ab8, to: 0x2a6ad0, start: 0.2, end: 1 }] }), tertial: flight(0x2a7a5a), greaterCovert: covert(0xf0c020, { pattern: [{ kind: 'gradient', from: 0xf0c020, to: 0x2a8a4a, start: 0.45, end: 0.95 }] }), covert: covert(0xf2c22a, { pattern: [{ kind: 'gradient', from: 0xf2c22a, to: 0x3a9a3a, start: 0.55, end: 1 }] }), lesser: covert(0xc41416), alula: covert(0x1a3aa8) },
      tail: { central: tailF(0xc41416, { tip: 'pointed', pattern: [{ kind: 'gradient', from: 0xc41416, to: 0x2a5ac8, start: 0.78, end: 1 }] }), outer: tailF(0x2a5ac8, { tip: 'pointed', pattern: [{ kind: 'gradient', from: 0xb41816, to: 0x2a5ac8, start: 0.15, end: 0.6 }] }) },
    },
    flight: { style: 'direct', hz: 5, cruise: 14, glideRatio: 6, spacing: 2.2, agility: 0.7 },
    behaviour: { breathHz: [0.7, 1.2], tailEvery: [6, 14], blinkEvery: [3, 7], preenEvery: [12, 35], ruffleEvery: [30, 70], glanceRange: [80, 35] },
    song: { kind: 'squawk', pitch: 1500 },
  },

  barnowl: {
    id: 'barnowl',
    name: 'Barn owl',
    latin: 'Tyto alba',
    note: 'Heart-shaped white facial disc rimmed buff, black forward eyes, golden-buff and grey upperparts finely spotted, white underparts, long feathered legs, broad soft wings. Buoyant, silent quartering flight.',
    size: { length: 0.34, span: 0.9, mass: 0.35, area: 0.15 },
    body: {
      length: 0.2, perchPitch: 86, carriage: 27,
      // upright: a big round head nearly as wide as the body, sunk on the shoulders (no neck shows),
      // its front a broad flat face for the facial disc (blunt, squarer sections), the chin full down
      // into the breast
      outline: {
        s: [0, 0.08, 0.2, 0.34, 0.46, 0.56, 0.63, 0.7, 0.8, 0.9, 0.96, 1],
        y: [0.05, 0.046, 0.01, 0, 0, 0.01, 0.03, 0.05, 0.06, 0.06, 0.05, 0.04],
        rd: [0.05, 0.12, 0.21, 0.25, 0.26, 0.25, 0.226, 0.228, 0.237, 0.218, 0.171, 0.095],
        rv: [0.05, 0.14, 0.26, 0.31, 0.32, 0.3, 0.265, 0.247, 0.237, 0.218, 0.18, 0.095],
        w: [0.06, 0.12, 0.208, 0.31, 0.32, 0.31, 0.275, 0.266, 0.266, 0.237, 0.19, 0.114],
        n: [2.3, 2.3, 2.3, 2.3, 2.3, 2.3, 2.3, 2.4, 2.5, 2.6, 2.7, 2.7],
        bodyEnd: 0.56, neck: 0.62, headStart: 0.65,
      },
    },
    beak: { shape: 'owl', length: 0.016, depth: 0.012, width: 0.008, curve: 0.5, hook: 0.6, colour: 0xe4d2c2 },
    eye: { colour: 0x0c0805, radius: 0.0085, ring: null, forward: 1, pupil: 0.55, lid: 0x5a4438, apart: 0.036 },
    facialDisc: { colour: 0xf6f2ec, rim: 0xc4935a, width: 0.084, height: 0.092, tilt: 0.22 },
    legs: { length: 0.065, colour: 0x8a7c72, feet: 'raptor', toe: 0.026, feathered: 0xf2eee8, show: 0.6 },
    wing: { planform: 'owl', primaries: 10, secondaries: 12, tertials: 3, foldTip: 1.04 },
    tail: { shape: 'square', length: 0.12, rectrices: 12, width: 0.24, perch: -20, over: 0.14 },
    plumage: {
      density: 1,
      // soft and dense: the white underparts loose and fluffy, the back smooth, the head sleek
      tousle: { jitter: 0.4, stray: 0.1, clump: 0.3, scapular: 0.2, regions: [{ band: [0, 0.72, 0, 0.5], jitter: 0.65, stray: 0.2 }] },
      looks: {
        gold: look(0xd4a35c, 0xc79a5a, { loose: 0.5, pattern: [{ kind: 'gradient', from: 0xd4a35c, to: 0xaaa6a0, start: 0.45, end: 0.9 }, { kind: 'spots', colour: 0xfaf8f4, ring: 0x1a1612, count: 1, size: 0.032, start: 0.82, end: 0.82, centre: true }] }),
        mantle: look(0xd8aa64, 0xcfa060, { loose: 0.5, pattern: [{ kind: 'gradient', from: 0xd8aa64, to: 0xb0aaa2, start: 0.5, end: 0.92 }] }),
        // (pale to the root: the soft white underparts read as one clean surface, not grey blotches)
        white: look(0xf2eee8, 0xfaf8f4, { loose: 0.7, lab: { base: 0xe6e2dc } }),
        buffWhite: look(0xf0e2cc, 0xf6eee0, { loose: 0.7, lab: { base: 0xe2d8c8 }, pattern: [{ kind: 'spots', colour: 0x3a2a20, count: 1, size: 0.03, start: 0.8, end: 0.8, centre: true }] }),
        disc: look(0xf6f2ec, 0xfcfaf6, { loose: 0.9, lab: { base: 0xe4e0da } }),
        // the ridge down to the bill: a touch buff
        ridge: look(0xece0cc, 0xf4ecde, { loose: 0.75 }),
        // the ruff: short stiff buff feathers with dark tips
        rim: look(0xc8955a, 0xcc9a60, { loose: 0.22, pattern: [{ kind: 'tipBand', colour: 0x6a4a2e, width: 0.16 }] }),
      },
      regions: [
        { look: 'white', band: [0, 1, 0, 0.52], soft: 0.04 },
        { look: 'buffWhite', band: [0.55, 0.78, 0, 0.45], soft: 0.05 },
        { look: 'gold', band: [0, 0.8, 0.52, 1], soft: 0.03 },
        { look: 'mantle', band: [0.72, 0.9, 0.55, 1], soft: 0.03 },
        { look: 'gold', band: [0.86, 1, 0.68, 1], soft: 0.03 },
        { look: 'rim', band: [0.9, 1, 0.52, 0.66], soft: 0.02 },
        { look: 'disc', band: [0.86, 1, 0, 0.56], soft: 0.02 },
      ],
      // (round 5) the folded wing reads as one golden-buff surface frosted grey, finely dotted:
      // the flight feathers' bars are faint (they show only toward the tips), the white inner
      // vanes hidden; the coverts' spots tiny white dots edged black, not rings
      wing: { primary: flight(0xd2a45c, { loose: 0.15, shaft: 0.2, pattern: [{ kind: 'gradient', from: 0xd4a65e, to: 0xb8ae9e, start: 0.55, end: 0.98 }, { kind: 'bars', colour: 0xa08a6a, count: 4, width: 0.2, start: 0.45, end: 0.95, amount: 0.35 }] }), secondary: flight(0xd6aa62, { loose: 0.15, shaft: 0.2, pattern: [{ kind: 'gradient', from: 0xd6aa62, to: 0xb4aa9c, start: 0.5, end: 0.98 }, { kind: 'bars', colour: 0xa48e70, count: 4, width: 0.2, start: 0.4, end: 0.95, amount: 0.3 }] }), tertial: flight(0xc8a060, { shaft: 0.25, pattern: [{ kind: 'gradient', from: 0xd0a460, to: 0xaaa49c, start: 0.3, end: 0.9 }, { kind: 'spots', colour: 0xfaf8f4, ring: 0x1a1612, count: 2, size: 0.03, start: 0.5, end: 0.85 }] }), greaterCovert: covert(0xd4a35c, { pattern: [{ kind: 'gradient', from: 0xd4a35c, to: 0xaaa6a0, start: 0.4, end: 0.9 }, { kind: 'spots', colour: 0xfaf8f4, ring: 0x1a1612, count: 1, size: 0.035, start: 0.84, end: 0.84, centre: true }] }), covert: covert(0xd6a65e, { pattern: [{ kind: 'gradient', from: 0xd6a65e, to: 0xaea8a0, start: 0.5, end: 0.95 }, { kind: 'spots', colour: 0xfaf8f4, ring: 0x1a1612, count: 1, size: 0.04, start: 0.85, end: 0.85, centre: true }] }), alula: covert(0xc89a58) },
      tail: { central: tailF(0xd8ae6a, { shaft: 0.25, pattern: [{ kind: 'gradient', from: 0xd8ae6a, to: 0xcab48e, start: 0.5, end: 1 }, { kind: 'bars', colour: 0xa8947a, count: 4, width: 0.2, start: 0.2, end: 0.95, amount: 0.4 }] }) },
      // the folded wing lies along the side, broad, covering the flank from the shoulder to the tail
      restWing: { width: [0.055, 0.112, 0.05], from: [5.1, 102], to: [0.5, 142] },
    },
    flight: { style: 'buoyant', hz: 3.2, cruise: 6, glideRatio: 8, spacing: 6, agility: 0.8 },
    behaviour: { breathHz: [0.6, 1.1], tailEvery: [8, 20], blinkEvery: [3, 9], preenEvery: [15, 40], ruffleEvery: [30, 70], glanceRange: [110, 40], headBob: true },
    song: { kind: 'screech', pitch: 2400 },
  },

  eagle: {
    id: 'eagle',
    name: 'Bald eagle',
    latin: 'Haliaeetus leucocephalus',
    note: 'Dark chocolate body and wings, white head and tail, massive hooked yellow bill, pale eye under a heavy brow, yellow feet with black talons, long broad wings with spread fingers. Soars on flat wings, slow deep beats.',
    size: { length: 0.85, span: 2.0, mass: 4.5, area: 0.6 },
    // (a raptor's head is longer than it is tall, with a flat crown)
    body: {
      length: 0.46, perchPitch: 82, carriage: 9,
      // a long deep-chested body, a full neck carrying the girth up into a long, flat-crowned head
      // (squarer sections)
      outline: {
        s: [0, 0.07, 0.18, 0.32, 0.46, 0.56, 0.63, 0.7, 0.77, 0.85, 0.93, 0.965, 1],
        y: [0.03, 0.036, 0.01, 0, 0, 0.01, 0.02, 0.04, 0.05, 0.06, 0.055, 0.052, 0.05],
        rd: [0.04, 0.1, 0.18, 0.21, 0.22, 0.2, 0.175, 0.15, 0.138, 0.14, 0.126, 0.1, 0.075],
        rv: [0.04, 0.11, 0.22, 0.27, 0.28, 0.25, 0.215, 0.18, 0.152, 0.138, 0.112, 0.078, 0.03],
        w: [0.05, 0.096, 0.16, 0.23, 0.24, 0.22, 0.19, 0.165, 0.142, 0.127, 0.1, 0.072, 0.034],
        n: [2.3, 2.3, 2.3, 2.3, 2.3, 2.3, 2.3, 2.4, 2.6, 2.7, 2.6, 2.5, 2.4],
        bodyEnd: 0.6, neck: 0.68, headStart: 0.74, eye: [0.895, 0.64],
      },
    },
    // (massive and deep: as long as the head is deep, a yellow cere with a slit nostril, the upper
    // mandible curving down into a sharp hook over the lower; the gape runs back under the eye)
    beak: { shape: 'hook', length: 0.058, depth: 0.058, width: 0.034, curve: 0.28, hook: 0.6, colour: 0xf2b71e, cere: 0xf0cc48, nostril: true, gape: 0x8a6a1c, rim: { rows: 3, length: 0.3, lift: 12, loose: 0.85 } },
    // bare yellowish lores between the eye and the bill
    // (round 5: soft-edged — the coat thins and shortens over its rim, a few white bristles on the skin)
    face: { colour: 0xecd062, at: [0.972, 0.52], r: [0.058, 0.12], soft: 0.35, bristles: 0.7 },
    // a pale eye with a small pupil under a heavy brow (the opening shallow, the brow feathers jut over it)
    // a pale cream iris, black pupil and a yellow eye-ring, deep under a jutting brow shelf
    eye: { colour: 0xf0e6c2, radius: 0.0145, ring: 0xe2b52c, ringWidth: 0.3, forward: 0.4, brow: 1.1, opening: [52, 35], pupil: 0.32, lid: 0xc8a43c, shadow: 0.5 },
    legs: { length: 0.1, colour: 0xf0b820, feet: 'raptor', toe: 0.07, feathered: 0x3a2618, show: 0.78, trousers: 1.5, trousersDown: 0.62 },
    wing: { planform: 'slotted', primaries: 10, secondaries: 14, tertials: 3, foldTip: 0.88 },
    tail: { shape: 'wedge', length: 0.3, rectrices: 12, width: 0.22, perch: 16, closedFan: 2.6, under: 0.32 },
    plumage: {
      density: 1,
      looks: {
        // (an eagle's body feathers are big and firm: they lie in clean overlapping rows)
        // (big firm shingles: dark chocolate centres, paler golden-tan edges and tips)
        brown: look(0x2e1e12, 0x4a3220, { loose: 0.16, pattern: [{ kind: 'edging', colour: 0x9a7548, width: 0.2, tipOnly: true, amount: 0.85 }], lab: { size: 1.45, aspect: 1.75, round: 0.45, point: 0.35, fuzz: 0.05 } }),
        dark: look(0x2a1a10, 0x3a281a, { loose: 0.2, pattern: [{ kind: 'edging', colour: 0x7a5a38, width: 0.16, tipOnly: true, amount: 0.7 }], lab: { size: 1.3, aspect: 1.8, round: 0.5, point: 0.3 } }),
        // (the hood's feathers are lanceolate and lie sleek: the hero coat keeps them crisper)
        // (lanceolate: long, narrow and pointed, the hackles at the nape standing out backward)
        white: look(0xeeece6, 0xfaf9f6, { loose: 0.45, lab: { loose: 0.42, fuzz: 0.32, base: 0xe9e6df, point: 0.95, aspect: 4.3, round: 0.1, size: 1.12, tilt: 9, overhang: 1.12 } }),
      },
      // sleek and tight: the hood's lanceolate feathers lie flat over the brown at a clean edge
      // the hood shaggy at the back of the head: the nape's hackles stand out backward and outward
      tousle: { jitter: 0.28, stray: 0.03, clump: 0.15, scapular: 0.15, crown: 0.15, regions: [{ band: [0.66, 0.86, 0.45, 1], jitter: 0.75, head: 0.3, clump: 0.4 }, { band: [0.7, 0.93, 0, 0.32], jitter: 0.7, clump: 0.35 }] },
      regions: [
        { look: 'brown', band: [0, 1, 0, 1] },
        { look: 'dark', band: [0.15, 0.62, 0, 0.45], soft: 0.05 },
        // (the white undertail coverts sit behind and below the trousers: only the underside of
        // the vent is white, the belly's brown runs down to the legs)
        { look: 'white', band: [0.0, 0.03, 0, 0.22], soft: 0.015 },
        // the hood: head and neck, ending on the neck's base where it is already as full as the
        // breast (so its lowest feathers lie flat on a smooth surface: a clean edge)
        // (the hood's lowest feathers end in a jagged fringe of pointed tips over the brown)
        { look: 'white', band: [0.68, 1, 0, 1], soft: 0.03 },
      ],
      wing: { primary: flight(0x1e1612, { pattern: [{ kind: 'gradient', from: 0x2a1e16, to: 0x141010, start: 0.4, end: 1 }] }), secondary: flight(0x2a1e16), tertial: flight(0x3a2818), greaterCovert: covert(0x3e2a1a, { pattern: [{ kind: 'edging', colour: 0x8a6a44, width: 0.16, amount: 0.75 }] }), covert: covert(0x4a3420, { pattern: [{ kind: 'edging', colour: 0xa07c52, width: 0.2, amount: 0.85 }] }), alula: covert(0x2a1e16) },
      tail: { central: tailF(0xf2f0ea, { pattern: [{ kind: 'gradient', from: 0xd8d4cc, to: 0xf6f4f0, start: 0, end: 0.35 }] }) },
    },
    flight: { style: 'soar', hz: 2.6, cruise: 13, glideRatio: 14, spacing: 18, agility: 0.5 },
    behaviour: { breathHz: [0.4, 0.8], holdCalm: [0.8, 3], holdAlert: [0.4, 1.4], tailEvery: [10, 25], blinkEvery: [3, 8], preenEvery: [15, 40], ruffleEvery: [30, 80], glanceRange: [90, 30] },
    song: { kind: 'chatter', pitch: 3000 },
  },
};

export const SPECIES_IDS = Object.keys(SPECIES);

/** A species by id (or a species object), with derived flight numbers filled in. */
export function resolveSpecies(sp) {
  const s = typeof sp === 'string' ? SPECIES[sp] : sp;
  if (!s) throw new Error(`unknown species ${sp}`);
  const { mass, span, area } = s.size;
  const style = FLIGHT_STYLES[s.flight.style] ?? FLIGHT_STYLES.direct;
  const hzModel = wingbeatHz(mass, span, area);
  return {
    ...s,
    planform: WING_PLANFORMS[s.wing.planform] ?? WING_PLANFORMS.elliptical,
    flight: { ...s.flight, hz: s.flight.hz ?? hzModel, hzModel, styleDef: style, cruise: s.flight.cruise ?? cruiseSpeed(mass, area) },
  };
}

/** Rectrix lengths, central → outer, metres (one side). */
export function rectrixLengths(species) {
  const t = species.tail;
  const n = Math.max(2, Math.round((t.rectrices ?? 12) / 2));
  const f = TAIL_SHAPES[t.shape] ?? TAIL_SHAPES.square;
  return Array.from({ length: n }, (_, i) => t.length * f(n === 1 ? 0 : i / (n - 1)));
}

/** Primary lengths P1 (inner) … Pn (outer), metres. */
export function primaryLengths(species, halfSpan) {
  const pf = WING_PLANFORMS[species.wing.planform] ?? WING_PLANFORMS.elliptical;
  const n = species.wing.primaries ?? 10;
  const prof = pf.profile;
  return Array.from({ length: n }, (_, i) => {
    const x = (i / Math.max(1, n - 1)) * (prof.length - 1);
    const a = Math.floor(x), b = Math.min(prof.length - 1, a + 1);
    return halfSpan * pf.primary * (prof[a] + (prof[b] - prof[a]) * (x - a));
  });
}

/**
 * Which feather look covers (s, phi) on the body: the last region that holds
 * the point wins. `jitter` (−1…1) dithers soft region edges feather by feather.
 */
export function lookAt(species, s, phi, jitter = 0) {
  const regions = species.plumage.regions;
  let found = null;
  for (let i = 0; i < regions.length; i++) {
    const r = regions[i];
    const soft = (r.soft ?? 0) * jitter;
    if (r.band) {
      const [s0, s1, p0, p1] = r.band;
      // (the dither moves a border, never the ends of the body: phi 0 is the belly line on both sides)
      const sj = Math.min(1, Math.max(0, s + soft)), pj = Math.min(1, Math.max(0, phi + soft));
      if (sj >= s0 && sj <= s1 && pj >= p0 && pj <= p1) found = r.look;
    } else if (r.blob) {
      const [cs, cp, rs, rp] = r.blob;
      const d = ((s - cs) / rs) ** 2 + ((phi - cp) / rp) ** 2;
      if (d <= 1 + soft * 4) found = r.look;
    }
  }
  return found ?? Object.keys(species.plumage.looks)[0];
}
