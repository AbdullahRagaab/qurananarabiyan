import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import PageHeader from '../components/PageHeader';
import MushafTools from '../components/MushafTools';
import { gregorianDate } from '../components/QaDate';
import ThemeToggle from '../ThemeToggle';
import PlaySurah from '../components/PlaySurah';
import { loadQuran } from '../quranText';
import { arNum, ayahUrl, setLastRead } from '../mushafIndex';
import { getLastPage, loadMushafPages, loadMushafPage, trimMushafPageCache, setLastPage } from '../mushafPage';
import { setMushafMode } from '../mushafIndex';
import { ensureFont, ensureBasmalaFont, releaseFonts, fontFamily, BISMA_CODES, isPageCached, cachedCount, TOTAL as QCF_TOTAL } from '../qcfFonts';
import OfflineSheet from '../components/MushafOffline';
import SurahBand from '../components/SurahBand';
import { useReadingFocus } from '../readingFocus';
import { completeWird, isWirdDone, setWirdDone, setWirdConfig, wirdConfig, wirdOwed, wirdOwedLine, wirdSync } from './Wird';
import { setOverlay, useBackClose } from '../overlay';

// The printed page: fifteen lines laid out exactly as the Madani mushaf prints them, one page
// on the screen at a time. Nothing scrolls inside a page; a swipe in any direction, the two
// buttons, or the arrow keys turn to the next or the previous page.
// Height / width of the page on a phone, as in the approved mockup.
const RATIO = 1.95;
// The smallest type the page may be set in on a phone: below this the printed page stops being
// readable, so the paper's width is what gives way.
const TYPE_FLOOR = 14;
const TOTAL = 604;

// A line of the printed page as the words and the ayah medallions it is made of.
const TOKEN = /\{(\d+):(\d+)\}/g;
function lineItems(text) {
  const items = [];
  let last = 0;
  TOKEN.lastIndex = 0;
  let m = TOKEN.exec(text);
  while (m) {
    const between = text.slice(last, m.index).trim();
    if (between) for (const w of between.split(/\s+/)) if (w) items.push({ w });
    items.push({ s: Number(m[1]), a: Number(m[2]) });
    last = m.index + m[0].length;
    m = TOKEN.exec(text);
  }
  const tail = text.slice(last).trim();
  if (tail) for (const w of tail.split(/\s+/)) if (w) items.push({ w });
  return items;
}

// القراءة على الشاشة كاملة: لا شريط تطبيق فوق الصفحة، وسبيل خروج صغير في طرفها.
function Shell({ children }) {
  return (
    <div className="layout mpage-full">
      <main className="content mpage-content">
        {children}
      </main>
    </div>
  );
}

// The verse as the app's own text has it, without the basmala the first verse carries.
function verseText(quran, s, a) {
  const row = (quran?.verses?.[String(s)] || []).find((v) => v.n === a);
  if (!row) return '';
  if (a === 1 && s !== 1) {
    const basmala = quran.verses['1'][0].t;
    if (row.t.startsWith(basmala + ' ')) return row.t.slice(basmala.length + 1);
  }
  return row.t;
}

