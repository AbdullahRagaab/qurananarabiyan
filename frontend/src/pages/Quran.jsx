import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';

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

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const arNum = (n) => String(n).replace(/\d/g, (d) => AR_DIGITS[d]);

function Credit() {
  return (
    <p className="muted quran-credit">
      نص القرآن: <a href="https://tanzil.net" target="_blank" rel="noreferrer">مشروع تنزيل (Tanzil Project)</a> - tanzil.net، النص العثماني، ترخيص Creative Commons Attribution 3.0. النص بدون أي تعديل.
    </p>
  );
}

function Shell({ children }) {
  return (
    <div className="layout">
      <header className="topbar">
        <div className="brand">المصحف</div>
        <div className="who"><Link className="btn ghost" to="/">الرئيسية</Link></div>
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

  const list = useMemo(() => {
    if (!data) return [];
    const s = q.trim().toLowerCase();
    if (!s) return data.meta;
    return data.meta.filter((m) => m.name.includes(s) || m.ename.toLowerCase().includes(s) || m.tname.toLowerCase().includes(s) || String(m.i) === s);
  }, [data, q]);

  if (error) return <Shell><div className="error">مش قادر أحمّل المصحف. افتح الصفحة مرة وانت متصل بالإنترنت، وبعدها هتشتغل أوفلاين.</div></Shell>;
  if (!data) return <Shell><p className="muted">جاري التحميل...</p></Shell>;

  if (!n) {
    return (
      <Shell>
        <div className="info-note">المصحف كامل بدون إنترنت: أول ما يتحمل مرة بيشتغل أوفلاين.</div>
        <input className="quran-search" placeholder="ابحث عن سورة (بالاسم أو الرقم)" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="quran-list">
          {list.map((m) => (
            <Link key={m.i} to={`/mushaf/${m.i}`} className="card quran-surah">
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
  if (!meta || !verses) return <Shell><div className="error">السورة مش موجودة.</div><Link to="/mushaf">رجوع للفهرس</Link></Shell>;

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
