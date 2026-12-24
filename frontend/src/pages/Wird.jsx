import PageHeader from '../components/PageHeader';
import { useReadingFocus } from '../readingFocus';
import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { arNum } from '../prayer';
import { Skeleton } from '../components/Loading';

// The daily wird: the number of pages he set, read in order and moved on by one whole block
// every day, in the same page order as the printed Mushaf. The page starts come from Tanzil's
// quran-data.xml (604 pages), the text is the same unmodified Tanzil file the reader uses, so
// this works offline like the rest of the Mushaf.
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

const TOTAL_PAGES = 604;
const FIRST_PAGE = 1;
const DEFAULT_COUNT = 2;

// اليوم كما يراه الجهاز: التاريخ المحلي، لا توقيت UTC، حتى لا ينتقل الورد في منتصف الليل.
function dayNumber(d = new Date()) {
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
}

function dayKey(d = new Date()) {
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

function dayNumberOfKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
}

// كم صفحة يقرأ، ومن أي صفحة، وأي يوم يخصّ هذا الورد: محفوظ على الجهاز. الورد لا يتقدّم من
// نفسه مع الأيام: كل يوم يمرّ قبل أن يعلّم عليه يبقى عليه، فلا يفوته ورد بلا قراءة.
const CONFIG_KEY = 'qa_wird_config';

function wrapPage(p) {
  return ((((Math.round(p) - 1) % TOTAL_PAGES) + TOTAL_PAGES) % TOTAL_PAGES) + 1;
}

function clampCount(value, fallback = DEFAULT_COUNT) {
  const n = Number(value);
  return Number.isFinite(n) && n >= 1 && n <= 20 ? Math.round(n) : fallback;
}

function clampPage(value, fallback = FIRST_PAGE) {
  const n = Number(value);
  return Number.isFinite(n) && n >= 1 && n <= TOTAL_PAGES ? Math.round(n) : fallback;
}

function savedConfig() {
  try { return JSON.parse(localStorage.getItem(CONFIG_KEY) || 'null'); } catch (e) { return null; }
}

const isDayKey = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

// الورد المحفوظ: أول صفحة فيه، واليوم الذي يخصّه. `day` هو الاسم الذي حُفظ به قبل هذا التعديل،
// ويُقرأ كما هو حتى لا يضيع ورد أحد.
function savedBlock(saved) {
  const start = saved ? Number(saved.start) : NaN;
  if (!Number.isFinite(start) || start < 1 || start > TOTAL_PAGES) return null;
  const due = saved && (isDayKey(saved.due) ? saved.due : (isDayKey(saved.day) ? saved.day : null));
  const read = saved && Number.isFinite(Number(saved.read)) ? Math.max(0, Math.round(Number(saved.read))) : 0;
  const was = saved && isDayKey(saved.was) ? saved.was : null;
  return { start: Math.round(start), due, read, was };
}

function persistBlock(start, count, due, read = 0, was = null) {
  try {
    localStorage.setItem(CONFIG_KEY, JSON.stringify({ start, count, due, read, was }));
  } catch (e) {
    /* ignore */
  }
}

