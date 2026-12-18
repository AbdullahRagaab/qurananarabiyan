import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import PageHeader from '../components/PageHeader';
import { arNum } from '../mushafIndex';
import { getLastPage, setLastPage } from '../mushafPage';

// The printed page as the King Fahd Complex sets it: every page of the mushaf has its own font,
// in which each word is a glyph at the position the print gives it, so the page is drawn with the
// print's own letters and nothing is stretched to fill a line. The word data comes from the same
// QCF v2 layout the fonts belong to: one page of glyph codes, line by line.
const TOTAL = 604;
const FONT_BASE = 'https://static.qurancdn.com/fonts/quran/hafs/v2/woff2';
const DATA_URL = '/quran/mushaf-pages-v2.json';

let cache = null;
let pending = null;
function loadPages() {
  if (cache) return Promise.resolve(cache);
  if (pending) return pending;
  pending = fetch(DATA_URL)
    .then((r) => { if (!r.ok) throw new Error('pages'); return r.json(); })
    .then((d) => {
      cache = { total: d.pages.length, page: (n) => d.pages[n - 1] || null };
      pending = null;
      return cache;
    })
    .catch((e) => { pending = null; throw e; });
  return pending;
}

const fontFamily = (n) => `QCF-P${n}`;

// One font per page, fetched when that page is opened and kept by the browser afterwards: the
// whole book would be about 93 MB, a page is about 150 KB.
function ensureFont(n) {
  const id = 'qcf-face-' + n;
  if (!document.getElementById(id)) {
    const st = document.createElement('style');
    st.id = id;
    st.textContent = `@font-face{font-family:'${fontFamily(n)}';src:url('${FONT_BASE}/p${n}.woff2') format('woff2');font-display:block;}`;
    document.head.appendChild(st);
  }
  if (!document.fonts) return Promise.resolve();
  return document.fonts.load(`40px '${fontFamily(n)}'`).catch(() => null);
}

function Shell({ children }) {
  return (
    <div className="layout">
      <PageHeader title={'المصحف'} extra={[{ to: '/tafsir', label: 'المصحف بالتفسير' }]} />
      <main className="content mpage-content">{children}</main>
    </div>
  );
}

export default function MushafPageQcf() {
  const { p } = useParams();
  const navigate = useNavigate();
  const pageNo = Math.min(TOTAL, Math.max(1, Number(p) || getLastPage() || 1));

  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [ready, setReady] = useState(0);
  const [size, setSize] = useState(0);
  const [hit, setHit] = useState('');

  const stageRef = useRef(null);
  const linesRef = useRef(null);
  const drag = useRef(null);

  const page = data ? data.page(pageNo) : null;

  useEffect(() => {
    let live = true;
    loadPages().then((d) => { if (live) setData(d); }).catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, []);

  useEffect(() => {
    document.body.classList.add('qa-mpage');
    return () => document.body.classList.remove('qa-mpage');
  }, []);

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

  // This page's own font, loaded before the page is measured.
  useEffect(() => {
    let live = true;
    setReady(0);
    ensureFont(pageNo).then(() => { if (live) setReady((v) => v + 1); });
    return () => { live = false; };
  }, [pageNo]);

  const paperW = box.w > 0 ? Math.min(box.w, box.h / 1.95, 430) : 0;
  const paperH = paperW * 1.95;

  // The size the print was cut for: the page's widest line, measured in the page's own font, set
  // to exactly the width of the text block. Nothing is added between the words.
  useEffect(() => {
    const el = linesRef.current;
    if (!el || !page || !ready) return;
    const rows = [...el.children].filter((r) => r.dataset.l);
    if (!rows.length || el.clientWidth < 100) return;
    const ref = 100;
    el.style.fontSize = ref + 'px';
    let widest = 0;
    for (const r of rows) {
      const inner = r.firstElementChild;
      if (inner) widest = Math.max(widest, inner.getBoundingClientRect().width);
    }
    if (!widest) return;
    const fit = Math.round(ref * (el.clientWidth / widest) * 100) / 100;
    el.style.fontSize = fit + 'px';
    setSize(fit);
  }, [page, ready, paperW, paperH]);

  const turn = useCallback((dir) => {
    const next = Math.min(TOTAL, Math.max(1, pageNo + dir));
    if (next === pageNo) return;
    navigate(`/mushaf/qcf/page/${next}`, { replace: true });
  }, [pageNo, navigate]);

  useEffect(() => {
    if (!page) return;
    setLastPage(pageNo);
  }, [pageNo, page]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); turn(1); }
      if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); turn(-1); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [turn]);

  const onPointerDown = (e) => { drag.current = { x: e.clientX, y: e.clientY }; };
  const onPointerUp = (e) => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (Math.abs(dx) < 40 && Math.abs(dy) < 40) return;
    turn(Math.abs(dy) > Math.abs(dx) ? (dy < 0 ? 1 : -1) : (dx < 0 ? 1 : -1));
  };

  const heads = useMemo(() => {
    const m = new Map();
    for (const h of (page?.heads || [])) m.set(h.l, h);
    return m;
  }, [page]);

  if (failed) {
    return (
      <Shell>
        <p className="muted">تعذّر تحميل صفحة المصحف. تحقّق من الاتصال ثم أعد المحاولة.</p>
      </Shell>
    );
  }

  const surahNames = data ? null : null;

  const rows = [];
  if (page) {
    const texts = new Map(page.lines);
    for (let l = 1; l <= 15; l += 1) {
      const head = heads.get(l);
      if (head) {
        rows.push(
          <div className="mpage-band" key={'h' + l}>
            <span className="mpage-band-name">سُورَةُ {surahNames}</span>
          </div>,
        );
        continue;
      }
      const runs = texts.get(l);
      if (!runs) continue;
      rows.push(
        <div className="qpage-line" data-l={l} key={'l' + l}>
          <span className="qpage-in">
            {runs.map((r, i) => {
              const [s, a] = r[0].split(':').map(Number);
              const on = hit === r[0];
              return (
                <span
                  className={'qpage-run' + (on ? ' is-hit' : '')}
                  key={i}
                  role="button"
                  tabIndex={0}
                  onClick={(e) => { e.stopPropagation(); setHit(r[0]); setTimeout(() => setHit(''), 2400); navigate(`/tafsir/${s}?ayah=${a}`); }}
                >
                  {r[1]}
                </span>
              );
            })}
          </span>
        </div>,
      );
    }
  }

  return (
    <Shell>
      <div className="mpage-stage" ref={stageRef} onPointerDown={onPointerDown} onPointerUp={onPointerUp}>
        <div className="mpaper" style={{ width: paperW || undefined, height: paperH || undefined }}>
          <div
            className="qpage-lines"
            ref={linesRef}
            style={{ fontFamily: page ? `'${fontFamily(pageNo)}', 'QA Mushaf', serif` : undefined }}
            dir="rtl"
            lang="ar"
          >
            {rows}
          </div>
          <div className="mpage-foot">
            <span>الجزء {arNum(page?.juz || 0)}</span>
            <span className="mpage-pageno">{arNum(pageNo)}</span>
            <span>الحزب {arNum(page?.hizb || 0)}</span>
          </div>
        </div>
      </div>
      <div className="mpage-turn qa-reading-hide">
        <button type="button" className="btn" onClick={() => turn(-1)} disabled={pageNo <= 1}>‹ السابقة</button>
        <span className="mpage-hint">{size ? `${arNum(Math.round(size))} px` : ''}</span>
        <button type="button" className="btn" onClick={() => turn(1)} disabled={pageNo >= TOTAL}>التالية ›</button>
      </div>
    </Shell>
  );
}
