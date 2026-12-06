import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import ThemeToggle from '../ThemeToggle';
import NavMenu from '../NavMenu';
import { arNum } from '../prayer';
import { Skeleton } from '../components/Loading';
import HomeTitle from '../components/HomeTitle';

// أذكار الصباح والمساء - the text is copied verbatim from حصن المسلم through the free
// hisnmuslim.com API (see /adhkar/v1.json). Nothing here is written or paraphrased by us,
// and the repeat counts are the source's own. The file is cached by the service worker so
// the section keeps working without internet once it has been opened.
const DATA_URL = '/adhkar/v1.json';

let cache = null;
function load() {
  if (cache) return cache;
  cache = fetch(DATA_URL).then((r) => { if (!r.ok) throw new Error('x'); return r.json(); });
  cache.catch(() => { cache = null; });
  return cache;
}

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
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

  useEffect(() => {
    load().then(setData).catch(() => setError(true));
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => { setCounts(readCounts(part)); }, [part]);

  const items = useMemo(() => (data ? data.items : []), [data]);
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
      <header className="topbar">
        <div className="brand-wrap"><ThemeToggle inline /><HomeTitle>الأذكار</HomeTitle></div><NavMenu inline />
        <nav className="top-nav">
          <Link className="btn ghost" to="/wird">ورد اليوم</Link>
          <Link className="btn ghost" to="/">الرئيسية</Link>
        </nav>
      </header>
      <main className="content">
        <div className="adhkar-page">
          <div className="adhkar-tabs" role="tablist">
            <button type="button" role="tab" aria-selected={part === 'morning'} className={part === 'morning' ? 'on' : ''} onClick={() => setPart('morning')}>أذكار الصباح</button>
            <button type="button" role="tab" aria-selected={part === 'evening'} className={part === 'evening' ? 'on' : ''} onClick={() => setPart('evening')}>أذكار المساء</button>
          </div>

          {error && <div className="error">تعذّر تحميل الأذكار. افتح الصفحة مرة وأنت متصل بالإنترنت، وبعدها تعمل بدون إنترنت.</div>}
          {!data && !error && <Skeleton variant="list" rows={5} />}

          {data && (
            <>
              <div className="card adhkar-head">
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
                        <button type="button" className="adhkar-tap" onClick={() => tap(it)} aria-label={'باقي ' + (it.count - n) + ' مرة'}>
                          {arNum(it.count - n)}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}

              <p className="muted reciters-credit">
                المصدر: <a href="https://www.hisnmuslim.com" target="_blank" rel="noreferrer">حصن المسلم</a> - سعيد بن علي بن وهف القحطاني، عبر واجهة hisnmuslim.com المجانية. النص والتكرار كما في المصدر بدون تعديل.
              </p>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
