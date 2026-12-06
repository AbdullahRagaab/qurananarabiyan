import ThemeToggle from '../ThemeToggle';
import NavMenu from '../NavMenu';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { defaultReciter, lastReciter, playSurah, toggle, usePlayer } from '../player';
import { Skeleton } from '../components/Loading';
import HomeTitle from '../components/HomeTitle';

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
    <div className="info-note offline-box">
      <div>المصحف كاملًا بدون إنترنت: اضغط زر التحميل مرة واحدة، وستظهر علامة "تم" عند اكتمال التحميل.</div>
      {state === 'busy' && (
        <div>
          <div className="progress"><div className="progress-bar" style={{ width: pct + '%' }} /></div>
          <div className="muted">تنزيل {pct}% ({mb(Math.min(bytes, TOTAL_BYTES))} / {mb(TOTAL_BYTES)} ميجا)</div>
        </div>
      )}
      {state === 'done' && (
        <div className="offline-done">✔ تم: المصحف كامل ({arNum(info.surahs)} سورة، {arNum(info.ayas)} آية) محفوظ على جهازك ويعمل بدون إنترنت.</div>
      )}
      {state === 'fail' && <div className="error">فشل التحميل أو لم يتم الحفظ. تأكد من اتصالك بالإنترنت، ثم حدّث الصفحة وحاول مرة أخرى.</div>}
      {(state === 'idle' || state === 'fail') && <button className="btn small primary" onClick={go}>تحميل المصحف كامل للأوفلاين</button>}
      {state === 'done' && <button className="btn small" onClick={go}>إعادة التحميل</button>}
    </div>
  );
}

function Shell({ children }) {
  return (
    <div className="layout">
      <header className="topbar">
        <div className="brand-wrap"><ThemeToggle inline /><HomeTitle>المصحف</HomeTitle></div><NavMenu inline />
        <div className="who"><Link className="btn ghost" to="/tafsir">المصحف بالتفسير</Link><Link className="btn ghost" to="/">الرئيسية</Link></div>
      </header>
      <main className="content">{children}</main>
    </div>
  );
}

export default function Quran() {
  const { n } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  const [q, setQ] = useState('');

  useEffect(() => {
    loadQuran().then(setData).catch(() => setError(true));
  }, []);
  useEffect(() => { window.scrollTo(0, 0); }, [n]);
  // The surah play button uses the reciter the student picked last in القراء.
  const [reciter, setReciter] = useState(lastReciter());
  useEffect(() => { if (!reciter) defaultReciter().then(setReciter).catch(() => {}); }, []);
  const reciterLabel = reciter ? 'تلاوة: ' + reciter.n : '';

  const list = useMemo(() => {
    if (!data) return [];
    const s = q.trim().toLowerCase();
    if (!s) return data.meta;
    return data.meta.filter((m) => m.name.includes(s) || m.ename.toLowerCase().includes(s) || m.tname.toLowerCase().includes(s) || String(m.i) === s);
  }, [data, q]);

  if (error) return <Shell><div className="error">تعذّر تحميل المصحف. افتح الصفحة مرة وأنت متصل بالإنترنت، وبعدها يعمل بدون إنترنت.</div></Shell>;
  if (!data) return <Shell><Skeleton variant="list" rows={6} /></Shell>;

  if (!n) {
    return (
      <Shell>
        <OfflineButton />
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
        </div>
        <Credit />
      </Shell>
    );
  }

  const idx = Number(n);
  const meta = data.meta.find((m) => m.i === idx);
  const verses = data.verses[String(idx)];
  if (!meta || !verses) return <Shell><div className="error">السورة غير موجودة.</div><Link to="/mushaf">رجوع للفهرس</Link></Shell>;

  // In the Tanzil file the basmala is written at the start of verse 1 of each surah (except Al-Fatiha,
  // where it is verse 1 itself). Show it as a header line; the verse text itself is not changed.
  const basmala = data.verses['1'][0].t;
  const hasBasmalaPrefix = idx !== 1 && idx !== 9 && verses[0].t.startsWith(basmala + ' ');
  const shown = hasBasmalaPrefix ? verses.map((v, i) => (i === 0 ? { ...v, t: v.t.slice(basmala.length + 1) } : v)) : verses;

  return (
    <Shell>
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
            <span key={v.n}>{v.t} <span className="ayah-no">﴿{arNum(v.n)}﴾</span> </span>
          ))}
        </p>
      </div>
      <Credit />
    </Shell>
  );
}
