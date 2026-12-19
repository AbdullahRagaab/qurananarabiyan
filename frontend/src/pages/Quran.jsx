import ThemeToggle from '../ThemeToggle';
import NavMenu from '../NavMenu';
import PageHeader from '../components/PageHeader';
import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { defaultReciter, lastReciter } from '../player';
import { Skeleton } from '../components/Loading';
import MushafTools from '../components/MushafTools';
import { getLastRead, getMushafMode, setLastRead, setMushafMode } from '../mushafIndex';
import { getLastPage, loadMushafPages } from '../mushafPage';
import PlaySurah from '../components/PlaySurah';
import { TOTAL_BYTES, loadQuran, mb, savedQuran } from '../quranText';
import { useReadingFocus } from '../readingFocus';

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const arNum = (n) => String(n).replace(/\d/g, (d) => AR_DIGITS[d]);

function Credit() {
  return (
    <p className="muted quran-credit">
      نص القرآن: <a href="https://tanzil.net" target="_blank" rel="noreferrer">مشروع تنزيل (Tanzil Project)</a> - tanzil.net، النص العثماني، ترخيص Creative Commons Attribution 3.0. النص بدون أي تعديل.
    </p>
  );
}


function OfflineButton() {
  const [state, setState] = useState('checking'); // checking | idle | busy | done | fail
  const [bytes, setBytes] = useState(0);
  const [info, setInfo] = useState(null);
  useEffect(() => {
    savedQuran().then((r) => { if (r) { setInfo(r); setState('done'); } else setState('idle'); }).catch(() => setState('idle'));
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
      const r = await savedQuran();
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

// Where /mushaf sends a reader who has already read something: the printed page he was on, or
// the surah and ayah he was scrolling, in whichever of the two he was last reading. Null for a
// visitor with no saved place, who gets the surah index.
export function mushafResumePath() {
  const last = getLastRead();
  if (getMushafMode() === 'scroll' && last && last.surah) {
    return `/mushaf/${last.surah}?ayah=${last.ayah || 1}`;
  }
  const page = getLastPage();
  if (page) return `/mushaf/page/${page}`;
  if (last && last.surah) return `/mushaf/${last.surah}?ayah=${last.ayah || 1}`;
  return null;
}

export default function Quran({ resume = false }) {
  const { n } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  // The surah play button uses the reciter the student picked last in القراء.
  const [reciter, setReciter] = useState(lastReciter());
  // Read once, before the Quran file is fetched: a reader coming back should not wait on it.
  const [resumeTo] = useState(() => (resume ? mushafResumePath() : null));

  useEffect(() => {
    loadQuran().then(setData).catch(() => setError(true));
  }, []);
  useEffect(() => { if (!reciter) defaultReciter().then(setReciter).catch(() => {}); }, []);

  if (resumeTo) return <Navigate to={resumeTo} replace />;
  if (error) return <Shell><div className="error">تعذّر تحميل المصحف. افتح الصفحة مرة وأنت متصل بالإنترنت، وبعدها يعمل بدون إنترنت.</div></Shell>;
  if (!data) return <Shell><Skeleton variant="list" rows={6} /></Shell>;

  if (!n) return <SurahIndex data={data} />;
  return <SurahReader data={data} idx={Number(n)} reciter={reciter} />;
}

function SurahIndex({ data }) {
  const [q, setQ] = useState('');
  const [last] = useState(() => getLastRead());
  const lastPage = getLastPage();
  const [mp, setMp] = useState(null);

  useEffect(() => { window.scrollTo(0, 0); }, []);
  // The printed-page layout (604 pages, 1.5 MB) is fetched quietly while the index is open, so
  // a surah opens on its printed page at once instead of waiting for it the first time.
  useEffect(() => {
    let live = true;
    const timer = setTimeout(() => {
      loadMushafPages().then((d) => { if (live) setMp(d); }).catch(() => {});
    }, 800);
    return () => { live = false; clearTimeout(timer); };
  }, []);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return data.meta;
    return data.meta.filter((m) => m.name.includes(s) || m.ename.toLowerCase().includes(s) || m.tname.toLowerCase().includes(s) || String(m.i) === s);
  }, [data, q]);

  return (
    <Shell>
      <OfflineButton />
      <Link className="card quran-continue" to={`/mushaf/page/${lastPage || 1}`}>
        <span className="badge role">مصحف</span>
        <span className="grow">
          <span className="reciter-name">المصحف بالصفحات</span>
          <span className="reciter-sub">صفحة واحدة في كل مرة، ١٥ سطرًا كما في المصحف المطبوع</span>
        </span>
        <span className="chev">‹</span>
      </Link>
      {last && (
        <Link className="card quran-continue" to={mp ? `/mushaf/page/${mp.pageOf(last.surah, last.ayah)}` : `/mushaf/${last.surah}?ayah=${last.ayah}`}>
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
          <Link key={m.i} to={mp ? `/mushaf/page/${mp.pageOf(m.i, 1)}` : `/mushaf/${m.i}`} className="card quran-surah">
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
  const onReadingTap = useReadingFocus();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const meta = data.meta.find((m) => m.i === idx);
  const verses = data.verses[String(idx)];
  const target = Number(params.get('ayah')) || 0;

  // Opening a surah lands on its printed page. The scrolling view stays for links that name an
  // ayah - وضع الآيات in the ayah sheet, and the arrow out of the page view.
  useEffect(() => {
    if (target) return undefined;
    let live = true;
    loadMushafPages()
      .then((d) => { if (live) navigate(`/mushaf/page/${d.pageOf(idx, 1)}`, { replace: true }); })
      .catch(() => {});
    return () => { live = false; };
  }, [idx, target, navigate]);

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

  // قراءة الآيات لها عمود أوسع من بقية الشاشات: العلامة على الصفحة وحدها.
  useEffect(() => {
    document.body.classList.add('qa-quran-reader');
    return () => document.body.classList.remove('qa-quran-reader');
  }, []);

  // Where the reader stopped, kept on this device so the next visit can pick it up.
  useEffect(() => {
    if (!meta) return undefined;
    const mark = () => {
      setLastRead({ surah: idx, surahName: meta.name, ayah: readAyah() });
      setMushafMode('scroll');
    };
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

  if (!meta || !verses) return <Shell><div className="error">السورة غير موجودة.</div><Link to="/mushaf/index">رجوع للفهرس</Link></Shell>;

  // The printed page the reader is on, opened from here.
  async function openPages() {
    try {
      const d = await loadMushafPages();
      navigate(`/mushaf/page/${d.pageOf(idx, readAyah())}`);
    } catch (e) {
      navigate('/mushaf/page/1');
    }
  }

  // In the Tanzil file the basmala is written at the start of verse 1 of each surah (except Al-Fatiha,
  // where it is verse 1 itself). Show it as a header line; the verse text itself is not changed.
  const basmala = data.verses['1'][0].t;
  const hasBasmalaPrefix = idx !== 1 && idx !== 9 && verses[0].t.startsWith(basmala + ' ');
  const shown = hasBasmalaPrefix ? verses.map((v, i) => (i === 0 ? { ...v, t: v.t.slice(basmala.length + 1) } : v)) : verses;
  const reciterLabel = reciter ? 'تلاوة: ' + reciter.n : '';

  return (
    <Shell onTap={onReadingTap}>
      <div className="quran-nav">
        <button className="btn small" disabled={idx <= 1} onClick={() => navigate(`/mushaf/${idx - 1}?ayah=1`)}>السورة السابقة</button>
        <Link className="btn small" to="/mushaf/index">الفهرس</Link>
        <button className="btn small" disabled={idx >= 114} onClick={() => navigate(`/mushaf/${idx + 1}?ayah=1`)}>السورة التالية</button>
      </div>
      <div className="quran-listen">
        <PlaySurah n={idx} className="btn small primary" label={'▶ تلاوة السورة'} title={'تشغيل سورة ' + meta.name} />
        <Link className="btn small" to="/reciters">تغيير القارئ</Link>
        <button className="btn small" title="افتح الصفحة المطبوعة التي تقرأ فيها الآن" onClick={openPages}>وضع الصفحات</button>
        <span className="muted">{reciterLabel}</span>
      </div>
      <div className="card quran-page quran-reader" dir="rtl" lang="ar">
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
