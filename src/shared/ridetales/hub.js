/**
 * Ride Tales' front end: the title menu ("How do you want to play?" with the
 * reference's three cards — One player live, Two players and Online SOON) and
 * the hub behind it ("What's the plan?" — Free ride / Races / Missions /
 * Challenges tabs, the plan cards with their copy, and the achievements
 * panel). The card art is painted on small canvases in the reference's flat
 * illustration style: dusk cliffs, misty valleys, canyon roads.
 *
 * `createHub({ onEnter })` returns { showMenu, showHub, unlock, unlocked }.
 */
import { ACHIEVEMENTS, PLANS } from './hubData.js';

/** Paint one card thumbnail: a sky gradient plus flat shapes. */
function paint(canvas, kind) {
  const w = (canvas.width = 320), h = (canvas.height = 200);
  const g = canvas.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, h);
  const skies = {
    dusk: ['#3b2f63', '#b8586e', '#f0a06a'],
    mist: ['#b8c8cc', '#d8dcd4', '#e8dcc8'],
    canyon: ['#e8b878', '#d89858', '#b87840'],
    night: ['#141c34', '#20304c', '#2c4060'],
    sunset: ['#f0c078', '#e09060', '#c07048'],
    day: ['#8ec8e8', '#a8d4e8', '#c8e0e8'],
  };
  const [a, b, c] = skies[kind] || skies.day;
  grad.addColorStop(0, a); grad.addColorStop(0.55, b); grad.addColorStop(1, c);
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);
  // sun or moon
  g.fillStyle = kind === 'night' ? '#e8e4d0' : '#fff0c0';
  g.beginPath();
  g.arc(kind === 'night' ? 60 : 250, 42, kind === 'night' ? 12 : 18, 0, 7);
  g.fill();
  // hills
  const hills = (y, col, amp) => {
    g.fillStyle = col;
    g.beginPath();
    g.moveTo(0, h);
    for (let x = 0; x <= w; x += 8) g.lineTo(x, y + Math.sin(x * 0.02 + y) * amp);
    g.lineTo(w, h);
    g.fill();
  };
  hills(120, 'rgba(40,60,50,0.55)', 14);
  hills(150, 'rgba(30,45,38,0.75)', 10);
  // the road: a winding ribbon
  g.strokeStyle = '#3a3d42';
  g.lineWidth = 22;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(-10, h - 10);
  g.bezierCurveTo(w * 0.4, h - 40, w * 0.5, h * 0.55, w * 0.78, h * 0.42);
  g.bezierCurveTo(w * 0.95, h * 0.34, w, h * 0.3, w + 10, h * 0.26);
  g.stroke();
  g.strokeStyle = '#e8d878';
  g.lineWidth = 2;
  g.setLineDash([10, 10]);
  g.stroke();
  g.setLineDash([]);
  // a car
  const car = (x, y, col) => {
    g.fillStyle = col;
    g.fillRect(x, y, 34, 10);
    g.fillRect(x + 7, y - 7, 18, 8);
    g.fillStyle = '#22242a';
    g.beginPath(); g.arc(x + 8, y + 11, 4, 0, 7); g.arc(x + 26, y + 11, 4, 0, 7); g.fill();
  };
  if (kind === 'night') car(120, 118, '#e8ecf0');
  else if (kind === 'mist') { car(90, 130, '#d8a838'); car(170, 150, '#5888c0'); }
  else if (kind === 'canyon') car(120, 140, '#e07038');
  else car(110, 128, '#f0a830');
  // gems
  g.fillStyle = '#58d8c8';
  for (const [x, y] of [[30, 170], [52, 178], [280, 160]]) {
    g.beginPath(); g.moveTo(x, y - 6); g.lineTo(x + 5, y); g.lineTo(x, y + 6); g.lineTo(x - 5, y); g.fill();
  }
  // a biplane for the arc card
  if (kind === 'sunset') {
    g.fillStyle = '#c85040';
    g.fillRect(210, 60, 40, 6);
    g.fillRect(222, 50, 14, 5);
    g.fillRect(226, 66, 6, 10);
  }
}

const ICONS = {
  person: '👤', two: '👥', globe: '🌐', free: '🛣', race: '🏁',
  mission: '🚩', challenge: '🏆', drift: '💨', loop: '🔄', plane: '✈',
  mountain: '⛰', drag: '🏎', jump: '⤴',
};
const icon = (kind) => ICONS[kind] || '🚗';

