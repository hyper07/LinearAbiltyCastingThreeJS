import { resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

/**
 * The dev server's own server code, hot: save a file under server/ and the API routes (server/dev/routes.js
 * and everything it imports) are swapped in place a moment later — Vite keeps running, no page reloads,
 * no WebSocket drops. Before this, any server save restarted the whole dev server (vite.config.js imported
 * the server modules, and Vite restarts on a change to its config's imports): pages got "Failed to fetch"
 * and every party room closed.
 *
 *   routes      loaded through Vite's module loader (`ssrLoadModule`): a change re-evaluates them, the new
 *               set takes the next request, the old set's timers stop. A save with a mistake in it keeps
 *               the running set and logs the error — fix and save again.
 *   kept live   the database (one PGlite opener per folder: never twice), and the socket servers — party
 *               rooms (/ws), Breachline (/fps), Hearthvale's worlds (/mmo and /api/mmo) — loaded once per
 *               dev-server start. A change to those files says so in the log and waits for a restart
 *               (press r in the dev server's terminal), so a live room is never cut.
 *
 * Nothing here imports a server module statically (they would become the config's imports again).
 */
const ROUTES = '/server/dev/routes.js';
/** Files kept live (relative to the repo): a change waits for a restart. */
const KEPT = ['server/realtime.js', 'server/fps/', 'server/mmo/', 'server/db/', 'server/dev/hotServer.js'];

const load = (rel) => import(pathToFileURL(resolve(rel)).href);

/** The one database for the dev server's life (kept on globalThis: a config re-run must not open PGlite twice). */
export function devDatabase(env) {
  return () => (globalThis.__gamoryDb ??= load('server/db/database.js').then(({ openDatabase }) => openDatabase({ url: env.DATABASE_URL ?? process.env.DATABASE_URL, dataDir: resolve('data'), log: (line) => console.log(line) })));
}

/**
 * The plugin. `env`: the merged environment (process.env and .env); `levelDir`: where levels are read from
 * now (dev: public/levels; preview: dist/levels); `voiceDir`: the voice recordings.
 */
export function hotServer({ env, getDb, levelDir, voiceDir }) {
  const serverDir = resolve('server') + sep;
  const keptFiles = KEPT.filter((k) => !k.endsWith('/')).map((k) => resolve(k));
  const keptDirs = KEPT.filter((k) => k.endsWith('/')).map((k) => resolve(k) + sep);
  let routes = null;

  /** The live socket servers, once per dev- or preview-server start, over whichever routes are current. */
  async function sockets(server, log) {
    const getGame = () => routes.getGame();
    const authenticate = async (req) => (await getGame()).authenticate(req);
    const [{ createRealtime }, { createFps }, { createMmo }] = await Promise.all([load('server/realtime.js'), load('server/fps/index.js'), load('server/mmo/index.js')]);
    const rt = createRealtime({ maxPlayers: Math.max(2, Math.min(8, Number(env.MAX_PLAYERS) || 4)), log: (line) => log(`[party] ${line}`), authenticate });
    const fps = createFps({ authenticate, log: (line) => console.log(line) });
    let mmo = null;
    const getMmo = () => (mmo ??= Promise.all([getDb(), getGame()]).then(([db, game]) => createMmo({ db, authenticate: (r) => game.authenticate(r), log: (line) => console.log(line) })));
    const http = server.httpServer;
    http?.on('upgrade', (req, socket, head) => {
      const path = (req.url ?? '').split('?')[0];
      if (path === '/mmo') return void getMmo().then((m) => m.handleUpgrade(req, socket, head));
      // (each answers only its own path; Vite's own HMR socket takes the rest)
      fps.handleUpgrade(req, socket, head);
      rt.handleUpgrade(req, socket, head);
    });
    http?.on('close', () => {
      rt.close();
      fps.close();
      mmo?.then((m) => m.close());
      routes?.stop();
    });
    return {
      partyCheck: () => getGame().then((game) => game.setPartyCheck((a, b) => rt.sameParty(a, b))),
      mmoHttp: async (req, res) => ((req.url ?? '').split('?')[0].startsWith('/api/mmo/') ? (await getMmo()).handler(req, res) : false)
    };
  }

  /** The middleware: Hearthvale's API, then the current routes, then on to Vite. */
  const middleware = (server, live) =>
    server.middlewares.use((req, res, next) => {
      const r = routes;
      Promise.resolve(live.mmoHttp(req, res))
        .then((done) => done || (r ? r.handle(req, res) : false))
        .then((done) => done || next(), next);
    });

  return {
    name: 'hot-server',
    async configureServer(server) {
      const log = (line) => server.config.logger.info(line, { timestamp: true });
      const ctx = { env, getDb, levelDir, voiceDir, preview: false, log: (line) => console.log(line) };
      const fresh = async () => (await server.ssrLoadModule(ROUTES)).createRoutes(ctx);
      try {
        routes = await fresh();
      } catch (e) {
        server.config.logger.error(`[hot] the server routes did not load: ${e.stack ?? e.message} — fix and save; they load on the next save`, { timestamp: true });
      }
      const live = await sockets(server, log);
      live.partyCheck().catch(() => {});
      middleware(server, live);

      let timer = null;
      let changed = new Set();
      const swap = async () => {
        const files = [...changed];
        changed = new Set();
        const graph = server.environments?.ssr?.moduleGraph ?? server.moduleGraph;
        for (const f of files) for (const m of graph.getModulesByFile?.(f) ?? []) graph.invalidateModule(m);
        try {
          const next = await fresh();
          const old = routes;
          routes = next;
          live.partyCheck().catch(() => {});
          old?.stop();
          log(`[hot] server code reloaded (${files.map((f) => f.slice(resolve('.').length + 1)).join(', ')}) — no restart, connections kept`);
        } catch (e) {
          server.config.logger.error(`[hot] reload failed, still running the last good code: ${e.message}`, { timestamp: true });
        }
      };
      server.watcher.on('all', (event, file) => {
        if (!['change', 'add', 'unlink'].includes(event)) return;
        const inGraph = (server.environments?.ssr?.moduleGraph ?? server.moduleGraph).getModulesByFile?.(file)?.size;
        if (!file.startsWith(serverDir) && !inGraph) return;
        if (keptFiles.includes(file) || keptDirs.some((d) => file.startsWith(d))) {
          log(`[hot] ${file.slice(resolve('.').length + 1)} runs live sockets or the database — press r in the dev server to apply it (rooms close)`);
          return;
        }
        changed.add(file);
        clearTimeout(timer);
        timer = setTimeout(swap, 120);
      });
    },
    // (a server file is no page's business: nothing to send the browser)
    hotUpdate({ file }) {
      if (file.startsWith(serverDir)) return [];
    },
    async configurePreviewServer(server) {
      // `vite preview` plays like production: the built set, no hot swaps
      routes = (await load('server/dev/routes.js')).createRoutes({ env, getDb, levelDir, voiceDir, preview: true });
      const live = await sockets(server, (line) => console.log(line));
      live.partyCheck().catch(() => {});
      middleware(server, live);
    }
  };
}
