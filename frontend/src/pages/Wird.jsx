import PageHeader from '../components/PageHeader';
import { useReadingFocus } from '../readingFocus';
import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { arNum } from '../prayer';
import { Skeleton } from '../components/Loading';

// The daily wird: two pages of the Quran a day, the same page order as the printed Mushaf.
// The page starts come from Tanzil's quran-data.xml (604 pages), the text is the same
// unmodified Tanzil file the reader uses, so this works offline like the rest of the Mushaf.
const TEXT_URL = '/quran/quran-uthmani.txt';
const META_URL = '/quran/surahs.json';
const PAGES_URL = '/quran/pages.json';

let cache = null;
function loadBase() {
  if (cache) return cache;
  cache = Promise.all([
    fetch(TEXT_URL).then((r) => { if (!r.ok) throw new Error('x'); return r.text(); }),
    fetch(META_URL).then((r) => { if (!r.ok) throw new Error('x'); return r.json(); }),
    fetch(PAGES_URL).then((r) => { if (!r.ok) throw new Error('x'); return r.json(); }),
  ]).then(([txt, meta, pages]) => {
    const verses = {};
    for (const line of txt.split('\n')) {
      if (!line || line.startsWith('#')) continue;
      const p = line.split('|');
      if (p.length < 3) continue;
      const s = Number(p[0]);
      (verses[s] ||= []).push({ n: Number(p[1]), t: p.slice(2).join('|').trim() });
    }
    return { meta, pages, verses };
  });
  cache.catch(() => { cache = null; });
  return cache;
}

function dayNumber(d = new Date()) {
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
}

export function todayPages() {
  const idx = dayNumber() * 2;
  const first = (idx % 604) + 1;
  const second = first === 604 ? 1 : first + 1;
  return [first, second];
}

export function todayKey() {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `qa_wird_${d.getFullYear()}-${mm}-${dd}`;
}

// الورد لا يتقدّم بالتقويم بل بما يُقرأ: صفحة البداية المحفوظة هي أول صفحة لم تُقرأ بعد،
// و«تم الورد» يقدّمها بعدد صفحات الورد. واليوم الذي يمرّ بلا قراءة يبقى دَينًا مسجَّلًا هنا،
// حتى يعرفه القارئ عند فتح الورد: كم يومًا فاته وكم صفحة عليه.
const OWED_KEY = 'qa_wird_owed';
const MARK_KEY = 'qa_wird_last';

