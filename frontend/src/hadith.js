// Data access for the Hadith section. The files under /hadith/v1 are built by
// scripts/build-hadith.mjs from the HadeethEnc.com public API, and the Arabic text in
// them is unmodified. The service worker caches every file after the first read, so
// the whole section works offline once opened (or after the one-time download button).
const BASE = '/hadith/v1';

let metaPromise = null;
let searchPromise = null;
const roots = new Map();

export function loadMeta() {
  if (!metaPromise) {
    metaPromise = fetch(`${BASE}/meta.json`).then((r) => {
      if (!r.ok) throw new Error('meta');
      return r.json();
    });
    metaPromise.catch(() => { metaPromise = null; });
  }
  return metaPromise;
}

export function loadRoot(id) {
  if (!roots.has(id)) {
    const p = fetch(`${BASE}/r/${id}.json`).then((r) => {
      if (!r.ok) throw new Error('root');
      return r.json();
    });
    p.catch(() => roots.delete(id));
    roots.set(id, p);
  }
  return roots.get(id);
}

export function loadSearch() {
  if (!searchPromise) {
    searchPromise = fetch(`${BASE}/s.json`).then((r) => {
      if (!r.ok) throw new Error('search');
      return r.json();
    });
    searchPromise.catch(() => { searchPromise = null; });
  }
  return searchPromise;
}

// Arabic-insensitive matching, same rules the build script used for the index.
export function normalizeAr(s) {
  return String(s || '')
    .replace(/[\u064B-\u0652\u0670\u0640\u06D6-\u06ED]/g, '')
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

// A record plus the root it was published under, for deep links into /hadith/h/:id.
export async function findRecord(id) {
  for (const [rootId, p] of roots) {
    const data = await p.catch(() => null);
    const hit = data && data.items.find((x) => x.id === String(id));
    if (hit) return { record: hit, rootId };
  }
  // Offline: the search index may not be cached yet, so fall back to the root files
  // that are already cached (meta.json is small and comes with the section).
  const rows = await loadSearch().catch(() => null);
  if (rows) {
    const row = rows.find((r) => r[0] === String(id));
    if (!row) return null;
    const data = await loadRoot(row[1]);
    const record = data.items.find((x) => x.id === String(id));
    return record ? { record, rootId: row[1] } : null;
  }
  const meta = await loadMeta().catch(() => null);
  for (const root of (meta && meta.roots) || []) {
    const data = await loadRoot(root.id).catch(() => null);
    const hit = data && data.items.find((x) => x.id === String(id));
    if (hit) return { record: hit, rootId: root.id };
  }
  return null;
}

export function hadithUrl(id) {
  return `https://hadeethenc.com/ar/browse/hadeeth/${id}`;
}
