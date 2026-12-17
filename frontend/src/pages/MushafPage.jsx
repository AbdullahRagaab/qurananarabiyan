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
  const [tools, setTools] = useState(false);
  const [sheet, setSheet] = useState(null);
  const [hit, setHit] = useState(0);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [font, setFont] = useState(16);
  const [fullRows, setFullRows] = useState(null);
  const [edgeRows, setEdgeRows] = useState(null);
  const [fontsReady, setFontsReady] = useState(0);

  const stageRef = useRef(null);
  const linesRef = useRef(null);
  const drag = useRef(null);
  const fitTries = useRef(0);

  const pageNo = Math.min(TOTAL, Math.max(1, Number(p) || getLastPage() || 1));
  const page = data ? data.page(pageNo) : null;

  // The page data comes on its own, with nothing shown while it does: the frame is already
  // there and the words appear in it the moment it lands.
  useEffect(() => {
    let live = true;
    loadMushafPages().then((d) => { if (live) setData(d); }).catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, []);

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

  const paperW = box.w > 0 ? Math.min(box.w, box.h / RATIO, 430) : 0;
  const paperH = paperW * RATIO;

  // The type size. A printed mushaf is set in one size from the first page to the last, so the
  // page takes the size the widest line of the whole book allows and keeps it: never smaller than
  // the reading floor, and never so large that a line wraps or its ink outgrows its row.
  useEffect(() => {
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
    // The width of each line as the text itself sets it: the page's own justification is taken
    // off for the measurement, so a line stretched to the frame is not mistaken for a long line.
    const widths = (size) => {
      el.style.fontSize = size + 'px';
      const saved = rows.map((r) => [r.className, r.getAttribute('style')]);
      for (const r of rows) {
        r.classList.remove('is-full');
        r.classList.remove('is-edge');
        r.style.justifyContent = 'flex-start';
      }
      const out = rows.map((r) => {
        const boxes = [...r.children].map((c) => c.getBoundingClientRect());
        if (!boxes.length) return 0;
        return Math.max(...boxes.map((b) => b.right)) - Math.min(...boxes.map((b) => b.left));
      });
      rows.forEach((r, i) => {
        r.className = saved[i][0];
        if (saved[i][1] === null) r.removeAttribute('style'); else r.setAttribute('style', saved[i][1]);
      });
      return out;
    };
    // One size for the whole mushaf. The widest line in the book needs 21.6px of page width for
    // every 1px of type, measured over all 604 pages with this face, so the page's own text width
    // divides down to the size that holds on every page.
    const size = Math.min(Math.max(TYPE_FLOOR, el.clientWidth / 21.6), 26);
    const natural = widths(size);
    el.style.fontSize = size + 'px';
    setFont(Math.round(size * 100) / 100);

    // A short page spreads its lines, but only so far: past 1.6 times a normal line the spacing
    // stops growing and the block is centred in the page instead of being pushed to its edges.
    // The floor only keeps a line readable when a page carries several surah bands; it is low
    // enough that the rows never outgrow the box the bands left them.
    const rowMax = rowH * 1.6;
    const share = (el.clientHeight - extraH) / Math.max(1, rows.length);
    const row = Math.max(rowH * 0.8, Math.min(rowMax, share));
    el.style.setProperty('--mpage-row', Math.round(row * 100) / 100 + 'px');

    // A line whose words already reach most of the page is spread to both edges, the way the
    // printed page and the approved mockup set it; a short line keeps the mushaf's own word
    // spacing and starts at the right edge.
    const full = new Set();
    const edge = new Set();
    rows.forEach((r, i) => {
      const ratio = natural[i] / r.clientWidth;
      if (ratio >= 0.9) full.add(Number(r.dataset.l));
      else if (ratio >= 0.75) edge.add(Number(r.dataset.l));
    });
    setFullRows(full);
    setEdgeRows(edge);
  }, [page, paperW, paperH, fontsReady]);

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
        <div className="mpage-stage" ref={stageRef}>
          <div className="mpaper is-empty" style={{ width: paperW || undefined, height: paperH || undefined, '--mpage-w': paperW || undefined }} />
        </div>
      </Shell>
    );
  }

  const rows = [];
  const heads = new Map((page.heads || []).map((h) => [h.l, h]));
  const texts = new Map(page.lines);
  // A surah that starts at the top of the page with one free line keeps its band above the
  // fifteen counted lines, so the band never takes a line the text needs.
  const topHead = heads.get(1) && heads.get(1).b === 1 ? heads.get(1) : null;
  if (topHead) heads.delete(1);

  const band = (s) => {
    const surah = data.surah(s);
    return (
      <>
        <span className="mpage-band-name">سُورَةُ {surah?.name}</span>
        <span className="mpage-band-sub">{surah?.place === 'makkah' ? 'مكية' : 'مدنية'} · {arNum(surah?.ayahs || 0)} آية</span>
      </>
    );
  };

  for (let l = 1; l <= 15; l += 1) {
    if (l === 1 && topHead) {
      rows.push(<div className="mpage-basmala" key="b0"><span>{data.basmala}</span></div>);
      continue;
    }
    const head = heads.get(l);
    if (head) {
      rows.push(<div className="mpage-band" key={'h' + l}>{band(head.s)}</div>);
      if (head.b === 2) {
        rows.push(<div className="mpage-basmala" key={'b' + l}><span>{data.basmala}</span></div>);
        l += 1;
      }
      continue;
    }
    const text = texts.get(l);
    // A line the page leaves free is not drawn: the lines it does carry then share the whole
    // height of the page, the way the printed page spreads a short surah, and the type size
    // (measured against the fifteen-line page) does not change.
    if (!text) continue;
    const items = lineItems(text);
    const isHit = hit && items.some((it) => it.a === hit);
    rows.push(
      <div
        className={'mpage-line'
          + (fullRows && fullRows.has(l) ? ' is-full' : (edgeRows && edgeRows.has(l) ? ' is-edge' : ''))
          + (isHit ? ' is-hit' : '')}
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
      <div
        className="mpage-stage"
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
          {topHead && <div className="mpage-band is-top">{band(topHead.s)}</div>}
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

      <div className="mpage-turn qa-reading-hide" title={surahLine}>
        <button type="button" className="btn small" onClick={() => turn(-1)} disabled={pageNo <= 1}>
          <span aria-hidden="true">›</span> السابقة
        </button>
        <button type="button" className="mpage-tools-btn" aria-expanded={tools} onClick={() => setTools((v) => !v)}>
          {tools ? 'إخفاء الأدوات' : 'أدوات المصحف'}
        </button>
        <button type="button" className="btn small" onClick={() => turn(1)} disabled={pageNo >= TOTAL}>
          التالية <span aria-hidden="true">‹</span>
        </button>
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