function dayKey(d = new Date()) {
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

function shiftDay(key, delta) {
  const [y, m, d] = key.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d) + delta * 86400000);
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`;
}

const isMarked = (day) => {
  try { return localStorage.getItem(`qa_wird_${day}`) === '1'; } catch (e) { return false; }
};

// يُحسب عند فتح الورد: كل يوم مضى بعد آخر يوم رآه الورد ولم يُقرأ فيه ورد يزيد يومًا واحدًا.
export function wirdSync() {
  const today = dayKey();
  let last = null;
  try { last = localStorage.getItem(MARK_KEY); } catch (e) { last = null; }
  let owed = 0;
  try { owed = Math.max(0, Math.round(Number(localStorage.getItem(OWED_KEY) || 0)) || 0); } catch (e) { owed = 0; }
  if (!last) {
    try { localStorage.setItem(MARK_KEY, today); localStorage.setItem(OWED_KEY, '0'); } catch (e) { /* ignore */ }
    return 0;
  }
  if (last !== today) {
    if (!isMarked(last)) owed += 1;
    let cursor = shiftDay(last, 1);
    for (let i = 0; cursor < today && i < 4000; i += 1) {
      if (!isMarked(cursor)) owed += 1;
      cursor = shiftDay(cursor, 1);
    }
    try { localStorage.setItem(MARK_KEY, today); localStorage.setItem(OWED_KEY, String(owed)); } catch (e) { /* ignore */ }
  }
  return owed;
}

export function wirdOwed() {
  try { return Math.max(0, Math.round(Number(localStorage.getItem(OWED_KEY) || 0)) || 0); } catch (e) { return 0; }
}

// قراءة ورد واحد: تُقدَّم صفحة البداية بعدد صفحات الورد، ويُسدَّد يوم متأخر إن كان عليه دَين،
// وإلا سُجّل ورد اليوم. لا يتغيّر شيء بالتقويم.
export function completeWird() {
  const cfg = wirdConfig();
  const owed = wirdSync();
  const next = ((cfg.start - 1 + cfg.count) % 604) + 1;
  setWirdConfig({ start: next, count: cfg.count });
  if (owed > 0) {
    try { localStorage.setItem(OWED_KEY, String(owed - 1)); } catch (e) { /* ignore */ }
  } else {
    try { localStorage.setItem(todayKey(), '1'); } catch (e) { /* ignore */ }
  }
  return { start: next, count: cfg.count, owed: Math.max(0, owed - 1) };
}

function plural(n, one, two, few, many) {
  if (n === 1) return one;
  if (n === 2) return two;
  if (n >= 3 && n <= 10) return arNum(n) + ' ' + few;
  return arNum(n) + ' ' + many;
}

// السطر الذي يقول له ما عليه بلغة واضحة، ولا يظهر شيء إذا لم يكن عليه شيء.
export function wirdOwedLine(owed = wirdOwed(), count = wirdConfig().count) {
  if (!owed) return '';
  const days = plural(owed, 'يومًا واحدًا', 'يومين', 'أيام', 'يومًا');
  const pages = plural(owed * count, 'صفحة واحدة', 'صفحتان', 'صفحات', 'صفحة');
  return `أنت متأخر ${days}، وعليك ${pages}.`;
}

export function isWirdDone() {
  try { return localStorage.getItem(todayKey()) === '1'; } catch (e) { return false; }
}

export function setWirdDone(on) {
  try {
    if (on) localStorage.setItem(todayKey(), '1');
    else localStorage.removeItem(todayKey());
  } catch (e) {
    /* ignore */
  }
}

// كم صفحة يقرأ، ومن أي صفحة يبدأ: محفوظ على الجهاز حتى يغيّره، فورد الغد هو نفسه ما لم يضبط
// غيره. الافتراضي هو ما كان عليه الورد قبل هذا الضبط: صفحتان.
const CONFIG_KEY = 'qa_wird_config';
const DEFAULT_COUNT = 2;
export function wirdConfig() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(CONFIG_KEY) || 'null'); } catch (e) { saved = null; }
  const s = saved ? Number(saved.start) : NaN;
  const c = saved ? Number(saved.count) : NaN;
  const start = Number.isFinite(s) && s >= 1 && s <= 604 ? Math.round(s) : todayPages()[0];
  const count = Number.isFinite(c) && c >= 1 && c <= 20 ? Math.round(c) : DEFAULT_COUNT;
  return { start, count };
}
export function setWirdConfig(next) {
  try {
    localStorage.setItem(CONFIG_KEY, JSON.stringify({ start: Math.round(next.start), count: Math.round(next.count) }));
  } catch (e) {
    /* ignore */
  }
}
// صفحات ورد اليوم: من صفحة البداية التي اختارها، بعدد الصفحات التي اختارها، وتلتف حول المصحف.
export function wirdPagesNow() {
  const { start, count } = wirdConfig();
  const out = [];
  for (let i = 0; i < count; i += 1) out.push(((start - 1 + i) % 604) + 1);
  return out;
}

// Verses between the start of page p and the start of the next page.
function pageVerses(p, data) {
  const start = data.pages[p - 1];
  const end = p < data.pages.length ? data.pages[p] : null;
  const out = [];
  const lastSura = end ? end[0] : 114;
  for (let s = start[0]; s <= lastSura; s++) {
    const list = data.verses[s] || [];
    const from = s === start[0] ? start[1] : 1;
    const to = end && s === end[0] ? end[1] - 1 : list.length;
    const ayas = list.filter((v) => v.n >= from && v.n <= to);
    if (ayas.length) out.push({ sura: s, name: (data.meta.find((m) => m.i === s) || {}).name || '', ayas });
  }
  return out;
}

export function WirdCard() {
  const [cfg, setCfg] = useState(wirdConfig);
  const [done, setDone] = useState(() => { wirdSync(); return isWirdDone(); });
  const [owed, setOwed] = useState(wirdOwed);
  const pages = useMemo(() => {
    const out = [];
    for (let i = 0; i < cfg.count; i += 1) out.push(((cfg.start - 1 + i) % 604) + 1);
    return out;
  }, [cfg]);
  // النص كما هو مكتوب في الحقلين، لا الرقم بعد تصحيحه: وإلا امتلأ الحقل بالواحد عند محوه.
  const [draft, setDraft] = useState(() => ({ count: String(cfg.count), start: String(cfg.start) }));

  function toggle() {
    if (owed > 0) {
      const r = completeWird();
      setCfg({ start: r.start, count: r.count });
      setDraft({ count: String(r.count), start: String(r.start) });
      setOwed(r.owed);
      setDone(isWirdDone());
      return;
    }
    const next = !done;
    setDone(next);
    setWirdDone(next);
  }

  // Once the student ticks the daily wird the card leaves the home page for the rest of
  // the day. tomorrow has a new key, so it comes back with the next two pages.
  if (done) return null;

  return (
    <div className="card wird-card">
      <div className="hadith-row-head">
        <strong>ورد اليوم: {pages.length > 1 ? 'صفحة ' + arNum(pages[0]) + ' إلى ' + arNum(pages[pages.length - 1]) : 'صفحة ' + arNum(pages[0])}</strong>
        <Link className="btn small" to="/wird">اقرأ الورد</Link>
      </div>
      {owed > 0 && <p className="wird-owed">{wirdOwedLine(owed, cfg.count)}</p>}
      <label className="wird-check" style={{ marginTop: 8 }}>
        <input type="checkbox" checked={done} onChange={toggle} />
        ضع علامة بعد الانتهاء من القراءة
      </label>
    </div>
  );
}

// ورد اليوم يفتح على الصفحة المطبوعة عند صفحة البداية التي اختارها.
export function WirdEntry() {
  const [cfg] = useState(wirdConfig);
  return <Navigate to={`/wird/page/${cfg.start}`} replace />;
}

export default function Wird() {
  const [cfg, setCfg] = useState(wirdConfig);
  const pages = useMemo(() => {
    const out = [];
    for (let i = 0; i < cfg.count; i += 1) out.push(((cfg.start - 1 + i) % 604) + 1);
    return out;
  }, [cfg]);
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  const [done, setDone] = useState(isWirdDone);
  const [owed, setOwed] = useState(() => { wirdSync(); return wirdOwed(); });
  // النص كما هو مكتوب في الحقلين، لا الرقم بعد تصحيحه: وإلا امتلأ الحقل بالواحد عند محوه.
  const [draft, setDraft] = useState(() => ({ count: String(cfg.count), start: String(cfg.start) }));
  // The pages are the reading; the card above them carries the count, the start and the tick box.
  const onReadingTap = useReadingFocus(!!data);

  useEffect(() => {
    loadBase().then(setData).catch(() => setError(true));
    window.scrollTo(0, 0);
  }, []);

  const groups = useMemo(() => {
    if (!data) return [];
    return pages.map((p) => pageVerses(p, data));
  }, [data, pages]);

  function save(next) {
    const clean = {
      start: Math.min(604, Math.max(1, Math.round(Number(next.start) || 1))),
      count: Math.min(20, Math.max(1, Math.round(Number(next.count) || 1))),
    };
    setCfg(clean);
    setWirdConfig(clean);
    setDraft({ count: String(clean.count), start: String(clean.start) });
  }

  // الحقل يُكتب فيه كما يشاء: يمكن محوه وترك رقم ناقص، ولا يُصحَّح إلا عند الخروج منه.
  function commit(which, raw) {
    const max = which === 'count' ? 20 : 604;
    const n = Math.round(Number(raw));
    const value = Number.isFinite(n) && String(raw).trim() !== ''
      ? Math.min(max, Math.max(1, n))
      : cfg[which];
    save({ ...cfg, [which]: value });
  }

  function toggle() {
    if (owed > 0) {
      const r = completeWird();
      setCfg({ start: r.start, count: r.count });
      setDraft({ count: String(r.count), start: String(r.start) });
      setOwed(r.owed);
      setDone(isWirdDone());
      return;
    }
    const next = !done;
    setDone(next);
    setWirdDone(next);
  }

  return (
    <div className="layout">
      <PageHeader title={'ورد اليوم'} extra={[{ to: '/mushaf', label: 'المصحف' }]} />
      <main className="content" onClick={onReadingTap}>
        <div className="card qa-reading-hide">
          <h3 style={{ marginTop: 0 }}>
            {pages.length > 1
              ? 'صفحة ' + arNum(pages[0]) + ' إلى ' + arNum(pages[pages.length - 1])
              : 'صفحة ' + arNum(pages[0])}
            {' · '}{arNum(pages.length)} {pages.length === 1 ? 'صفحة' : 'صفحات'}
          </h3>
          <p className="muted small-note">وردك اليومي من المصحف، ويبقى كما ضبطته حتى تغيّره.</p>
          <div className="wird-config">
            <label>
              عدد الصفحات
              <input
                type="number"
                inputMode="numeric"
                min="1"
                max="20"
                value={draft.count}
                onChange={(e) => setDraft((d) => ({ ...d, count: e.target.value }))}
                onBlur={(e) => commit('count', e.target.value)}
              />
            </label>
            <label>
              ابدأ من صفحة
              <input
                type="number"
                inputMode="numeric"
                min="1"
                max="604"
                value={draft.start}
                onChange={(e) => setDraft((d) => ({ ...d, start: e.target.value }))}
                onBlur={(e) => commit('start', e.target.value)}
              />
            </label>
          </div>
          <label className="wird-check">
            <input type="checkbox" checked={done} onChange={toggle} />
            {done ? 'تم، أكملت ورد اليوم' : 'ضع علامة بعد الانتهاء من القراءة'}
          </label>
          {owed > 0 && <p className="wird-owed">{wirdOwedLine(owed, cfg.count)}</p>}
          {done && <p className="wird-done" style={{ marginTop: 8 }}>بارك الله فيك، ورد اليوم مكتمل.</p>}
        </div>

        {error && <div className="error">تعذّر تحميل نص المصحف. افتح الصفحة مرة وأنت متصل بالإنترنت.</div>}
        {!data && !error && <Skeleton variant="text" rows={2} lines={7} />}

        {data && groups.map((pageGroups, pi) => (
          <div className="card quran-page" key={pi} dir="rtl" lang="ar">
            <h3 className="quran-title" style={{ fontSize: 16 }}>صفحة {arNum(pages[pi])}</h3>
            {pageGroups.map((g) => (
              <div key={g.sura} style={{ marginBottom: 12 }}>
                <p className="quran-basmala" style={{ fontSize: 20, marginBottom: 2 }}>{g.name}</p>
                <p className="quran-text" style={{ fontSize: 24, lineHeight: 2.2 }}>
                  {g.ayas.map((v) => (
                    <span key={v.n}>{v.t} <span className="ayah-no">﴿{arNum(v.n)}﴾</span> </span>
                  ))}
                </p>
              </div>
            ))}
          </div>
        ))}

        <p className="muted quran-credit qa-reading-hide">
          نص القرآن: <a href="https://tanzil.net" target="_blank" rel="noreferrer">مشروع تنزيل (Tanzil Project)</a>، ترخيص CC BY 3.0، بدون تعديل.
        </p>
      </main>
    </div>
  );
}
