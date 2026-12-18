// Builds the 15-line Madani mushaf page layout used by the page view (/mushaf/page/:n).
//
// The app stores the Quran verse by verse, so it knows nothing about how the printed
// mushaf breaks those verses into 604 pages of 15 lines. This script asks the Quran.com
// API for every page's words together with the line each word sits on, and writes one
// static file the app can cache offline.
//
// Output (frontend/public/quran/mushaf-pages.json):
//   { v, source, lines, pages: [ { n, juz, hizb, first, last, heads?, lines } ] }
//     n       page number, 1..604
//     juz     juz the page starts in, hizb the hizb it starts in
//     first   "surah:ayah" of the page's first word, last of its last word
//     heads   where a surah begins on this page: l = the line it begins on,
//             s = surah number, b = basmala: 0 none (Al-Fatiha has it as verse 1,
//             At-Tawbah has none), 1 on the same line as the surah band, 2 on its own line
//     lines   [lineNumber, text] for the lines that carry words; an ayah end is written
//             {surah:ayah} inside the text, so the app can make it tappable
//
// The Arabic text is the Uthmani text exactly as the API returns it; nothing here edits
// a letter of it. The API is only asked for the words and their line numbers.
//
// Usage: node scripts/build-mushaf-pages.mjs [--cache DIR]
import { writeFile, mkdir, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const API = 'https://api.quran.com/api/v4';
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'quran', 'mushaf-pages.json');
const LINES = 15;
const PAGES = 604;

const cacheArg = process.argv.indexOf('--cache');
const CACHE = cacheArg !== -1 ? process.argv[cacheArg + 1] : null;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getJson(url, tries = 4) {
  for (let i = 1; i <= tries; i += 1) {
    try {
      const r = await fetch(url, { headers: { accept: 'application/json' } });
      if (!r.ok) throw new Error(`HTTP ${r.status} ${url}`);
      return await r.json();
    } catch (e) {
      if (i === tries) throw e;
      await sleep(700 * i);
    }
  }
  return null;
}

// One page's verses with the line number of every word. Cached on disk when --cache is
// given, so a rebuild does not ask the API again for a page it already has.
async function pageData(n) {
  const file = CACHE ? join(CACHE, `${n}.json`) : null;
  if (file && existsSync(file)) return JSON.parse(await readFile(file, 'utf8'));
  const data = await getJson(`${API}/verses/by_page/${n}?words=true&word_fields=text_uthmani,line_number&per_page=50&fields=text_uthmani`);
  if (!data?.verses?.length) throw new Error(`page ${n}: no verses`);
  if (file) {
    await mkdir(CACHE, { recursive: true });
    await writeFile(file, JSON.stringify(data));
  }
  await sleep(120);
  return data;
}

const chapters = (await getJson(`${API}/chapters?language=ar`)).chapters;
const surahName = (s) => chapters[s - 1].name_arabic;

const pages = [];
for (let n = 1; n <= PAGES; n += 1) {
  const data = await pageData(n);
  const byLine = new Map();
  for (const v of data.verses) {
    for (const w of v.words) {
      if (!byLine.has(w.line_number)) byLine.set(w.line_number, []);
      byLine.get(w.line_number).push(w.char_type_name === 'end' ? `{${v.verse_key}}` : w.text_uthmani);
    }
  }
  const lineNos = [...byLine.keys()].sort((a, b) => a - b);
  const lines = lineNos.map((l) => [l, byLine.get(l).join(' ').replace(/\s+/g, ' ').trim()]);

  // A surah begins on this page when its first verse is here (Al-Fatiha's is verse 1 too).
  const starts = data.verses.filter((v) => v.verse_number === 1).map((v) => Number(v.verse_key.split(':')[0]));
  const heads = [];
  for (const s of starts) {
    const first = s === 1 ? 2 : data.verses.find((v) => v.verse_key === `${s}:1`).words[0].line_number;
    // The lines the printer gave to the surah band and its basmala: everything above the
    // first word of the surah that carries no word of its own.
    let prev = 0;
    for (const l of lineNos) if (l < first) prev = l;
    const gap = first - prev - 1;
    if (gap < 0 || gap > 2) throw new Error(`page ${n} surah ${s}: unexpected gap ${gap}`);
    const basmala = s === 1 || s === 9 ? 0 : (gap >= 2 ? 2 : 1);
    heads.push({ l: gap === 2 ? prev + 1 : Math.max(1, first - 1), s, b: basmala });
  }

  const firstVerse = data.verses[0];
  const lastVerse = data.verses[data.verses.length - 1];
  pages.push({
    n,
    juz: firstVerse.juz_number,
    hizb: firstVerse.hizb_number,
    first: firstVerse.verse_key,
    last: lastVerse.verse_key,
    ...(heads.length ? { heads } : {}),
    lines,
  });
  if (n % 100 === 0) console.log(`page ${n}/${PAGES}`);
}

// The basmala line is printed by the page itself, not stored as a verse, so it is taken
// from Al-Fatiha's first verse (1:1) in the same text the pages use.
const basmala = (await pageData(1)).verses[0].words
  .filter((w) => w.char_type_name !== 'end')
  .map((w) => w.text_uthmani)
  .join(' ')
  .trim();

const out = {
  v: 1,
  source: 'Quran.com API v4 - KFGQPC Uthmani Hafs text, Madani 604-page layout, 15 lines per page',
  basmala,
  lines: LINES,
  surahs: chapters.map((c) => [c.id, c.name_arabic, c.revelation_place === 'makkah' ? 'makkah' : 'madinah', c.verses_count]),
  pages,
};
await writeFile(OUT, JSON.stringify(out));
console.log(`wrote ${OUT}: ${pages.length} pages, ${surahName(1)}..${surahName(114)}`);
