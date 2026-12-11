/**
 * createCompass — a round sailing compass for the HUD (SVG in the DOM).
 * The card turns so your heading is always at the top lubber mark; the wind
 * shows as an arrow on the rim with its no-go wedge shaded, and an optional
 * target (the next goal) as a gold diamond. Our own design, after the idea of
 * the compass in Robin Payot's Three.js ocean (MIT).
 *
 *   const compass = createCompass(document.body, { size: 132 });
 *   compass.update({ heading, windFrom, target, noGoDeg: 40 });
 */

const NS = 'http://www.w3.org/2000/svg';
const deg = (r) => (r * 180) / Math.PI;

function el(tag, attrs = {}, parent) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  parent?.appendChild(e);
  return e;
}

function polar(r, bDeg) {
  const a = (bDeg * Math.PI) / 180;
  return [100 + r * Math.sin(a), 100 - r * Math.cos(a)];
}

function ringSegment(r0, r1, a0, a1) {
  const [x0, y0] = polar(r1, a0);
  const [x1, y1] = polar(r1, a1);
  const [x2, y2] = polar(r0, a1);
  const [x3, y3] = polar(r0, a0);
  const large = a1 - a0 > 180 ? 1 : 0;
  return `M${x0},${y0} A${r1},${r1} 0 ${large} 1 ${x1},${y1} L${x2},${y2} A${r0},${r0} 0 ${large} 0 ${x3},${y3} Z`;
}

/**
 * @param {HTMLElement} parent
 * @param {object} [o]
 * @param {number} [o.size=132]
 * @param {object} [o.colors] { face, ring, ink, wind, noGo, target, lubber }
 */
export function createCompass(parent, { size = 132, colors = {} } = {}) {
  const C = { face: '#13233b', ring: '#f1e4c6', ink: '#f1e4c6', wind: '#9fd6ff', noGo: 'rgba(120,190,255,0.28)', target: '#ffcc5c', lubber: '#e8a92e', ...colors };
  const wrap = document.createElement('div');
  wrap.className = 'ts-compass';
  wrap.style.cssText = `width:${size}px;height:${size}px;filter:drop-shadow(0 4px 10px rgba(0,0,0,.35));pointer-events:none;user-select:none`;
  const svg = el('svg', { viewBox: '0 0 200 200', width: size, height: size, role: 'img', 'aria-label': 'Compass' });
  wrap.appendChild(svg);
  el('circle', { cx: 100, cy: 100, r: 97, fill: C.ring }, svg);
  el('circle', { cx: 100, cy: 100, r: 90, fill: C.face }, svg);
  const card = el('g', {}, svg);
  const noGo = el('path', { fill: C.noGo }, card);
  for (let i = 0; i < 72; i++) {
    const b = i * 5;
    const long = b % 30 === 0;
    const [x0, y0] = polar(long ? 74 : 80, b);
    const [x1, y1] = polar(86, b);
    el('line', { x1: x0, y1: y0, x2: x1, y2: y1, stroke: C.ink, 'stroke-width': long ? 2.2 : 1, 'stroke-opacity': long ? 0.9 : 0.5 }, card);
  }
  const letters = [];
  for (const [t, b] of [['N', 0], ['E', 90], ['S', 180], ['W', 270]]) {
    const [x, y] = polar(60, b);
    const txt = el('text', { x, y, 'text-anchor': 'middle', 'dominant-baseline': 'central', fill: t === 'N' ? C.lubber : C.ink, 'font-size': 19, 'font-weight': 800, 'font-family': 'system-ui, sans-serif' }, card);
    txt.textContent = t;
    letters.push({ txt, b });
  }
  // wind arrow (points inward from the rim at the bearing the wind comes FROM)
  const wind = el('g', {}, card);
  el('path', { d: 'M100,12 L91,30 L100,25 L109,30 Z', fill: C.wind }, wind);
  el('path', { d: 'M100,26 L100,44', stroke: C.wind, 'stroke-width': 3, 'stroke-linecap': 'round' }, wind);
  // target diamond
  const target = el('path', { d: 'M100,6 L107,15 L100,24 L93,15 Z', fill: C.target, stroke: '#4a3410', 'stroke-width': 1.5 }, card);
  // fixed: lubber mark and boat
  el('path', { d: 'M100,2 L108,14 L92,14 Z', fill: C.lubber }, svg);
  el('path', { d: 'M100,78 C108,88 109,104 106,118 L94,118 C91,104 92,88 100,78 Z', fill: C.ring, 'fill-opacity': 0.92 }, svg);
  el('path', { d: 'M100,84 L100,112', stroke: C.lubber, 'stroke-width': 2.4 }, svg);
  parent?.appendChild(wrap);

  let last = '';
  /**
   * @param {object} s
   * @param {number} s.heading   compass radians
   * @param {number} [s.windFrom] compass radians the wind comes from
   * @param {number|null} [s.target] compass bearing to the goal (null hides it)
   * @param {number} [s.noGoDeg=40]
   */
  function update({ heading = 0, windFrom = 0, target: tb = null, noGoDeg = 40 }) {
    const key = `${heading.toFixed(3)}|${windFrom.toFixed(3)}|${tb == null ? '-' : tb.toFixed(3)}`;
    if (key === last) return;
    last = key;
    const h = deg(heading);
    card.setAttribute('transform', `rotate(${-h} 100 100)`);
    const w = deg(windFrom);
    wind.setAttribute('transform', `rotate(${w} 100 100)`);
    noGo.setAttribute('d', ringSegment(30, 88, w - noGoDeg, w + noGoDeg));
    for (const { txt, b } of letters) {
      const [x, y] = polar(60, b);
      txt.setAttribute('transform', `rotate(${h} ${x} ${y})`); // keep letters upright
    }
    if (tb == null) target.setAttribute('visibility', 'hidden');
    else {
      target.setAttribute('visibility', 'visible');
      target.setAttribute('transform', `rotate(${deg(tb)} 100 100)`);
    }
  }
  return { el: wrap, update, dispose: () => wrap.remove() };
}
