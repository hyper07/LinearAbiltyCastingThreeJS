/**
 * Bayline's hub content: the achievements panel's entries and the drive cards
 * behind the tabs. Every card says what the island really offers: its goal is
 * one of gems / drift points / kilometres / visiting the city and the bay, and
 * its tint sets the light the drive happens in.
 */
export const ACHIEVEMENTS = [
  { id: 'first-drive', title: 'FIRST FINISH', desc: 'Finish any drive' },
  { id: 'km1', title: 'ONE LAP AND A BIT', desc: 'Drive 1 km' },
  { id: 'km10', title: 'ISLAND REGULAR', desc: 'Drive 10 km' },
  { id: 'gems10', title: 'POCKETS FULL', desc: 'Collect 10 gems' },
  { id: 'drift500', title: 'SIDEWAYS', desc: 'Bank 500 drift points' },
  { id: 'traveler', title: 'SIGHTSEER', desc: 'Visit the city and the bay' },
];

export const PLANS = [
  {
    tab: 'free', id: 'free', thumb: 'day', icon: 'free', title: 'Open road',
    desc: 'The whole island, no clock. Drive, drift, pick up the gems.',
    tint: 'day', goal: { type: 'gems', n: 0, time: 0 },
  },
  {
    tab: 'races', id: 'time-trial', thumb: 'dusk', icon: 'race', title: 'Gem sprint',
    desc: 'Five gems before the 75-second clock runs out.',
    tint: 'dusk', goal: { type: 'gems', n: 5, time: 75 },
  },
  {
    tab: 'races', id: 'drift-chain', thumb: 'night', icon: 'drift', title: 'Night drift',
    desc: 'Bank 400 drift points in a minute. Hold Space through the bends.',
    tint: 'night', goal: { type: 'drift', n: 400, time: 60 },
  },
  {
    tab: 'missions', id: 'gem-run', thumb: 'sunset', icon: 'mission', title: 'Sunset haul',
    desc: 'Six gems in ninety seconds, before the sun is down.',
    tint: 'sunset', goal: { type: 'gems', n: 6, time: 90 },
  },
  {
    tab: 'missions', id: 'city-tour', thumb: 'mist', icon: 'mission', title: 'City and bay',
    desc: 'Drive into the city and out to the bay lookout within ninety seconds.',
    tint: 'day', goal: { type: 'visit', n: 2, time: 90 },
  },
  {
    tab: 'challenges', id: 'hairpins', thumb: 'night', icon: 'drift', title: 'Hairpins by moonlight',
    desc: 'Bank 300 drift points in ninety seconds, in the dark.',
    tint: 'night', goal: { type: 'drift', n: 300, time: 90 },
  },
  {
    tab: 'challenges', id: 'two-laps', thumb: 'day', icon: 'loop', title: 'Two laps',
    desc: 'Two kilometres round the island road. No clock, just keep going.',
    tint: 'day', goal: { type: 'km', n: 2, time: 0 },
  },
  {
    tab: 'challenges', id: 'golden-hour', thumb: 'sunset', icon: 'mountain', title: 'Golden hour tour',
    desc: 'See the city and the bay in two minutes, in the evening light.',
    tint: 'sunset', goal: { type: 'visit', n: 2, time: 120 },
  },
  {
    tab: 'challenges', id: 'long-way', thumb: 'mist', icon: 'mountain', title: 'The long way round',
    desc: 'Three kilometres over the hills. Take the scenic line.',
    tint: 'day', goal: { type: 'km', n: 3, time: 0 },
  },
  {
    tab: 'challenges', id: 'red-rock', thumb: 'canyon', icon: 'jump', title: 'Red rock evening',
    desc: 'Two kilometres under a canyon-orange sky.',
    tint: 'canyon', goal: { type: 'km', n: 2, time: 0 },
  },
];
