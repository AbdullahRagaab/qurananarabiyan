import PageHeader from '../components/PageHeader';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import ThemeToggle from '../ThemeToggle';
import NavMenu from '../NavMenu';
import { useAuth } from '../store';
import {
  clearReciter, downloadSurah, fileUrl, listOf, loadReciters, mb, playSurah, removeSaved, savedUrls, toggle, usePlayer,
} from '../player';
import { Skeleton } from '../components/Loading';

// A short, ordered list of the names people look for first; the rest stay one search away.
const FAMOUS = [
  'عبدالرحمن السديس', 'سعود الشريم', 'ماهر المعيقلي', 'عبدالباسط عبدالصمد',
  'محمد صديق المنشاوي', 'محمود خليل الحصري', 'مشاري العفاسي', 'عبدالله عواد الجهني',
  'ياسر الدوسري', 'محمد أيوب', 'أحمد بن علي العجمي', 'أبو بكر الشاطري',
  'سعد الغامدي', 'محمد جبريل', 'علي بن عبدالرحمن الحذيفي', 'خالد الجليل',
];

// The two dimensions the data itself carries: the recitation style that sits in the name
// (مرتل، مجود، معلم) and the rewaya, which has its own field.
const KINDS = [
  { key: 'مرتل', label: 'مرتل' },
  { key: 'مجود', label: 'مجود' },
  { key: 'معلم', label: 'معلم' },
];
const REWAYAS = [
  { key: 'حفص', label: 'حفص', title: 'حفص عن عاصم' },
  { key: 'ورش', label: 'ورش', title: 'ورش عن نافع' },
  { key: 'قالون', label: 'قالون', title: 'قالون عن نافع' },
  { key: 'أخرى', label: 'أخرى', title: 'بقية الروايات' },
];
const kindOf = (name) => (name.includes('مجود') ? 'مجود' : name.includes('معلم') ? 'معلم' : name.includes('مرتل') ? 'مرتل' : 'أخرى');
const rewayaOf = (r) => (r.includes('حفص') ? 'حفص' : r.includes('ورش') ? 'ورش' : r.includes('قالون') ? 'قالون' : 'أخرى');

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
// The search and the filters survive a trip into a reciter's page and back: on a phone the
// reciter opens on its own page, and coming back to a reset list would lose the work.
let uiCache = { q: '', kind: 'all', rewaya: 'all', onlyFull: false };

