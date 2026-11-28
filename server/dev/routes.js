import { resolve } from 'node:path';
import { createModelStore } from '../modelgen.mjs';
import { LibraryStore, libraryHandler } from '../libraryStore.js';
import { GamesStore, gamesHandler } from '../gamesStore.js';
import { releasesHandler, draftViewer } from '../releases.js';
import { packageGames } from '../gamePackages.js';
import { ChannelStore, channelHandler } from '../channelStore.js';
import { LearningStore, learningHandler } from '../learningStore.js';
import { VoiceStore, voiceHandler } from '../voiceStore.js';
import { aiBridge } from '../api/ai.js';
import { JsonFileStore, fileApi } from '../api/files.js';
import { createGameServices } from '../game/index.js';
import { createMarket } from '../market/index.js';
import { createWork } from '../work/index.js';
import { createStudio } from '../studio/index.js';

/**
 * The dev server's HTTP routes, built fresh each time server code changes (server/dev/hotServer.js loads
 * this through Vite's module loader, so a save swaps them in place — no restart, no dropped connection).
 * The same handlers the production server (server/server.js) mounts. What must outlive a reload is
 * passed in: the one database (`getDb`), and the folders. Live sockets (party rooms, Breachline,
 * Hearthvale's worlds) are not here: hotServer.js keeps those running.
 *
 * ctx: { env, getDb, levelDir: () => string, preview, voiceDir, log }
 * Returns { handle(req, res) → Promise<handled>, getGame() → Promise<services>, stop() }.
 */
export function createRoutes({ env, getDb, levelDir, preview = false, voiceDir, log = (line) => console.log(line) }) {
  const levels = () => new JsonFileStore({ builtInDir: levelDir(), userDir: levelDir(), indexKey: 'campaign', label: 'level' });
  let game = null;
  const getGame = () => (game ??= getDb().then((db) => createGameServices({ dataDir: resolve('data'), db, env, readLevel: (id) => levels().readText(id), log })));
  const authenticate = async (req) => (await getGame()).authenticate(req);
  // made on first use; `.made` is what was made (or null)
  const lazy = (make) => {
    const get = () => (get.made ??= make());
    get.made = null;
    return get;
  };
  const getStore = lazy(async () => new GamesStore(await getDb(), levels(), { packages: packageGames({ gamesDir: resolve('games'), releasesDir: resolve(env.RELEASES_DIR ?? 'releases') }) }));
  const getChannels = lazy(async () => new ChannelStore(await getDb(), await getStore()));
  const getLearning = lazy(async () => new LearningStore(await getDb()));
  const getLibrary = lazy(async () => new LibraryStore(await getDb()));
  const getVoice = lazy(async () => new VoiceStore(await getDb(), { voiceDir }));
  const getMarket = lazy(() => Promise.all([getDb(), getGame()]).then(([db, g]) => createMarket({ db, env, authenticate: (r) => g.authenticate(r), log })));
  const getWork = lazy(() => Promise.all([getDb(), getGame()]).then(([db, g]) => createWork({ db, env, authenticate: (r) => g.authenticate(r), log })));
  const getStudio = lazy(() =>
    createStudio({
      getDb,
      repo: resolve('.'),
      gamesDir: resolve('games'),
      libraryRoot: resolve('library'),
      publicDir: resolve('public'),
      env,
      allowLocal: !preview,
      authenticate,
      parentGate: { hasPin: async (account) => (await getLearning()).hasPin(account), check: async (account, key) => (await getLearning()).parentOf(account, key) },
      log
    })
  );
  const models = createModelStore({ libraryRoot: resolve('library'), env, log });
  // Levels and forged classes as files: the repo's own folders under `npm run dev` (what you save ships with
  // the next build); `vite preview` plays the built set read-only and saves to data/, like production.
  const files = preview
    ? [
        fileApi(new JsonFileStore({ builtInDir: 'dist/levels', userDir: 'data/levels', indexKey: 'campaign', label: 'level' }), { files: 'levels', ordered: true }),
        fileApi(new JsonFileStore({ builtInDir: 'dist/classes', userDir: 'data/classes', indexKey: 'classes', maxBytes: 512 * 1024, label: 'class' }), { files: 'classes' })
      ]
    : [
        fileApi(new JsonFileStore({ builtInDir: 'public/levels', userDir: 'public/levels', indexKey: 'campaign', label: 'level' }), { files: 'levels', ordered: true }),
        fileApi(new JsonFileStore({ builtInDir: 'public/classes', userDir: 'public/classes', indexKey: 'classes', maxBytes: 512 * 1024, label: 'class' }), { files: 'classes' })
      ];
  const pathOf = (req) => (req.url ?? '').split('?')[0];
  const under = (prefixes, h) => async (req, res) => {
    const p = pathOf(req);
    return prefixes.some((x) => (x.endsWith('/') ? p.startsWith(x) : p === x || p.startsWith(`${x}/`))) ? h(req, res) : false;
  };
  // in the order vite.config.js mounted them
  const handlers = [
    aiBridge(env, { identify: authenticate }),
    ...files,
    (req, res) => models.handle(req, res),
    libraryHandler(getLibrary),
    learningHandler(getLearning, { authenticate }),
    gamesHandler(getStore, { authenticate, canSeeDrafts: draftViewer({ env, allowLocal: !preview, authenticate }) }),
    releasesHandler({ repo: resolve('.'), releasesDir: resolve(env.RELEASES_DIR ?? 'releases'), env, allowLocal: !preview, authenticate, log }),
    channelHandler(getChannels, { authenticate }),
    (req, res) => getStudio().handler(req, res),
    under(['/api/account', '/api/game/'], async (req, res) => (await getGame()).handler(req, res)),
    voiceHandler(getVoice, { env, allowLocal: !preview }),
    under(['/api/market/'], async (req, res) => (await getMarket()).handler(req, res)),
    under(['/api/work/', '/api/wallet'], async (req, res) => (await getWork()).handler(req, res))
  ];
  return {
    async handle(req, res) {
      for (const h of handlers) if (await h(req, res)) return true;
      return false;
    },
    getGame,
    /** Before the next set takes over: the timers this set started (never the database — the next set uses it). */
    stop() {
      for (const get of [getMarket, getWork]) get.made?.then((it) => it.stop?.()).catch(() => {});
    }
  };
}
