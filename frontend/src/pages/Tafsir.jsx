import ThemeToggle from '../ThemeToggle';
import NavMenu from '../NavMenu';
import PageHeader from '../components/PageHeader';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import Loading, { Skeleton } from '../components/Loading';
import { useReadingFocus } from '../readingFocus';

// Quran text (Tanzil, same unmodified file the plain reader uses) with Tafsir al-Muyassar under each verse.
// Tafsir files: one unmodified QuranEnc.com file per surah, cached by the service worker for offline use.
const TEXT_URL = '/quran/quran-uthmani.txt';
const META_URL = '/quran/surahs.json';

let cache = null;
async function loadBase() {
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

const tafsirCache = {};
async function loadTafsir(n) {
  if (tafsirCache[n]) return tafsirCache[n];
  const r = await fetch(`/tafsir/muyassar/${n}.json`);
  if (!r.ok) throw new Error('x');
  const d = await r.json();
  const byAya = {};
  for (const x of d.result) byAya[Number(x.aya)] = x;
  tafsirCache[n] = byAya;
  return byAya;
}

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const arNum = (n) => String(n).replace(/\d/g, (d) => AR_DIGITS[d]);

function Credit() {
  return (
    <p className="muted quran-credit">
      نص القرآن: <a href="https://tanzil.net" target="_blank" rel="noreferrer">مشروع تنزيل (Tanzil Project)</a>، ترخيص CC BY 3.0، بدون تعديل.
      <br />
      التفسير الميسر: مجمع الملك فهد لطباعة المصحف الشريف، المصدر: <a href="https://quranenc.com" target="_blank" rel="noreferrer">موسوعة القرآن الكريم QuranEnc.com</a>، بدون أي تعديل في النص (نُسخ بتاريخ 5 ديسمبر 2026، المصدر لا ينشر رقم إصدار لهذا التفسير). للتصحيحات: info@quranenc.com
    </p>
  );
}

function Shell({ children, onTap }) {
  return (
    <div className="layout">
      <PageHeader title={'المصحف بالتفسير'} extra={[{ to: '/mushaf', label: 'المصحف' }]} />
      <main className="content" onClick={onTap}>{children}</main>
    </div>
  );
}

function OfflineButton() {
  const [state, setState] = useState('idle'); // idle | busy | done | fail
  const [done, setDone] = useState(0);
  async function go() {
    setState('busy');
    setDone(0);
    try {
      for (let i = 1; i <= 114; i++) {
        const r = await fetch(`/tafsir/muyassar/${i}.json`);
        if (!r.ok) throw new Error('x');
        await r.arrayBuffer();
        setDone(i);
      }
      setState('done');
    } catch {
      setState('fail');
    }
  }
  return (
    <div className="info-note">
      يُحفظ التفسير لكل سورة عند فتحها لأول مرة. وإذا أردت التفسير كاملًا بدون إنترنت (حوالي 1 ميجابايت بعد الضغط، 4 ميجابايت بعد الفتح) فحمّله مرة واحدة:{' '}
      <button className="btn small primary" onClick={go} disabled={state === 'busy'}>
        {state === 'busy' ? `تنزيل ${done}/114` : 'تحميل التفسير كامل للأوفلاين'}
      </button>
      {state === 'done' && <span className="success"> تم، التفسير كامل جاهز بدون إنترنت.</span>}
      {state === 'fail' && <span className="error"> فشل التحميل، حاول مرة أخرى وأنت متصل بالإنترنت.</span>}
    </div>
  );
}

export default function Tafsir() {
  const { n } = useParams();
  const [params] = useSearchParams();
  // A surah's page is reading; the index above it is not.
  const onReadingTap = useReadingFocus(!!n);
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [tafsir, setTafsir] = useState(null);
  const [tError, setTError] = useState(false);
  const [error, setError] = useState(false);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState({});

  useEffect(() => { loadBase().then(setData).catch(() => setError(true)); }, []);
  useEffect(() => {
    window.scrollTo(0, 0);
    setTafsir(null); setTError(false); setOpen({});
    if (n) loadTafsir(n).then(setTafsir).catch(() => setTError(true));
  }, [n]);

  // A link from the printed page carries the ayah it came from: that verse opens its tafsir
  // and the page moves to it, so the reader lands on the verse he tapped, not at the top.
  useEffect(() => {
    const ayah = Number(params.get('ayah'));
    if (!n || !ayah) return undefined;
    setOpen((o) => ({ ...o, [ayah]: true }));
    const timer = setTimeout(() => {
      const el = document.querySelector(`.tafsir-verse[data-ayah="${ayah}"]`);
      if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }, 350);
    return () => clearTimeout(timer);
  }, [n, params]);

  const list = useMemo(() => {
    if (!data) return [];
    const s = q.trim().toLowerCase();
    if (!s) return data.meta;
    return data.meta.filter((m) => m.name.includes(s) || m.ename.toLowerCase().includes(s) || m.tname.toLowerCase().includes(s) || String(m.i) === s);
  }, [data, q]);

  if (error) return <Shell><div className="error">تعذّر تحميل المصحف. افتح الصفحة مرة وأنت متصل بالإنترنت.</div></Shell>;
  if (!data) return <Shell><Skeleton variant="list" rows={6} /></Shell>;

  if (!n) {
    return (
      <Shell>
        <OfflineButton />
        <input className="quran-search" placeholder="ابحث عن سورة (بالاسم أو الرقم)" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="quran-list">
          {list.map((m) => (
            <Link key={m.i} to={`/tafsir/${m.i}`} className="card quran-surah">
              <span className="badge role">{arNum(m.i)}</span>
              <strong>{m.name}</strong>
              <span className="muted">{m.type === 'Meccan' ? 'مكية' : 'مدنية'} - {arNum(m.ayas)} آية</span>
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
  if (!meta || !verses) return <Shell><div className="error">السورة غير موجودة.</div><Link to="/tafsir">رجوع للفهرس</Link></Shell>;

  const basmala = data.verses['1'][0].t;
  const hasBasmalaPrefix = idx !== 1 && idx !== 9 && verses[0].t.startsWith(basmala + ' ');
  const shown = hasBasmalaPrefix ? verses.map((v, i) => (i === 0 ? { ...v, t: v.t.slice(basmala.length + 1) } : v)) : verses;
  const allOpen = shown.every((v) => open[v.n]);

  return (
    <Shell onTap={onReadingTap}>
      <div className="quran-nav">
        <button className="btn small" disabled={idx <= 1} onClick={() => navigate(`/tafsir/${idx - 1}`)}>السورة السابقة</button>
        <Link className="btn small" to="/tafsir">الفهرس</Link>
        <button className="btn small" disabled={idx >= 114} onClick={() => navigate(`/tafsir/${idx + 1}`)}>السورة التالية</button>
      </div>
      <div className="card quran-page" dir="rtl" lang="ar">
        <h2 className="quran-title">سورة {meta.name}</h2>
        {hasBasmalaPrefix && <p className="quran-basmala">{basmala}</p>}
        <button className="btn small" onClick={() => setOpen(allOpen ? {} : Object.fromEntries(shown.map((v) => [v.n, true])))}>
          {allOpen ? 'قفل كل التفاسير' : 'فتح كل التفاسير'}
        </button>
        {tError && <div className="error">التفسير غير متاح حاليًا. افتح السورة مرة وأنت متصل بالإنترنت.</div>}
        {shown.map((v) => {
          const t = tafsir && tafsir[v.n];
          return (
            <div key={v.n} className="tafsir-verse" data-ayah={v.n}>
              <p className="quran-text">{v.t} <span className="ayah-no">﴿{arNum(v.n)}﴾</span></p>
              <button className="tafsir-toggle" aria-expanded={!!open[v.n]} onClick={() => setOpen({ ...open, [v.n]: !open[v.n] })}>
                {open[v.n] ? 'إخفاء التفسير الميسر' : 'التفسير الميسر'}
              </button>
              {open[v.n] && (
                <div className="tafsir-box">
                  {t ? <p>{t.translation}</p> : <p className="muted">{tError ? 'غير متاح' : <Loading inline label="جارٍ تحميل التفسير..." />}</p>}
                  {t && t.footnotes ? <p className="muted">{t.footnotes}</p> : null}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <Credit />
    </Shell>
  );
}
