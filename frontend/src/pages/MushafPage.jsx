import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import PageHeader from '../components/PageHeader';
import MushafTools from '../components/MushafTools';
import PlaySurah from '../components/PlaySurah';
import { loadQuran } from '../quranText';
import { arNum, ayahUrl, setLastRead } from '../mushafIndex';
import { getLastPage, loadMushafPages, setLastPage } from '../mushafPage';
import { useReadingFocus } from '../readingFocus';
import { setOverlay, useBackClose } from '../overlay';

// The printed page: fifteen lines laid out exactly as the Madani mushaf prints them, one page
// on the screen at a time. Nothing scrolls inside a page; a swipe in any direction, the two
// buttons, or the arrow keys turn to the next or the previous page.
const RATIO = 1.45; // height / width of a printed mushaf page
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

function Shell({ children }) {
  return (
    <div className="layout">
      <PageHeader title={'المصحف'} extra={[{ to: '/tafsir', label: 'المصحف بالتفسير' }]} />
      <main className="content mpage-content">{children}</main>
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

export default function MushafPage() {
  const { p } = useParams();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const onReadingTap = useReadingFocus();

  const [data, setData] = useState(null);
  const [quran, setQuran] = useState(null);
  const [failed, setFailed] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [sheet, setSheet] = useState(null);
  const [hit, setHit] = useState(0);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [font, setFont] = useState(16);
  const [fullRows, setFullRows] = useState(null);
  const [fontsReady, setFontsReady] = useState(0);

  const stageRef = useRef(null);
  const linesRef = useRef(null);
  const drag = useRef(null);

  const pageNo = Math.min(TOTAL, Math.max(1, Number(p) || getLastPage() || 1));
  const page = data ? data.page(pageNo) : null;

  // The page data comes on its own, with nothing shown while it does: the frame is already
  // there and the words appear in it the moment it lands.
  useEffect(() => {
    let live = true;
    loadMushafPages().then((d) => { if (live) setData(d); }).catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, []);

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

  const turn = useCallback((dir) => {
    const next = Math.min(TOTAL, Math.max(1, pageNo + dir));
    if (next === pageNo) return;
    // Turning a page replaces the entry: flipping through the mushaf must not fill up the
    // back button with every page the reader passed.
    navigate(`/mushaf/page/${next}`, { replace: true });
  }, [pageNo, navigate]);

  // Where the reader stopped, kept on this device for the index's "متابعة القراءة".
  useEffect(() => {
    if (!page) return;
    setLastPage(pageNo);
    const [s, a] = page.first.split(':').map(Number);
    setLastRead({ surah: s, surahName: data.surah(s)?.name || '', ayah: a, page: pageNo });
  }, [pageNo, page, data]);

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

  const paperW = box.w > 0 ? Math.min(box.w, box.h / RATIO, 560) : 0;
  const paperH = paperW * RATIO;

  // One type size for the whole page: the largest that keeps every line on its own line and
  // every line inside the page's height. A printed page has no ragged wrapping, so the size
  // is found by measuring, not guessed.
  useEffect(() => {
    const el = linesRef.current;
    if (!el || !page) return;
    const rows = [...el.children];
    if (!rows.length) return;
    const rowH = el.clientHeight / 15;
    let lo = 8;
    let hi = 44;
    for (let i = 0; i < 7; i += 1) {
      const mid = (lo + hi) / 2;
      el.style.fontSize = mid + 'px';
      const over = rows.some((r) => r.scrollWidth > r.clientWidth + 1);
      if (over) hi = mid; else lo = mid;
    }
    el.style.fontSize = '';
    const byHeight = rowH * 0.74;
    const size = Math.max(8, Math.min(lo, byHeight, 32));
    setFont(size);
    // Which lines already reach the page's edge: only those are spread to it, so a short line
    // keeps the mushaf's own word spacing instead of being stretched across the page.
    el.style.fontSize = size + 'px';
    const full = new Set();
    for (const r of rows) {
      if (!r.dataset.l || !r.children.length) continue;
      // The width the line takes with the mushaf's own word spacing, before anything is spread:
      // the distance between the outermost words as they sit centred.
      const boxes = [...r.children].map((c) => c.getBoundingClientRect());
      const natural = Math.max(...boxes.map((b) => b.right)) - Math.min(...boxes.map((b) => b.left));
      if (natural >= r.clientWidth * 0.97) full.add(Number(r.dataset.l));
    }
    el.style.fontSize = '';
    setFullRows(full);
  }, [page, paperW, paperH, zoom, fontsReady]);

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
    // An enlarged page pans; it only turns from its own buttons, so a pan never loses the place.
    if (zoom > 1) return;
    if (ax >= ay) turn(dx < 0 ? 1 : -1);
    else turn(dy < 0 ? 1 : -1);
  }

  const surahLine = useMemo(() => {
    if (!page || !data) return '';
    return data.surahsOn(page).map((s) => 'سورة ' + (data.surah(s)?.name || '')).join(' · ');
  }, [page, data]);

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
        <div className="mpage-bar" aria-hidden="true" />
        <div className="mpage-stage" ref={stageRef}>
          <div className="mpaper is-empty" style={{ width: paperW || undefined, height: paperH || undefined }} />
        </div>
      </Shell>
    );
  }

  const rows = [];
  const heads = new Map((page.heads || []).map((h) => [h.l, h]));
  const texts = new Map(page.lines);
  for (let l = 1; l <= 15; l += 1) {
    const head = heads.get(l);
    if (head) {
      const surah = data.surah(head.s);
      const label = (
        <>
          <span className="mpage-band-name">سُورَةُ {surah?.name}</span>
          <span className="mpage-band-sub">{surah?.place === 'makkah' ? 'مكية' : 'مدنية'} · {arNum(surah?.ayahs || 0)} آية</span>
        </>
      );
      if (head.b === 1) {
        rows.push(
          <div className="mpage-band is-inline" key={'h' + l}>
            {label}
            <span className="mpage-band-basmala">{data.basmala}</span>
          </div>,
        );
      } else {
        rows.push(<div className="mpage-band" key={'h' + l}>{label}</div>);
        if (head.b === 2) {
          rows.push(<div className="mpage-basmala" key={'b' + l}>{data.basmala}</div>);
          l += 1;
        }
      }
      continue;
    }
    const text = texts.get(l);
    if (!text) { rows.push(<div className="mpage-line is-empty" data-l={l} key={'l' + l} />); continue; }
    const items = lineItems(text);
    const isHit = hit && items.some((it) => it.a === hit);
    rows.push(
      <div
        className={'mpage-line' + (fullRows && fullRows.has(l) ? ' is-full' : '') + (isHit ? ' is-hit' : '')}
        data-l={l}
        key={'l' + l}
      >
        {items.map((it, i) => (it.w
          ? <span className="mpage-w" key={i}>{it.w}</span>
          : (
            <button
              type="button"
              className="mpage-ayah"
              key={i}
              aria-label={'الآية ' + it.a + ' من سورة ' + (data.surah(it.s)?.name || '')}
              onClick={(e) => { e.stopPropagation(); setSheet({ s: it.s, a: it.a }); }}
            >
              {arNum(it.a)}
            </button>
          )))}
      </div>,
    );
  }

  const firstSurah = Number(page.first.split(':')[0]);
  const firstAyah = Number(page.first.split(':')[1]);

  return (
    <Shell>
      <div className="mpage-bar qa-reading-hide">
        <button type="button" className="btn small" onClick={() => turn(-1)} disabled={pageNo <= 1}>السابقة</button>
        <span className="mpage-where">{surahLine}</span>
        <button type="button" className="btn small" onClick={() => turn(1)} disabled={pageNo >= TOTAL}>التالية</button>
      </div>

      <div
        className={'mpage-stage' + (zoom > 1 ? ' is-zoomed' : '')}
        ref={stageRef}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => { drag.current = null; }}
      >
        <div
          className="mpaper"
          style={{ width: paperW * zoom || undefined, height: paperH * zoom || undefined }}
          onClick={onReadingTap}
        >
          <div className="mpage-lines" ref={linesRef} style={{ fontSize: font + 'px' }} dir="rtl" lang="ar">
            {rows}
          </div>
          <div className="mpage-foot">
            <span>الجزء {arNum(page.juz)}</span>
            <span className="mpage-pageno">{arNum(page.n)}</span>
            <span>الحزب {arNum(page.hizb)}</span>
          </div>
        </div>
      </div>

      <div className="mpage-under qa-reading-hide">
        <button type="button" className="btn small" onClick={() => setZoom((z) => Math.max(1, Math.round((z - 0.15) * 100) / 100))} disabled={zoom <= 1}>تصغير</button>
        <button type="button" className="btn small" onClick={() => setZoom((z) => Math.min(1.9, Math.round((z + 0.15) * 100) / 100))} disabled={zoom >= 1.9}>تكبير</button>
        <Link className="btn small" to={`/mushaf/${firstSurah}?ayah=${firstAyah}`}>وضع الآيات</Link>
      </div>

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
        />
      )}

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
