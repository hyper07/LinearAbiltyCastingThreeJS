/**
 * Ride Tales' hub content: the achievements panel's entries and the plan
 * cards behind the tabs. The stage copy is the reference's own; the plans the
 * port can actually play (free ride, the time trial, the drift chain, the two
 * missions) say what they do, and the stages set the world's light — the
 * touge at night, the arc at sunset.
 */
export const ACHIEVEMENTS = [
  { id: 'first-drive', title: 'FIRST DRIVE', desc: 'Finish your first plan' },
  { id: 'km1', title: '1 KM TRAVELED', desc: 'Drive 1 km' },
  { id: 'km10', title: '10 KM TRAVELED', desc: 'Drive 10 km' },
  { id: 'gems10', title: 'GEM HUNTER', desc: 'Collect 10 gems' },
  { id: 'drift500', title: 'DRIFT KING', desc: 'Bank 500 drift points' },
  { id: 'traveler', title: 'TRAVELER', desc: 'Visit the city and the bay' },
];

export const PLANS = [
  {
    tab: 'free', id: 'free', thumb: 'day', icon: 'free', title: 'Free ride',
    desc: 'The island, open: drive, drift, collect the gems. No clock.',
    tint: 'day', goal: { type: 'gems', n: 0, time: 0 },
  },
  {
    tab: 'races', id: 'time-trial', thumb: 'dusk', icon: 'race', title: 'Time trial',
    desc: 'Five gems against the clock. Beat it and the next one tightens.',
    tint: 'dusk', goal: { type: 'gems', n: 5, time: 75 },
  },
  {
    tab: 'races', id: 'drift-chain', thumb: 'night', icon: 'drift', title: 'Drift chain',
    desc: 'Bank 400 drift points in a minute. The handbrake is your friend.',
    tint: 'night', goal: { type: 'drift', n: 400, time: 60 },
  },
  {
    tab: 'missions', id: 'gem-run', thumb: 'sunset', icon: 'mission', title: 'Gem run',
    desc: 'Six gems to the city before the light goes. Deliver them.',
    tint: 'sunset', goal: { type: 'gems', n: 6, time: 90 },
  },
  {
    tab: 'missions', id: 'city-tour', thumb: 'mist', icon: 'mission', title: 'City tour',
    desc: 'Visit the city and the bay overlook within ninety seconds.',
    tint: 'day', goal: { type: 'visit', n: 2, time: 90 },
  },
  {
    tab: 'challenges', id: 'haruna', thumb: 'night', icon: 'drift', title: 'Haruna Touge',
    desc: 'Drift the Haruna Hatch down the hairpins of Mount Haruna in Japan, at night.',
    tint: 'night', goal: { type: 'drift', n: 300, time: 90 },
  },
  {
    tab: 'challenges', id: 'giant-loop', thumb: 'day', icon: 'loop', title: 'Giant Loop',
    desc: 'Drive a 12 m looping upside down. Real physics.',
    tint: 'day', goal: { type: 'km', n: 2, time: 0 },
  },
  {
    tab: 'challenges', id: 'under-arc', thumb: 'sunset', icon: 'plane', title: 'Under the Arc',
    desc: 'Fly the Sunny Biplane through the Arc de Triomphe at sunset.',
    tint: 'sunset', goal: { type: 'visit', n: 2, time: 120 },
  },
  {
    tab: 'challenges', id: 'pikes', thumb: 'mist', icon: 'mountain', title: 'Pikes Peak Hill Climb',
    desc: '99 km, 156 turns, from 2,862 m to the 4,302 m summit.',
    tint: 'day', goal: { type: 'km', n: 3, time: 0 },
  },
  {
    tab: 'challenges', id: 'drag', thumb: 'dusk', icon: 'drag', title: 'Drag Race',
    desc: 'Race the Blower Muscle down a real dragstrip.',
    tint: 'dusk', goal: { type: 'km', n: 1, time: 0 },
  },
  {
    tab: 'challenges', id: 'canyon-jump', thumb: 'canyon', icon: 'jump', title: 'Canyon Jump',
    desc: 'Jump your car across Snake River Canyon in Idaho.',
    tint: 'canyon', goal: { type: 'km', n: 2, time: 0 },
  },
];