// The phone still opens a reciter on its own page; a wide screen expands it in place.
function useWide() {
  const [wide, setWide] = useState(() => (
    typeof window !== 'undefined' && window.matchMedia('(min-width: 768px)').matches
  ));
  useEffect(() => {
    const m = window.matchMedia('(min-width: 768px)');
    const on = () => setWide(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return wide;
}

function Shell({ title, children }) {
  return (
    <div className="layout">
      <PageHeader title={title} extra={[]} />
      <main className="content">{children}</main>
    </div>
  );
}

export default function Reciters() {
  const { id } = useParams();
  const navigate = useNavigate();
  const loc = useLocation();
  const wide = useWide();
  const [all, setAll] = useState(dataCache);
  const [error, setError] = useState(false);
  const [q, setQ] = useState(uiCache.q);
  const [saved, setSaved] = useState([]);
  const [kind, setKind] = useState(uiCache.kind);
  const [rewaya, setRewaya] = useState(uiCache.rewaya);
  const [onlyFull, setOnlyFull] = useState(uiCache.onlyFull);
  // The filters live in one dropdown behind a small trigger beside the search box.
  const [openFilters, setOpenFilters] = useState(false);
  const filterRef = useRef(null);
  useEffect(() => { uiCache = { q, kind, rewaya, onlyFull }; }, [q, kind, rewaya, onlyFull]);

  // The panel closes on an outside tap, on Esc, and after مسح.
  useEffect(() => {
    if (!openFilters) return undefined;
    const onDown = (e) => { if (filterRef.current && !filterRef.current.contains(e.target)) setOpenFilters(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpenFilters(false); };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [openFilters]);
  // One open reciter at a time. A deep link opens its own row before the URL is cleaned,
  // and the id travels in the route state so it survives that redirect.
  const [openId, setOpenId] = useState(() => {
    const carried = loc.state && loc.state.openId;
    if (carried) return String(carried);
    return id ? String(id) : null;
  });
  const refreshSaved = () => savedUrls().then(setSaved);
  useEffect(() => { refreshSaved(); }, []);

  // The route decides which reciter is open. /reciters and /reciters/:id are the same screen
  // instance now, so the id is followed instead of read once when the screen first appeared.
  useEffect(() => {
    if (id) { setOpenId(String(id)); return; }
    if (!(loc.state && loc.state.openId)) setOpenId(null);
  }, [id, loc.state]);

  useEffect(() => {
    if (dataCache) return;
    loadReciters().then((r) => { dataCache = r; setAll(r); }).catch(() => setError(true));
  }, []);

  // A wide screen is one page: an old /reciters/:id link opens that reciter inline and the
  // address bar goes back to the plain list, so opening a reciter never changes the URL.
  useEffect(() => {
    if (!wide || !id) return undefined;
    setOpenId(String(id));
    navigate('/reciters', { replace: true, state: { openId: String(id) } });
    return undefined;
  }, [wide, id, navigate]);


  const current = useMemo(() => (all && id ? all.find((r) => String(r.id) === String(id)) : null), [all, id]);

  if (error) return <Shell title="القراء"><div className="error">تعذّر تحميل قائمة القراء. تأكد من الإنترنت وحاول مرة أخرى.</div></Shell>;
  if (!all) return <Shell title="القراء"><Skeleton variant="list" rows={6} /></Shell>;
  if (!wide && id && !current) return <Shell title="القراء"><div className="error">القارئ غير موجود.</div><Link className="btn" to="/reciters">رجوع لقائمة القراء</Link></Shell>;
  if (!wide && current) return <SurahList reciter={current} saved={saved} refreshSaved={refreshSaved} />;

  const full = all.filter((r) => r.c >= 114);
  const partial = all.filter((r) => r.c < 114);
  const famous = [];
  for (const name of FAMOUS) {
    const hit = full.find((r) => r.n.includes(name) && !famous.includes(r)) || all.find((r) => r.n.includes(name) && !famous.includes(r));
    if (hit) famous.push(hit);
  }
  const s = q.trim();
  const filtering = !!s || kind !== 'all' || rewaya !== 'all' || onlyFull;
  // How many filters are on, for the badge on the trigger. The search text has its own box.
  const activeFilters = (kind !== 'all' ? 1 : 0) + (rewaya !== 'all' ? 1 : 0) + (onlyFull ? 1 : 0);
  const match = (r) => (!s || r.n.includes(s) || r.r.includes(s))
    && (kind === 'all' || kindOf(r.n) === kind)
    && (rewaya === 'all' || rewayaOf(r.r) === rewaya)
    && (!onlyFull || r.c >= 114);
  // The famous block is the resting state of the page. A search or a filter turns the whole
  // list into one result set, so nothing worth seeing hides behind a section heading.
  const famousShown = filtering ? [] : famous;
  const others = full.filter((r) => !famousShown.includes(r) && match(r));
  const partials = filtering ? partial.filter(match) : [];
  const resetFilters = () => { setQ(''); setKind('all'); setRewaya('all'); setOnlyFull(false); };

  // A reciter opened by an old link that is not on screen (a partial mushaf, or a name the
  // search is filtering out) still opens, alone, at the top of the list.
  const openRec = openId ? all.find((r) => String(r.id) === String(openId)) : null;
  const openOnScreen = !!openRec && (famousShown.includes(openRec) || others.includes(openRec) || partials.includes(openRec));
  // While filtering, everything that matches is one result set under one heading, so the
  // count in that heading is the whole answer, not a part of it.
  const results = filtering ? others.concat(partials) : [];

  const row = (r) => (
    <ReciterItem
      key={r.id}
      r={r}
      wide={wide}
      open={String(openId) === String(r.id)}
      onToggle={() => setOpenId((cur) => (String(cur) === String(r.id) ? null : String(r.id)))}
      saved={saved}
      refreshSaved={refreshSaved}
    />
  );

  return (
    <Shell title="القراء">
      <div className="reciters-page">
        <p className="muted reciters-intro">اختر القارئ، ثم السورة، والتلاوة تعمل من الإنترنت مباشرة أو من نسخة محفوظة على جهازك.</p>
        <div className="reciter-search">
          <input className="quran-search" placeholder="ابحث باسم القارئ" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="reciter-filter-wrap" ref={filterRef}>
            <button
              type="button"
              className={'reciter-filter-btn' + (openFilters ? ' on' : '') + (activeFilters ? ' has' : '')}
              aria-expanded={openFilters}
              aria-haspopup="true"
              aria-controls="reciter-filter-menu"
              onClick={() => setOpenFilters((v) => !v)}
            >
              <span className="rfb-label">فلتر</span>
              {activeFilters > 0 && <span className="rfb-count">{arNum(activeFilters)}</span>}
              <span className="rfb-caret" aria-hidden="true">▾</span>
            </button>
            {openFilters && (
              <div className="reciter-filter-menu" id="reciter-filter-menu" role="group" aria-label="تصفية القراء">
                <div className="rfm-group">
                  <span className="rfm-label">التلاوة</span>
                  {KINDS.map((k) => (
                    <button
                      key={k.key}
                      type="button"
                      className={'chip' + (kind === k.key ? ' on' : '')}
                      aria-pressed={kind === k.key}
                      onClick={() => setKind((cur) => (cur === k.key ? 'all' : k.key))}
                    >{k.label}</button>
                  ))}
                </div>
                <div className="rfm-group">
                  <span className="rfm-label">الرواية</span>
                  {REWAYAS.map((w) => (
                    <button
                      key={w.key}
                      type="button"
                      className={'chip' + (rewaya === w.key ? ' on' : '')}
                      aria-pressed={rewaya === w.key}
                      title={w.title}
                      onClick={() => setRewaya((cur) => (cur === w.key ? 'all' : w.key))}
                    >{w.label}</button>
                  ))}
                </div>
                <div className="rfm-group">
                  <span className="rfm-label">المصحف</span>
                  <button
                    type="button"
                    className={'chip' + (onlyFull ? ' on' : '')}
                    aria-pressed={onlyFull}
                    onClick={() => setOnlyFull((v) => !v)}
                  >كامل</button>
                </div>
                <div className="rfm-foot">
                  <button type="button" className="chip rfm-reset" onClick={() => { resetFilters(); setOpenFilters(false); }}>مسح</button>
                </div>
              </div>
            )}
          </div>
        </div>
        {openRec && !openOnScreen && (
          <div className="reciter-list">{row(openRec)}</div>
        )}
        {filtering ? (
          <>
            <h3 className="sec-title">نتيجة البحث ({arNum(results.length)})</h3>
            {results.length > 0
              ? <div className="reciter-list">{results.map(row)}</div>
              : <div className="muted">لا يوجد قارئ يطابق ما اخترته.</div>}
          </>
        ) : (
          <>
            {famousShown.length > 0 && (
              <>
                <h3 className="sec-title">الأكثر شهرة</h3>
                <div className="reciter-list">
                  {famousShown.map(row)}
                </div>
              </>
            )}
            {others.length > 0 && (
              <>
                <h3 className="sec-title">قراء آخرون</h3>
                <div className="reciter-list">
                  {others.map(row)}
                </div>
              </>
            )}
            {partials.length > 0 && (
              <>
                <h3 className="sec-title">مصاحف غير مكتملة</h3>
                <div className="reciter-list">
                  {partials.map(row)}
                </div>
              </>
            )}
          </>
        )}
        <p className="muted reciters-credit">
          التلاوات من <a href="https://mp3quran.net" target="_blank" rel="noreferrer">mp3quran.net</a> وتُبثّ من سيرفراتهم مباشرة. لا نحتفظ بنسخة على سيرفراتنا.
        </p>
      </div>
    </Shell>
  );
}

// A phone row is a link to the reciter's own page; a wide-screen row is a button that opens
// the surah list underneath it, so the list stays on the same page.
function ReciterItem({ r, wide, open, onToggle, saved, refreshSaved }) {
  const box = useRef(null);
  // Opening a row never leaves the surahs (or the reciters below it) off the screen: a row
  // that is out of view is centred, and a panel that is cut off is brought just into view.
  useEffect(() => {
    if (!open || !wide) return undefined;
    const t = setTimeout(() => {
      const el = box.current;
      if (!el) return;
      const scroller = document.querySelector('.content');
      const rr = el.getBoundingClientRect();
      const view = scroller ? scroller.getBoundingClientRect() : { top: 0 };
      // The opened row goes to the top of the reading area, so its surahs and the reciters
      // after it are on the same screen.
      const gap = rr.top - view.top;
      if (gap > 12) scroller.scrollTop += gap - 12;
      else if (scroller && rr.top < view.top) scroller.scrollTop += gap - 12;
    }, 80);
    return () => clearTimeout(t);
  }, [open, wide]);

  const body = (
    <>
      <span className="badge role">{arNum(r.c)}</span>
      <span className="grow">
        <span className="reciter-name">{r.n}</span>
        <span className="reciter-sub">{r.r}{r.c >= 114 ? ' - المصحف كامل' : ' - ' + arNum(r.c) + ' سورة'}</span>
      </span>
      <span className="chev">‹</span>
    </>
  );
  if (!wide) return <Link to={'/reciters/' + r.id} className="card reciter-row">{body}</Link>;
  return (
    <div className={'reciter-item' + (open ? ' open' : '')} id={'reciter-' + r.id} ref={box}>
      <button type="button" className="card reciter-row" aria-expanded={open} onClick={onToggle}>
        {body}
      </button>
      {open && (
        <div className="reciter-panel">
          <SurahPanel reciter={r} saved={saved} refreshSaved={refreshSaved} inline />
        </div>
      )}
    </div>
  );
}

function SurahList({ reciter, saved, refreshSaved }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  return (
    <Shell title={'القراء - ' + reciter.n}>
      <div className="reciters-page">
        <SurahPanel reciter={reciter} saved={saved} refreshSaved={refreshSaved} />
        <p className="muted reciters-credit">
          التحميل يحفظ الملف على جهازك أنت، ويُمسح من هنا في أي وقت. لا يُحفظ شيء على سيرفراتنا.
        </p>
        {user && <button className="btn" onClick={() => navigate('/home')}>رجوع</button>}
      </div>
    </Shell>
  );
}

// The surah list itself: the same rows on the reciter's own page and inside the expanded row.
function SurahPanel({ reciter, saved, refreshSaved, inline = false }) {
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
      if (mounted.current) setMsg('تم حفظ سورة ' + (names ? names[n - 1].name : n) + ' على جهازك (' + mb(size) + ' ميجابايت).');
    } catch {
      if (mounted.current) {
        setJobs((j) => { const c = { ...j }; delete c[n]; return c; });
        setMsg('فشل التحميل. حاول مرة أخرى.');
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
    <>
      {inline ? (
        <div className="panel-tools">
          <PlayToggle reciter={reciter} n={list[0]} className="btn primary small" label="▶ تشغيل من البداية" />
          {mine.length > 0 && (
            <span className="panel-saved">
              محفوظ على جهازك: {arNum(savedBytes)} سورة
              <button className="btn small" onClick={dropAll}>مسح المحفوظ</button>
            </span>
          )}
        </div>
      ) : (
        <>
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
        </>
      )}
      {msg && <div className="info-note">{msg}</div>}
      {/* In the list the surahs sit in a short, scrollable grid, so the reciters below stay
          on the same screen instead of being pushed a thousand pixels down. */}
      <div className={inline ? 'panel-scroll' : 'card surah-table'}>
        <div className={inline ? 'panel-grid' : 'surah-rows'}>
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
      </div>
    </>
  );
}
