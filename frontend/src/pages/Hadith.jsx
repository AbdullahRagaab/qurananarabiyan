import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import ThemeToggle from '../ThemeToggle';
import NavMenu from '../NavMenu';
import { findRecord, hadithUrl, loadMeta, loadRoot, loadSearch, normalizeAr } from '../hadith';
import { Skeleton } from '../components/Loading';
import HomeTitle from '../components/HomeTitle';

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const arNum = (n) => String(n).replace(/\d/g, (d) => AR_DIGITS[d]);

// The credit HadeethEnc.com asks for: name the publisher and the source, and say the
// text is republished unchanged.
function Credit() {
  return (
    <p className="muted quran-credit">
      المصدر: <a href="https://hadeethenc.com" target="_blank" rel="noreferrer">HadeethEnc.com</a>، موسوعة الحديث النبوي.
      النصوص والأحكام والشرح منشورة كما هي بدون أي تعديل. نُسخت في 5 ديسمبر 2026.
    </p>
  );
}

function Shell({ title, children }) {
  return (
    <div className="layout">
      <header className="topbar">
        <div className="brand-wrap"><ThemeToggle inline /><HomeTitle>{title || 'الأحاديث'}</HomeTitle></div><NavMenu inline />
        <nav className="top-nav">
          <Link className="btn ghost" to="/mushaf">المصحف</Link>
          <Link className="btn ghost" to="/tafsir">التفسير</Link>
          <Link className="btn ghost" to="/">الرئيسية</Link>
        </nav>
      </header>
      <main className="content">{children}</main>
    </div>
  );
}

function OfflineButton() {
  const [state, setState] = useState('idle'); // idle | busy | done | fail
  const [done, setDone] = useState(0);
  const [total, setTotal] = useState(0);
  async function go() {
    setState('busy');
    setDone(0);
    try {
      const meta = await loadMeta();
      const urls = [...meta.roots.map((r) => `/hadith/v1/r/${r.id}.json`), '/hadith/v1/s.json'];
      setTotal(urls.length);
      let i = 0;
      for (const u of urls) {
        const r = await fetch(u);
        if (!r.ok) throw new Error('x');
        await r.arrayBuffer();
        i += 1;
        setDone(i);
      }
      setState('done');
    } catch {
      setState('fail');
    }
  }
  return (
    <div className="info-note">
      كل باب يُحفظ عند فتحه لأول مرة. وللأحاديث كاملة بدون إنترنت (حوالي 5 ميجا بعد الضغط) حمّلها مرة واحدة:{' '}
      <button className="btn small primary" onClick={go} disabled={state === 'busy'}>
        {state === 'busy' ? `تنزيل ${done}/${total}` : 'تحميل الأحاديث كاملة للأوفلاين'}
      </button>
      {state === 'done' && <span className="success"> تم، الأحاديث جاهزة بدون إنترنت.</span>}
      {state === 'fail' && <span className="error"> فشل التحميل، حاول مرة أخرى وأنت متصل بالإنترنت.</span>}
    </div>
  );
}

// Lists show a short verdict; the full wording stays on the hadith page.
function shortGrade(grade) {
  if (!grade) return '';
  if (grade.includes('صحيح')) return 'صحيح';
  if (grade.includes('حسن')) return 'حسن';
  if (grade.includes('ضعيف')) return 'ضعيف';
  return '';
}

function GradeBadge({ grade }) {
  const short = shortGrade(grade);
  if (!short) return null;
  return <span className="badge grade hadith-grade" title={grade}>{short}</span>;
}

function HadithIndex() {
  const [meta, setMeta] = useState(null);
  const [error, setError] = useState(false);
  const [q, setQ] = useState('');
  const [rows, setRows] = useState(null);
  const [searching, setSearching] = useState(false);

  useEffect(() => { loadMeta().then(setMeta).catch(() => setError(true)); }, []);

  const query = q.trim();
  useEffect(() => {
    if (normalizeAr(query).length < 2) { setRows(null); return; }
    let live = true;
    setSearching(true);
    const t = setTimeout(() => {
      loadSearch()
        .then((all) => {
          if (!live) return;
          const needle = normalizeAr(query);
          const out = [];
          for (const [id, rootId, title, grade, text] of all) {
            const nt = normalizeAr(title);
            const inTitle = nt.includes(needle);
            const inText = !inTitle && text.includes(needle);
            if (inTitle || inText) out.push({ id, rootId, title, grade, text, inTitle });
            if (out.length >= 60) break;
          }
          out.sort((a, b) => (b.inTitle ? 1 : 0) - (a.inTitle ? 1 : 0));
          setRows(out);
        })
        .catch(() => live && setRows([]))
        .finally(() => live && setSearching(false));
    }, 250);
    return () => { live = false; clearTimeout(t); };
  }, [query]);

  if (error) return <Shell><div className="error">تعذّر تحميل الأحاديث. افتح الصفحة مرة وأنت متصل بالإنترنت.</div></Shell>;
  if (!meta) return <Shell><Skeleton variant="list" rows={6} /></Shell>;

  const total = meta.roots.reduce((a, r) => a + r.count, 0);

  return (
    <Shell>
      <OfflineButton />
      <input
        className="quran-search"
        placeholder="ابحث في نص الحديث أو في عنوانه"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      {searching && <p className="muted">جارٍ البحث...</p>}
      {rows && (
        <div className="hadith-results">
          <p className="muted small-note">{rows.length ? `${arNum(rows.length)} نتيجة` : 'لا توجد نتائج'}</p>
          {rows.map((r) => (
            <Link key={r.id} className="card hadith-row" to={`/hadith/h/${r.id}`}>
              <div className="hadith-row-head">
                <strong>{r.title}</strong>
                <GradeBadge grade={r.grade} />
              </div>
            </Link>
          ))}
        </div>
      )}
      {!rows && (
        <>
          <p className="muted small-note">{arNum(total)} حديثًا في {arNum(meta.roots.length)} أبواب، بدون تعديل في النص.</p>
          <div className="quran-list">
            {meta.roots.map((r) => (
              <Link key={r.id} to={`/hadith/r/${r.id}`} className="card quran-surah">
                <span className="badge role">{arNum(r.count)}</span>
                <strong>{r.title}</strong>
              </Link>
            ))}
          </div>
        </>
      )}
      <Credit />
    </Shell>
  );
}

