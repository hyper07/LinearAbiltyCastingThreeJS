import '@fontsource-variable/nunito/wght.css';
import { App } from './core/App.js';
import { LoadingScreen } from './ui/HUD.js';

/**
 * Entry point.
 *
 * Everything interesting lives in `core/App.js`; this file only wires the app
 * to the page and reports fatal boot errors somewhere the user can see them.
 */
const canvas = document.getElementById('viewport');

async function boot() {
  try {
    const app = new App(canvas);
    await app.load();

    // Handy for poking at the scene from the console.
    window.app = app;
    // ?play=<game> opens a game straight away (npm run game:dev, the smoke check).
    app.playFromUrl().catch((error) => console.error('[play]', error));
    // a #play/<name> link pasted into this tab, or the browser's Forward button: open that page game
    window.addEventListener('hashchange', () => {
      if (location.hash.startsWith('#play/') && !window.pageGame?.root) app.playFromUrl().catch((error) => console.error('[play]', error));
    });
  } catch (error) {
    console.error('[boot] failed to start', error);
    new LoadingScreen().fail(
      error?.message ? `Failed to start: ${error.message}` : 'Failed to start — see the console.'
    );
  }
}

boot();
