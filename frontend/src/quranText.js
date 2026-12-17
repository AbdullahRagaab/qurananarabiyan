// The Quran text itself: one unmodified Tanzil file (Uthmani), plus the surah list. It is
// fetched once per session and kept in memory, and the service worker stores it on the device,
// so every reader screen (the verse view, the tafsir view and the 15-line page view) reads the
// same text from one place instead of each fetching its own copy.
export const TEXT_URL = '/quran/quran-uthmani.txt';
export const META_URL = '/quran/surahs.json';
export const TOTAL_BYTES = 1370878; // size of the text file, for the progress counter
export const mb = (b) => (b / 1048576).toFixed(2);

let cache = null;

export function hasQuran() {
  return !!cache;
}

export async function loadQuran() {
  if (cache) return cache;
  const [txt, meta] = await Promise.all([
    fetch(TEXT_URL).then((r) => { if (!r.ok) throw new Error('x'); return r.text(); }),
    fetch(META_URL).then((r) => { if (!r.ok) throw new Error('x'); return r.json(); }),
  ]);
  const verses = {};
  for (const line of txt.split('\n')) {
    if (!line || line.startsWith('#')) continue;
    const p = line.split('|');
    if (p.length < 3) continue;
    (verses[p[0]] ||= []).push({ n: Number(p[1]), t: p.slice(2).join('|').trim() });
  }
  cache = { meta, verses };
  return cache;
}

// Checks that BOTH files are really stored on the device (not just fetched) and that the text
// is whole. Null when something is missing.
export async function savedQuran() {
  if (!('caches' in window)) return null;
  const [a, b] = await Promise.all([caches.match(TEXT_URL), caches.match(META_URL)]);
  if (!a || !b) return null;
  const txt = await a.clone().text();
  let ayas = 0;
  const surahs = new Set();
  for (const line of txt.split('\n')) {
    if (!line || line.startsWith('#')) continue;
    const p = line.split('|');
    if (p.length >= 3) { ayas++; surahs.add(p[0]); }
  }
  return ayas === 6236 && surahs.size === 114 ? { ayas, surahs: surahs.size } : null;
}