export function createHub({ onEnter }) {
  const root = document.querySelector('#hub');
  const store = { unlocked: new Set() };
  try {
    for (const id of JSON.parse(localStorage.getItem('ridetales-ach') || '[]')) store.unlocked.add(id);
  } catch { /* first visit */ }
  const persist = () => {
    try { localStorage.setItem('ridetales-ach', JSON.stringify([...store.unlocked])); } catch { /* private mode */ }
  };

  function card(thumb, title, sub, badge, onClick) {
    const el = document.createElement('button');
    el.className = 'hcard';
    el.innerHTML = `<canvas></canvas><span class="badge"></span><span class="htxt"><b></b><i></i></span>`;
    paint(el.querySelector('canvas'), thumb);
    el.querySelector('.badge').textContent = badge;
    el.querySelector('b').textContent = title;
    el.querySelector('i').textContent = sub;
    if (onClick) el.addEventListener('click', onClick);
    else el.classList.add('soon');
    return el;
  }

  // ── the menu ──
  const menu = document.createElement('div');
  menu.className = 'screen';
  menu.innerHTML = `<h1>Ride Tales</h1><h2>How do you want to play?</h2><div class="cards"></div>`;
  const cards = menu.querySelector('.cards');
  cards.appendChild(card('dusk', 'One player', 'Free ride, races, missions & challenges', icon('person'), () => showHub()));
  cards.appendChild(card('mist', 'Two players', 'Same screen. Duels or take turns', icon('two'), null));
  cards.appendChild(card('canyon', 'Online', 'Race friends & the world', icon('globe'), null));
  root.appendChild(menu);
  // ── the hub ──
  const hub = document.createElement('div');
  hub.className = 'screen';
  hub.hidden = true;
  hub.innerHTML = `
    <button class="back">← BACK</button>
    <span class="solo">SOLO</span>
    <h1>What's the plan?</h1>
    <div class="hubbody">
      <nav class="tabs"></nav>
      <div class="grid"></div>
      <aside class="ach">
        <b>Achievements</b>
        <i class="count"></i>
        <span class="bar"><span></span></span>
        <ul></ul>
      </aside>
    </div>`;
  root.appendChild(hub);

  const tabs = hub.querySelector('.tabs');
  const grid = hub.querySelector('.grid');
  const achList = hub.querySelector('.ach ul');
  const achCount = hub.querySelector('.ach .count');
  const achBar = hub.querySelector('.ach .bar span');

  const TABS = [
    { id: 'free', label: 'Free ride' },
    { id: 'races', label: 'Races' },
    { id: 'missions', label: 'Missions' },
    { id: 'challenges', label: 'Challenges' },
  ];

  function renderAch() {
    achList.innerHTML = '';
    for (const a of ACHIEVEMENTS) {
      const on = store.unlocked.has(a.id);
      const li = document.createElement('li');
      li.className = on ? 'on' : '';
      li.innerHTML = `<b></b><i></i><span class="lock"></span>`;
      li.querySelector('b').textContent = a.title;
      li.querySelector('i').textContent = a.desc;
      li.querySelector('.lock').textContent = on ? '✓' : '🔒';
      achList.appendChild(li);
    }
    achCount.textContent = `${store.unlocked.size} / ${ACHIEVEMENTS.length} unlocked`;
    achBar.style.width = `${(store.unlocked.size / ACHIEVEMENTS.length) * 100}%`;
  }

  const tabsEl = TABS.map((t) => {
    const b = document.createElement('button');
    b.dataset.id = t.id;
    b.innerHTML = `<span>${icon(t.id === 'free' ? 'free' : t.id === 'races' ? 'race' : t.id === 'missions' ? 'mission' : 'challenge')}</span>${t.label}`;
    b.addEventListener('click', () => renderTab(t.id));
    tabs.appendChild(b);
    return b;
  });

  function renderTab(id) {
    grid.innerHTML = '';
    for (const t of tabsEl) t.classList.toggle('on', t.dataset.id === id);
    for (const p of PLANS.filter((p) => p.tab === id)) {
      grid.appendChild(card(p.thumb, p.title, p.desc, icon(p.icon), () => onEnter(p)));
    }
  }

  hub.querySelector('.back').addEventListener('click', () => showMenu());

  function showMenu() {
    menu.hidden = false;
    hub.hidden = true;
  }
  function showHub() {
    menu.hidden = true;
    hub.hidden = false;
    renderAch();
    renderTab('free');
  }

  function unlock(id) {
    if (store.unlocked.has(id)) return false;
    store.unlocked.add(id);
    persist();
    if (!hub.hidden) renderAch();
    return true;
  }

  return { showMenu, showHub, unlock, get unlocked() { return store.unlocked; } };
}