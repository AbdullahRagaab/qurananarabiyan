// Builds the offline Hadith section data from the HadeethEnc.com public API.
// Terms of HadeethEnc.com: the text is republished without any modification, and the
// publisher and the source (HadeethEnc.com) are credited. Nothing here edits a single
// letter of the Arabic text: it only selects fields and groups them into files.
//
// Output (frontend/public/hadith/v1/):
//   meta.json          roots with counts, build date, source
//   r/<rootId>.json    full records for one root (+ its subcategories)
//   s.json             compact search index: [id, rootId, title, grade, normalized text]
//
// Usage: node scripts/build-hadith.mjs
import { writeFile, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const API = 'https://hadeethenc.com/api/v1';
const LANG = 'ar';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'hadith', 'v1');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getJson(url, tries = 4) {
  for (let i = 1; i <= tries; i++) {
    try {
      const r = await fetch(url, { headers: { 'accept-language': 'ar' } });
      if (!r.ok) throw new Error(`HTTP ${r.status} ${url}`);
      return await r.json();
    } catch (e) {
      if (i === tries) throw e;
      await sleep(600 * i);
    }
  }
}

// Arabic normalization for search only. Display text is never touched.
function normalize(s) {
  return String(s || '')
    .replace(/[\u064B-\u0652\u0670\u0640\u06D6-\u06ED]/g, '') // tashkeel, tatweel, waqf marks
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[^\u0621-\u064Aa-zA-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

const cats = await getJson(`${API}/categories/list/?language=${LANG}`);
const roots = cats.filter((c) => !c.parent_id);
console.log(`categories: ${cats.length}, roots: ${roots.length}`);

// ids per root (the list endpoint returns everything under the root, subcategories included)
const byRoot = new Map();
for (const root of roots) {
  const d = await getJson(`${API}/hadeeths/list/?language=${LANG}&category_id=${root.id}&page=1&per_page=2000`);
  const ids = (d.data || []).map((x) => String(x.id));
  byRoot.set(root.id, ids);
  console.log(`  root ${root.id} ${root.title}: ${ids.length}`);
}

// all ids, deduped, with the roots each belongs to
const rootOf = new Map();
for (const [rid, ids] of byRoot) for (const id of ids) if (!rootOf.has(id)) rootOf.set(id, rid);
const allIds = [...rootOf.keys()];
console.log(`unique hadiths: ${allIds.length}`);

// full records, batched
const records = new Map();
for (let i = 0; i < allIds.length; i += 40) {
  const batch = allIds.slice(i, i + 40);
  const d = await getJson(`${API}/hadeeths/multiple/?ids=${batch.join(',')}&language=${LANG}`);
  for (const rec of d) records.set(String(rec.id), rec);
  process.stdout.write(`\rfetched ${Math.min(i + 40, allIds.length)}/${allIds.length}`);
  await sleep(120);
}
console.log('');

// keep only the Arabic fields we show; drop the 60-language `translations` array
function trim(rec) {
  const o = {
    id: String(rec.id),
    title: rec.title || '',
    hadeeth: rec.hadeeth || '',
    attribution: rec.attribution || '',
    grade: rec.grade || '',
    explanation: rec.explanation || '',
    hints: Array.isArray(rec.hints) ? rec.hints : [],
    categories: (rec.categories || []).map(String),
    words_meanings: Array.isArray(rec.words_meanings) ? rec.words_meanings : [],
    reference: rec.reference || '',
  };
  return o;
}

await mkdir(join(ROOT, 'r'), { recursive: true });

const searchRows = [];
const meta = {
  source: 'HadeethEnc.com',
  source_url: 'https://hadeethenc.com',
  api: `${API}/`,
  language: LANG,
  built: new Date().toISOString().slice(0, 10),
  roots: [],
  counts: {},
};

for (const root of roots) {
  const ids = byRoot.get(root.id);
  const items = [];
  for (const id of ids) {
    const rec = records.get(id);
    if (!rec) continue;
    items.push(trim(rec));
    const seenKey = `${id}`;
    if (!searchRows.some((r) => r[0] === seenKey)) {
      searchRows.push([id, String(root.id), rec.title || '', rec.grade || '', normalize(`${rec.title || ''} ${rec.hadeeth || ''}`)]);
    }
  }
  const subs = cats
    .filter((c) => c.parent_id === root.id)
    .map((c) => ({ id: String(c.id), title: c.title, count: Number(c.hadeeths_count) || 0 }));
  const payload = {
    root: { id: String(root.id), title: root.title },
    cats: subs,
    items,
  };
  const file = join(ROOT, 'r', `${root.id}.json`);
  await writeFile(file, JSON.stringify(payload));
  meta.roots.push({ id: String(root.id), title: root.title, count: items.length, file: `/hadith/v1/r/${root.id}.json` });
  meta.counts[root.id] = items.length;
  console.log(`wrote ${file}: ${items.length} hadiths, ${subs.length} subcategories`);
}

await writeFile(join(ROOT, 's.json'), JSON.stringify(searchRows));
await writeFile(join(ROOT, 'meta.json'), JSON.stringify(meta, null, 1));

const total = meta.roots.reduce((a, r) => a + r.count, 0);
console.log(`done: ${total} records across ${meta.roots.length} roots, ${searchRows.length} search rows`);
