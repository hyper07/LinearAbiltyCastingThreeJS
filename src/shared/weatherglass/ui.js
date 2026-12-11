// The chrome: the clock, the weather dial (temperature, condition, season),
// the five-tool dock with the artifact's own copy, the hint pill with its
// progress dots, and the "sealing the atmosphere" intro. Tool selection lives
// here so game.js only asks; keys 1-5, U to hide, M for sound.

export const TOOLS = [
  { id: 'hand', label: 'Hand', key: '1', desc: 'Grab & fling clouds · hold still to squeeze rain · shake for lightning · drag the sun' },
  { id: 'wind', label: 'Wind', key: '2', desc: 'Sweep across the land to blow' },
  { id: 'cloud', label: 'Cloud', key: '3', desc: 'Press in the sky to condense a cloud' },
  { id: 'fog', label: 'Fog', key: '4', desc: 'Brush mist into the valley' },
  { id: 'wipe', label: 'Wipe', key: '5', desc: 'Wipe condensation off the glass' },
];

export const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];

export function createWeatherUI(onTool) {
  const $ = (s) => document.querySelector(s);
  const dock = $('#dock'), hint = $('#hint-pill'), hintText = $('#hint-text');
  const dots = $('#hint-dots');
  let current = 'hand';
  let hintDots = TOOLS.length;

  TOOLS.forEach((t) => {
    const b = document.createElement('button');
    b.className = 'tool';
    b.dataset.tool = t.id;
    b.title = t.desc;
    b.innerHTML = `<span class="tool-label">${t.label}</span><span class="tool-key">${t.key}</span>`;
    b.addEventListener('click', () => select(t.id));
    dock.appendChild(b);
  });
  for (let i = 0; i < hintDots; i++) dots.appendChild(document.createElement('i'));

  function select(id) {
    current = id;
    for (const b of dock.children) b.classList.toggle('on', b.dataset.tool === id);
    const t = TOOLS.find((x) => x.id === id);
    hintText.textContent = t.desc;
    hint.classList.remove('hidden');
    onTool?.(id);
  }
  select('hand');

  addEventListener('keydown', (e) => {
    const i = ['1', '2', '3', '4', '5'].indexOf(e.key);
    if (i >= 0) select(TOOLS[i].id);
  });

  $('#hide-ui').addEventListener('click', toggleHide);
  $('#sound').addEventListener('click', (e) => {
    const m = e.currentTarget.classList.toggle('off');
    return m;
  });
  $('#fullscreen').addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen?.();
  });
  function toggleHide() {
    document.body.classList.toggle('bare');
  }
  addEventListener('keydown', (e) => { if (e.key.toLowerCase() === 'u') toggleHide(); });

  // the intro lifts on the first pointer
  const intro = $('#intro');
  const lift = () => intro.classList.add('gone');
  addEventListener('pointerdown', lift, { once: true });
  setTimeout(lift, 6000);

  return {
    get tool() { return current; },
    select,
    // clock: minutes of the day, 0-1439
    setClock(min) {
      const h = Math.floor(min / 60) % 24, m = Math.floor(min % 60);
      $('#clock-time').textContent = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
      // the little sun-arc under the clock follows the hour
      const arc = $('#clock-arc');
      if (arc) arc.style.strokeDashoffset = String(100 - (min / 1440) * 100);
    },
    // dial: temperature, condition words, season ring
    setDial(temp, conditions, seasonIdx) {
      $('#dial-temp').textContent = `${Math.round(temp)}°`;
      $('#dial-cond').textContent = conditions[0] || 'clear';
      const ring = $('#dial-season');
      if (ring) ring.textContent = SEASONS[seasonIdx];
      for (const d of $('#dial-dots').children) d.classList.remove('on');
      $('#dial-dots').children[seasonIdx]?.classList.add('on');
    },
    setHintDots(n) { hintDots = n; },
    pulseHint() {
      hint.classList.remove('flash');
      void hint.offsetWidth;
      hint.classList.add('flash');
    },
  };
}