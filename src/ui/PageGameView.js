/**
 * A game that is a page of its own (engine 'page': Pocket Weather, Lantern Tide, Bayline…),
 * played inside the platform instead of navigating away to its .html file. The page runs in a
 * full-screen frame under a thin bar with ← Back (to the game's card) and 🏠 Home; the address
 * bar shows #play/<name> (history entry, so the browser's Back closes it too, and the link opens
 * the game directly). Exposed as `window.pageGame` while open, for checks.
 */
const CSS = `
.pagegame{position:fixed;inset:0;z-index:60;display:flex;flex-direction:column;background:#0d0f13}
.pagegame__bar{flex:0 0 40px;display:flex;align-items:center;gap:8px;padding:0 10px;background:#14171d;border-bottom:1px solid #262b34;color:#dfe5ec;font:600 14px/1 system-ui,sans-serif}
.pagegame__btn{display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 12px;border-radius:14px;border:1px solid #333a45;background:#1d222a;color:inherit;font:inherit;cursor:pointer}
.pagegame__btn:hover,.pagegame__btn:focus-visible{background:#2a313c;border-color:#4b5563;outline:none}
.pagegame__title{flex:1;text-align:center;opacity:.85;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pagegame__frame{flex:1;width:100%;border:0;display:block;background:#0d0f13}
.pagegame__veil{position:absolute;inset:40px 0 0;display:grid;place-items:center;color:#cfd6df;font:600 15px system-ui,sans-serif;pointer-events:none;transition:opacity .4s}
.pagegame.is-ready .pagegame__veil{opacity:0}
`;

/** '/lantern-tide.html' or 'official:lantern-tide' → 'lantern-tide' (what follows #play/). */
export const playSlug = (game) => String(game.id ?? '').replace(/^official:/, '') || String(game.page ?? '').replace(/^\/|\.html$/g, '');

export class PageGameView {
  /**
   * @param {HTMLElement} host
   * @param {{ id: string, title: string, page: string }} game
   * @param {{ onBack?: () => void, onHome?: () => void, fromHistory?: boolean }} [opts]
   */
  constructor(host, game, { onBack = () => {}, onHome = () => {}, fromHistory = false } = {}) {
    Object.assign(this, { host, game, onBack, onHome, fromHistory });
    this.root = null;
    this.frame = null;
    this.onPop = () => {
      // the browser's Back left #play/…: close as if ← Back was pressed
      if (this.root && !location.hash.startsWith(`#play/${playSlug(game)}`)) this.close('back', { fromPop: true });
    };
  }

  open() {
    if (!document.querySelector('style[data-pagegame]')) {
      const s = document.createElement('style');
      s.dataset.pagegame = '';
      s.textContent = CSS;
      document.head.append(s);
    }
    const root = document.createElement('div');
    root.className = 'pagegame';
    const bar = document.createElement('div');
    bar.className = 'pagegame__bar';
    const back = this.button('← Back', 'Back to the game card', () => this.close('back'));
    const title = document.createElement('div');
    title.className = 'pagegame__title';
    title.textContent = this.game.title ?? '';
    const home = this.button('🏠 Home', 'Back to the home page', () => this.close('home'));
    bar.append(back, title, home);
    const frame = document.createElement('iframe');
    frame.className = 'pagegame__frame';
    frame.title = this.game.title ?? 'Game';
    frame.allow = 'fullscreen; autoplay; gamepad; clipboard-write';
    frame.src = this.game.page;
    frame.addEventListener('load', () => {
      root.classList.add('is-ready');
      frame.focus();
    });
    const veil = document.createElement('div');
    veil.className = 'pagegame__veil';
    veil.textContent = `Opening ${this.game.title ?? 'the game'}…`;
    root.append(bar, frame, veil);
    this.host.append(root);
    Object.assign(this, { root, frame });
    const hash = `#play/${playSlug(this.game)}`;
    if (!this.fromHistory && location.hash !== hash) history.pushState({ pageGame: this.game.id }, '', hash);
    window.addEventListener('popstate', this.onPop);
    window.pageGame = this;
    return this;
  }

  button(label, title, onClick) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'pagegame__btn';
    b.textContent = label;
    b.title = title;
    b.addEventListener('click', onClick);
    return b;
  }

  /** The page's own window (its window.weatherglass, window.lanternTide …), once loaded. */
  get page() {
    try {
      return this.frame?.contentWindow ?? null;
    } catch {
      return null;
    }
  }

  close(to = 'back', { fromPop = false } = {}) {
    if (!this.root) return;
    window.removeEventListener('popstate', this.onPop);
    this.frame.src = 'about:blank';   // stops its sound and its render loop at once
    this.root.remove();
    this.root = null;
    if (window.pageGame === this) window.pageGame = null;
    // leave #play/… without adding an entry: step back if we pushed it, else just clear it
    if (!fromPop && location.hash.startsWith('#play/')) {
      if (history.state?.pageGame === this.game.id) history.back();
      else history.replaceState(null, '', location.pathname + location.search);
    }
    (to === 'home' ? this.onHome : this.onBack)();
  }
}
