/**
 * Pure catalogue helpers over knowledge/polyfork.json (our copy of polyfork.dev's
 * public index, refreshed by `npm run library:polyfork-index`). No three.js, no
 * DOM: usable in node, tests and tools as well as the browser.
 *
 *   const cat = catalogFrom(json);
 *   cat.search('lantern', { type: 'prop', maxTriangles: 800 });
 *   cat.kit('medieval village');           // the parts of one kit, by words of its title or its id
 *   cat.characters({ walking: true });     // rigged humanoids (Idle/Walk/Run inside the GLB)
 *   cat.credits(['barrel-aadc94']);        // credit lines for a Credits panel
 */

export const FLAG_NAMES = { r: 'parts', s: 'skeleton', l: 'legs', a: 'arm', n: 'night', k: 'knobs', d: 'decals' };

/** One catalogue row as an object. */
export function rowToModel(row, columns, kits = {}) {
  const m = Object.fromEntries(columns.map((c, i) => [c, row[i] ?? null]));
  const f = m.flags ?? '';
  return {
    id: m.id, title: m.title, type: m.type, kit: m.kit, kitTitle: m.kit ? kits[m.kit]?.title ?? null : null,
    triangles: m.triangles, size: m.size, mass: m.mass, gone: !!m.gone,
    rig: f.includes('r'), skeleton: f.includes('s'), legs: f.includes('l'), arm: f.includes('a'),
    night: f.includes('n'), knobs: f.includes('k'), decals: f.includes('d'),
    glb: `https://polyfork.dev/cdn/${m.id}.glb`, module: `https://polyfork.dev/cdn/${m.id}.mjs`,
    page: `https://polyfork.dev/asset/${m.id}`, library: `library/polyfork/${m.id}.glb`,
  };
}

const words = (s) => String(s ?? '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

export function catalogFrom(json) {
  const { columns, kits } = json;
  const all = json.models.map((r) => rowToModel(r, columns, kits));
  const byId = new Map(all.map((m) => [m.id, m]));

  /** Find the kit id for an id or words of its title ('medieval village'). */
  function kitId(q) {
    if (kits[q]) return q;
    const w = words(q);
    const hits = Object.entries(kits).filter(([id, k]) => w.every((x) => `${id} ${k.title}`.toLowerCase().includes(x)));
    return hits.length ? hits.sort((a, b) => (b[1].parts ?? 0) - (a[1].parts ?? 0))[0][0] : null;
  }

  /**
   * Search titles, types and kit titles. Every word must match. Options:
   * type ('prop'|'building'|'vehicle'|'character'|'animal'|'ultra'|'attachment'|'terrain'|'hand'),
   * kit (id or words), maxTriangles, minTriangles, has (flag letters or names: 'skeleton', 'night', …),
   * maxSize (metres, the largest side), includeGone (default false), limit (default 50).
   */
  function search(query = '', opt = {}) {
    const w = words(query);
    const kid = opt.kit ? kitId(opt.kit) : null;
    const need = [].concat(opt.has ?? []).map((h) => (h.length === 1 ? FLAG_NAMES[h] : h));
    const out = [];
    for (const m of all) {
      if (m.gone && !opt.includeGone) continue;
      if (opt.type && m.type !== opt.type) continue;
      if (opt.kit && m.kit !== kid) continue;
      if (opt.maxTriangles && (m.triangles ?? Infinity) > opt.maxTriangles) continue;
      if (opt.minTriangles && (m.triangles ?? 0) < opt.minTriangles) continue;
      if (opt.maxSize && m.size && Math.max(...m.size) > opt.maxSize) continue;
      if (need.some((n) => !m[n])) continue;
      const hay = `${m.title} ${m.type} ${m.kitTitle ?? ''} ${m.id}`.toLowerCase();
      if (!w.every((x) => hay.includes(x))) continue;
      // titles that start with the words rank first, then fewer triangles
      const score = (m.title.toLowerCase().startsWith(w[0] ?? '') ? 0 : 1) * 1e7 + (m.triangles ?? 1e6);
      out.push([score, m]);
    }
    return out.sort((a, b) => a[0] - b[0]).slice(0, opt.limit ?? 50).map((x) => x[1]);
  }

  return {
    all, kits,
    get: (id) => byId.get(id) ?? null,
    search,
    kitId,
    /** Every part of one kit (all share one palette, one scale and a grid). */
    kit: (q) => { const id = kitId(q); return id ? all.filter((m) => m.kit === id && !m.gone) : []; },
    /** The kits, finished first. */
    listKits: () => Object.entries(kits).filter(([, k]) => !k.gone).map(([id, k]) => ({ id, ...k, cover: `library/polyfork/covers/${id}.jpg` }))
      .sort((a, b) => (b.complete - a.complete) || a.title.localeCompare(b.title)),
    /** Rigged humanoids (Mixamo-named skeleton; the GLB carries Idle, Walk and Run). */
    characters: (opt = {}) => search(opt.query ?? '', { ...opt, has: ['skeleton', ...[].concat(opt.has ?? [])], limit: opt.limit ?? 500 }),
    /** Animals and machines whose legs plant on the ground (driven by polyfork's walk.mjs). */
    walkers: (opt = {}) => search(opt.query ?? '', { ...opt, has: ['legs'], limit: opt.limit ?? 500 }),
    /** Credit lines for the models a page shows: CC BY 4.0 asks for the title and a link. */
    credits(ids) {
      return [...new Set(ids)].map((id) => byId.get(id)).filter(Boolean).map((m) => ({
        title: m.title, page: m.page, licence: 'CC BY 4.0', text: `“${m.title}” from polyfork.dev (${m.page}), CC BY 4.0`,
      }));
    },
  };
}