// يوم يبعد عن يومٍ آخر بعدد من الأيام، بنفس صيغة المفتاح 2026-12-23.
function shiftDay(key, days) {
  const d = new Date((dayNumberOfKey(key) + days) * 86400000);
  return dayKey(new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

// الورد كما هو الآن: صفحته الأولى، وعدده، وكم يومًا فاته، وهل علّم على ورد اليوم.
// ما فاته من أورد لا يُترك خلفه ولا يُقفز عنه: يُضاف إلى ورد اليوم. فصفحات ورد اليوم = عدد
// صفحاته × (ما فاته + 1)، ورقم واحد `pages` يقود الصفحات والعدّ والنص، فلا يقول الشريط شيئًا
// وتقرأ الصفحة غيره.
function wirdState(start, count, due, read = 0, was = null) {
  const passed = dayNumber() - dayNumberOfKey(due);
  const behind = Math.max(0, passed);
  const owed = behind + 1;
  return {
    start,
    count,
    due,
    read,
    was,
    behind,
    owed,
    pages: count * owed,
    done: passed < 0,
  };
}

// ورد اليوم: أقدم ورد لم يُقرأ بعد، بعدد الصفحات الذي ضبطه، ويلتف حول المصحف.
export function wirdConfig() {
  const saved = savedConfig();
  const count = clampCount(saved ? saved.count : NaN);
  const block = savedBlock(saved);
  if (!block) return wirdState(FIRST_PAGE, count, dayKey());
  if (!block.due) {
    // A wird saved by the old build carries no day. It keeps the page he set and his count exactly
    // as they are: the days owed start from today, so nothing of his is moved, skipped or reset.
    persistBlock(block.start, count, dayKey(), 0);
    return wirdState(block.start, count, dayKey());
  }
  return wirdState(block.start, count, block.due, block.read, block.was);
}

// ورد اليوم كاملًا، بترتيب المصحف.
export function wirdPagesNow() {
  const { start, pages } = wirdConfig();
  const out = [];
  for (let i = 0; i < pages; i += 1) out.push(wrapPage(start + i));
  return out;
}

// علامة الإتمام: كل تعليم يقرّب وردًا واحدًا فقط، فما فاته من أورد يبقى عليه حتى يقرأه،
// والتراجع عن العلامة يرجّع الورد الذي قُرئ.
export function setWirdDone(on) {
  const current = wirdConfig();
  // One tick per day: a second press is the reader undoing it, not a second wird read.
  if (on && current.done) return;
  if (!on && !current.done) return;
  if (on) {
    // The day it was read for is kept, so undoing puts the wird back where it was.
    persistBlock(wrapPage(current.start + current.pages), current.count, shiftDay(dayKey(), 1), current.pages, current.due);
  } else {
    // Undoing puts back exactly what was read, not one day of it.
    const read = current.read || current.count;
    persistBlock(wrapPage(current.start - read), current.count, current.was || dayKey(), 0, null);
  }
}

export function isWirdDone() {
  return wirdConfig().done;
}

// «يومين»، «٣ أيام»، «١١ يومًا»: عدد الأيام كما تُكتب في العربية.
export function arDays(n) {
  if (n === 1) return 'يوم واحد';
  if (n === 2) return 'يومين';
  if (n >= 3 && n <= 10) return `${arNum(n)} أيام`;
  return `${arNum(n)} يومًا`;
}

// تغيير العدد لا يمسّ ما فاته؛ تغيير صفحة البداية يبدأ وردًا جديدًا من اليوم.
export function setWirdConfig(next) {
  const current = wirdConfig();
  const count = clampCount(next && next.count, current.count);
  const start = clampPage(next && next.start, current.start);
  persistBlock(start, count, start === current.start ? current.due : dayKey(), 0);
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
  const [done, setDone] = useState(isWirdDone);
  const pages = useMemo(() => {
    const out = [];
    for (let i = 0; i < cfg.pages; i += 1) out.push(wrapPage(cfg.start + i));
    return out;
  }, [cfg]);

  function toggle() {
    const next = !done;
    setDone(next);
    setWirdDone(next);
    setCfg(wirdConfig());
  }

  // Once the student ticks the daily wird the card leaves the home page for the rest of
  // the day. tomorrow has a new key, and the wird itself moves on to the pages after them.
  if (done) return null;

  return (
    <div className="card wird-card">
      <div className="hadith-row-head">
        <strong>ورد اليوم: {pages.length > 1 ? 'صفحة ' + arNum(pages[0]) + ' إلى ' + arNum(pages[pages.length - 1]) : 'صفحة ' + arNum(pages[0])}</strong>
        <Link className="btn small" to="/wird">اقرأ الورد</Link>
      </div>
      {cfg.behind > 0 && (
        <p className="wird-behind" style={{ margin: '6px 0 0' }}>
          بقي عليك ورد {arDays(cfg.owed)}، وورد اليوم {arNum(cfg.pages)} صفحات.
        </p>
      )}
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
    for (let i = 0; i < cfg.pages; i += 1) out.push(((cfg.start - 1 + i) % 604) + 1);
    return out;
  }, [cfg]);
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  const [done, setDone] = useState(isWirdDone);
  // النص كما هو مكتوب في الحقلين، لا الرقم بعد تصحيحه: وإلا امتلأ الحقل بالواحد عند محوه.
  const [draft, setDraft] = useState(() => ({ count: String(cfg.count), start: String(cfg.start) }));
  // The pages are the reading; the card above them carries the count, the start and the tick box.
  const onReadingTap = useReadingFocus(!!data);

  // An app left open across midnight comes back on the new day's wird, not on yesterday's.
  useEffect(() => {
    const sync = () => {
      const next = wirdConfig();
      setCfg((old) => (old.start === next.start && old.count === next.count
        && old.behind === next.behind && old.done === next.done ? old : next));
      setDone(next.done);
    };
    document.addEventListener('visibilitychange', sync);
    window.addEventListener('focus', sync);
    return () => {
      document.removeEventListener('visibilitychange', sync);
      window.removeEventListener('focus', sync);
    };
  }, []);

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
    setWirdConfig(clean);
    const after = wirdConfig();
    setCfg(after);
    setDone(after.done);
    setDraft({ count: String(after.count), start: String(after.start) });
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

  // العلامة تقرّب وردًا واحدًا. ما دام عليه ورد لم يُقرأ ينتقل إليه، وإذا لم يبق عليه شيء
  // تُثبت العلامة ويبقى على الشاشة الورد الذي أنهى قراءته.
  function toggle() {
    const next = !done;
    setWirdDone(next);
    const after = wirdConfig();
    setDone(after.done);
    setCfg(after);
    setDraft({ count: String(after.count), start: String(after.start) });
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
          <p className={cfg.behind > 0 ? 'wird-behind' : 'muted small-note'}>
            {cfg.behind > 0
              ? 'بقي عليك ورد ' + arDays(cfg.owed) + '، وورد اليوم ' + arNum(cfg.pages) + ' صفحات: من صفحة '
                + arNum(pages[0]) + ' إلى ' + arNum(pages[pages.length - 1])
                + '. علّم على الورد بعد قراءته لينتقل وردك إلى الورد الذي بعده.'
              : (cfg.done
                ? 'أكملت ورد اليوم، وغدًا يتقدّم وردك إلى الصفحات التالية.'
                : 'وردك اليومي من المصحف، ولا يتقدّم إلا بعد أن تعلّم عليه بعد القراءة.')}
          </p>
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
