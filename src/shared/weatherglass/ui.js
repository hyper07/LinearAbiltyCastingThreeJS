// The controls around the case: the tool dock (1–5 or H W C F G), the time
// panel (play/pause, the clock, the hour's name, a sun arc you can drag or
// click to glide to a time), the climate panel (temperature with a
// thermometer you can drag warmer or colder, the condition, and a season
// ring you can turn or click), a readout of humidity, wind and what is
// falling, the actions (clear skies, reset, sound, fullscreen, hide), and a
// six-step coach for first visits that remembers what you have done.

import { SEASON_NAMES } from './climate.js';

const TOOLS = [
  { id: 'hand', key: '1', letter: 'h', label: 'Hand', hint: 'Pick up a cloud and throw it · hold it still and it rains · shake it for thunder · or move the sun',
    icon: '<path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V12m0-6.5V4a1.5 1.5 0 0 1 3 0v8m0-6.5a1.5 1.5 0 0 1 3 0V13m0-4.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-1.5a6 6 0 0 1-4.8-2.4L3.5 15a1.6 1.6 0 0 1 2.4-2l2.1 2"/>' },
  { id: 'wind', key: '2', letter: 'w', label: 'Wind', hint: 'Drag over the island to make the wind blow',
    icon: '<path d="M3 8h11a3 3 0 1 0-3-3"/><path d="M3 12h16a3 3 0 1 1-3 3"/><path d="M3 16h7"/>' },
  { id: 'cloud', key: '3', letter: 'c', label: 'Cloud', hint: 'Press in the sky to make a cloud — hold to grow it, drag to stretch it',
    icon: '<path d="M7 18a4 4 0 0 1-.6-7.96A5.5 5.5 0 0 1 17 9.5a4.25 4.25 0 0 1 .5 8.5z"/><path d="M19 3v4M17 5h4"/>' },
  { id: 'fog', key: '4', letter: 'f', label: 'Fog', hint: 'Paint mist over the valleys',
    icon: '<path d="M3 9c2-1.5 4-1.5 6 0s4 1.5 6 0 4-1.5 6 0"/><path d="M3 14c2-1.5 4-1.5 6 0s4 1.5 6 0 4-1.5 6 0"/><path d="M5 19c2-1.2 4-1.2 6 0s4 1.2 6 0"/>' },
  { id: 'wipe', key: '5', letter: 'g', label: 'Wipe', hint: 'Rub the misted glass clear',
    icon: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 15c2-4 5-6 8-7"/><path d="M9 19c2-3 5-5 9-6"/>' },
];

const COACH = [
  { id: 'grab', text: 'Pick up a cloud and carry it across the sky' },
  { id: 'squeeze', text: 'Hold a cloud still and it starts to rain' },
  { id: 'storm', text: 'Give a cloud a hard shake to brew a storm' },
  { id: 'wind', text: 'Choose Wind and brush across the meadow' },
  { id: 'sun', text: 'Drag the sun across the sky to change the hour' },
  { id: 'season', text: 'Spin the season ring' },
];
const STORE = 'pocketweather.coach.v1';

const phaseName = (t) => t < 0.2 ? 'Night' : t < 0.26 ? 'Dawn' : t < 0.3 ? 'Sunrise' : t < 0.45 ? 'Morning' : t < 0.55 ? 'Midday'
  : t < 0.7 ? 'Afternoon' : t < 0.75 ? 'Golden hour' : t < 0.8 ? 'Dusk' : 'Night';
const windWord = (w) => w < 0.08 ? 'still' : w < 0.25 ? 'light air' : w < 0.5 ? 'breezy' : w < 0.8 ? 'windy' : w < 1.2 ? 'gusty' : 'gale';

export function createWeatherUI({ audio, state, climate }) {
  const $ = (s) => document.querySelector(s);
  let current = 'hand';
  let actions = {};

  // ---- dock ----
  const dock = $('#dock');
  for (const t of TOOLS) {
    const b = document.createElement('button');
    b.dataset.tool = t.id;
    b.title = `${t.hint} (${t.key})`;
    b.innerHTML = `<svg viewBox="0 0 24 24">${t.icon}</svg><small>${t.label}</small>`;
    b.addEventListener('click', () => select(t.id));
    dock.appendChild(b);
  }
  function select(id) {
    if (current !== id) audio.click();
    current = id;
    for (const b of dock.children) b.classList.toggle('on', b.dataset.tool === id);
    document.querySelector('canvas').style.cursor = id === 'hand' ? 'grab' : 'crosshair';
  }
  select('hand');

  // ---- actions ----
  $('#clear').addEventListener('click', () => actions.clearSkies?.());
  $('#reset').addEventListener('click', () => actions.reset?.());
  const toggleSound = () => $('#sound').classList.toggle('off', audio.toggleMute());
  $('#sound').addEventListener('click', toggleSound);
  $('#full').addEventListener('click', () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.()));
  const hide = (v = !document.body.classList.contains('bare')) => document.body.classList.toggle('bare', v);
  $('#hide').addEventListener('click', () => hide(true));
  $('#show-ui').addEventListener('click', () => hide(false));
  $('#credits-btn').addEventListener('click', () => { $('#credits').hidden = !$('#credits').hidden; });
  $('#credits-close').addEventListener('click', () => { $('#credits').hidden = true; });

  // ---- time: play/pause, drag the arc ----
  $('#play').addEventListener('click', () => { state.playing = !state.playing; audio.click(); });
  const arc = $('#arc');
  let glideTo = null, arcDrag = false;
  const arcTime = (e) => {
    const r = arc.getBoundingClientRect();
    const u = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    return 0.25 + u * 0.5; // sunrise → sunset along the arc
  };
  arc.addEventListener('pointerdown', (e) => { arcDrag = true; arc.setPointerCapture(e.pointerId); glideTo = arcTime(e); done('sun'); });
  arc.addEventListener('pointermove', (e) => { if (arcDrag) { state.time = arcTime(e); glideTo = null; } });
  arc.addEventListener('pointerup', () => { arcDrag = false; });
  arc.addEventListener('wheel', (e) => { e.preventDefault(); state.time = (state.time + Math.sign(e.deltaY) * 0.01 + 1) % 1; }, { passive: false });

  // ---- thermometer: drag for a warmer or colder world ----
  const thermo = $('#thermo');
  let tDrag = null;
  thermo.addEventListener('pointerdown', (e) => { tDrag = { y: e.clientY, o: climate.state.tempOffset }; thermo.setPointerCapture(e.pointerId); });
  thermo.addEventListener('pointermove', (e) => { if (tDrag) climate.state.tempOffset = Math.max(-15, Math.min(15, tDrag.o + (tDrag.y - e.clientY) * 0.25)); });
  thermo.addEventListener('pointerup', () => { tDrag = null; });
  thermo.addEventListener('dblclick', () => { climate.state.tempOffset = 0; audio.click(); });

  // ---- season ring: drag around, click a glyph, click the middle for the next ----
  const ring = $('#season');
  let sDrag = false, sMoved = false;
  const ringAngle = (e) => {
    const r = ring.getBoundingClientRect();
    const a = Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) + Math.PI / 2;
    return ((a / (Math.PI * 2)) * 4 + 4) % 4;
  };
  ring.addEventListener('pointerdown', (e) => {
    const g = e.target.closest?.('.glyph');
    if (g) { climate.setSeason(+g.dataset.s + 0.15); audio.chime(); done('season'); return; }
    sDrag = true; sMoved = false; ring.setPointerCapture(e.pointerId);
  });
  ring.addEventListener('pointermove', (e) => { if (sDrag) { sMoved = true; climate.setSeason(ringAngle(e)); done('season'); } });
  ring.addEventListener('pointerup', () => {
    if (sDrag && !sMoved) { climate.setSeason(Math.floor(climate.state.seasonTarget + 1) % 4 + 0.15); audio.chime(); done('season'); }
    sDrag = false;
  });

  // ---- keys ----
  addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    const t = TOOLS.find((x) => x.key === k || x.letter === k);
    if (t) select(t.id);
    if (k === 'u') hide();
    if (k === 'escape') hide(false);
    if (k === 'm') toggleSound();
    if (k === 'arrowleft') state.time = (state.time - 0.01 + 1) % 1;
    if (k === 'arrowright') state.time = (state.time + 0.01) % 1;
    if (k === '[') climate.setSeason(climate.state.seasonTarget - 0.25);
    if (k === ']') climate.setSeason(climate.state.seasonTarget + 0.25);
  });

  // ---- coach ----
  let doneSet = new Set();
  try { doneSet = new Set(JSON.parse(localStorage.getItem(STORE) || '[]')); } catch { /* fresh */ }
  const coach = $('#coach'), coachText = $('#coach-text'), coachDots = $('#coach-dots');
  for (let i = 0; i < COACH.length; i++) coachDots.appendChild(document.createElement('i'));
  let coachOn = false, shownStep = null, hintTimer = 0;
  const nextStep = () => COACH.find((s) => !doneSet.has(s.id));
  function showCoach() {
    const s = nextStep();
    [...coachDots.children].forEach((d, i) => d.classList.toggle('done', doneSet.has(COACH[i].id)));
    if (!s) { coachText.textContent = 'That is every trick — U hides the controls'; setTimeout(() => coach.classList.add('hide'), 5000); return; }
    shownStep = s.id;
    coachText.textContent = s.text;
    coach.classList.remove('hide');
  }
  function done(id) {
    if (doneSet.has(id)) return;
    doneSet.add(id);
    try { localStorage.setItem(STORE, JSON.stringify([...doneSet])); } catch { /* private */ }
    if (coachOn) { audio.chime(); showCoach(); }
  }
  $('#coach-next').addEventListener('click', () => { if (shownStep) done(shownStep); });
  $('#coach-close').addEventListener('click', () => { coach.classList.add('hide'); coachOn = false; });
  setTimeout(() => { if (nextStep()) { coachOn = true; showCoach(); } }, 2600);
  const hinted = new Set();
  function hintOnce(key, text) {
    if (hinted.has(key)) return;
    hinted.add(key);
    coachText.textContent = text;
    coach.classList.remove('hide');
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => { if (coachOn && nextStep()) showCoach(); else coach.classList.add('hide'); }, 3500);
  }

  // ---- readouts ----
  const arcSun = $('#arc-sun');
  return {
    get tool() { return current; },
    select, done, hintOnce, toggleSound,
    bind(a) { actions = a; },
    update(st, cs) {
      if (glideTo !== null) {
        const d = glideTo - st.time;
        if (Math.abs(d) < 0.002) glideTo = null; else st.time += d * 0.15;
      }
      const t = st.time, min = Math.floor(t * 1440);
      $('#clock').textContent = `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
      $('#phase').textContent = phaseName(t);
      $('#play').textContent = st.playing ? '❚❚' : '▶';
      // the sun dot rides the arc by day; the moon runs under it by night
      const u = ((t - 0.25 + 1) % 1) * 2;
      if (u <= 1) {
        arcSun.setAttribute('cx', 6 + u * 188); arcSun.setAttribute('cy', 40 - 4 * 29 * u * (1 - u));
        arcSun.setAttribute('fill', '#ffd98a'); arcSun.setAttribute('r', 6);
      } else {
        arcSun.setAttribute('cx', 6 + (u - 1) * 188); arcSun.setAttribute('cy', 43);
        arcSun.setAttribute('fill', '#cdd6f0'); arcSun.setAttribute('r', 4.5);
      }
      const T = Math.round(cs.seaTemp);
      $('#temp').textContent = `${T}°`;
      const night = t < 0.23 || t > 0.79;
      let cond;
      if (cs.storm > 0.4) cond = 'thunderstorm';
      else if (cs.snowfall > 0.05) cond = cs.snowfall > 0.9 ? 'heavy snow' : 'snowing';
      else if (cs.rain > 0.05) cond = cs.rain > 1 ? 'downpour' : cs.rain > 0.35 ? 'rain' : 'drizzle';
      else if (cs.fogAvg > 0.12) cond = 'foggy';
      else if (cs.fogAvg > 0.04) cond = 'misty';
      else if (cs.cloudCover > 0.6) cond = 'overcast';
      else cond = night ? (T < 0 ? 'frosty night' : 'clear night') : cs.cloudCover > 0.3 ? 'partly cloudy' : 'sunny';
      if (cs.seaTemp < 6 && cs.season > 2.3) cond += ', snow on the peaks';
      $('#cond').textContent = cond;
      $('#thermo i').style.height = `${Math.max(4, Math.min(100, (cs.seaTemp + 20) / 60 * 100))}%`;
      $('#thermo em').style.bottom = `${(cs.tempOffset + 15) / 30 * 100}%`;
      $('#r-hum').textContent = `${Math.round(cs.humidity * 100)}%`;
      $('#r-wind').textContent = windWord(cs.windStr);
      let prec = 'dry';
      if (cs.rain > 0.05 && cs.snowfall > 0.05) prec = 'sleet';
      else if (cs.snowfall > 0.05) prec = cs.snowfall > 0.9 ? 'heavy snow' : cs.snowfall > 0.3 ? 'snow' : 'flurries';
      else if (cs.rain > 0.05) prec = cs.rain > 1 ? 'downpour' : cs.rain > 0.35 ? 'rain' : 'drizzle';
      $('#r-prec').textContent = prec;
      const s = cs.season, a = (s / 4) * Math.PI * 2 - Math.PI / 2;
      $('#season-knob').setAttribute('cx', Math.cos(a) * 40); $('#season-knob').setAttribute('cy', Math.sin(a) * 40);
      $('#season-name').textContent = SEASON_NAMES[Math.floor(s) % 4];
      const part = s - Math.floor(s);
      $('#season-part').textContent = part < 0.33 ? 'EARLY' : part < 0.67 ? 'MID' : 'LATE';
      const C = 2 * Math.PI * 40;
      $('#season-arc').setAttribute('stroke-dasharray', `${C * (s / 4)} ${C}`);
      $('#season-arc').setAttribute('transform', 'rotate(-90)');
    },
  };
}

// ---- the camera pad: a 3×3 pad (zoom, arrows, whole view, turn/move) and named views ----
const VIEW_LIST = [
  { id: 'whole', label: 'Whole case' }, { id: 'front', label: 'Front' }, { id: 'top', label: 'From above' },
  { id: 'back', label: 'Behind' }, { id: 'cabin', label: 'Cabin' }, { id: 'falls', label: 'Waterfall' }, { id: 'lake', label: 'Lake' },
];
const ic = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const PAD_ICONS = {
  in: ic('<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5M11 8.5v5M8.5 11h5"/>'),
  out: ic('<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5M8.5 11h5"/>'),
  up: ic('<path d="M6 15l6-6 6 6"/>'), down: ic('<path d="M6 9l6 6 6-6"/>'),
  left: ic('<path d="M15 6l-6 6 6 6"/>'), right: ic('<path d="M9 6l6 6-6 6"/>'),
  whole: ic('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/><rect x="8" y="8" width="8" height="8" rx="1"/>'),
  turn: ic('<path d="M20 12a8 8 0 1 1-2.3-5.7"/><path d="M20 4v4h-4"/>'),
  move: ic('<path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/>'),
  views: ic('<rect x="3" y="6" width="18" height="13" rx="2"/><circle cx="12" cy="12.5" r="3.2"/><path d="M8 6l1.5-2h5L16 6"/>'),
};

export function createCameraPad(rig, { onUse } = {}) {
  const pad = document.createElement('div');
  pad.id = 'campad';
  pad.className = 'panel';
  pad.innerHTML = `
    <div class="cp-grid">
      <button data-h="in" title="Zoom in (+)">${PAD_ICONS.in}</button>
      <button data-h="up" title="Tilt up (Shift+↑)">${PAD_ICONS.up}</button>
      <button data-h="out" title="Zoom out (−)">${PAD_ICONS.out}</button>
      <button data-h="left" title="Turn left (Shift+←)">${PAD_ICONS.left}</button>
      <button data-view="whole" class="cp-home" title="See the whole case (0)">${PAD_ICONS.whole}</button>
      <button data-h="right" title="Turn right (Shift+→)">${PAD_ICONS.right}</button>
      <button class="cp-mode" title="Arrows turn the view — click to make them move it (Alt+arrows move)">${PAD_ICONS.turn}</button>
      <button data-h="down" title="Tilt down (Shift+↓)">${PAD_ICONS.down}</button>
      <button class="cp-more" title="Views (V)">${PAD_ICONS.views}</button>
    </div>
    <div class="cp-views" hidden>${VIEW_LIST.map((v) => `<button data-view="${v.id}">${v.label}</button>`).join('')}</div>`;
  document.body.appendChild(pad);

  let mode = 'turn';
  const modeBtn = pad.querySelector('.cp-mode');
  const views = pad.querySelector('.cp-views');
  const MOVES = { turn: { up: 'up', down: 'down', left: 'left', right: 'right' }, move: { up: 'panF', down: 'panB', left: 'panL', right: 'panR' } };
  const setMode = (m) => {
    mode = m;
    modeBtn.innerHTML = PAD_ICONS[m];
    modeBtn.title = m === 'turn' ? 'Arrows turn the view — click to make them move it (Alt+arrows move)' : 'Arrows move the view — click to make them turn it (Shift+arrows turn)';
    modeBtn.classList.toggle('on', m === 'move');
    pad.querySelector('[data-h="up"]').title = m === 'turn' ? 'Tilt up (Shift+↑)' : 'Move back (Alt+↑)';
    pad.querySelector('[data-h="down"]').title = m === 'turn' ? 'Tilt down (Shift+↓)' : 'Move forward (Alt+↓)';
  };
  const markView = () => pad.querySelectorAll('[data-view]').forEach((b) => b.classList.toggle('on', b.dataset.view === rig.view));

  // hold to keep moving; a quick tap still gives a small step
  pad.querySelectorAll('[data-h]').forEach((b) => {
    const id = () => (MOVES[mode][b.dataset.h] || b.dataset.h);
    let current = null;
    const stop = () => { if (current) rig.hold(current, false); current = null; b.classList.remove('held'); markView(); };
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      b.setPointerCapture(e.pointerId);
      current = id();
      rig.hold(current, true);
      b.classList.add('held');
      onUse?.();
    });
    b.addEventListener('pointerup', stop);
    b.addEventListener('pointercancel', stop);
    b.addEventListener('lostpointercapture', stop);
  });
  pad.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.view) {
      rig.setView(b.dataset.view); onUse?.();
      if (b.closest('.cp-views')) { views.hidden = true; pad.querySelector('.cp-more').classList.remove('on'); }
    }
    if (b === modeBtn) setMode(mode === 'turn' ? 'move' : 'turn');
    if (b.classList.contains('cp-more')) { views.hidden = !views.hidden; b.classList.toggle('on', !views.hidden); }
    markView();
  });
  pad.addEventListener('contextmenu', (e) => e.preventDefault());

  // keys: Shift+arrows turn, Alt+arrows move, + / − zoom, 0 whole case, V next view
  const keyHold = { ArrowLeft: ['left', 'panL'], ArrowRight: ['right', 'panR'], ArrowUp: ['up', 'panF'], ArrowDown: ['down', 'panB'] };
  const keyDown = new Map();
  addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement) return;
    const pair = keyHold[e.key];
    if (pair && (e.shiftKey || e.altKey)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      const id = e.altKey ? pair[1] : pair[0];
      keyDown.set(e.key, id);
      rig.hold(id, true);
      onUse?.();
      return;
    }
    if (e.key === '+' || e.key === '=') { rig.zoom(0.88); onUse?.(); }
    else if (e.key === '-' || e.key === '_') { rig.zoom(1 / 0.88); onUse?.(); }
    else if (e.key === '0') { rig.setView('whole'); onUse?.(); }
    else if (e.key.toLowerCase() === 'v' && !e.metaKey && !e.ctrlKey) {
      const i = VIEW_LIST.findIndex((v) => v.id === rig.view);
      rig.setView(VIEW_LIST[(i + 1) % VIEW_LIST.length].id);
      onUse?.();
    } else return;
    markView();
  }, true);
  addEventListener('keyup', (e) => {
    const id = keyDown.get(e.key);
    if (id) { rig.hold(id, false); keyDown.delete(e.key); markView(); }
    if (e.key === 'Shift' || e.key === 'Alt') { for (const v of keyDown.values()) rig.hold(v, false); keyDown.clear(); }
  });
  addEventListener('blur', () => { for (const v of keyDown.values()) rig.hold(v, false); keyDown.clear(); });
  setMode('turn');
  markView();
  return { pad, markView };
}
