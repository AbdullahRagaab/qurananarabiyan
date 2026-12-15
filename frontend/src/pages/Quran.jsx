import ThemeToggle from '../ThemeToggle';
import NavMenu from '../NavMenu';
import PageHeader from '../components/PageHeader';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { defaultReciter, lastReciter, playSurah, toggle, usePlayer } from '../player';
import { Skeleton } from '../components/Loading';
import MushafTools from '../components/MushafTools';
import { getLastRead, setLastRead } from '../mushafIndex';
import { toggleReadingFocus } from '../readingFocus';

// Full Quran text (Tanzil Project, Uthmani). The file is an unmodified copy, cached by the
// service worker so the reader works offline.
const TEXT_URL = '/quran/quran-uthmani.txt';
const META_URL = '/quran/surahs.json';

let cache = null;
async function loadQuran() {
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

// Plays the surah in the reciter the student picked last (القراء), and stops it again:
// the same button follows the player, so it can always end the recitation it started.
function PlaySurah({ n, className = 'icon-btn', children = '\u25b6', label, title, stopLabel = '\u23f8 إيقاف التلاوة', resumeLabel = '\u25b6 استكمال التلاوة' }) {
  const [busy, setBusy] = useState(false);
  const p = usePlayer();
  const mine = !!p.reciter && p.open && p.surah === n;
  const playing = mine && p.playing;
  async function go(e) {
    e.preventDefault();
    e.stopPropagation();
    if (mine) { toggle(); return; }
    if (busy) return;
    setBusy(true);
    try {
      const reciter = lastReciter() || (await defaultReciter());
      await playSurah(reciter, n);
    } finally {
      setBusy(false);
    }
  }
  const aria = mine ? (playing ? 'إيقاف التلاوة' : 'استكمال التلاوة') : (title || 'تشغيل التلاوة');
  let content;
  if (busy || (mine && p.loading)) content = '\u2026';
  else if (!mine) content = label || children;
  else if (playing) content = label ? stopLabel : '\u23f8';
  else content = label ? resumeLabel : '\u25b6';
  return (
    <button type="button" className={className} aria-label={aria} title={aria} onClick={go}>
      {content}
    </button>
  );
}

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const arNum = (n) => String(n).replace(/\d/g, (d) => AR_DIGITS[d]);

function Credit() {
  return (
    <p className="muted quran-credit">
      نص القرآن: <a href="https://tanzil.net" target="_blank" rel="noreferrer">مشروع تنزيل (Tanzil Project)</a> - tanzil.net، النص العثماني، ترخيص Creative Commons Attribution 3.0. النص بدون أي تعديل.
    </p>
  );
}


const TOTAL_BYTES = 1370878; // size of the text file, for the progress counter
const mb = (b) => (b / 1048576).toFixed(2);

// Checks that BOTH files are really stored on the device (not just fetched) and that the text is whole.
async function checkSaved() {
  if (!('caches' in window)) return null;
  const [a, b] = await Promise.all([caches.match(TEXT_URL), caches.match(META_URL)]);
  if (!a || !b) return null;
  const txt = await a.clone().text();
  let ayas = 0, surahs = new Set();
  for (const line of txt.split('\n')) {
    if (!line || line.startsWith('#')) continue;
    const p = line.split('|');
    if (p.length >= 3) { ayas++; surahs.add(p[0]); }
  }
  return ayas === 6236 && surahs.size === 114 ? { ayas, surahs: surahs.size } : null;
}

function OfflineButton() {
  const [state, setState] = useState('checking'); // checking | idle | busy | done | fail
  const [bytes, setBytes] = useState(0);
  const [info, setInfo] = useState(null);
  useEffect(() => {
    checkSaved().then((r) => { if (r) { setInfo(r); setState('done'); } else setState('idle'); }).catch(() => setState('idle'));
  }, []);
  async function go() {
    setState('busy'); setBytes(0);
    try {
      const res = await fetch(TEXT_URL, { cache: 'reload' });
      if (!res.ok) throw new Error('x');
      const reader = res.clone().body.getReader();
      let got = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        got += value.length; setBytes(got);
      }
      await res.arrayBuffer();
      const m = await fetch(META_URL, { cache: 'reload' });
      if (!m.ok) throw new Error('x');
      await m.arrayBuffer();
      await new Promise((r) => setTimeout(r, 400)); // let the service worker finish storing
      const r = await checkSaved();
      if (!r) throw new Error('not stored');
      setInfo(r); setState('done');
    } catch {
      setState('fail');
    }
  }
  const pct = Math.min(100, Math.round((bytes / TOTAL_BYTES) * 100));
  return (
    <div className={'info-note offline-box is-' + state}>
      {state === 'checking' && <div className="offline-line">جارٍ التحقق من نسخة المصحف على جهازك...</div>}
      {state === 'idle' && (
        <>
          <div className="offline-line">المصحف كاملًا بدون إنترنت: تحميل واحد ويكفي.</div>
          <button className="btn linkish offline-act" onClick={go}>تحميل المصحف</button>
        </>
      )}
      {state === 'busy' && (
        <div className="offline-line">
          <div>تنزيل المصحف {pct}% ({mb(Math.min(bytes, TOTAL_BYTES))} / {mb(TOTAL_BYTES)} ميجابايت)</div>
          <div className="progress"><div className="progress-bar" style={{ width: pct + '%' }} /></div>
        </div>
      )}
      {state === 'done' && (
        <>
          <div className="offline-done">✔ المصحف كامل ({arNum(info.surahs)} سورة، {arNum(info.ayas)} آية) محفوظ على جهازك ويعمل بدون إنترنت</div>
          <button className="btn linkish offline-act" onClick={go}>إعادة التحميل</button>
        </>
      )}
      {state === 'fail' && (
        <>
          <div className="error">فشل التحميل أو لم يتم الحفظ. تأكد من اتصالك بالإنترنت، ثم حدّث الصفحة وحاول مرة أخرى.</div>
          <button className="btn linkish offline-act" onClick={go}>إعادة المحاولة</button>
        </>
      )}
    </div>
  );
}

