import { useEffect, useState } from 'react';
import PageHeader from '../components/PageHeader';
import { arDigits } from '../helpers';

// الأذكار الأربعة والهدفان (٣٣ و٩٩). العدّ محفوظ لكل ذكر على حدة، فمن بدّل الذكر ثم
// رجع إليه وجد عدده كما تركه.
const DHIKR = [
  { id: 'subhan', text: 'سُبْحَانَ الله', name: 'سبحان الله' },
  { id: 'hamd', text: 'الْحَمْدُ لِلَّه', name: 'الحمد لله' },
  { id: 'akbar', text: 'اللهُ أَكْبَر', name: 'الله أكبر' },
  { id: 'tahlil', text: 'لَا إِلَهَ إِلَّا الله', name: 'لا إله إلا الله' },
];
const TARGETS = [33, 99];
const KEY = 'qa-tasbih';

const blank = () => ({ dhikr: 'subhan', target: 33, counts: {} });

// العدّ يبقى بعد إغلاق الصفحة أو انقطاع الشبكة: لا شيء هنا يمر على الخادم.
function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!raw || typeof raw !== 'object') return blank();
    const dhikr = DHIKR.some((d) => d.id === raw.dhikr) ? raw.dhikr : 'subhan';
    const target = TARGETS.includes(Number(raw.target)) ? Number(raw.target) : 33;
    const counts = {};
    DHIKR.forEach((d) => {
      const v = Number(raw.counts && raw.counts[d.id]);
      if (Number.isFinite(v) && v > 0) counts[d.id] = Math.min(Math.floor(v), 99);
    });
    return { dhikr, target, counts };
  } catch (e) {
    return blank();
  }
}

const R = 88;
const CIRC = 2 * Math.PI * R;

export default function Tasbih() {
  const [state, setState] = useState(load);

  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* التخزين ممتلئ أو ممنوع */ }
  }, [state]);

  const current = DHIKR.find((d) => d.id === state.dhikr) || DHIKR[0];
  const count = Math.min(state.counts[state.dhikr] || 0, state.target);
  const done = count >= state.target;
  const progress = Math.min(1, count / state.target);

  const tap = () => {
    if (done) return;
    const next = count + 1;
    setState((s) => ({ ...s, counts: { ...s.counts, [s.dhikr]: next } }));
    // A short tap of feedback on the phone, where the eye is on the ring, not the number.
    if (navigator.vibrate) { try { navigator.vibrate(12); } catch (e) { /* ignore */ } }
  };

  const reset = () => setState((s) => ({ ...s, counts: { ...s.counts, [s.dhikr]: 0 } }));
  const pickDhikr = (id) => setState((s) => ({ ...s, dhikr: id }));
  const pickTarget = (t) => setState((s) => ({ ...s, target: t }));

  return (
    <div className="layout">
      <PageHeader title="السبحة" extra={[]} />
      <main className="content">
        <div className="tasbih">
          <div className="tasbih-dhikr" role="tablist" aria-label="اختر الذكر">
            {DHIKR.map((d) => (
              <button
                key={d.id}
                type="button"
                role="tab"
                aria-selected={d.id === state.dhikr}
                className={d.id === state.dhikr ? 'tasbih-chip on' : 'tasbih-chip'}
                onClick={() => pickDhikr(d.id)}
              >
                {d.name}
              </button>
            ))}
          </div>

          <div className="tasbih-stage">
            <button
              type="button"
              className={done ? 'tasbih-dial done' : 'tasbih-dial'}
              onClick={tap}
              aria-label={`${current.name}: ${count} من ${state.target}`}
              disabled={done}
            >
              <svg viewBox="0 0 200 200" className="tasbih-ring" aria-hidden="true">
                <circle className="tasbih-track" cx="100" cy="100" r={R} />
                <circle
                  className="tasbih-fill"
                  cx="100"
                  cy="100"
                  r={R}
                  strokeDasharray={CIRC}
                  strokeDashoffset={CIRC * (1 - progress)}
                />
              </svg>
              <span className="tasbih-face">
                <span className="tasbih-word">{current.text}</span>
                <span className="tasbih-count" aria-live="polite">{arDigits(count)}</span>
                <span className="tasbih-of">من {arDigits(state.target)}</span>
              </span>
            </button>
          </div>

          {done ? (
            <div className="tasbih-done" role="status">
              <div className="tasbih-done-mark" aria-hidden="true">
                <svg viewBox="0 0 24 24"><path d="M5 12.6l4.3 4.3L19 7.2" /></svg>
              </div>
              <p className="tasbih-done-line">أتممت {arDigits(state.target)} تسبيحة، تقبّل الله</p>
              <p className="tasbih-done-sub">{current.name}</p>
              <button type="button" className="btn primary" onClick={reset}>ابدأ من جديد</button>
            </div>
          ) : (
            <p className="tasbih-hint">اضغط الدائرة لكل تسبيحة.</p>
          )}

          <div className="tasbih-foot">
            <div className="tasbih-targets" role="group" aria-label="عدد التسبيحات">
              {TARGETS.map((t) => (
                <button
                  key={t}
                  type="button"
                  className={t === state.target ? 'tasbih-target on' : 'tasbih-target'}
                  aria-pressed={t === state.target}
                  onClick={() => pickTarget(t)}
                >
                  {arDigits(t)}
                </button>
              ))}
            </div>
            <button type="button" className="btn small" onClick={reset} disabled={count === 0}>
              تصفير العدّاد
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