function HadithRoot() {
  const { rootId } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  const [cat, setCat] = useState(null);
  const [shown, setShown] = useState(60);

  useEffect(() => {
    setData(null); setError(false); setCat(null); setShown(60);
    loadRoot(rootId).then(setData).catch(() => setError(true));
    window.scrollTo(0, 0);
  }, [rootId]);

  const items = useMemo(() => {
    if (!data) return [];
    if (!cat) return data.items;
    return data.items.filter((x) => x.categories.includes(String(cat)));
  }, [data, cat]);

  if (error) return <Shell><div className="error">تعذّر تحميل هذا الباب. افتحه مرة وأنت متصل بالإنترنت.</div></Shell>;
  if (!data) return <Shell><Skeleton variant="list" rows={6} /></Shell>;

  return (
    <Shell title={data.root.title}>
      <div className="quran-nav">
        <Link className="btn small" to="/hadith">كل الأبواب</Link>
      </div>
      <div className="chips">
        <button className={`chip ${cat ? '' : 'on'}`} onClick={() => { setCat(null); setShown(60); }}>الكل ({arNum(data.items.length)})</button>
        {data.cats.map((c) => (
          <button key={c.id} className={`chip ${String(cat) === c.id ? 'on' : ''}`} onClick={() => { setCat(c.id); setShown(60); }}>
            {c.title}
          </button>
        ))}
      </div>
      <p className="muted small-note">{arNum(items.length)} حديثًا</p>
      <div className="hadith-results">
        {items.slice(0, shown).map((x) => (
          <Link key={x.id} className="card hadith-row" to={`/hadith/h/${x.id}`}>
            <div className="hadith-row-head">
              <strong>{x.title}</strong>
              <GradeBadge grade={x.grade} />
            </div>
          </Link>
        ))}
        {!items.length && <p className="muted">لا توجد أحاديث في هذا التصنيف.</p>}
      </div>
      {items.length > shown && (
        <button className="btn" style={{ marginTop: 10, width: '100%' }} onClick={() => setShown(shown + 60)}>
          المزيد ({arNum(items.length - shown)})
        </button>
      )}
      <Credit />
    </Shell>
  );
}

function HadithDetail() {
  const { id } = useParams();
  const [rec, setRec] = useState(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    setRec(null); setError(false);
    findRecord(id).then((x) => (x ? setRec(x) : setError(true))).catch(() => setError(true));
    window.scrollTo(0, 0);
  }, [id]);

  if (error) return <Shell><div className="error">الحديث غير موجود.</div><Link to="/hadith">رجوع للأحاديث</Link></Shell>;
  if (!rec) return <Shell><Skeleton variant="text" rows={1} lines={5} /></Shell>;

  const x = rec.record;
  return (
    <Shell>
      <div className="quran-nav">
        <Link className="btn small" to={`/hadith/r/${rec.rootId}`}>رجوع للباب</Link>
        <Link className="btn small" to="/hadith">كل الأبواب</Link>
      </div>
      <div className="card hadith-page" dir="rtl" lang="ar">
        <h2 className="quran-title">{x.title}</h2>
        <div className="hadith-meta">
          <GradeBadge grade={x.grade} />
          {x.attribution && <span className="muted">{x.attribution}</span>}
        </div>
        {x.grade && x.grade !== shortGrade(x.grade) && (
          <p className="muted small-note hadith-grade-full">الحكم: {x.grade}</p>
        )}
        <p className="quran-text hadith-text">{x.hadeeth}</p>

        {x.explanation && (
          <div className="hadith-section">
            <h3>الشرح</h3>
            <p>{x.explanation}</p>
          </div>
        )}

        {x.hints.length > 0 && (
          <div className="hadith-section">
            <h3>من فوائد الحديث</h3>
            <ul>{x.hints.map((h, i) => <li key={i}>{h}</li>)}</ul>
          </div>
        )}

        {x.words_meanings.length > 0 && (
          <div className="hadith-section">
            <h3>معاني الكلمات</h3>
            <ul>
              {x.words_meanings.map((w, i) => (
                <li key={i}><strong>{w.word}</strong>: {w.meaning}</li>
              ))}
            </ul>
          </div>
        )}

        {x.reference && (
          <div className="hadith-section">
            <h3>التخريج</h3>
            <p className="hadith-ref">{x.reference}</p>
          </div>
        )}

        <p className="muted small-note">
          <a href={hadithUrl(x.id)} target="_blank" rel="noreferrer">الحديث على HadeethEnc.com</a>
        </p>
      </div>
      <Credit />
    </Shell>
  );
}

export default function Hadith() {
  const { rootId, id } = useParams();
  if (id) return <HadithDetail />;
  if (rootId) return <HadithRoot />;
  return <HadithIndex />;
}