function Shell({ children, onTap }) {
  return (
    <div className="layout">
      <PageHeader title={'المصحف'} extra={[{ to: '/tafsir', label: 'المصحف بالتفسير' }]} />
      <main className="content" onClick={onTap}>{children}</main>
    </div>
  );
}

// What a tap may not touch: everything that does something of its own keeps its own press.
// Anywhere else on the page is the page itself, and a tap there toggles the frame.
const TAP_KEEP = [
  'a', 'button', 'input', 'select', 'textarea', 'label', 'summary',
  '[role="button"]', '[role="link"]', '[contenteditable="true"]',
  '.mushaf-tools', '.player-bar', '.bottom-nav', '.quran-nav', '.quran-listen',
  '.msheet', '.msheet-backdrop', '.bottom-sheet', '.bottom-sheet-backdrop',
  '.modal', '.modal-backdrop', '.toast', '.mushaf-toast',
].join(', ');

export default function Quran() {
  const { n } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  // The surah play button uses the reciter the student picked last in القراء.
  const [reciter, setReciter] = useState(lastReciter());

  useEffect(() => {
    loadQuran().then(setData).catch(() => setError(true));
  }, []);
  useEffect(() => { if (!reciter) defaultReciter().then(setReciter).catch(() => {}); }, []);

  if (error) return <Shell><div className="error">تعذّر تحميل المصحف. افتح الصفحة مرة وأنت متصل بالإنترنت، وبعدها يعمل بدون إنترنت.</div></Shell>;
  if (!data) return <Shell><Skeleton variant="list" rows={6} /></Shell>;

  if (!n) return <SurahIndex data={data} />;
  return <SurahReader data={data} idx={Number(n)} reciter={reciter} />;
}

function SurahIndex({ data }) {
  const [q, setQ] = useState('');
  const [last] = useState(() => getLastRead());

  useEffect(() => { window.scrollTo(0, 0); }, []);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return data.meta;
    return data.meta.filter((m) => m.name.includes(s) || m.ename.toLowerCase().includes(s) || m.tname.toLowerCase().includes(s) || String(m.i) === s);
  }, [data, q]);

  return (
    <Shell>
      <OfflineButton />
      {last && (
        <Link className="card quran-continue" to={`/mushaf/${last.surah}?ayah=${last.ayah}`}>
          <span className="badge role">متابعة</span>
          <span className="grow">
            <span className="reciter-name">متابعة القراءة</span>
            <span className="reciter-sub">سورة {last.surahName} · الآية {arNum(last.ayah)}</span>
          </span>
          <span className="chev">‹</span>
        </Link>
      )}
      <input className="quran-search" placeholder="ابحث عن سورة (بالاسم أو الرقم)" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="quran-list">
        {list.map((m) => (
          <Link key={m.i} to={`/mushaf/${m.i}`} className="card quran-surah">
            <span className="badge role">{arNum(m.i)}</span>
            <strong>{m.name}</strong>
            <span className="muted">{m.type === 'Meccan' ? 'مكية' : 'مدنية'} - {arNum(m.ayas)} آية</span>
            <PlaySurah n={m.i} title={'تشغيل سورة ' + m.name} />
          </Link>
        ))}
        {list.length === 0 && (
          <p className="muted quran-empty">لا توجد سورة بهذا الاسم أو الرقم. حاول باسم آخر، أو رقم السورة من ١ إلى ١١٤.</p>
        )}
      </div>
      <Credit />
    </Shell>
  );
}

