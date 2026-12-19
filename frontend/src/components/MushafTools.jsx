import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  arNum, ayahUrl, buildCorpus, getBookmark, juzList, loadPages, makeSnippet, pageOf,
  saveBookmark, searchCorpus,
} from '../mushafIndex';
import { setOverlay, useBackClose } from '../overlay';

// The toolbar glyphs are the same inline-SVG family the app's section row uses: one stroke
// weight, one size, drawn with currentColor so both themes come out right.
const PATHS = {
  search: (
    <>
      <circle cx="10.8" cy="10.8" r="6.3" />
      <path d="M15.4 15.4l4.3 4.3" />
    </>
  ),
  bookmark: (
    <>
      <path d="M6.6 4.4h10.8v15.4l-5.4-3.7-5.4 3.7z" />
    </>
  ),
  goto: (
    <>
      <path d="M5.2 4.6v7.6a3 3 0 003 3h10.4" />
      <path d="M15.2 11.6l3.6 3.6-3.6 3.6" />
    </>
  ),
  index: (
    <>
      <path d="M8.4 7h10.8M8.4 12h10.8M8.4 17h10.8" />
      <circle cx="4.7" cy="7" r="1.1" />
      <circle cx="4.7" cy="12" r="1.1" />
      <circle cx="4.7" cy="17" r="1.1" />
    </>
  ),
  juz: (
    <>
      <path d="M12 3.8l8.2 4-8.2 4-8.2-4z" />
      <path d="M4 12.1l8 3.9 8-3.9" />
      <path d="M4 16.2l8 3.9 8-3.9" />
    </>
  ),
  pages: (
    <>
      <rect x="7.6" y="3.6" width="11" height="14.4" rx="2" />
      <path d="M16.6 20.4H6.6a2 2 0 01-2-2V7.4" />
    </>
  ),
  share: (
    <>
      <circle cx="17.8" cy="5.8" r="2.2" />
      <circle cx="6.2" cy="12" r="2.2" />
      <circle cx="17.8" cy="18.2" r="2.2" />
      <path d="M8.2 10.9l7.6-4M8.2 13.1l7.6 4" />
    </>
  ),
  ayah: (
    <>
      <path d="M5 6.6h14M5 12h14M5 17.4h9" />
    </>
  ),
};

function ToolIcon({ name }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="1em"
      height="1em"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {PATHS[name]}
    </svg>
  );
}

function Sheet({ title, onClose, children, wide = false }) {
  // While one of the mushaf sheets is open the toolbar and the player step aside.
  useEffect(() => { setOverlay('mushaf-sheet', true); return () => setOverlay('mushaf-sheet', false); }, []);
  useBackClose(true, onClose);
  return (
    <div className="msheet-backdrop" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={'msheet' + (wide ? ' wide' : '')} role="dialog" aria-label={title} aria-modal="true">
        <div className="msheet-head">
          <strong>{title}</strong>
          <button type="button" className="msheet-x" aria-label="إغلاق" onClick={onClose}>✕</button>
        </div>
        <div className="msheet-body">{children}</div>
      </div>
    </div>
  );
}

