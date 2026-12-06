import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import ThemeToggle from '../ThemeToggle';
import NavMenu from '../NavMenu';
import { useAuth } from '../store';
import {
  clearReciter, downloadSurah, fileUrl, listOf, loadReciters, mb, playSurah, removeSaved, savedUrls, toggle, usePlayer,
} from '../player';
import { Skeleton } from '../components/Loading';
import HomeTitle from '../components/HomeTitle';

// A short, ordered list of the names people look for first; the rest stay one search away.
const FAMOUS = [
  'عبدالرحمن السديس', 'سعود الشريم', 'ماهر المعيقلي', 'عبدالباسط عبدالصمد',
  'محمد صديق المنشاوي', 'محمود خليل الحصري', 'مشاري العفاسي', 'عبدالله عواد الجهني',
  'ياسر الدوسري', 'محمد أيوب', 'أحمد بن علي العجمي', 'أبو بكر الشاطري',
  'سعد الغامدي', 'محمد جبريل', 'علي بن عبدالرحمن الحذيفي', 'خالد الجليل',
];

// The play button follows the player, so the surah it started can be stopped from the same place.
function PlayToggle({ reciter, n, name, className = 'icon-btn', label = '\u25b6', compact = false }) {
  const p = usePlayer();
  const mine = !!p.reciter && p.open && p.surah === n;
  const playing = mine && p.playing;
  const aria = mine ? (playing ? 'إيقاف التلاوة' : 'استكمال التلاوة') : 'تشغيل ' + (name || 'التلاوة');
  let content;
  if (mine && p.loading) content = '\u2026';
  else if (!mine) content = label;
  else if (playing) content = compact ? '\u23f8' : '\u23f8 إيقاف';
  else content = compact ? '\u25b6' : '\u25b6 استكمال';
  return (
    <button
      type="button"
      className={className + (mine ? ' on' : '')}
      aria-label={aria}
      title={aria}
      onClick={() => (mine ? toggle() : playSurah(reciter, n))}
    >{content}</button>
  );
}

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const arNum = (n) => String(n).replace(/\d/g, (d) => AR_DIGITS[d]);

let dataCache = null;

function Shell({ title, children }) {
  return (
    <div className="layout">
      <header className="topbar">
        <div className="brand-wrap"><ThemeToggle inline /><HomeTitle>{title}</HomeTitle></div><NavMenu inline />
        <div className="who"><Link className="btn ghost" to="/">الرئيسية</Link></div>
      </header>
      <main className="content">{children}</main>
    </div>
  );
}

export default function Reciters() {
  const { id } = useParams();
  const [all, setAll] = useState(dataCache);
  const [error, setError] = useState(false);
  const [q, setQ] = useState('');
  const [saved, setSaved] = useState([]);
  const refreshSaved = () => savedUrls().then(setSaved);
  useEffect(() => { refreshSaved(); }, []);

  useEffect(() => {
    if (dataCache) return;
    loadReciters().then((r) => { dataCache = r; setAll(r); }).catch(() => setError(true));
  }, []);

  const current = useMemo(() => (all && id ? all.find((r) => String(r.id) === String(id)) : null), [all, id]);

  if (error) return <Shell title="القراء"><div className="error">تعذّر تحميل قائمة القراء. تأكد من الإنترنت وحاول مرة أخرى.</div></Shell>;
  if (!all) return <Shell title="القراء"><Skeleton variant="list" rows={6} /></Shell>;
  if (id && !current) return <Shell title="القراء"><div className="error">القارئ غير موجود.</div><Link className="btn" to="/reciters">رجوع لقائمة القراء</Link></Shell>;
  if (current) return <SurahList reciter={current} saved={saved} refreshSaved={refreshSaved} />;

  const full = all.filter((r) => r.c >= 114);
  const partial = all.filter((r) => r.c < 114);
  const famous = [];
  for (const name of FAMOUS) {
    const hit = full.find((r) => r.n.includes(name) && !famous.includes(r)) || all.find((r) => r.n.includes(name) && !famous.includes(r));
    if (hit) famous.push(hit);
  }
  const s = q.trim();
  const match = (r) => !s || r.n.includes(s) || r.r.includes(s);
  const others = full.filter((r) => !famous.includes(r) && match(r));
  const partials = s ? partial.filter(match) : [];

  return (
    <Shell title="القراء">
      <div className="reciters-page">
        <p className="muted reciters-intro">اختر القارئ، ثم السورة، والتلاوة تعمل من الإنترنت مباشرة أو من نسخة محفوظة على جهازك.</p>
        <input className="quran-search" placeholder="ابحث باسم القارئ" value={q} onChange={(e) => setQ(e.target.value)} />
        {!s && (
          <>
            <h3 className="sec-title">الأكثر شهرة</h3>
            <div className="reciter-list">
              {famous.map((r) => <ReciterRow key={r.id} r={r} />)}
            </div>
          </>
        )}
        {others.length > 0 && (
          <>
            <h3 className="sec-title">{s ? 'نتيجة البحث' : 'قراء آخرون'}</h3>
            <div className="reciter-list">
              {others.map((r) => <ReciterRow key={r.id} r={r} />)}
            </div>
          </>
        )}
        {partials.length > 0 && (
          <>
            <h3 className="sec-title">مصاحف غير مكتملة</h3>
            <div className="reciter-list">
              {partials.map((r) => <ReciterRow key={r.id} r={r} />)}
            </div>
          </>
        )}
        {s && !others.length && !partials.length && <div className="muted">لا يوجد قارئ بهذا الاسم.</div>}
        <p className="muted reciters-credit">
          التلاوات من <a href="https://mp3quran.net" target="_blank" rel="noreferrer">mp3quran.net</a> وتُبثّ من سيرفراتهم مباشرة. لا نحتفظ بنسخة على سيرفراتنا.
        </p>
      </div>
    </Shell>
  );
}

