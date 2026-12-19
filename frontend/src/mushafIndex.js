// What the mushaf tools need beyond the text itself: where each page and each juz begins,
// the bookmark and the last-read position, and a search that ignores the diacritics the
// Uthmani text carries so a plain word finds its verse.
const PAGES_URL = '/quran/pages.json';

// A juz starts at the top of one of the 604 pages of the mushaf; these are those pages.
// The page list itself then gives the exact surah and ayah, so nothing here is guessed.
const JUZ_PAGES = [
  1, 22, 42, 62, 82, 102, 121, 142, 162, 182, 201, 222, 242, 262, 282, 302,
  322, 342, 362, 382, 402, 422, 442, 462, 482, 502, 522, 542, 562, 582,
];

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
export const arNum = (n) => String(n).replace(/\d/g, (d) => AR_DIGITS[d]);

let pagesCache = null;
export function loadPages() {
  if (pagesCache) return pagesCache;
  pagesCache = fetch(PAGES_URL)
    .then((r) => { if (!r.ok) throw new Error('pages'); return r.json(); })
    .catch(() => { pagesCache = null; return null; });
  return pagesCache;
}

// [{ juz, page, surah, ayah }] for the thirty ajza.
export const juzList = (pages) => JUZ_PAGES.map((page, i) => {
  const [surah, ayah] = pages[page - 1] || [1, 1];
  return { juz: i + 1, page, surah, ayah };
});

// The page an ayah sits on: the last page whose first verse is at or before it.
export function pageOf(pages, surah, ayah) {
  let lo = 0;
  let hi = pages.length - 1;
  let best = 0;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const [s, a] = pages[mid];
    if (s < surah || (s === surah && a <= ayah)) { best = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return best + 1;
}

// --- the bookmark and the last-read place, on this device -------------------
const BOOKMARK_KEY = 'qa-mushaf-bookmark';
const LAST_KEY = 'qa-mushaf-last';
const read = (key) => { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; } };
const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode */ } };

export const getBookmark = () => read(BOOKMARK_KEY);
export const saveBookmark = (place) => {
  write(BOOKMARK_KEY, { ...place, at: Date.now() });
  return getBookmark();
};
export const getLastRead = () => read(LAST_KEY);
export const setLastRead = (place) => write(LAST_KEY, { ...place, at: Date.now() });

// The view he was reading in, so /mushaf reopens it the same way: the printed page or the
// scrolling reader. Kept beside the place, on this device.
const MODE_KEY = 'qa-mushaf-mode';
export const getMushafMode = () => {
  try { return localStorage.getItem(MODE_KEY) || ''; } catch (e) { return ''; }
};
export const setMushafMode = (mode) => {
  try { localStorage.setItem(MODE_KEY, mode); } catch (e) { /* private mode */ }
};

// --- search ---------------------------------------------------------------
// The Uthmani text writes some letters as small marks and spells some words differently
// from how people type them, so each verse is held in two plain forms (with and without
// the small alef) and the query is tried in both, plus the common ة/و spelling of a final
// alef. Harakat, tanween, shadda, sukun and the tatweel are dropped on both sides.
const MARKS = /[\u0610-\u061A\u064B-\u065F\u06D6-\u06ED\u0640]/;
const ALEF_MARK = '\u0670';
const FOLD = { 'أ': 'ا', 'إ': 'ا', 'آ': 'ا', 'ٱ': 'ا', 'ى': 'ي', 'ة': 'ه', 'ؤ': 'و', 'ئ': 'ي' };

// One plain form of a text, with the index of every kept letter so a match can be pointed
// back at the original spelling.
function plainForm(text, withAlef) {
  let out = '';
  let prev = '';
  const map = [];
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === ALEF_MARK) {
      if (withAlef && prev !== 'و') { out += 'ا'; map.push(i); prev = 'ا'; }
      continue;
    }
    if (MARKS.test(ch)) continue;
    const f = FOLD[ch] || ch;
    if (f === 'ا' && prev === 'و') { prev = f; continue; } // a waw already carries the alef
    out += f; map.push(i); prev = f;
  }
  return { out, map };
}

const queryForms = (query) => {
  const set = new Set();
  for (const withAlef of [false, true]) {
    const form = plainForm(query.trim(), withAlef).out;
    set.add(form);
    set.add(form.replace(/اه/g, 'وه'));
  }
  return [...set].filter((s) => s.length >= 2);
};

// One pass over the whole mushaf, done the first time the search panel opens.
export function buildCorpus(data) {
  const rows = [];
  for (const meta of data.meta) {
    const verses = data.verses[String(meta.i)] || [];
    for (const v of verses) {
      rows.push({
        surah: meta.i,
        surahName: meta.name,
        ayah: v.n,
        text: v.t,
        forms: [plainForm(v.t, false).out, plainForm(v.t, true).out],
      });
    }
  }
  return rows;
}

export function searchCorpus(corpus, query, limit = 60) {
  const forms = queryForms(query);
  if (!forms.length) return { total: 0, hits: [] };
  const hits = [];
  let total = 0;
  for (const row of corpus) {
    let found = null;
    for (const form of forms) {
      for (let f = 0; f < row.forms.length; f += 1) {
        const at = row.forms[f].indexOf(form);
        if (at !== -1) { found = { at, len: form.length, form: f }; break; }
      }
      if (found) break;
    }
    if (!found) continue;
    total += 1;
    if (hits.length < limit) hits.push({ ...row, ...found });
  }
  return { total, hits };
}

// The verse around the match, in its original spelling.
export function makeSnippet(row, at, len, form = 0, context = 55) {
  const { map } = plainForm(row.text, form === 1);
  const start = map[at] ?? 0;
  const end = (map[at + len - 1] ?? start) + 1;
  const from = Math.max(0, start - context);
  const to = Math.min(row.text.length, end + context);
  return {
    before: (from > 0 ? '… ' : '') + row.text.slice(from, start),
    hit: row.text.slice(start, end),
    after: row.text.slice(end, to) + (to < row.text.length ? ' …' : ''),
  };
}

// A link that opens the app at one ayah.
export const ayahUrl = (surah, ayah) => `${window.location.origin}/mushaf/${surah}?ayah=${ayah}`;