// What one ayah offers once it is tapped on the page: its text, its tafsir, its recitation and
// the usual share. The sheet is the same one the mushaf tools use, so the page keeps its frame.
function AyahSheet({ quran, pageIndex, s, a, onClose }) {
  useEffect(() => { setOverlay('mushaf-ayah', true); return () => setOverlay('mushaf-ayah', false); }, []);
  useBackClose(true, onClose);
  const [said, setSaid] = useState('');
  const surah = pageIndex.surah(s);
  const text = verseText(quran, s, a);
  const link = ayahUrl(s, a);
  const body = 'سورة ' + (surah?.name || '') + ' - الآية ' + arNum(a) + '\n' + text + '\n' + link;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(body);
      setSaid('تم نسخ الآية والرابط');
    } catch (e) {
      setSaid('تعذّر النسخ، حاول من متصفح آخر');
    }
  };
  const share = async () => {
    try {
      await navigator.share({ title: 'سورة ' + (surah?.name || '') + ' - الآية ' + arNum(a), text: body, url: link });
      onClose();
    } catch (e) { /* the person closed the sheet */ }
  };
  return (
    <div className="msheet-backdrop" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="msheet" role="dialog" aria-label="الآية" aria-modal="true">
        <div className="msheet-head">
          <strong>سورة {surah?.name} · الآية {arNum(a)}</strong>
          <button type="button" className="msheet-x" aria-label="إغلاق" onClick={onClose}>✕</button>
        </div>
        <div className="msheet-body">
          <p className="quran-text mpage-sheet-verse" dir="rtl" lang="ar">{text}</p>
          <div className="mshare-actions">
            <Link className="btn primary" to={`/tafsir/${s}?ayah=${a}`} onClick={onClose}>التفسير</Link>
            <PlaySurah n={s} className="btn" label={'▶ تلاوة سورة ' + (surah?.name || '')} title={'تشغيل سورة ' + (surah?.name || '')} />
            {typeof navigator.share === 'function' && <button type="button" className="btn" onClick={share}>مشاركة</button>}
            <button type="button" className="btn" onClick={copy}>نسخ النص والرابط</button>
            <Link className="btn" to={`/mushaf/${s}?ayah=${a}`} onClick={onClose}>وضع الآيات</Link>
          </div>
          {said && <p className="muted" role="status">{said}</p>}
        </div>
      </div>
    </div>
  );
}

