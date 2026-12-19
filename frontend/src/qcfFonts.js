// The King Fahd Complex page fonts, one file per page of the mushaf. A page's font is fetched
// when that page is opened and kept by the browser (the CDN serves it immutable for a year), so a
// reader pays about 150 KB for the page in front of them and nothing for the other 603.
//
// The whole book is 93.2 MB, which is why it is only ever fetched if the reader asks for it, one
// page at a time, with the size shown before it starts.
const BASE = 'https://static.qurancdn.com/fonts/quran/hafs/v2/woff2';
export const TOTAL = 604;
export const FONT_CACHE = 'qa-qcf-fonts-v1';
const SIZES_URL = '/quran/qcf-font-sizes.json';

export const fontFamily = (n) => `QCF-P${n}`;

// The basmala above a surah is not part of any page's glyph set: each page font carries only the
// words printed on that page, and a page whose surah starts at its foot has no basmala in it at
// all. Page 1's font carries the print's basmala at U+FC41..U+FC44 (U+FC45 is the ayah-1
// medallion), and the printed mushaf draws that one piece above every surah, so it is set from
// page 1's font on every page.
export const BISMA_FONT = 'QCF-Bis';
export const BISMA_CODES = String.fromCharCode(0xfc41, 0xfc42, 0xfc43, 0xfc44);
export function ensureBasmalaFont() {
  const id = 'qcf-face-bis';
  if (!document.getElementById(id)) {
    const st = document.createElement('style');
    st.id = id;
    st.textContent = `@font-face{font-family:'${BISMA_FONT}';src:url('${BASE}/p1.woff2') format('woff2');font-display:block;}`;
    document.head.appendChild(st);
  }
  if (!document.fonts) return Promise.resolve(false);
  return document.fonts.load(`40px '${BISMA_FONT}'`)
    .then(() => document.fonts.check(`40px '${BISMA_FONT}'`))
    .catch(() => false);
}
export const fontUrl = (n) => `${BASE}/p${n}.woff2`;

const pageOf = (url) => {
  const m = /\/p(\d+)\.woff2$/.exec(url || '');
  return m ? Number(m[1]) : 0;
};

let sizesPromise = null;
export function fontSizes() {
  if (!sizesPromise) {
    sizesPromise = fetch(SIZES_URL)
      .then((r) => (r.ok ? r.json() : { total: 0, pages: [] }))
      .catch(() => ({ total: 0, pages: [] }));
  }
  return sizesPromise;
}

// One @font-face per page, added the first time the page is opened and left in place after that.
export function ensureFont(n) {
  const id = 'qcf-face-' + n;
  if (!document.getElementById(id)) {
    const st = document.createElement('style');
    st.id = id;
    st.textContent = `@font-face{font-family:'${fontFamily(n)}';src:url('${fontUrl(n)}') format('woff2');font-display:block;}`;
    document.head.appendChild(st);
  }
  if (!document.fonts) return Promise.resolve(false);
  return document.fonts.load(`40px '${fontFamily(n)}'`)
    .then(() => document.fonts.check(`40px '${fontFamily(n)}'`))
    .catch(() => false);
}

// A page's face is dropped once the page is out of reach: the style element goes and the face is
// taken out of the document's font set, so the pages behind the reader do not pile up.
export function releaseFonts(keep) {
  const keepSet = keep instanceof Set ? keep : new Set(keep);
  for (const st of [...document.querySelectorAll('style[id^="qcf-face-"]')]) {
    const n = Number(st.id.slice('qcf-face-'.length));
    if (!n || keepSet.has(n)) continue;
    st.remove();
    if (!document.fonts) continue;
    const family = fontFamily(n);
    for (const face of [...document.fonts]) {
      if (face.family === family || face.family === `"${family}"`) {
        try { document.fonts.delete(face); } catch (e) { /* nothing to do */ }
      }
    }
  }
}

// What is really stored on this device, read from the cache itself, never from a flag.
export async function cachedPages() {
  if (!('caches' in window)) return [];
  try {
    const c = await caches.open(FONT_CACHE);
    const keys = await c.keys();
    return keys.map((k) => pageOf(k.url)).filter(Boolean).sort((a, b) => a - b);
  } catch (e) {
    return [];
  }
}

export async function cachedCount() {
  return (await cachedPages()).length;
}

export async function isPageCached(n) {
  if (!('caches' in window)) return false;
  try {
    const c = await caches.open(FONT_CACHE);
    return Boolean(await c.match(fontUrl(n)));
  } catch (e) {
    return false;
  }
}

// The explicit whole-book download: sequential pages, three at a time, reporting real counts and
// real bytes as they land. Nothing is written to the cache that did not come back from the CDN.
export async function downloadAll(onProgress, shouldStop) {
  const c = await caches.open(FONT_CACHE);
  const have = new Set((await c.keys()).map((k) => pageOf(k.url)).filter(Boolean));
  let done = 0;
  let bytes = 0;
  const queue = [];
  for (let n = 1; n <= TOTAL; n += 1) if (!have.has(n)) queue.push(n);
  const total = queue.length;
  onProgress({ done, total, bytes });
  const worker = async () => {
    for (;;) {
      if (shouldStop && shouldStop()) return;
      const n = queue.shift();
      if (!n) return;
      try {
        const res = await fetch(fontUrl(n), { cache: 'reload' });
        if (res.ok) {
          const buf = await res.clone().arrayBuffer();
          await c.put(fontUrl(n), res);
          bytes += buf.byteLength;
        }
      } catch (e) { /* a page that fails is simply not stored, and the count says so */ }
      done += 1;
      onProgress({ done, total, bytes });
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  return { done, total, bytes };
}
