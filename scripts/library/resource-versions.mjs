/**
 * Versions of the resource sources (scripts/library/resources.mjs, freesound.mjs) and the
 * "is it behind?" check that ensure.mjs runs on `npm run dev` / `npm run build`.
 *
 * Kept tiny and import-free on purpose: vite.config.js imports ensure.mjs, so whatever this
 * file imports becomes a config dependency and a save to it restarts the dev server.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const LIBRARY = path.join(ROOT, 'library');

/** Bump one to make every library fetch it again (compared with library/<source>/.done). */
export const RESOURCE_VERSIONS = { matcaps: 1, threedscans: 1 };
export const FREESOUND_VERSION = 1;

const read = (file) => {
  try {
    return readFileSync(file, 'utf8').trim();
  } catch {
    return '';
  }
};

/** FREESOUND_API_KEY from the environment or .env (never printed). */
export function freesoundKey() {
  if (process.env.FREESOUND_API_KEY) return process.env.FREESOUND_API_KEY.trim();
  const line = read(path.join(ROOT, '.env')).split(/\r?\n/).find((l) => /^\s*FREESOUND_API_KEY\s*=/.test(l));
  return line ? line.split('=').slice(1).join('=').trim().replace(/^["']|["']$/g, '') : '';
}

/** Resource sources that are missing or older than their version on this machine. */
export function resourcesBehind() {
  const behind = Object.entries(RESOURCE_VERSIONS)
    .filter(([source, version]) => Number(read(path.join(LIBRARY, source, '.done')) || 0) < version)
    .map(([source]) => source);
  // Freesound only runs with a key; without one it is never "behind".
  if (freesoundKey() && Number(read(path.join(LIBRARY, 'sounds', 'freesound', '.done')) || 0) < FREESOUND_VERSION) behind.push('freesound');
  return behind;
}