function SurahReader({ data, idx, reciter }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const meta = data.meta.find((m) => m.i === idx);
  const verses = data.verses[String(idx)];
  const target = Number(params.get('ayah')) || 0;

  // A screen always opens at its top; a link that carries an ayah then moves to it.
  useEffect(() => {
    window.scrollTo(0, 0);
    document.querySelectorAll('.content').forEach((el) => { el.scrollTop = 0; });
  }, [idx]);

  // The ayah the reader is on: the last one whose top edge is above the reading line.
  function readAyah() {
    const spans = document.querySelectorAll('.quran-text [data-ayah]');
    if (!spans.length) return 1;
    // Only a wide screen scrolls the content box; a phone scrolls the window itself.
    const wide = window.matchMedia('(min-width: 768px)').matches;
    const box = wide ? document.querySelector('.content') : null;
    const line = (box ? box.getBoundingClientRect().top : 0) + 96;
    let best = 1;
    for (const span of spans) {
      if (span.getBoundingClientRect().top <= line) best = Number(span.dataset.ayah);
      else break;
    }
    return best;
  }

  // A shared link or a bookmark lands on its ayah, which stays marked for a moment so the
  // eye finds it after the jump.
  useEffect(() => {
    if (!target) return undefined;
    const timer = setTimeout(() => {
      const el = document.getElementById('ayah-' + target);
      if (!el) return;
      el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      el.classList.add('ayah-hit');
      setTimeout(() => el.classList.remove('ayah-hit'), 3200);
    }, 240);
    return () => clearTimeout(timer);
  }, [target, idx]);

  function onReadingTap(e) {
    if (!window.matchMedia('(max-width: 767px)').matches) return;
    // A sheet or a dialog owns the screen; its backdrop is not the page either.
    if (document.body.classList.contains('qa-overlay-open')) return;
    const el = e.target;
    if (el && el.closest && el.closest(TAP_KEEP)) return;
    // A tap that ends a selection is the reader keeping a line, not a tap on the page.
    const picked = typeof window.getSelection === 'function' ? String(window.getSelection()) : '';
    if (picked.trim()) return;
    toggleReadingFocus();
  }

  // Where the reader stopped, kept on this device so the next visit can pick it up.
  useEffect(() => {
    if (!meta) return undefined;
    const mark = () => setLastRead({ surah: idx, surahName: meta.name, ayah: readAyah() });
    mark();
    let timer = null;
    const onScroll = () => {
      if (timer) return;
      timer = setTimeout(() => { timer = null; mark(); }, 900);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    const box = document.querySelector('.content');
    if (box) box.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (box) box.removeEventListener('scroll', onScroll);
      clearTimeout(timer);
    };
  }, [idx, meta]);

  if (!meta || !verses) return <Shell><div className="error">السورة غير موجودة.</div><Link to="/mushaf">رجوع للفهرس</Link></Shell>;

  // In the Tanzil file the basmala is written at the start of verse 1 of each surah (except Al-Fatiha,
  // where it is verse 1 itself). Show it as a header line; the verse text itself is not changed.
  const basmala = data.verses['1'][0].t;
  const hasBasmalaPrefix = idx !== 1 && idx !== 9 && verses[0].t.startsWith(basmala + ' ');
  const shown = hasBasmalaPrefix ? verses.map((v, i) => (i === 0 ? { ...v, t: v.t.slice(basmala.length + 1) } : v)) : verses;
  const reciterLabel = reciter ? 'تلاوة: ' + reciter.n : '';

  return (
    <Shell onTap={onReadingTap}>
      <div className="quran-nav">
        <button className="btn small" disabled={idx <= 1} onClick={() => navigate(`/mushaf/${idx - 1}`)}>السورة السابقة</button>
        <Link className="btn small" to="/mushaf">الفهرس</Link>
        <button className="btn small" disabled={idx >= 114} onClick={() => navigate(`/mushaf/${idx + 1}`)}>السورة التالية</button>
      </div>
      <div className="quran-listen">
        <PlaySurah n={idx} className="btn small primary" label={'▶ تلاوة السورة'} title={'تشغيل سورة ' + meta.name} />
        <Link className="btn small" to="/reciters">تغيير القارئ</Link>
        <span className="muted">{reciterLabel}</span>
      </div>
      <div className="card quran-page" dir="rtl" lang="ar">
        <h2 className="quran-title">سورة {meta.name}</h2>
        {hasBasmalaPrefix && <p className="quran-basmala">{basmala}</p>}
        <p className="quran-text">
          {shown.map((v) => (
            <span key={v.n} id={'ayah-' + v.n} data-ayah={v.n}>{v.t} <span className="ayah-no">﴿{arNum(v.n)}﴾</span> </span>
          ))}
        </p>
      </div>
      <Credit />
      <div className="mushaf-tools-gap" aria-hidden="true" />
      <MushafTools
        data={data}
        surah={idx}
        surahName={meta.name}
        onGo={(s, a) => navigate(a ? `/mushaf/${s}?ayah=${a}` : `/mushaf/${s}`)}
        getAyah={readAyah}
      />
    </Shell>
  );
}
