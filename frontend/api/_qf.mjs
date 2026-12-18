// Quran Foundation content, server side only. The client secret lives in the Vercel project's
// environment and never leaves this function: the browser asks us for a page, we ask them.
const TOKEN_URL = 'https://oauth2.quran.foundation/oauth2/token';
const API = 'https://apis.quran.foundation/content/api/v4';
const CLIENT_ID = process.env.QF_CLIENT_ID;
const CLIENT_SECRET = process.env.QF_CLIENT_SECRET;

let token = null; // { value, expiresAt }

export async function getToken() {
  const now = Date.now();
  if (token && token.expiresAt - now > 60_000) return token.value;
  const body = new URLSearchParams({
    grant_type: 'client_credentials',
    scope: 'content.quran.read',
  });
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      authorization: 'Basic ' + Buffer.from(`${CLIENT_ID}:${CLIENT_SECRET}`).toString('base64'),
    },
    body,
  });
  if (!res.ok) throw new Error(`token ${res.status}`);
  const d = await res.json();
  token = { value: d.access_token, expiresAt: now + (d.expires_in || 3600) * 1000 };
  return token.value;
}

export async function qf(path) {
  const t = await getToken();
  const res = await fetch(`${API}${path}`, {
    headers: { 'x-auth-token': t, 'x-client-id': CLIENT_ID, accept: 'application/json' },
  });
  if (!res.ok) throw new Error(`content ${res.status} ${path}`);
  return res.json();
}

// One page of the mushaf, assembled from the words themselves.
//
// The per-page response also carries the verses that spill over the page break, and they arrive
// with the line numbers of the page they belong to, not of the page that returned them. So we ask
// for the page and its neighbours, keep every word whose own page_number is the page we want, and
// then place each surah's band on the line immediately above that surah's first word.
export async function pageData(n) {
  const want = [];
  for (const p of [n - 1, n, n + 1]) if (p >= 1 && p <= 604) want.push(p);
  const pages = await Promise.all(want.map((p) => qf(`/verses/by_page/${p}?words=true&word_fields=code_v2,line_number&per_page=50`)));
  return assemblePage(n, pages);
}

// The pure part: given the responses for a page and its neighbours, build that page.
export function assemblePage(n, pages) {
  const words = [];
  const seen = new Set();
  for (const d of pages) {
    for (const v of d.verses || []) {
      for (const w of v.words || []) {
        if ((w.page_number || 0) !== n) continue;
        const k = `${v.verse_key}:${w.position}`;
        if (seen.has(k)) continue;
        seen.add(k);
        words.push({ verse: v.verse_key, pos: w.position, line: w.line_number, code: w.code_v2 });
      }
    }
  }
  words.sort((a, b) => {
    const [as, aa] = a.verse.split(':').map(Number);
    const [bs, ba] = b.verse.split(':').map(Number);
    return as - bs || aa - ba || a.pos - b.pos;
  });
  const lines = new Map();
  for (const w of words) {
    if (!lines.has(w.line)) lines.set(w.line, []);
    const runs = lines.get(w.line);
    const last = runs[runs.length - 1];
    if (last && last[0] === w.verse) last[1] += w.code;
    else runs.push([w.verse, w.code]);
  }
  const starts = words
    .filter((w) => w.verse.split(':')[1] === '1' && w.pos === 1)
    .map((w) => ({ s: Number(w.verse.split(':')[0]), line: w.line }));
  const reserved = [];
  for (let l = 1; l <= 15; l += 1) if (!lines.has(l)) reserved.push(l);
  const heads = [];
  let ri = 0;
  for (const st of starts) {
    const b = st.s === 1 || st.s === 9 ? 0 : 2;
    const bandLine = reserved[ri];
    if (bandLine === undefined || bandLine >= st.line) { heads.push({ l: st.line, s: st.s, b: 1 }); continue; }
    const nextLine = reserved[ri + 1];
    const bHere = b === 2 && nextLine !== undefined && nextLine < st.line ? 2 : 0;
    heads.push({ l: bandLine, s: st.s, b: bHere });
    ri += bHere === 2 ? 2 : 1;
  }
  return {
    n,
    first: words.length ? words[0].verse : null,
    heads,
    lines: [...lines.entries()].sort((a, b) => a[0] - b[0]),
  };
}