// `page` and `onGoPage` are set by the printed-page view: the same tools then keep the
// bookmark on the page itself, and the page and juz lists lead to pages, not to surahs.
export default function MushafTools({ data, surah, surahName, onGo, getAyah, page = null, onGoPage = null, onScrollView = null }) {
  const [panel, setPanel] = useState(null);
  const [pages, setPages] = useState(null);
  const [bookmark, setBookmark] = useState(() => getBookmark());
  const [toast, setToast] = useState('');
  const toastTimer = useRef(null);
  const [query, setQuery] = useState('');
  const [corpus, setCorpus] = useState(null);

  useEffect(() => { loadPages().then((p) => { if (p) setPages(p); }); }, []);
  useEffect(() => () => clearTimeout(toastTimer.current), []);

  // The bar is the mushaf page's own strip: the class lets the stylesheet lift the player
  // above it on this page only, so the order from the bottom is the app's bar, then this
  // bar, then the player.
  useEffect(() => {
    document.body.classList.add('qa-mushaf-tools');
    return () => document.body.classList.remove('qa-mushaf-tools');
  }, []);

  // The corpus is one pass over 6236 verses; it is built when the search is first opened,
  // not when the page loads.
  useEffect(() => {
    if (panel === 'search' && !corpus && data) setCorpus(buildCorpus(data));
  }, [panel, corpus, data]);

  useEffect(() => {
    if (!panel) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setPanel(null); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [panel]);

  const say = (message) => {
    setToast(message);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 2800);
  };

  const here = () => ({ surah, surahName, ayah: getAyah() });

  const keep = () => {
    const place = here();
    const at = page || (pages ? pageOf(pages, place.surah, place.ayah) : null);
    setBookmark(saveBookmark({ ...place, page: at }));
    say('تم حفظ العلامة عند ' + surahName + '، الآية ' + arNum(place.ayah));
  };

  const back = () => {
    const saved = getBookmark();
    if (!saved) { say('لا توجد علامة محفوظة بعد'); return; }
    onGo(saved.surah, saved.ayah);
    say('العودة إلى العلامة: ' + saved.surahName + '، الآية ' + arNum(saved.ayah));
  };

  const verse = () => {
    const n = getAyah();
    const row = (data.verses[String(surah)] || []).find((v) => v.n === n);
    return { n, text: row ? row.t : '' };
  };

  const shareBody = () => {
    const v = verse();
    return 'سورة ' + surahName + ' - الآية ' + arNum(v.n) + '\n' + v.text + '\n' + ayahUrl(surah, v.n);
  };

  const copyShare = async () => {
    try {
      await navigator.clipboard.writeText(shareBody());
      say('تم نسخ الآية والرابط');
    } catch {
      say('تعذّر النسخ، حاول من متصفح آخر');
    }
  };

  const openShare = () => {
    setPanel('share');
    // On a desktop without a share sheet the tap itself copies, so the usual case is one tap.
    if (typeof navigator.share !== 'function') copyShare();
  };

  const nativeShare = async () => {
    const v = verse();
    try {
      await navigator.share({ title: 'سورة ' + surahName + ' - الآية ' + arNum(v.n), text: shareBody(), url: ayahUrl(surah, v.n) });
      setPanel(null);
    } catch { /* the person closed the sheet */ }
  };

  const whatsapp = () => {
    window.open('https://wa.me/?text=' + encodeURIComponent(shareBody()), '_blank', 'noopener');
  };

  const found = query.trim().length >= 2 && corpus ? searchCorpus(corpus, query) : { total: 0, hits: [] };

  return (
    <>
      <div className="mushaf-tools" role="toolbar" aria-label="أدوات المصحف">
        <div className="mt-inner">
          <button type="button" className="mt-btn" title="البحث في المصحف" onClick={() => setPanel('search')}>
            <ToolIcon name="search" /><span>بحث</span>
          </button>
          <button type="button" className="mt-btn" title="حفظ علامة عند موضع القراءة" onClick={keep}>
            <ToolIcon name="bookmark" /><span>حفظ</span>
          </button>
          <button type="button" className={'mt-btn' + (bookmark ? ' has' : '')} title="انتقال إلى العلامة المحفوظة" onClick={back}>
            <ToolIcon name="goto" /><span>العلامة</span>
          </button>
          <button type="button" className="mt-btn" title="فهرس السور" onClick={() => setPanel('index')}>
            <ToolIcon name="index" /><span>الفهارس</span>
          </button>
          <button type="button" className="mt-btn" title="الأجزاء الثلاثون" onClick={() => setPanel('juz')}>
            <ToolIcon name="juz" /><span>الأجزاء</span>
          </button>
          <button type="button" className="mt-btn" title="صفحات المصحف" onClick={() => setPanel('pages')}>
            <ToolIcon name="pages" /><span>الصفحات</span>
          </button>
          <button type="button" className="mt-btn" title="مشاركة الآية" onClick={openShare}>
            <ToolIcon name="share" /><span>مشاركة</span>
          </button>
          {onScrollView && (
            <button type="button" className="mt-btn" title="القراءة المتصلة من هذه الصفحة" onClick={onScrollView}>
              <ToolIcon name="ayah" /><span>وضع الآيات</span>
            </button>
          )}
        </div>
      </div>

      {toast && <div className="mushaf-toast" role="status">{toast}</div>}

      {panel === 'search' && (
        <Sheet title="البحث في المصحف" onClose={() => setPanel(null)} wide>
          <input
            className="quran-search msheet-search"
            placeholder="اكتب كلمة أو جزءاً من آية"
            value={query}
            autoFocus
            onChange={(e) => setQuery(e.target.value)}
          />
          {query.trim().length < 2 && <p className="muted">اكتب حرفين على الأقل، والبحث يتجاهل التشكيل.</p>}
          {query.trim().length >= 2 && found.hits.length === 0 && (
            <p className="muted">لا توجد آية فيها «{query.trim()}».</p>
          )}
          {found.hits.length > 0 && (
            <>
              <p className="muted msheet-count">
                {found.total > found.hits.length
                  ? 'أول ' + arNum(found.hits.length) + ' من ' + arNum(found.total) + ' نتيجة'
                  : arNum(found.total) + ' نتيجة'}
              </p>
              <div className="msr-list">
                {found.hits.map((hit) => {
                  const part = makeSnippet(hit, hit.at, hit.len, hit.form);
                  return (
                    <button
                      key={hit.surah + ':' + hit.ayah}
                      type="button"
                      className="msr"
                      onClick={() => { onGo(hit.surah, hit.ayah); setPanel(null); }}
                    >
                      <span className="msr-head">{hit.surahName} · الآية {arNum(hit.ayah)}</span>
                      <span className="msr-text">{part.before}<mark>{part.hit}</mark>{part.after}</span>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </Sheet>
      )}

      {panel === 'index' && (
        <Sheet title="الفهارس" onClose={() => setPanel(null)} wide>
          <div className="mindex-grid">
            {data.meta.map((m) => (
              <button
                key={m.i}
                type="button"
                className={'mindex' + (m.i === surah ? ' on' : '')}
                onClick={() => { onGo(m.i, 0); setPanel(null); }}
              >
                <span className="mindex-n">{arNum(m.i)}</span>
                <span className="mindex-t">{m.name}</span>
              </button>
            ))}
          </div>
          <p className="msheet-foot"><Link to="/mushaf/index" onClick={() => setPanel(null)}>صفحة الفهرس كاملة</Link></p>
        </Sheet>
      )}

      {panel === 'juz' && (
        <Sheet title="الأجزاء" onClose={() => setPanel(null)}>
          {!pages && <p className="muted">جارٍ التحميل…</p>}
          <div className="mjuz-list">
            {(pages ? juzList(pages) : []).map((j) => (
              <button
                key={j.juz}
                type="button"
                className="mjuz"
                onClick={() => { if (onGoPage) onGoPage(j.page); else onGo(j.surah, j.ayah); setPanel(null); }}
              >
                <span className="mjuz-n">الجزء {arNum(j.juz)}</span>
                <span className="mjuz-s">{data.meta[j.surah - 1].name} · الآية {arNum(j.ayah)}</span>
                <span className="mjuz-p">صفحة {arNum(j.page)}</span>
              </button>
            ))}
          </div>
        </Sheet>
      )}

      {panel === 'pages' && (
        <Sheet title="الصفحات" onClose={() => setPanel(null)} wide>
          {!pages && <p className="muted">جارٍ التحميل…</p>}
          <div className="mpages-grid">
            {(pages || []).map(([s, a], i) => (
              <button
                key={i}
                type="button"
                className={'mpage' + ((onGoPage ? page === i + 1 : s === surah) ? ' on' : '')}
                title={data.meta[s - 1].name + ' · الآية ' + a}
                onClick={() => { if (onGoPage) onGoPage(i + 1); else onGo(s, a); setPanel(null); }}
              >
                {arNum(i + 1)}
              </button>
            ))}
          </div>
        </Sheet>
      )}

      {panel === 'share' && (
        <Sheet title="مشاركة الآية" onClose={() => setPanel(null)}>
          <p className="mshare-text">{shareBody().split('\n')[0]}</p>
          <p className="mshare-verse">{verse().text}</p>
          <p className="muted mshare-url">{ayahUrl(surah, verse().n)}</p>
          <div className="mshare-actions">
            {typeof navigator.share === 'function' && (
              <button type="button" className="btn primary" onClick={nativeShare}>مشاركة عبر التطبيقات</button>
            )}
            <button type="button" className="btn" onClick={whatsapp}>واتساب</button>
            <button type="button" className="btn" onClick={copyShare}>نسخ النص والرابط</button>
          </div>
        </Sheet>
      )}
    </>
  );
}
