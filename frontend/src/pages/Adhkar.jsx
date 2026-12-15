import PageHeader from '../components/PageHeader';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import ThemeToggle from '../ThemeToggle';
import NavMenu from '../NavMenu';
import { arNum } from '../prayer';
import { Skeleton } from '../components/Loading';
import { useReadingFocus } from '../readingFocus';

// أذكار الصباح والمساء - the text is copied verbatim from حصن المسلم through the free
// hisnmuslim.com API (see /adhkar/v1.json). Nothing here is written or paraphrased by us,
// and the repeat counts are the source's own. The file is cached by the service worker so
// the section keeps working without internet once it has been opened.
const DATA_URL = '/adhkar/v1.json';

// The cache holds the loaded data, never the promise: a second visit in the same session
// must not put a promise into state, or the render has no .items to read.
let cache = null;
function load() {
  if (cache) return Promise.resolve(cache);
  return fetch(DATA_URL)
    .then((r) => { if (!r.ok) throw new Error('x'); return r.json(); })
    .then((d) => { cache = d; return d; })
    .catch((e) => { cache = null; throw e; });
}

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// The counter button only shows the number, so this is what a screen reader reads: MSA
// wording, the right plural (1, 2, 3-10, 11+), and Arabic-Indic digits like the rest of the app.
function remainingLabel(n) {
  if (n === 1) return 'المتبقي: مرة واحدة';
  if (n === 2) return 'المتبقي: مرتان';
  return `المتبقي: ${arNum(n)} ${n >= 3 && n <= 10 ? 'مرات' : 'مرة'}`;
}

function readCounts(part) {
  try { return JSON.parse(localStorage.getItem(`qa_adhkar_${todayKey()}_${part}`) || '{}'); } catch { return {}; }
}
function writeCounts(part, counts) {
  try { localStorage.setItem(`qa_adhkar_${todayKey()}_${part}`, JSON.stringify(counts)); } catch { /* ignore */ }
}

export default function Adhkar() {
  const [data, setData] = useState(cache);
  const [error, setError] = useState(false);
  const [part, setPart] = useState('morning');
  const [counts, setCounts] = useState(() => readCounts('morning'));
  // The adhkar list is the reading itself; the loading and error states are not.
  const onReadingTap = useReadingFocus(!!data && !error);

  useEffect(() => {
    load().then(setData).catch(() => setError(true));
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => { setCounts(readCounts(part)); }, [part]);

  const items = useMemo(() => (Array.isArray(data?.items) ? data.items : []), [data]);
  const doneCount = items.filter((it) => (counts[it.id] || 0) >= it.count).length;
  const allDone = items.length > 0 && doneCount === items.length;
  const partTitle = part === 'morning' ? 'أذكار الصباح' : 'أذكار المساء';

  function tap(it) {
    const now = counts[it.id] || 0;
    if (now >= it.count) return;
    const next = { ...counts, [it.id]: now + 1 };
    setCounts(next);
    writeCounts(part, next);
  }

  function reset() {
    setCounts({});
    writeCounts(part, {});
  }

  return (
    <div className="layout">
      <PageHeader title={'الأذكار'} extra={[{ to: '/wird', label: 'ورد اليوم' }]} />
      <main className="content" onClick={onReadingTap}>
        <div className="adhkar-page">
          <div className="adhkar-tabs qa-reading-hide" role="tablist">
            <button type="button" role="tab" aria-selected={part === 'morning'} className={part === 'morning' ? 'on' : ''} onClick={() => setPart('morning')}>أذكار الصباح</button>
            <button type="button" role="tab" aria-selected={part === 'evening'} className={part === 'evening' ? 'on' : ''} onClick={() => setPart('evening')}>أذكار المساء</button>
          </div>

          {error && <div className="error">تعذّر تحميل الأذكار. افتح الصفحة مرة وأنت متصل بالإنترنت، وبعدها تعمل بدون إنترنت.</div>}
          {!data && !error && <Skeleton variant="list" rows={5} />}

          {data && (
            <>
              <div className="card adhkar-head qa-reading-hide">
                <div className="adhkar-head-row">
                  <strong>{partTitle}</strong>
                  <span className="muted">{arNum(doneCount)} من {arNum(items.length)}</span>
                </div>
                <div className="progress"><div className="progress-bar" style={{ width: Math.round((doneCount / items.length) * 100) + '%' }} /></div>
                {allDone && <p className="wird-done">تم إتمام {partTitle}، بارك الله فيك.</p>}
                {doneCount > 0 && <button type="button" className="btn small" onClick={reset}>ابدأ من جديد</button>}
              </div>

              {items.map((it) => {
                const n = counts[it.id] || 0;
                const done = n >= it.count;
                return (
                  <div key={it.id} className={'card adhkar-item' + (done ? ' done' : '')}>
                    <p className="adhkar-text" dir="rtl" lang="ar">{it.text}</p>
                    <div className="adhkar-foot">
                      <span className="muted">التكرار: {arNum(it.count)}</span>
                      {done ? (
                        <span className="adhkar-done">✔ تم</span>
                      ) : (
                        <button type="button" className="adhkar-tap" onClick={() => tap(it)} aria-label={remainingLabel(it.count - n)}>
                          {arNum(it.count - n)}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}

              <p className="muted reciters-credit qa-reading-hide">
                المصدر: <a href="https://www.hisnmuslim.com" target="_blank" rel="noreferrer">حصن المسلم</a> - سعيد بن علي بن وهف القحطاني، عبر واجهة hisnmuslim.com المجانية. النص والتكرار كما في المصدر بدون تعديل.
              </p>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