function ReciterRow({ r }) {
  return (
    <Link to={`/reciters/${r.id}`} className="card reciter-row">
      <span className="badge role">{arNum(r.c)}</span>
      <span className="grow">
        <span className="reciter-name">{r.n}</span>
        <span className="reciter-sub">{r.r}{r.c >= 114 ? ' - المصحف كامل' : ' - ' + arNum(r.c) + ' سورة'}</span>
      </span>
      <span className="chev">‹</span>
    </Link>
  );
}

function SurahList({ reciter, saved, refreshSaved }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [names, setNames] = useState(null);
  const [jobs, setJobs] = useState({}); // n -> { pct, bytes, total } | 'saving'
  const [msg, setMsg] = useState('');
  const mounted = useRef(true);
  useEffect(() => () => { mounted.current = false; }, []);

  useEffect(() => {
    fetch('/quran/surahs.json').then((r) => r.json()).then(setNames).catch(() => {});
  }, []);

  const list = useMemo(() => listOf(reciter), [reciter]);
  const mine = saved.filter((u) => u.startsWith(reciter.s));
  const savedSet = new Set(mine);
  const savedBytes = mine.length; // count only; sizes are shown per row after a download

  async function save(n) {
    const u = fileUrl(reciter, n);
    setJobs((j) => ({ ...j, [n]: { pct: 0, bytes: 0, total: 0 } }));
    try {
      const size = await downloadSurah(reciter, n, (got, total) => {
        if (!mounted.current) return;
        setJobs((j) => ({ ...j, [n]: { pct: total ? Math.round((got / total) * 100) : 0, bytes: got, total } }));
      });
      if (mounted.current) setJobs((j) => { const c = { ...j }; delete c[n]; return c; });
      await refreshSaved();
      if (mounted.current) setMsg('تم حفظ سورة ' + (names ? names[n - 1].name : n) + ' على جهازك (' + mb(size) + ' ميجا).');
    } catch {
      if (mounted.current) {
        setJobs((j) => { const c = { ...j }; delete c[n]; return c; });
        setMsg('فشل التحميل. جرّب مرة أخرى.');
      }
    }
  }

  async function drop(n) {
    await removeSaved(fileUrl(reciter, n));
    await refreshSaved();
    setMsg('تم مسح السورة من جهازك.');
  }

  async function dropAll() {
    await clearReciter(reciter);
    await refreshSaved();
    setMsg('تم مسح كل سور هذا القارئ من جهازك.');
  }

  return (
    <Shell title={'القراء - ' + reciter.n}>
      <div className="reciters-page">
        <div className="reciter-head">
          <div>
            <strong>{reciter.n}</strong>
            <div className="muted">{reciter.r} - {arNum(reciter.c)} سورة</div>
          </div>
          <PlayToggle reciter={reciter} n={list[0]} className="btn primary small" label="▶ تشغيل من البداية" />
        </div>
        {mine.length > 0 && (
          <div className="info-note saved-box">
            <div>محفوظ على جهازك: {arNum(savedBytes)} سورة من هذا القارئ.</div>
            <button className="btn small" onClick={dropAll}>مسح المحفوظ</button>
          </div>
        )}
        {msg && <div className="info-note">{msg}</div>}
        <div className="card surah-table">
          {list.map((n, i) => {
            const meta = names ? names[n - 1] : null;
            const job = jobs[n];
            const isSaved = savedSet.has(fileUrl(reciter, n));
            return (
              <div className="surah-row" key={n}>
                <span className="badge role">{arNum(i + 1)}</span>
                <span className="nm">
                  <span className="reciter-name">{meta ? meta.name : 'سورة ' + arNum(n)}</span>
                  <span className="reciter-sub">{meta ? arNum(meta.ayas) + ' آية' : ''}</span>
                  {job && (
                    <span className="mini-progress"><span style={{ width: (job.pct || 0) + '%' }} /></span>
                  )}
                </span>
                <PlayToggle reciter={reciter} n={n} name={meta ? meta.name : String(n)} compact />
                {isSaved ? (
                  <button type="button" className="icon-btn on" aria-label="محفوظة - اضغط للمسح" onClick={() => drop(n)}>✓</button>
                ) : job ? (
                  <span className="icon-btn">{job.pct ? arNum(job.pct) + '%' : '…'}</span>
                ) : (
                  <button type="button" className="icon-btn" aria-label={'تحميل سورة ' + (meta ? meta.name : n)} onClick={() => save(n)}>⤓</button>
                )}
              </div>
            );
          })}
        </div>
        <p className="muted reciters-credit">
          التحميل يحفظ الملف على جهازك أنت، ويُمسح من هنا في أي وقت. لا يُحفظ شيء على سيرفراتنا.
        </p>
        {user && <button className="btn" onClick={() => navigate('/home')}>رجوع</button>}
      </div>
    </Shell>
  );
}
