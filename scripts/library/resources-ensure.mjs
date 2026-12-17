#!/usr/bin/env node
/**
 * Fetch the three.js-resources picks (matcaps, museum scans, Freesound with a key) when they are
 * missing or older than their version — run by `npm run dev` (predev, in the background) and
 * `npm run build` (prebuild, blocking). A finished set is a fast no-op; LIBRARY_AUTO_FETCH=0 skips.
 *
 * It lives beside ensure.mjs rather than inside it so that vite.config.js (which imports
 * ensure.mjs) does not gain new config dependencies.
 *
 *   node scripts/library/resources-ensure.mjs              # blocking
 *   node scripts/library/resources-ensure.mjs --background # start the fetch and return at once
 */
import { spawn } from 'node:child_process';
import { mkdirSync, openSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resourcesBehind } from './resource-versions.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');

if (process.env.LIBRARY_AUTO_FETCH === '0') process.exit(0);
const behind = resourcesBehind();
if (!behind.length) process.exit(0);

const background = process.argv.includes('--background');
const args = [path.join(HERE, 'fetch.mjs'), '--sources', behind.join(',')];
console.log(`[library] fetching ${behind.join(', ')}${background ? ' in the background (log: library/fetch-resources.log)' : ''}`);
if (background) {
  mkdirSync(path.join(ROOT, 'library'), { recursive: true });
  const log = openSync(path.join(ROOT, 'library', 'fetch-resources.log'), 'a');
  spawn(process.execPath, args, { cwd: ROOT, detached: true, stdio: ['ignore', log, log], env: process.env }).unref();
} else {
  const code = await new Promise((resolve) => spawn(process.execPath, args, { cwd: ROOT, stdio: 'inherit', env: process.env }).on('close', resolve));
  // A failed download must not fail the build.
  if (code) console.warn(`[library] resource fetch exited with code ${code}; continuing.`);
}