export default function MushafPage({ wird = false }) {
  const { p } = useParams();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const onReadingTap = useReadingFocus();

  const [data, setData] = useState(null);
  const [quran, setQuran] = useState(null);
  const [failed, setFailed] = useState(false);
  const [tools, setTools] = useState(false);
  const [sheet, setSheet] = useState(null);
  const [hit, setHit] = useState(0);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [font, setFont] = useState(16);
  const [fontsReady, setFontsReady] = useState(0);
  // The printed page: the page's own font, its own glyph positions. Until that font is on the
  // device the same page is drawn in the text face, so the reader never waits on an empty page.
  const [offline, setOffline] = useState(false);
  // الشريط السفلي وأدوات المصحف تظهر بلمسة في وسط الصفحة وتختفي بمثلها؛ الشريط العلوي لا يعود أبدًا
  // ورد اليوم في وضع الصفحة: عدده وصفحته كما ضبطه، وعلامة إتمامه، في شريط يظهر مع الأدوات.
  const [wirdCfg, setWirdCfgState] = useState(() => (wird ? wirdConfig() : null));
  const [wirdDone, setWirdDoneState] = useState(() => (wird ? isWirdDone() : false));
  const [wirdOwedState, setWirdOwedState] = useState(() => (wird ? (wirdSync(), wirdOwed()) : 0));
  // فتح الورد وعليه دَين: يُفتح شريط الورد من نفسه ليقرأ ما عليه دون أن يبحث عنه.
  useEffect(() => {
    if (wird && wirdOwedState > 0) setTools(true);
  }, [wird, wirdOwedState]);
  // الحقلان يحتفظان بالنص كما هو مكتوب، فارغًا أو ناقصًا، حتى يخرج المؤشر منهما.
  const [wirdDraft, setWirdDraft] = useState(() => {
    const c = wird ? wirdConfig() : { count: 2, start: 1 };
    return { count: String(c.count), start: String(c.start) };
  });
  // التاريخ الميلادي بصيغة التطبيق نفسها (ar-EG) مع اسم اليوم، سطر عنوان الشريط.
  const wirdDate = useMemo(() => {
    try {
      const day = new Intl.DateTimeFormat('ar-EG', { weekday: 'long' }).format(new Date());
      return `${day} ${gregorianDate()}`.trim();
    } catch (e) {
      return gregorianDate();
    }
  }, []);
  const [storedPages, setStoredPages] = useState(null);
  const [pageStored, setPageStored] = useState(false);

  const stageRef = useRef(null);
  const linesRef = useRef(null);
  const drag = useRef(null);
  const fitTries = useRef(0);
  const longPress = useRef(null);
  const longPressFired = useRef(false);

  // ورد اليوم: صفحتان في اليوم، والتقليب يمشي عليهما لا على المصحف كله.
  const wirdPages = useMemo(() => {
    if (!wird || !wirdCfg) return null;
    const out = [];
    for (let i = 0; i < wirdCfg.count; i += 1) out.push(((wirdCfg.start - 1 + i) % 604) + 1);
    return out;
  }, [wird, wirdCfg]);
  const wirdPick = (n) => (wirdPages && wirdPages.includes(n) ? n : wirdPages ? wirdPages[0] : n);
  const pageNo = wird
    ? wirdPick(Number(p) || (wirdPages && wirdPages[0]) || 1)
    : Math.min(TOTAL, Math.max(1, Number(p) || getLastPage() || 1));
  // The printed pages around this one are prepared before the turn: the layout is already in hand
  // and the page's font is already loaded, so a swipe paints a whole page in one go instead of
  // falling back to the text face while it fetches. Only three pages each side are kept; anything
  // further out is released, so flipping through the book does not grow the page.
  const WINDOW = 3;
  const prepared = useRef(new Map());
  const fontsIn = useRef(new Set());
  const [, setWarm] = useState(0);
  const showN = pageNo;
  const page = data ? data.page(showN) : null;
  const v2Page = prepared.current.get(pageNo) || null;
  const useQcf = Boolean(v2Page) && fontsIn.current.has(pageNo);

  // The page data comes on its own, with nothing shown while it does: the frame is already
  // there and the words appear in it the moment it lands.
  useEffect(() => {
    let live = true;
    loadMushafPages().then((d) => { if (live) setData(d); }).catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, []);

  // The window around the page being read: this page first, then outward one step at a time, so
  // the next turn is always the one already waiting. Everything outside the window is released.
  useEffect(() => {
    let live = true;
    const keep = new Set();
    for (let d = -WINDOW; d <= WINDOW; d += 1) {
      const n = pageNo + d;
      if (n >= 1 && n <= TOTAL) keep.add(n);
    }
    trimMushafPageCache(keep);
    releaseFonts(keep);
    for (const n of [...prepared.current.keys()]) if (!keep.has(n)) prepared.current.delete(n);
    for (const n of [...fontsIn.current]) if (!keep.has(n)) fontsIn.current.delete(n);

    const bring = async (n) => {
      if (prepared.current.has(n) && fontsIn.current.has(n)) return;
      const jobs = [];
      if (!prepared.current.has(n)) {
        jobs.push(loadMushafPage(n)
          .then((d) => { if (live && d) prepared.current.set(n, d); })
          .catch(() => { /* a page that fails costs nothing */ }));
      }
      if (!fontsIn.current.has(n)) {
        jobs.push(ensureFont(n)
          .then((ok) => { if (live && ok) fontsIn.current.add(n); })
          .catch(() => { /* the text face still draws it */ }));
      }
      await Promise.all(jobs);
      if (live) setWarm((v) => v + 1);
    };

    const order = [pageNo];
    for (let d = 1; d <= WINDOW; d += 1) order.push(pageNo + d, pageNo - d);
    (async () => {
      for (const n of order) {
        if (!live) return;
        if (n < 1 || n > TOTAL) continue;
        await bring(n);
      }
    })();
    ensureBasmalaFont();
    return () => { live = false; };
  }, [pageNo]);

  // What is really stored on this device: read from the cache, never assumed.
  useEffect(() => {
    let live = true;
    isPageCached(pageNo).then((v) => { if (live) setPageStored(v); });
    cachedCount().then((v) => { if (live) setStoredPages(v); });
    return () => { live = false; };
  }, [pageNo, useQcf, offline]);

  // The paper needs the height: on a phone the app's own bottom bar steps aside while a page is
  // open, exactly as the approved mockup has it. The header still carries the menu and خروج, and
  // the mushaf tools stay at the bottom.
  useEffect(() => {
    document.body.classList.add('qa-mpage');
    return () => document.body.classList.remove('qa-mpage');
  }, []);

  // The mushaf tools step aside while the page is read, and slide back in on their own button.
  useEffect(() => {
    document.body.classList.toggle('qa-mpage-tools-open', tools);
    return () => document.body.classList.remove('qa-mpage-tools-open');
  }, [tools]);

  // The verse text behind the ayah sheet and the search, the same file the readers use.
  useEffect(() => {
    let live = true;
    loadQuran().then((d) => { if (live) setQuran(d); }).catch(() => { /* the page still reads */ });
    return () => { live = false; };
  }, []);

  // The printed face is measured once it has really loaded: a fitted size taken from the
  // fallback face would be wrong on every page.
  useEffect(() => {
    let live = true;
    const go = async () => {
      try {
        if (document.fonts) {
          await document.fonts.load('20px "QA Mushaf"');
          await document.fonts.ready;
        }
      } catch (e) { /* the fallback face still draws the page */ }
      if (live) setFontsReady((v) => v + 1);
    };
    go();
    return () => { live = false; };
  }, []);

  // ضبط الورد من داخل صفحة المصحف: العدد والصفحة يُحفظان كما في صفحة الورد، والفراغ أو الرقم
  // الناقص مسموح أثناء الكتابة، والتصحيح عند الخروج من الحقل.
  const commitWirdField = (which, raw) => {
    const base = wirdCfg || wirdConfig();
    const max = which === 'count' ? 20 : 604;
    const n = Math.round(Number(raw));
    const value = Number.isFinite(n) && String(raw).trim() !== ''
      ? Math.min(max, Math.max(1, n))
      : base[which];
    const next = { ...base, [which]: value };
    setWirdCfgState(next);
    setWirdConfig(next);
    setWirdDraft({ count: String(next.count), start: String(next.start) });
    const pages = [];
    for (let i = 0; i < next.count; i += 1) pages.push(((next.start - 1 + i) % 604) + 1);
    if (!pages.includes(pageNo)) navigate(`/wird/page/${pages[0]}`, { replace: true });
  };

  const turn = useCallback((dir) => {
    let next;
    if (wirdPages) {
      const at = wirdPages.indexOf(pageNo);
      next = wirdPages[at + dir];
      if (!next) return;
    } else {
      next = Math.min(TOTAL, Math.max(1, pageNo + dir));
    }
    if (next === pageNo) return;
    // Turning a page replaces the entry: flipping through the mushaf must not fill up the
    // back button with every page the reader passed.
    navigate(wirdPages ? `/wird/page/${next}` : `/mushaf/page/${next}`, { replace: true });
  }, [pageNo, navigate, wirdPages]);

  // Where the reader stopped, kept on this device for the index's "متابعة القراءة".
  useEffect(() => {
    if (!page || wird) return;
    setLastPage(pageNo);
    setMushafMode('page');
    const [s, a] = page.first.split(':').map(Number);
    setLastRead({ surah: s, surahName: data.surah(s)?.name || '', ayah: a, page: pageNo });
  }, [pageNo, page, data, wird]);

  // A link that carries an ayah marks the line it is printed on for a moment.
  useEffect(() => {
    const wanted = Number(params.get('ayah'));
    if (!wanted || !page) return undefined;
    setHit(wanted);
    const timer = setTimeout(() => setHit(0), 3200);
    return () => clearTimeout(timer);
  }, [params, page]);

  // The paper fills the space the frame leaves, at the proportions of a printed page.
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return undefined;
    const measure = () => setBox({ w: el.clientWidth, h: el.clientHeight });
    measure();
    let ro = null;
    if (typeof ResizeObserver === 'function') { ro = new ResizeObserver(measure); ro.observe(el); }
    window.addEventListener('resize', measure);
    return () => {
      if (ro) ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [data]);

  // The page keeps the printed page's proportions and takes the largest size the frame allows:
  // on a phone the width binds and it fills the screen, on a wide window the height binds and the
  // page stands as tall as the window lets it, up to a size past any phone.
  // The paper is the screen: no margin, no letterboxing. The type is still one size for the book,
  // taken from the width, and the fifteen rows share whatever height is left at one pitch.
  const paperW = box.w;
  const paperH = box.h;

  // The type size. A printed mushaf is set in one size from the first page to the last, so the
  // page takes the size the widest line of the whole book allows and keeps it: never smaller than
  // the reading floor, and never so large that a line wraps or its ink outgrows its row.
  // Before the first paint, so the page is never shown at one size and then set at another.
  useLayoutEffect(() => {
    const el = linesRef.current;
    if (!el || !page) return;
    const rows = [...el.children].filter((r) => r.dataset.l && r.children.length);
    if (!rows.length) return;
    const rowH = el.clientHeight / 15;
    // The height the band and the basmalas take before the text lines share what is left, with
    // the space they hold off the lines above and below them.
    let extraH = 0;
    for (const r of [...el.children]) {
      if (r.dataset.l) continue;
      const cs = getComputedStyle(r);
      extraH += r.getBoundingClientRect().height
        + (parseFloat(cs.marginTop) || 0) + (parseFloat(cs.marginBottom) || 0);
    }
    // A box that has not been laid out yet says nothing about the type size: try again on the
    // next frame instead of fitting the page to nothing.
    if (rowH < 12 || el.clientWidth < 100) {
      if (fitTries.current < 4) { fitTries.current += 1; requestAnimationFrame(() => setFontsReady((v) => v + 1)); }
      return;
    }
    fitTries.current = 0;
    // One size for the whole book, as the print sets it. The widest line anywhere in the mushaf
    // is page 254 at 1636.4px per 100px of type in that page's own font, measured over all 604
    // pages, so the page's text width divided by that ratio is the size every page takes - a short
    // page does not set its few lines larger than a full one.
    let size;
    if (useQcf && v2Page) {
      // Two limits, and the smaller wins: the width the widest line of the book allows, and the
      // height fifteen rows plus the foot line allow. On a phone the height is what binds, and
      // taking the size from the width alone pushed the last row under the footer.
      const byWidth = (paperW > 0 ? paperW - 20 : el.clientWidth) / 16.364;
      const rowInk = 2.344; // a row of the print is this many times the type size
      const byHeight = el.clientHeight / (15 * rowInk);
      size = Math.min(60, byWidth, byHeight);
    } else {
      size = Math.min(Math.max(TYPE_FLOOR, el.clientWidth / 21.6), 26);
    }
    size = Math.round(size * 100) / 100;
    el.style.fontSize = size + 'px';
    setFont(size);
    // The box is measured again whenever it changes width. The first measurement can be taken
    // before the paper has settled to its full size, and a page fitted to a box that is 100 px
    // too narrow sets the whole book too small.
    if (el.__fitRO) el.__fitRO.disconnect();
    let lastW = el.clientWidth;
    const ro = new ResizeObserver(() => {
      if (Math.abs(el.clientWidth - lastW) > 2) {
        lastW = el.clientWidth;
        setFontsReady((v) => v + 1);
      }
    });
    ro.observe(el);
    el.__fitRO = ro;

    // Fifteen slots at one pitch, identical on every page, filled from the top: a short page is a
    // short page with blank paper under it, never lines spread out to fill the height. A band and
    // a basmala each take one slot like any line of text.
    const pitch = Math.max(12, Math.floor(el.clientHeight / 15));
    el.style.setProperty('--mpage-row', pitch + 'px');

    // كل سطر يُمدّ إلى عرض الصفحة كما في المطبوع: مقياس أفقي بسيط للسطر، لا يغيّر حجم الحرف ولا
    // تباعد الأسطر، ويُترك السطر الذي لا يحتاج أكثر من واحد بالمئة كما هو.
    // In the same pass as the size and the pitch: the page is never painted unjustified and then
    // pulled out to the margins a frame later.
    {
      const box = el.clientWidth;
      for (const r of [...el.children]) {
        const inner = r.firstElementChild;
        if (!r.dataset.l || !inner) continue;
        inner.style.display = 'inline-block';
        inner.style.transform = '';
        // عرض الحبر نفسه، لا الصندوق حوله: الصندوق قد يكون بعرض السطر كاملًا فيعطي مقياسًا واحدًا
        // ولا يمدّ شيئًا. المدى يقيس ما رُسم فعلًا.
        const range = document.createRange();
        range.selectNodeContents(inner);
        const w = range.getBoundingClientRect().width;
        if (!w || !box) continue;
        const k = Math.min(1.06, box / w);
        if (k > 1.01) {
          inner.style.transformOrigin = 'right center';
          inner.style.transform = `scaleX(${k})`;
        }
      }
    }
  }, [page, paperW, paperH, fontsReady, useQcf, v2Page]);

  // Turning the page with the arrow keys, the way the swipes go.
  useEffect(() => {
    const onKey = (e) => {
      if (e.target && e.target.closest && e.target.closest('input, textarea')) return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); turn(1); }
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); turn(-1); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [turn]);

  function onPointerDown(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    drag.current = { x: e.clientX, y: e.clientY, t: Date.now() };
  }

  function onPointerUp(e) {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (Date.now() - d.t > 900) return;
    const ax = Math.abs(dx);
    const ay = Math.abs(dy);
    if (Math.max(ax, ay) < 40) return;
    // The page turns sideways only: a vertical swipe leaves the page where it is.
    // A swipe to the right goes forward and a swipe to the left goes back.
    if (ax <= ay) return;
    turn(dx < 0 ? -1 : 1);
  }

  if (failed) {
    return (
      <Shell>
        <div className="error">تعذّر تحميل صفحات المصحف. تأكد من اتصالك بالإنترنت ثم حاول مرة أخرى.</div>
        <button className="btn primary" onClick={() => window.location.reload()}>إعادة المحاولة</button>
      </Shell>
    );
  }

  // Before the page data lands: the empty page, with nothing written on it and no message.
  if (!page) {
    return (
      <Shell>
        <div className="mpage-stage" ref={stageRef}>
          <div className="mpaper is-empty" style={{ width: paperW || undefined, height: paperH || undefined, '--mpage-w': paperW || undefined }} />
        </div>
      </Shell>
    );
  }

  // The rows come from the same layout the glyphs come from. While the page's own font is there
  // that is the runtime layout, whose bands and basmalas already sit on their own lines; the older
  // fifteen-line file is only the fallback for the text face.
  const layout = useQcf && v2Page ? v2Page : page;
  const heads = new Map((layout.heads || []).map((h) => [h.l, h]));
  const texts = new Map(layout.lines);
  // A surah that starts at the top of the page with one free line keeps its band above the
  // fifteen counted lines, so the band never takes a line the text needs.
  const topHead = heads.get(1) && heads.get(1).b === 1 ? heads.get(1) : null;
  if (topHead) heads.delete(1);

  const band = (s, key) => {
    const surah = data.surah(s);
    return (
      <SurahBand
        // A new key when the page's type size changes, so the name is fitted again against the
        // band at its new size instead of keeping a fit taken at the old one.
        key={key + '-' + Math.round(font)}
        name={surah?.name}
        place={surah?.place === 'makkah' ? 'مكية' : 'مدنية'}
        ayahs={arNum(surah?.ayahs || 0) + ' آية'}
      />
    );
  };

  // What the page carries, row by row: a surah band and a basmala take rows of their own.
  const plan = [];
  for (let l = 1; l <= 15; l += 1) {
    const head = heads.get(l);
    if (head) {
      plan.push({ kind: 'band', key: 'h' + l, s: head.s });
      if (head.b === 2) {
        plan.push({ kind: 'basmala', key: 'b' + l });
        l += 1;
      }
      continue;
    }
    const text = texts.get(l);
    if (!text) continue;
    plan.push({ kind: 'line', key: 'l' + l, l, text });
  }
  // A page its surah fills to the last line is set the way the printed page sets it: every line
  // runs from edge to edge, and only the line that ends a surah is left short. A page whose surah
  // ends early keeps the centred block the printed page gives it.
  const fullPage = plan.length >= 15;

  const rows = plan.map((row) => {
    if (row.kind === 'band') {
      return band(row.s, row.key);
    }
    if (row.kind === 'basmala') {
      // In the print the basmala is a line of the page, drawn in the print's own calligraphic
      // piece: set from page 1's font while the page's font is there, and as text until it is.
      return (
        <div className={'mpage-basmala' + (useQcf ? ' is-qcf' : '')} key={row.key}>
          <span>{useQcf ? BISMA_CODES : data.basmala}</span>
        </div>
      );
    }
    if (useQcf) {
      const runs = new Map(v2Page.lines).get(row.l) || [];
      return (
        <div className="mpage-line" data-l={row.l} key={row.key}>
          <span className="mpage-qcf-in">
            {runs.map((r, i) => {
              const [s, a] = r[0].split(':').map(Number);
              return (
                <span
                  className={'mpage-qcf-run' + (hit === a ? ' is-hit' : '')}
                  key={i}
                  role="button"
                  tabIndex={0}
                  // لمسة واحدة على الآية تُظهر الشريطين ولا تفتح الورقة؛ الورقة بالضغط المطوّل عليها.
                  onPointerDown={() => {
                    clearTimeout(longPress.current);
                    longPressFired.current = false;
                    longPress.current = setTimeout(() => { longPress.current = null; longPressFired.current = true; setSheet({ s, a }); }, 500);
                  }}
                  onPointerUp={() => { clearTimeout(longPress.current); longPress.current = null; }}
                  onPointerLeave={() => { clearTimeout(longPress.current); longPress.current = null; }}
                  onContextMenu={(e) => e.preventDefault()}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (longPressFired.current) { longPressFired.current = false; return; }
                    setTools((v) => !v);
                  }}
                >
                  {r[1]}
                </span>
              );
            })}
          </span>
        </div>
      );
    }
    const items = lineItems(row.text);
    const lastAyah = [...items].reverse().find((it) => !it.w);
    const endsSurah = Boolean(lastAyah) && data.surah(lastAyah.s)?.ayahs === lastAyah.a;
    const isHit = hit && items.some((it) => it.a === hit);
    return (
      <div
        className={'mpage-line'
          + (fullPage && !endsSurah ? ' is-full' : '')
          + (isHit ? ' is-hit' : '')}
        data-l={row.l}
        key={row.key}
      >
        {items.map((it, i) => (it.w
          ? <span className="mpage-w" key={i}>{it.w}</span>
          : (
            <button
              type="button"
              className="mpage-ayah"
              key={i}
              aria-label={'الآية ' + it.a + ' من سورة ' + (data.surah(it.s)?.name || '')}
              // لمسة واحدة على الآية تُظهر الشريطين ولا تفتح الورقة؛ الورقة بالضغط المطوّل عليها.
              onPointerDown={() => {
                clearTimeout(longPress.current);
                longPressFired.current = false;
                longPress.current = setTimeout(() => { longPress.current = null; longPressFired.current = true; setSheet({ s: it.s, a: it.a }); }, 500);
              }}
              onPointerUp={() => { clearTimeout(longPress.current); longPress.current = null; }}
              onPointerLeave={() => { clearTimeout(longPress.current); longPress.current = null; }}
              onContextMenu={(e) => e.preventDefault()}
              onClick={(e) => {
                e.stopPropagation();
                if (longPressFired.current) { longPressFired.current = false; return; }
                setTools((v) => !v);
              }}
            >
              {arNum(it.a)}
            </button>
          )))}
      </div>,
    );
  });

  const firstSurah = Number(page.first.split(':')[0]);
  // السورة التي تُفتح بها الصفحة: اسمها ومكية أو مدنية، لرأس الصفحة، كما في المصحف المطبوع.
  const pageSurah = data?.surah?.(firstSurah) || null;
  const firstAyah = Number(page.first.split(':')[1]);

  // What is stored on this device, said plainly. On a phone this line does not sit under the
  // page - it would break the page's stand-alone look - and lives inside أدوات المصحف instead.
  const offlineLine = (
    <>
      <span>
        {pageStored
          ? 'هذه الصفحة محفوظة وتعمل دون اتصال'
          : 'هذه الصفحة غير محفوظة، وتحتاج الاتصال في كل مرة'}
      </span>
      <span aria-hidden="true">·</span>
      <span>المحفوظ: {storedPages === null ? '…' : arNum(storedPages)} من {arNum(QCF_TOTAL)} صفحة</span>
      <button type="button" className="mpage-offline-btn" onClick={() => setOffline(true)}>
        {storedPages >= QCF_TOTAL ? 'إدارة التحميل' : 'تحميل المصحف دون اتصال'}
      </button>
    </>
  );

  return (
    <Shell>
      <div
        className="mpage-stage"
        onClick={() => setTools((v) => !v)}
        ref={stageRef}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => { drag.current = null; }}
      >
        <div
          className="mpaper"
          style={{ width: paperW || undefined, height: paperH || undefined, '--mpage-w': paperW || undefined }}
          onClick={onReadingTap}
        >
          {/* رأس الصفحة: اسم السورة التي تُفتح بها الصفحة ومكية أو مدنية، بخط التذييل نفسه وحجمه. */}
          <div className="mpage-head">
            <span>{pageSurah ? `سورة ${pageSurah.name}` : ''}</span>
            <span>{pageSurah ? (pageSurah.place === 'makkah' ? 'مكية' : 'مدنية') : ''}</span>
          </div>
          {topHead && <div className="mpage-band is-top">{band(topHead.s)}</div>}
          <div
            className={'mpage-lines' + (useQcf ? ' is-qcf' : '')}
            ref={linesRef}
            style={{ fontSize: font + 'px', fontFamily: useQcf ? `'${fontFamily(showN)}', 'QA Mushaf', serif` : undefined }}
            dir="rtl"
            lang="ar"
          >
            {rows}
          </div>
      <div className="mpage-foot">
            <span>الجزء {arNum(page.juz)}</span>
            <span className="mpage-pageno">{arNum(page.n)}</span>
            <span>الحزب {arNum(page.hizb)}</span>
          </div>
        </div>
      </div>

      {/* مع بقية الأدوات: مفتاح الوضع الليلي/النهاري في أعلى اليمين، بنفس زر التطبيق. */}
      {tools && <ThemeToggle />}

      {wird && (
        <div className="wird-bar" role="group" aria-label="ورد اليوم">
          <div className="wird-bar-head">
            <span className="wird-bar-rule" aria-hidden="true" />
            <span className="wird-bar-date">{wirdDate}</span>
            <span className="wird-bar-rule" aria-hidden="true" />
          </div>
          {wirdOwedState > 0 && (
            <p className="wird-bar-owed">{wirdOwedLine(wirdOwedState, (wirdCfg || wirdConfig()).count)}</p>
          )}
          <div className="wird-bar-row">
            <button
              type="button"
              className={'wird-bar-done' + (wirdDone ? ' is-done' : '')}
              aria-pressed={wirdDone}
              onClick={() => {
                // ورد متراكم عليه: القراءة تسدّد يومًا متأخرًا وتقدّم الصفحات، وإلا سجّلت ورد اليوم.
                if (wirdOwedState > 0) {
                  const r = completeWird();
                  setWirdCfgState({ start: r.start, count: r.count });
                  setWirdDraft({ count: String(r.count), start: String(r.start) });
                  setWirdOwedState(r.owed);
                  setWirdDoneState(isWirdDone());
                  const nextPages = [];
                  for (let i = 0; i < r.count; i += 1) nextPages.push(((r.start - 1 + i) % 604) + 1);
                  if (!nextPages.includes(pageNo)) navigate(`/wird/page/${nextPages[0]}`, { replace: true });
                  return;
                }
                const next = !wirdDone;
                setWirdDoneState(next);
                setWirdDone(next);
              }}
            >
              {wirdDone ? '✓ تم الورد' : 'تم الورد'}
            </button>
            <div className="wird-bar-fields">
              <label className="wird-bar-field">
                <span>صفحات</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min="1"
                  max="20"
                  value={wirdDraft.count}
                  onChange={(e) => setWirdDraft((d) => ({ ...d, count: e.target.value }))}
                  onBlur={(e) => commitWirdField('count', e.target.value)}
                />
              </label>
              <label className="wird-bar-field">
                <span>من صفحة</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min="1"
                  max="604"
                  value={wirdDraft.start}
                  onChange={(e) => setWirdDraft((d) => ({ ...d, start: e.target.value }))}
                  onBlur={(e) => commitWirdField('start', e.target.value)}
                />
              </label>
            </div>
          </div>
        </div>
      )}

      <div className="mushaf-tools-gap" aria-hidden="true" />
      {quran && (
        <MushafTools
          data={quran}
          surah={firstSurah}
          surahName={data.surah(firstSurah)?.name || ''}
          page={pageNo}
          onGo={(s, a) => navigate(`/mushaf/page/${data.pageOf(s, a)}`)}
          onGoPage={(n) => navigate(`/mushaf/page/${n}`)}
          getAyah={() => firstAyah}
          onScrollView={() => navigate(wird ? '/wird/text' : `/mushaf/${firstSurah}?ayah=${firstAyah}`)}
        />
      )}

      {offline && <OfflineSheet onClose={() => setOffline(false)} />}

      {sheet && (
        <AyahSheet
          quran={quran}
          pageIndex={data}
          s={sheet.s}
          a={sheet.a}
          onClose={() => setSheet(null)}
        />
      )}
    </Shell>
  );
}
