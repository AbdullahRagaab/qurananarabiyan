// The printed page of the mushaf: which words sit on which of the fifteen lines, where each
// page begins and ends, and which surah bands and basmalas it carries. Built by
// scripts/build-mushaf-pages.mjs from the Quran.com API (KFGQPC Uthmani text, Madani layout,
// 604 pages), and stored as one static file so the page view works with no network.
const URL = '/quran/mushaf-pages.json';
const LAST_PAGE_KEY = 'qa-mushaf-page-last';

let cache = null;
let pending = null;

export function hasMushafPages() {
  return !!cache;
}

// Fetched once per session. The service worker keeps the file on the device, so the second
// open is instant and works offline.
export function loadMushafPages() {
  if (cache) return Promise.resolve(cache);
  if (pending) return pending;
  pending = fetch(URL)
    .then((r) => { if (!r.ok) throw new Error('pages'); return r.json(); })
    .then((d) => { cache = index(d); pending = null; return cache; })
    .catch((e) => { pending = null; throw e; });
  return pending;
}

export async function mushafPagesSaved() {
  if (!('caches' in window)) return hasMushafPages();
  return !!(await caches.match(URL));
}

const key = (v) => {
  const [s, a] = String(v).split(':').map(Number);
  return s * 1000 + a;
};

function index(d) {
  const pages = d.pages;
  return {
    total: pages.length,
    lines: d.lines,
    basmala: d.basmala,
    page(n) {
      return pages[n - 1] || null;
    },
    // The page an ayah is printed on: the last page whose first word is at or before it.
    pageOf(surah, ayah) {
      const k = surah * 1000 + ayah;
      let lo = 0;
      let hi = pages.length - 1;
      let best = 0;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (key(pages[mid].first) <= k) { best = mid; lo = mid + 1; } else hi = mid - 1;
      }
      return best + 1;
    },
    // [{ juz, page, surah, ayah }] for the thirty ajza.
    juzStarts() {
      const out = [];
      for (let i = 0; i < pages.length; i += 1) {
        if (i === 0 || pages[i].juz !== pages[i - 1].juz) {
          const [s, a] = pages[i].first.split(':').map(Number);
          out.push({ juz: pages[i].juz, page: pages[i].n, surah: s, ayah: a });
        }
      }
      return out;
    },
    surah(id) {
      const row = d.surahs[id - 1];
      return row ? { i: row[0], name: row[1], place: row[2], ayahs: row[3] } : null;
    },
    // The surahs printed on a page, in the order they appear.
    surahsOn(pg) {
      const out = [Number(pg.first.split(':')[0])];
      for (const h of pg.heads || []) if (!out.includes(h.s)) out.push(h.s);
      return out;
    },
  };
}

// The page the reader stopped on, on this device.
export function getLastPage() {
  try {
    const n = Number(localStorage.getItem(LAST_PAGE_KEY));
    return Number.isFinite(n) && n >= 1 && n <= 604 ? n : null;
  } catch (e) {
    return null;
  }
}

export function setLastPage(n) {
  try { localStorage.setItem(LAST_PAGE_KEY, String(n)); } catch (e) { /* private mode */ }
}

// The printed page with its own font: the QCF v2 layout gives, for every page, which glyphs sit
// on each of the fifteen lines. Same pages as above, but each word is the code the King Fahd
// Complex font for that page draws, so the page is set in the print's own letters.
const V2_URL = '/quran/mushaf-pages-v2.json';
let v2cache = null;
let v2pending = null;

export function loadMushafPagesV2() {
  if (v2cache) return Promise.resolve(v2cache);
  if (v2pending) return v2pending;
  v2pending = fetch(V2_URL)
    .then((r) => { if (!r.ok) throw new Error('pages-v2'); return r.json(); })
    .then((d) => {
      v2cache = { total: d.pages.length, page: (n) => d.pages[n - 1] || null };
      v2pending = null;
      return v2cache;
    })
    .catch((e) => { v2pending = null; throw e; });
  return v2pending;
}

export async function mushafPagesV2Saved() {
  if (!('caches' in window)) return !!v2cache;
  return !!(await caches.match(V2_URL));
}
