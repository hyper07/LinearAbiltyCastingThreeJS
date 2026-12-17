#!/usr/bin/env node
/**
 * Sound effects from Freesound (freesound.org) through its official API v2 — CC0 and CC BY only
 * (no NonCommercial, no Sampling+), previews into library/sounds/freesound/<query>/ with a credits
 * file per run (library/sounds/freesound/credits.json + CREDITS.md: author, page, licence).
 *
 * Needs a free API key: make an account, then https://freesound.org/apiv2/apply and put
 *   FREESOUND_API_KEY=…
 * in .env. Without a key this script exits quietly (and the dev/build library fetch skips it).
 *
 *   node scripts/library/freesound.mjs                         # the default game-sfx queries below
 *   node scripts/library/freesound.mjs "door creak" "coin" --per 8
 *   npm run library:fetch -- --sources freesound
 *
 * Previews are the site's own mp3 renditions (~128 kbps): fine for games, and the API's original
 * downloads need OAuth2. Each sound keeps its licence; CC BY needs the credit line shown in the game.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Budget, LIBRARY, download, log, safeName, sleep } from './lib.mjs';
import { FREESOUND_VERSION, freesoundKey } from './resource-versions.mjs';

export { freesoundKey };

const SRC = 'freesound';
const OUT = path.join(LIBRARY, 'sounds', 'freesound');
const API = 'https://freesound.org/apiv2';
const USER_AGENT = 'gamory-asset-fetcher/1.0 (+https://github.com/hyper07/LinearAbiltyCastingThreeJS)';

/** Starter queries a game platform needs often. */
export const DEFAULT_QUERIES = ['ui click', 'coin pickup', 'footstep grass', 'footstep snow', 'door open', 'whoosh', 'magic spell', 'explosion', 'water splash', 'birds ambience', 'wind ambience', 'fire crackle'];

/**
 * Licence → { ok, spdx, name } from the API's licence field (a name such as "Creative Commons 0"
 * or a creativecommons.org URL). Only CC0 and CC BY pass.
 */
export function classifyLicence(licence) {
  const l = String(licence ?? '').toLowerCase();
  if (!l) return { ok: false };
  if (/noncommercial|by-nc|sampling|nc-/.test(l)) return { ok: false, name: licence };
  if (l.includes('publicdomain/zero') || l.includes('creative commons 0') || l === 'cc0') return { ok: true, spdx: 'CC0-1.0', name: 'CC0 1.0' };
  const by = l.match(/licenses\/by\/(\d\.\d)/);
  if (by) return { ok: true, spdx: `CC-BY-${by[1]}`, name: `CC BY ${by[1]}` };
  if (l === 'attribution') return { ok: true, spdx: 'CC-BY-4.0', name: 'CC BY 4.0' };
  return { ok: false, name: licence };
}

async function api(endpoint, params, key) {
  const url = `${API}${endpoint}?${new URLSearchParams(params)}`;
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(url, { headers: { Authorization: `Token ${key}`, 'User-Agent': USER_AGENT, Accept: 'application/json' } });
    if (res.ok) return res.json();
    if (res.status === 429 || res.status >= 500) { await sleep(2000 * 2 ** attempt); continue; }
    throw Object.assign(new Error(`HTTP ${res.status} for ${endpoint}`), { status: res.status });
  }
  throw new Error(`gave up on ${endpoint}`);
}

async function search(query, per, key) {
  const params = {
    query,
    filter: 'license:("Creative Commons 0" OR "Attribution") duration:[0.1 TO 30]',
    fields: 'id,name,username,license,url,previews,duration,tags',
    sort: 'rating_desc',
    page_size: String(per)
  };
  try {
    return await api('/search/', params, key);
  } catch (error) {
    // Older deployments only had /search/text/.
    if (error.status === 404) return api('/search/text/', params, key);
    throw error;
  }
}

export async function freesound({ budget = new Budget(Infinity), queries = DEFAULT_QUERIES, per = 5 } = {}) {
  const key = freesoundKey();
  if (!key) {
    log(SRC, 'no FREESOUND_API_KEY in .env — skipped (see scripts/library/freesound.mjs)');
    return [];
  }
  await mkdir(OUT, { recursive: true });
  const creditsFile = path.join(OUT, 'credits.json');
  const credits = JSON.parse(await readFile(creditsFile, 'utf8').catch(() => '{"sounds":[]}'));
  const known = new Map(credits.sounds.map((s) => [s.id, s]));
  for (const query of queries) {
    let result;
    try {
      result = await search(query, per, key);
    } catch (error) {
      log(SRC, `"${query}": ${error.message}`);
      if (error.status === 401 || error.status === 403) break;
      continue;
    }
    for (const s of result.results ?? []) {
      const lic = classifyLicence(s.license);
      if (!lic.ok) continue;
      const mp3 = s.previews?.['preview-hq-mp3'] ?? s.previews?.['preview-lq-mp3'];
      if (!mp3) continue;
      const file = path.join(OUT, safeName(query), `${s.id}-${safeName(s.name).replace(/\.(wav|mp3|ogg|flac|aiff?)$/i, '')}.mp3`);
      try {
        await download(mp3, file, budget);
      } catch (error) {
        if (error.budget) break;
        log(SRC, `skip ${s.id}: ${error.message}`);
        continue;
      }
      known.set(s.id, {
        id: s.id, query, name: s.name, author: s.username, url: s.url, licence: lic.name, spdx: lic.spdx,
        licenceUrl: s.license, duration: s.duration, tags: (s.tags ?? []).slice(0, 10),
        file: path.relative(LIBRARY, file).split(path.sep).join('/'),
        credit: `"${s.name}" by ${s.username} (${s.url}), ${lic.name}`
      });
    }
    log(SRC, `"${query}": ${(result.results ?? []).length} found`);
    await sleep(400); // stay well under the per-minute limit
  }
  const sounds = [...known.values()].sort((a, b) => a.query.localeCompare(b.query) || a.id - b.id);
  await writeFile(creditsFile, JSON.stringify({ source: 'https://freesound.org', fetchedAt: new Date().toISOString(), sounds }, null, 1));
  await writeFile(path.join(OUT, 'CREDITS.md'), `# Freesound\n\nPreviews from https://freesound.org via the official API v2. CC0 or CC BY only; CC BY sounds must be credited where the game shows its credits.\n\n| Sound | Author | Licence | Page |\n| --- | --- | --- | --- |\n${sounds.map((s) => `| ${s.name} | ${s.author} | ${s.licence} | ${s.url} |`).join('\n')}\n`);
  if (sounds.length) await writeFile(path.join(OUT, '.done'), String(FREESOUND_VERSION));
  log(SRC, `${sounds.length} sounds credited → library/sounds/freesound/credits.json`);
  return [];
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const perAt = args.indexOf('--per');
  const per = perAt >= 0 ? Number(args.splice(perAt, 2)[1]) || 5 : 5;
  if (!freesoundKey()) {
    console.log('[freesound] no FREESOUND_API_KEY in .env — nothing to do. Get a key at https://freesound.org/apiv2/apply');
    process.exit(0);
  }
  await freesound({ queries: args.length ? args : DEFAULT_QUERIES, per });
}
