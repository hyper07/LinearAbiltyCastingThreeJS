import { createReadStream, existsSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { extname, resolve, sep } from 'node:path';
import { defineConfig, loadEnv, searchForWorkspaceRoot } from 'vite';
import { libraryState, startFetch } from './scripts/library/ensure.mjs';
import { hotServer, devDatabase } from './server/dev/hotServer.js';

const LIBRARY_MIME = {
  '.json': 'application/json; charset=utf-8',
  '.gltf': 'model/gltf+json',
  '.glb': 'model/gltf-binary',
  '.bin': 'application/octet-stream',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ktx2': 'image/ktx2',
  '.md': 'text/markdown; charset=utf-8'
};

/**
 * AI Arcademia's voice recordings at /audio/voice/ — from VOICE_DIR (default public/audio/voice, so what is
 * recorded under `npm run dev` ships with the next build). The voice studio's API (/api/voice) is one of the
 * hot server routes (server/dev/routes.js).
 */
function voiceFiles(voiceDir) {
  const files = (server) => {
    server.middlewares.use((req, res, next) => {
      const path = (req.url ?? '').split('?')[0];
      if (!path.startsWith('/audio/voice/')) return next();
      let file;
      try {
        file = resolve(voiceDir, `.${decodeURIComponent(path.slice('/audio/voice'.length))}`);
      } catch {
        return next();
      }
      if (!file.startsWith(voiceDir + sep)) return next();
      let info;
      try {
        info = statSync(file);
      } catch {
        return next();
      }
      if (!info.isFile()) return next();
      const type = { '.json': 'application/json; charset=utf-8', '.webm': 'audio/webm', '.m4a': 'audio/mp4', '.ogg': 'audio/ogg' }[extname(file)] ?? 'application/octet-stream';
      res.writeHead(200, { 'Content-Type': type, 'Content-Length': info.size, 'Cache-Control': 'no-cache' });
      createReadStream(file).pipe(res);
    });
  };
  return { name: 'voice-files', configureServer: files, configurePreviewServer: files };
}

/** Serve Seoul's map tiles (`data/geo/seoul/tiles`, made by `npm run geo:seoul`) at `/geo/seoul/*`. */
function geoTiles() {
  const root = resolve('data/geo/seoul/tiles');
  const middleware = (server) => {
    server.middlewares.use('/geo/seoul', (req, res) => {
      const name = (req.url ?? '/').split('?')[0].slice(1);
      if (!/^(index\.json|terrain\.bin|roads\.bin|alleys\.bin|\d+_\d+\.bin)$/.test(name)) {
        res.statusCode = 404;
        return res.end();
      }
      let stats = null;
      try {
        stats = statSync(resolve(root, name));
      } catch {
        /* not converted yet */
      }
      if (!stats?.isFile()) {
        res.statusCode = 404;
        return res.end();
      }
      res.setHeader('Content-Type', name.endsWith('.json') ? 'application/json' : 'application/octet-stream');
      res.setHeader('Content-Length', stats.size);
      res.setHeader('Cache-Control', name.endsWith('.json') ? 'no-cache' : 'public, max-age=86400');
      createReadStream(resolve(root, name)).pipe(res);
    });
  };
  return { name: 'geo-tiles', configureServer: middleware, configurePreviewServer: middleware };
}

/**
 * Serve the downloaded asset library (`./library`, see `npm run library:fetch`)
 * at `/library/*`. It is gigabytes and git-ignored, so it is deliberately not
 * in `public/` — that would copy all of it into every `vite build`.
 *
 * On `npm run dev`, a missing or half-finished library starts downloading in
 * the background straight away. The server does not wait for it: the game
 * runs on placeholder shapes until the first pack lands, and the World menu
 * shows progress and picks up each pack as it arrives.
 */
function assetLibrary() {
  const root = resolve('library');
  const autoFetch = (server) => {
    const state = libraryState();
    if (!state.needed) return;
    const log = server.config.logger;
    log.info(`[library] ${state.reason} — downloading the open 3D asset library in the background (~7 GB, resumable).`, { timestamp: true });
    log.info('[library] The game works meanwhile; set LIBRARY_AUTO_FETCH=0 in .env to turn this off.', { timestamp: true });
    const child = startFetch({
      sources: state.sources,
      background: true,
      // Per-model chatter would drown the dev server; keep progress and problems.
      onLine: (line) => {
        if (/\d+\/\d+$|starting|assets$|models$|failed|skip|Catalog|Downloaded|budget|already running/.test(line)) {
          log.info(`[library] ${line.replace(/^\[library\]\s*/, '')}`, { timestamp: true });
        }
      }
    });
    child.on('close', (code) => {
      log.info(code ? `[library] download stopped (exit ${code}) — it resumes on the next \`npm run dev\`.` : '[library] download complete.', { timestamp: true });
    });
    server.httpServer?.on('close', () => child.kill());
  };
  const middleware = (server) => {
    server.middlewares.use('/library', (req, res, next) => {
      let pathname;
      try {
        pathname = decodeURIComponent((req.url ?? '/').split('?')[0]);
      } catch {
        res.statusCode = 400;
        return res.end();
      }
      const file = resolve(root, '.' + pathname);
      if (file !== root && !file.startsWith(root + sep)) {
        res.statusCode = 403;
        return res.end();
      }
      let stats;
      try {
        stats = statSync(file);
      } catch {
        stats = null;
      }
      if (!stats?.isFile()) {
        // A missing catalog is normal before the first fetch; the game falls back.
        res.statusCode = 404;
        return res.end();
      }
      res.setHeader('Content-Type', LIBRARY_MIME[extname(file).toLowerCase()] ?? 'application/octet-stream');
      res.setHeader('Content-Length', stats.size);
      res.setHeader('Cache-Control', file.endsWith('catalog.json') ? 'no-cache' : 'public, max-age=86400');
      createReadStream(file).pipe(res);
      void next;
    });
  };
  return {
    name: 'asset-library',
    configureServer: (server) => {
      middleware(server);
      autoFetch(server);
    },
    configurePreviewServer: middleware
  };
}

/**
 * Circuit Lab (apps/circuitlab): its own React + TypeScript app with its own
 * dependencies (scripts/circuitlab.mjs installs them). `npm run dev` serves it
 * at /circuitlab/ through a nested Vite dev server in middleware mode, started
 * on the first request; `npm run build` writes it to dist/circuitlab, which
 * `vite preview` and the production server serve as plain files.
 */
function circuitLab() {
  const app = resolve('apps/circuitlab');
  let nested = null;
  const start = (server) =>
    (nested ??= (async () => {
      const { ensure } = await import('./scripts/circuitlab.mjs');
      ensure();
      const { pathToFileURL } = await import('node:url');
      const vite = await import(pathToFileURL(resolve(app, 'node_modules/vite/dist/node/index.js')).href);
      const inner = await vite.createServer({
        configFile: resolve(app, 'vite.config.ts'),
        root: app,
        base: '/circuitlab/',
        appType: 'spa',
        logLevel: 'warn',
        server: { middlewareMode: true, hmr: { port: Number(process.env.CIRCUITLAB_HMR_PORT) || 24679 } }
      });
      server.httpServer?.on('close', () => inner.close());
      return inner;
    })());
  return {
    name: 'circuit-lab',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = (req.url ?? '').split('?')[0];
        if (path === '/circuitlab') {
          res.writeHead(302, { Location: '/circuitlab/' });
          return res.end();
        }
        if (!path.startsWith('/circuitlab/')) return next();
        start(server).then((inner) => inner.middlewares(req, res, next), next);
      });
    }
  };
}

