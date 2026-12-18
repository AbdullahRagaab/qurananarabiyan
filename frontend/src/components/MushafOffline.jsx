import { useEffect, useRef, useState } from 'react';
import { arNum } from '../mushafIndex';
import { TOTAL, cachedCount, downloadAll, fontSizes } from '../qcfFonts';

// The one explicit control for the whole book: it shows what it costs before it starts, counts
// what it really stored, and never calls anything offline that is not in the cache.
const mb = (b) => (Math.round((b / 1048576) * 10) / 10).toLocaleString('ar-EG');

export default function OfflineSheet({ onClose }) {
  const [stored, setStored] = useState(null);
  const [sizes, setSizes] = useState({ total: 0, pages: [] });
  const [state, setState] = useState('idle');
  const [done, setDone] = useState(0);
  const [total, setTotal] = useState(0);
  const [bytes, setBytes] = useState(0);
  const stop = useRef(false);

  useEffect(() => {
    cachedCount().then(setStored).catch(() => setStored(0));
    fontSizes().then(setSizes).catch(() => {});
  }, []);

  const start = async () => {
    stop.current = false;
    setState('running');
    setDone(0);
    setBytes(0);
    const res = await downloadAll(
      (p) => { setDone(p.done); setTotal(p.total); setBytes(p.bytes); },
      () => stop.current,
    );
    setStored(await cachedCount().catch(() => 0));
    setState(stop.current ? 'stopped' : 'done');
    if (res.done === 0 && res.total === 0) setState('done');
  };

  const sizeMb = sizes.total ? mb(sizes.total) : '—';
  const pct = total ? Math.round((done / total) * 100) : 0;

  return (
    <div className="msheet-backdrop" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="msheet" role="dialog" aria-label="تحميل المصحف للعمل دون اتصال" aria-modal="true">
        <div className="msheet-head">
          <strong>تحميل المصحف للعمل دون اتصال</strong>
          <button type="button" className="msheet-x" aria-label="إغلاق" onClick={onClose}>✕</button>
        </div>
        <div className="msheet-body">
          <p>
            كل صفحة تُرسم بخطّها المطبوع، وحجمه نحو ١٥٨ كيلوبايت للصفحة. الصفحات التي تقرأها تُحفظ
            وحدها، والباقي يُنزَّل عند فتحه.
          </p>
          <p>
            المصحف كاملًا: <strong>{arNum(TOTAL)} صفحة</strong>، نحو <strong>{sizeMb} ميغابايت</strong>.
          </p>
          <p className="muted">
            المحفوظ الآن على هذا الجهاز: {stored === null ? '…' : arNum(stored)} من {arNum(TOTAL)} صفحة.
          </p>

          {state === 'idle' && (
            <div className="mshare-actions">
              <button type="button" className="btn primary" onClick={start}>
                ابدأ تنزيل المصحف كاملًا ({sizeMb} ميغابايت)
              </button>
              <button type="button" className="btn" onClick={onClose}>ليس الآن</button>
            </div>
          )}

          {state === 'running' && (
            <>
              <div className="qoff-bar" role="progressbar" aria-valuenow={pct} aria-valuemin="0" aria-valuemax="100">
                <span style={{ width: pct + '%' }} />
              </div>
              <p className="muted">
                {arNum(done)} من {arNum(total)} صفحة · {mb(bytes)} ميغابايت · {arNum(pct)}٪
              </p>
              <div className="mshare-actions">
                <button type="button" className="btn" onClick={() => { stop.current = true; }}>إيقاف</button>
              </div>
            </>
          )}

          {state === 'stopped' && (
            <>
              <p>توقّف التنزيل. حُفظ {arNum(done)} من {arNum(total)} صفحة في هذه الجلسة.</p>
              <div className="mshare-actions">
                <button type="button" className="btn primary" onClick={start}>أكمل التنزيل</button>
                <button type="button" className="btn" onClick={onClose}>إغلاق</button>
              </div>
            </>
          )}

          {state === 'done' && (
            <>
              <p>تم. المحفوظ الآن {stored === null ? '…' : arNum(stored)} من {arNum(TOTAL)} صفحة، وهذه هي الصفحات التي تعمل دون اتصال.</p>
              <div className="mshare-actions">
                <button type="button" className="btn primary" onClick={onClose}>حسنًا</button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
