/**
 * Builds knowledge/index.json: one short record for everything an agent (or
 * a person) can reuse on the platform — recipes and design knowledge, ready
 * 3D kits and rigs, pixel-art effects, shader and rig templates, techniques
 * noted from other open-source games, free models to fetch, and our own
 * reusable modules. `npm run kb -- <words>` searches it; nothing else needs
 * reading until a record is chosen.
 *
 *   node scripts/kb-build.mjs
 *
 * A record: { id, kind, title, summary, tags, path, from }.
 */
import { readFileSync, writeFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => JSON.parse(readFileSync(path.join(ROOT, p), 'utf8'));
const walk = (dir, out = []) => {
  for (const name of readdirSync(path.join(ROOT, dir))) {
    const p = `${dir}/${name}`;
    if (statSync(path.join(ROOT, p)).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
};
const records = [];
const add = (r) => records.push({ ...r, summary: String(r.summary ?? '').replace(/\s+/g, ' ').trim().slice(0, 300), tags: [...new Set((r.tags ?? []).map((t) => String(t).toLowerCase()))].slice(0, 16) });

// 1. 3dviz: recipes and knowledge records (MIT). Blueprints point at their kit module.
for (const file of walk('vendor/3dviz/recipes').concat(walk('vendor/3dviz/knowledge'))) {
  if (!file.endsWith('.json')) continue;
  const r = read(file);
  if (r.status && r.status !== 'active') continue;
  const kit = r.asset?.path ? `vendor/3dviz/${r.asset.path.replace(/^templates\//, '')}` : null;
  add({
    id: r.id,
    kind: r.knowledge_kind ?? 'recipe',
    title: r.title?.en ?? r.id,
    summary: r.summary,
    tags: [...(r.tags ?? []), ...(r.aliases?.en ?? []), ...(r.subject_terms ?? []), ...(r.direction_ids ?? [])],
    path: file,
    code: kit && existsSync(path.join(ROOT, kit)) ? kit : undefined,
    from: '3dviz'
  });
}

// 2. The first doc comment of a source file, as its summary.
const headOf = (file) => {
  const text = readFileSync(path.join(ROOT, file), 'utf8').slice(0, 4000);
  const block = text.match(/\/\*\*([\s\S]*?)\*\//)?.[1]?.replace(/^\s*\* ?/gm, ' ');
  const lines = text.split('\n').filter((l) => /^\s*\/\//.test(l)).slice(0, 4).map((l) => l.replace(/^\s*\/\/\s?/, '')).join(' ');
  return (block ?? lines ?? '').trim();
};
const exportsOf = (file) => [...readFileSync(path.join(ROOT, file), 'utf8').matchAll(/export\s+(?:async\s+)?(?:function|class|const)\s+([A-Za-z0-9_]+)/g)].map((m) => m[1]).slice(0, 14);
const code = (file, kind, from, extra = []) => {
  const name = path.basename(file).replace(/\.(m?js)$/, '');
  const ex = exportsOf(file);
  add({ id: `${from}.${file.split('/').slice(2).join('/').replace(/\.(m?js)$/, '')}`, kind, title: name.replace(/[-_]/g, ' '), summary: `${headOf(file)}${ex.length ? ` Exports: ${ex.join(', ')}.` : ''}`, tags: [name, ...name.split(/[-_]/), ...extra, ...ex], path: file, from });
};
// 3dviz kits that have no blueprint record (shared helpers, primitives, layout) and its rigs.
const known = new Set(records.map((r) => r.code).filter(Boolean));
for (const file of walk('vendor/3dviz/kits')) if (file.endsWith('.js') && !known.has(file) && !file.includes('/_harness/')) code(file, 'kit-code', '3dviz', ['three', 'procedural', file.split('/')[3] ?? 'kit']);
for (const file of walk('vendor/3dviz/rigs')) if (file.endsWith('.js')) code(file, 'rig', '3dviz', ['three', 'camera', 'lighting', 'post']);
// 3dviz method guides and review checklists (the `3dviz` skill reads them).
for (const file of walk('vendor/3dviz/references').concat(walk('vendor/3dviz/checklists'))) {
  if (!file.endsWith('.md')) continue;
  const text = readFileSync(path.join(ROOT, file), 'utf8');
  const name = path.basename(file, '.md');
  add({ id: `3dviz.${file.split('/')[2] === 'checklists' ? 'checklist' : 'ref'}.${name}`, kind: 'guide', title: text.match(/^#+\s*(.+)$/m)?.[1] ?? name, summary: text.replace(/^#.*$/gm, '').replace(/[>*_`\[\]]/g, '').replace(/\(([^)]*\.md[^)]*)\)/g, '').slice(0, 300), tags: name.split('-').concat(['3dviz', 'guide', 'skill']), path: file, from: '3dviz' });
}
// diorama: shader passes, the cast, water and stage templates (MIT).
for (const file of walk('vendor/diorama')) {
  if (/\.(m?js)$/.test(file)) code(file, 'template', 'diorama', ['three', 'diorama', 'pixel', 'toon']);
  else if (file.includes('/references/') && file.endsWith('.md')) {
    const text = readFileSync(path.join(ROOT, file), 'utf8');
    add({ id: `diorama.ref.${path.basename(file, '.md')}`, kind: 'guide', title: text.match(/^#+\s*(.+)$/m)?.[1] ?? path.basename(file, '.md'), summary: text.replace(/^#.*$/gm, '').replace(/[>*_`]/g, '').slice(0, 300), tags: path.basename(file, '.md').split('-').concat(['diorama', 'guide']), path: file, from: 'diorama' });
  }
}

// 3. Pixel-art effects (pixelfx, MIT): play with src/pixel/fx.js.
for (const e of read('knowledge/pixelfx.json').effects) {
  add({ id: `fx.${e.id}`, kind: 'pixel-effect', title: e.name, summary: `${e.desc} ${e.loop ? 'Loop' : 'One-shot'} ${e.seconds}s, ${e.size.join('×')} px.`, tags: [...e.tags, e.id.split('/')[0], 'pixel', 'vfx'], path: `vendor/pixelfx/fx/${e.id}.js`, use: `playFx('${e.id}')`, from: 'pixelfx' });
}

// 4. Hand-written records: our own modules, the pixel-art rules, techniques noted from other games.
for (const file of ['knowledge/own.json', 'knowledge/techniques.json']) {
  if (!existsSync(path.join(ROOT, file))) continue;
  for (const r of read(file).records) add({ ...r, from: r.from ?? path.basename(file, '.json') });
}

// 4a. Electronics parts for the circuit lab (knowledge/circuit-components.json; plan in knowledge/circuit-lab.md).
const PARTS = 'knowledge/circuit-components.json';
if (existsSync(path.join(ROOT, PARTS))) {
  for (const p of read(PARTS).parts) {
    add({
      id: `part.${p.id}`,
      kind: 'circuit-part',
      title: `${p.name} (${p.category}, level ${p.level})`,
      summary: `Teaches ${p.teach}. Sim: ${p.sim}. Looks like: ${p.look}.`,
      tags: [p.category, 'electronics', 'circuit', ...p.id.split('-'), ...p.name.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 1)],
      path: 'knowledge/circuit-lab.md',
      from: 'circuit-lab',
    });
  }
}

// 4a'. Board teardowns for the circuit lab's Inspect mode (knowledge/circuit-boards.json; guide in
// knowledge/board-teardown.md): one record per board, one per on-board chip or active part.
const BOARDS = 'knowledge/circuit-boards.json';
if (existsSync(path.join(ROOT, BOARDS))) {
  const doc = read(BOARDS);
  const words = (s) => s.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 1);
  for (const b of doc.boards) {
    add({
      id: `board.${b.id}`,
      kind: 'circuit-board',
      title: `${b.name}: ${b.parts.length} on-board parts`,
      summary: `${b.summary} Positions: ${b.positions}.`,
      tags: ['electronics', 'circuit', 'board', 'teardown', 'inspect', ...words(b.name)],
      path: BOARDS,
      from: 'circuit-lab',
    });
    for (const p of b.parts) {
      if (/^(cap|resistor|header|pads|solder-jumper|empty-footprint|antenna)/.test(p.kind)) continue;
      add({
        id: `board.${b.id}.${p.ref}`,
        kind: 'circuit-board',
        title: `${p.ref} ${p.name} on the ${b.name}`,
        summary: `${p.role} ${Object.entries(p.specs).slice(0, 3).map(([k, v]) => `${k}: ${v}`).join('; ')}.`,
        tags: ['electronics', 'board', 'teardown', p.kind, ...words(p.name), ...words(b.name)],
        path: BOARDS,
        from: 'circuit-lab',
      });
    }
  }
}

// 4b. Reference screenshots studied from images/ and images2/ (kept out of git): HUDs, skill bars, effects,
// menus, scenes and game concepts. The record points at the study; `image` is the local file.
// Ones rated 1 (blurry, duplicate, off-topic) stay in the catalogue but out of search.
const REFS = 'knowledge/visual-refs.json';
if (existsSync(path.join(ROOT, REFS))) {
  for (const r of read(REFS).refs) {
    if (r.quality < 2) continue;
    const fx = r.fx?.shape ? ` FX: ${r.fx.shape}.` : '';
    add({
      id: r.id,
      kind: 'visual-ref',
      title: `${r.title} (${r.type}, ${r.quality}/5)`,
      summary: `${r.concept ? `Concept: ${r.concept} ` : ''}${r.lessons[0] ?? r.summary}${fx}`,
      tags: [r.type, ...r.useFor, ...(r.concept ? ['concept'] : []), ...r.tags],
      path: r.study ?? 'knowledge/visual-study.md',
      image: r.image,
      from: r.study ? path.basename(r.study, '.md') : 'visual-study',
    });
  }
}

// 5. Free low-poly models to fetch (polyfork, CC BY 4.0): searched with --models.
const poly = read('knowledge/polyfork.json');
const FLAG_WORDS = { r: ['posable', 'parts'], s: ['rigged', 'skeleton', 'animated', 'humanoid'], l: ['walking', 'legs', 'ik'], a: ['arm', 'ik'], n: ['night', 'lights'], k: [], d: [] };
for (const [id, title, type, kit, triangles, flags = '', size, , gone] of poly.models) {
  if (gone) continue;
  const extra = [...flags].flatMap((f) => FLAG_WORDS[f] ?? []);
  const notes = [...flags].map((f) => ({ s: 'rigged (Idle/Walk/Run)', l: 'walking legs', r: 'posable parts', n: 'night lights' })[f]).filter(Boolean);
  add({ id: `model.${id}`, kind: 'model', title, summary: `${type}${kit ? ` · ${poly.kits[kit]?.title ?? kit}` : ''}${triangles ? ` · ${triangles} triangles` : ''}${size ? ` · ${size.join('×')} m` : ''}${notes.length ? ` · ${notes.join(', ')}` : ''}`, tags: [type, ...extra, ...(kit ? (poly.kits[kit]?.title ?? '').split(/\s+/) : [])], path: `library/polyfork/${id}.glb`, fetch: `npm run library:polyfork -- ${id}`, from: 'polyfork' });
}
// polyfork kits: themed sets on one palette, one scale and a grid
for (const [id, k] of Object.entries(poly.kits)) {
  if (k.gone) continue;
  add({ id: `polyfork.kit.${id}`, kind: 'model-kit', title: `${k.title} (polyfork kit)`, summary: `${k.parts} low-poly parts on one palette and scale${k.complete ? '' : `, still filling up (${k.planned} planned)`} · load with src/shared/polyfork (catalog().kit('${k.title}')); cover library/polyfork/covers/${id}.jpg`, tags: ['kit', 'polyfork', 'low-poly', ...k.title.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)], path: 'knowledge/polyfork.json', fetch: `npm run library:polyfork -- --kit "${k.title}"`, from: 'polyfork' });
}

// 6. Rigged and animated characters and creatures in the downloaded library (library/catalog.json),
// kept as knowledge/characters.json so a fresh clone can search them before the library is fetched.
const CHARACTERS = 'knowledge/characters.json';
const catalogFile = path.join(ROOT, 'library/catalog.json');
if (existsSync(catalogFile)) {
  const catalog = JSON.parse(readFileSync(catalogFile, 'utf8'));
  const short = (license) => (/^CC0/.test(license) ? 'CC0' : /CC-BY-SA/.test(license) ? 'CC-BY-SA' : /CC-BY/.test(license) ? 'CC-BY' : /Mixamo/.test(license) ? 'Mixamo' : String(license).split(' ')[0]);
  const models = catalog.models
    .filter((m) => (m.category === 'character' || m.category === 'creature' || m.source === 'rigged') && (m.rigged || m.animations?.length) && m.source !== 'polyhaven' && !/chromatic-chaos|\/props\//.test(m.id))
    .map((m) => {
      const clips = m.rig && catalog.rigs?.[m.rig] ? catalog.rigs[m.rig].clips.map((c) => c.name) : m.animations ?? [];
      return [m.id, m.name, m.category, m.source, m.pack, m.triangles, m.rigged ? 1 : 0, m.rig ?? '', clips.length, clips.slice(0, 24).join(', '), short(m.license), (m.tags ?? []).slice(0, 10).join(' '), m.file];
    });
  const hdris = (catalog.hdris ?? []).map((h) => [h.id, h.name, h.file, short(h.license)]);
  writeFileSync(path.join(ROOT, CHARACTERS), `${JSON.stringify({ note: 'Generated by npm run kb:build from library/catalog.json. Load notes: knowledge/assets-guide.md.', columns: ['id', 'name', 'category', 'source', 'pack', 'triangles', 'rigged', 'rig', 'clipCount', 'clips', 'licence', 'tags', 'file'], models, hdris })}\n`);
}
if (existsSync(path.join(ROOT, CHARACTERS))) {
  const { models, hdris } = read(CHARACTERS);
  for (const [id, name, category, source, pack, triangles, rigged, rig, clipCount, clips, licence, tags, file] of models) {
    add({
      id: `model.lib.${id}`,
      kind: 'model',
      title: `${name} (${pack})`,
      summary: `${rigged ? 'Rigged' : 'Animated, not skinned'} ${category} · ${triangles} triangles · ${clipCount ? `${clipCount} clips${rig ? ` (shared ${rig} rig)` : ''}: ${clips.split(', ').slice(0, 10).join(', ')}` : 'no clips (retarget some — see knowledge/assets-guide.md)'} · ${licence}`,
      tags: [category, rigged ? 'rigged' : 'morph', clipCount ? 'animated' : 'static', source, ...String(pack).toLowerCase().split(/\s+/), ...String(name).toLowerCase().split(/[\s_()-]+/), ...tags.split(' ')],
      path: `library/${file}`,
      guide: 'knowledge/assets-guide.md',
      ...(source === 'rigged' ? { fetch: 'npm run library:fetch -- --sources rigged' } : {}),
      from: 'library'
    });
  }
  for (const [id, name, file, licence] of hdris) add({ id: `hdri.${id}`, kind: 'hdri', title: `HDRI: ${name}`, summary: `Image-based light for characters and scenes (Poly Haven, ${licence}). File: library/${file}; load with HDRLoader + PMREMGenerator.`, tags: ['hdri', 'environment', 'lighting', ...name.split(' ')], path: 'knowledge/assets-guide.md', from: 'library' });
}

const seen = new Set();
const unique = records.filter((r) => r.id && !seen.has(r.id) && seen.add(r.id));
writeFileSync(path.join(ROOT, 'knowledge/index.json'), `${JSON.stringify(unique)}\n`);
const kinds = {};
for (const r of unique) kinds[r.kind] = (kinds[r.kind] ?? 0) + 1;
console.log(`${unique.length} records`, kinds);