/**
 * Folders the dev server may serve files from: the project, plus wherever its symlinks
 * really point. A git worktree (an agent's, under .claude/worktrees/) links node_modules to
 * the main checkout, so a font from @fontsource resolves outside the project and Vite used
 * to answer 403 — every agent then wrote a temporary config. Allowing the real folders
 * fixes that for good (`npm run wt:setup` makes the links).
 */
function servedFolders() {
  const out = new Set([searchForWorkspaceRoot(process.cwd())]);
  for (const name of ['node_modules', 'library']) {
    try {
      if (existsSync(resolve(name))) out.add(realpathSync(resolve(name)));
    } catch {
      /* a broken link: nothing to allow */
    }
  }
  return [...out];
}

/**
 * What the dev server must never hand out, now that it listens on every network: Vite's own list (.env, keys,
 * .git) and the accounts database and everything else in data/ (data/geo is served on its own at /geo/seoul),
 * Claude's settings, the private reference pictures and source material.
 */
function privateFiles() {
  return ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', ...['data', '.claude', 'images', 'images2', 'source'].map((d) => `${resolve(d)}/**`)];
}

/**
 * `npm run game:dev -- <game>` sets GAME_DEV=<code>: the dev server then stops watching the
 * other game packages' folders (and the legacy games under src/ that the platform shell does
 * not need to reload for), so a save in this game reloads in a moment.
 */
function gameDevIgnored() {
  const code = process.env.GAME_DEV;
  if (!code) return [];
  const out = [];
  try {
    for (const d of readdirSync(resolve('games'), { withFileTypes: true })) if (d.isDirectory() && d.name !== code) out.push(`${resolve('games', d.name)}/**`);
  } catch {
    /* no games folder */
  }
  return out;
}

export default defineConfig(({ mode }) => {
  // Third argument '' loads *every* variable, not just the VITE_ prefixed ones —
  // these must stay server-side, so they are deliberately not exposed to client
  // code through `import.meta.env`.
  const env = loadEnv(mode, process.cwd(), '');
  // The library downloader reads these from the process, so .env can set them too.
  for (const key of ['LIBRARY_AUTO_FETCH', 'LIBRARY_MAX_GB']) {
    if (env[key] !== undefined && process.env[key] === undefined) process.env[key] = env[key];
  }

  // Dev saves levels in the repo; `vite preview` plays the built set like production.
  let levelDir = () => resolve('public', 'levels');
  const serverEnv = { ...process.env, ...env };
  const voiceDir = resolve(env.VOICE_DIR ?? process.env.VOICE_DIR ?? resolve('public', 'audio', 'voice'));
  // One database for the accounts and the library, for the dev server's whole life (PGlite lets one opener
  // use a folder; a second one on the same folder once corrupted data/postgres): server/dev/hotServer.js.
  const getDb = devDatabase(serverEnv);

  return {
    base: './',
    server: {
      // Every network, so the dev server can be reached from other machines (a phone on the Wi-Fi, or from outside
      // through the router's port forward); `fs.deny` keeps what must never leave this machine from being served.
      host: '0.0.0.0',
      port: 5173,
      open: false,
      fs: { allow: servedFolders(), deny: privateFiles() },
      watch: {
        // The asset library is gigabytes of files nobody edits by hand, and a
        // saved level must not reload the page out from under the editor.
        // Absolute paths: a bare `**/library/**` would also ignore src/library.
        ignored: [`${resolve('library')}/**`, `${resolve('apps')}/**`,`${resolve('public', 'levels')}/**`, `${resolve('public', 'classes')}/**`, `${resolve('public', 'audio', 'voice')}/**`, `${resolve('public', 'audio', 'voice-gen')}/**`, `${resolve('data')}/**`, `${resolve('releases')}/**`, ...gameDevIgnored()]
      }
    },
    build: {
      target: 'es2022',
      // The app, AI Arcademia's read-only report page for parents (a link that opens without the game)
      // and its voice studio (admin only: real people record the game's lines there).
      // Pendulum lab: the codevember-style experiment (src/shared/pendulum/), shipped like the rest.
      rollupOptions: { input: { main: resolve('index.html'), 'parent-report': resolve('parent-report.html'), 'voice-studio': resolve('voice-studio.html'), 'pendulum-lab': resolve('pendulum-lab.html'), 'rainy-woods': resolve('rainy-woods.html'), 'feather-lab': resolve('feather-lab.html'), 'summer-afternoon': resolve('summer-afternoon.html'), storybook: resolve('storybook.html'), haruni: resolve('haruni.html'), slowroads: resolve('slowroads.html'), windwaker: resolve('windwaker.html'), curiosity: resolve('curiosity.html'), endurance: resolve('endurance.html'), recruit: resolve('recruit.html'), bayline: resolve('bayline.html'), claycanyon: resolve('claycanyon.html'), weatherglass: resolve('weatherglass.html'), 'lantern-tide': resolve('lantern-tide.html'), aviary: resolve('aviary.html'), 'resources-lab': resolve('resources-lab.html'), 'painted-studio': resolve('painted-studio.html') } },
      sourcemap: true,
      chunkSizeWarningLimit: 2000
    },
    // Large binary assets (FBX / HDR) live in /public and are served untouched.
    assetsInclude: ['**/*.fbx', '**/*.hdr'],
    // Circuit Lab (apps/) is a separate app with its own dependencies: keep it out of the platform's dep scan.
    optimizeDeps: { entries: ['**/*.html', '!apps/**', '!vendor/**'] },
    plugins: [
      circuitLab(),
      assetLibrary(),
      geoTiles(),
      voiceFiles(voiceDir),
      { name: 'level-dir', configurePreviewServer: () => void (levelDir = () => resolve('dist', 'levels')) },
      // The server's API routes and live sockets — the same handlers the production server runs — hot: a
      // save under server/ swaps the routes in place, no restart (server/dev/hotServer.js).
      hotServer({ env: serverEnv, getDb, levelDir: () => levelDir(), voiceDir })
    ]
  };
});
