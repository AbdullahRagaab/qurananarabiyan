import { useEffect, useState } from 'react';
import PageHeader from '../components/PageHeader';
import { arDigits } from '../helpers';
import { setOverlay, useBackClose } from '../overlay';

// الأذكار الاثنا عشر والهدفان (٣٣ و٩٩). العدّ محفوظ لكل ذكر على حدة، فمن بدّل الذكر ثم
// رجع إليه وجد عدده كما تركه.
// text: ما يُكتب في وجه الدائرة (مشكولًا للأربعة القديمة)، وname: ما يظهر في الاختيار.
const DHIKR = [
  { id: 'subhan', name: 'سبحان الله', text: 'سُبْحَانَ الله' },
  { id: 'hamd', name: 'الحمد لله', text: 'الْحَمْدُ لِلَّه' },
  { id: 'akbar', name: 'الله أكبر', text: 'اللهُ أَكْبَر' },
  { id: 'tahlil', name: 'لا إله إلا الله', text: 'لَا إِلَهَ إِلَّا الله' },
  { id: 'bihamdih', name: 'سبحان الله وبحمده، سبحان الله العظيم' },
  { id: 'baqiyat', name: 'سبحان الله والحمد لله ولا إله إلا الله والله أكبر' },
  { id: 'tahlil_full', name: 'لا إله إلا الله وحده لا شريك له، له الملك وله الحمد وهو على كل شيء قدير' },
  { id: 'istighfar', name: 'أستغفر الله وأتوب إليه' },
  { id: 'rabbighfir', name: 'ربي اغفر لي وتب عليّ' },
  { id: 'salah', name: 'اللهم صلِّ على محمد' },
  { id: 'hawqala', name: 'لا حول ولا قوة إلا بالله' },
  { id: 'hasbi', name: 'حسبي الله ونعم الوكيل' },
];

// الأربعة التي تبقى صفًا واحدًا على الشاشة لتبديلها بلمسة واحدة، والباقي في لوحة الاختيار.
const QUICK = ['subhan', 'hamd', 'akbar', 'tahlil'];

// الاختيار مرتبًا بالنوع، والذكر الطويل يأخذ سطرًا كاملًا في اللوحة.
const GROUPS = [
  { title: 'التسبيح والتحميد', ids: ['subhan', 'hamd', 'bihamdih', 'baqiyat'] },
  { title: 'التهليل والتكبير', ids: ['akbar', 'tahlil', 'tahlil_full'] },
  { title: 'الاستغفار والصلاة على النبي', ids: ['istighfar', 'rabbighfir', 'salah'] },
  { title: 'الحوقلة والتوكل', ids: ['hawqala', 'hasbi'] },
];
const WIDE = ['bihamdih', 'baqiyat', 'tahlil_full', 'salah'];

const TARGETS = [33, 99];
const KEY = 'qa-tasbih';

const dhikrById = (id) => DHIKR.find((d) => d.id === id) || DHIKR[0];

const blank = () => ({ dhikr: 'subhan', target: 33, counts: {} });

// العدّ يبقى بعد إغلاق الصفحة أو انقطاع الشبكة: لا شيء هنا يمر على الخادم.
function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!raw || typeof raw !== 'object') return blank();
    // لا ذكر مختار (null) حالة محفوظة كغيرها: من ألغى اختياره يجده ملغيًا بعد إعادة الفتح،
    // وعدّ كل ذكر يبقى في counts فيعود كما تركه عند اختياره من جديد.
    const dhikr = raw.dhikr === null ? null : (DHIKR.some((d) => d.id === raw.dhikr) ? raw.dhikr : 'subhan');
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
  const [sheet, setSheet] = useState(false);

  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* التخزين ممتلئ أو ممنوع */ }
  }, [state]);

  // اللوحة تُغلق بزر الرجوع في الهاتف (وزر الإسكيب) قبل أن تترك الصفحة: لكل لوحة مدخل في
  // سجل التنقل، فرجعة واحدة تغلقها وتبقى في السبحة، والتي بعدها تخرج كالعادة. وأثناء فتحها
  // تتنحى أشرطة الصفحة كما في بقية اللوحات.
  useEffect(() => { setOverlay('tasbih-sheet', sheet); return () => setOverlay('tasbih-sheet', false); }, [sheet]);
  useBackClose(sheet, () => setSheet(false));

  const current = state.dhikr ? dhikrById(state.dhikr) : null;
  const count = current ? Math.min(state.counts[state.dhikr] || 0, state.target) : 0;
  const done = !!current && count >= state.target;
  const progress = current ? Math.min(1, count / state.target) : 0;
  // الذكر الطويل يحتاج سطرين أو ثلاثة داخل الدائرة، فيصغر خطّه قليلًا مع بقاء العدّ واضحًا.
  const word = current ? current.text || current.name : '';
  const longWord = word.length > 24;

  const tap = () => {
    if (!current || done) return;
    const next = count + 1;
    setState((s) => ({ ...s, counts: { ...s.counts, [s.dhikr]: next } }));
    // A short tap of feedback on the phone, where the eye is on the ring, not the number.
    if (navigator.vibrate) { try { navigator.vibrate(12); } catch (e) { /* ignore */ } }
  };

  const reset = () => { if (current) setState((s) => ({ ...s, counts: { ...s.counts, [s.dhikr]: 0 } })); };
  // من الشريحة أو من اللوحة: الاختيار، ولمن اختاره بالفعل الإلغاء (علامة × في اللوحة وعلى الشريحة).
  const selectDhikr = (id) => { setState((s) => ({ ...s, dhikr: id })); setSheet(false); };
  const toggleDhikr = (id) => { setState((s) => ({ ...s, dhikr: s.dhikr === id ? null : id })); setSheet(false); };
  const clearDhikr = () => setState((s) => ({ ...s, dhikr: null }));
  const pickTarget = (t) => setState((s) => ({ ...s, target: t }));

  const quickIsCurrent = QUICK.includes(state.dhikr);

  return (
    <div className="layout">
      <PageHeader title="السبحة" extra={[]} />
      <main className="content">
        <div className="tasbih">
          <div className="tasbih-dhikr" role="tablist" aria-label="اختر الذكر">
            {current && !quickIsCurrent && (
              <span className="tasbih-chipwrap on">
                <button
                  type="button"
                  role="tab"
                  aria-selected="true"
                  className="tasbih-chip on"
                  onClick={() => setSheet(true)}
                >
                  <span className="tasbih-chip-text">{current.name}</span>
                </button>
                <button type="button" className="tasbih-chip-x" aria-label="إلغاء اختيار الذكر" onClick={clearDhikr}>
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.4 6.4l11.2 11.2M17.6 6.4L6.4 17.6" /></svg>
                </button>
              </span>
            )}
            {QUICK.map((id) => {
              const d = dhikrById(id);
              const on = id === state.dhikr;
              return (
                <span key={id} className={on ? 'tasbih-chipwrap on' : 'tasbih-chipwrap'}>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={on}
                    className={on ? 'tasbih-chip on' : 'tasbih-chip'}
                    onClick={() => selectDhikr(id)}
                  >
                    <span className="tasbih-chip-text">{d.name}</span>
                  </button>
                  {on && (
                    <button type="button" className="tasbih-chip-x" aria-label="إلغاء اختيار الذكر" onClick={clearDhikr}>
                      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.4 6.4l11.2 11.2M17.6 6.4L6.4 17.6" /></svg>
                    </button>
                  )}
                </span>
              );
            })}
          </div>

          <button type="button" className="tasbih-all" onClick={() => setSheet(true)} aria-haspopup="dialog">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <rect x="4" y="4" width="6.4" height="6.4" rx="1.6" />
              <rect x="13.6" y="4" width="6.4" height="6.4" rx="1.6" />
              <rect x="4" y="13.6" width="6.4" height="6.4" rx="1.6" />
              <rect x="13.6" y="13.6" width="6.4" height="6.4" rx="1.6" />
            </svg>
            <span>كل الأذكار</span>
            <span className="n">{arDigits(DHIKR.length)}</span>
            <span className="chev" aria-hidden="true">
              <svg viewBox="0 0 24 24"><path d="M14 6l-6 6 6 6" /></svg>
            </span>
          </button>

          <div className="tasbih-stage">
            <button
              type="button"
              className={[done ? 'tasbih-dial done' : 'tasbih-dial', !current ? 'empty' : '', longWord ? 'long' : ''].filter(Boolean).join(' ')}
              onClick={tap}
              aria-label={current ? `${current.name}: ${count} من ${state.target}` : 'لم يُختر ذكر بعد'}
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
                {current && <span className="tasbih-word">{word}</span>}
                <span className="tasbih-count" aria-live="polite">{arDigits(count)}</span>
                {current && <span className="tasbih-of">من {arDigits(state.target)}</span>}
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
            <p className="tasbih-hint">{current ? 'اضغط الدائرة لكل تسبيحة.' : 'اختر ذكرًا لتبدأ العدّ.'}</p>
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

      {sheet && (
        <div className="tasbih-sheet-wrap" dir="rtl">
          <div className="tasbih-sheet-backdrop" onClick={() => setSheet(false)} aria-hidden="true" />
          <div className="tasbih-sheet" role="dialog" aria-modal="true" aria-label="اختر الذكر">
            <div className="tasbih-sheet-handle" aria-hidden="true" />
            <div className="tasbih-sheet-head">
              <div>
                <h2>اختر الذكر</h2>
                <p className="tasbih-sheet-sub">{arDigits(DHIKR.length)} ذكرًا</p>
              </div>
              <button type="button" className="tasbih-sheet-x" aria-label="إغلاق" onClick={() => setSheet(false)}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.4 6.4l11.2 11.2M17.6 6.4L6.4 17.6" /></svg>
              </button>
            </div>
            {GROUPS.map((g) => (
              <div key={g.title}>
                <p className="tasbih-grp">{g.title}</p>
                <div className="tasbih-grid">
                  {g.ids.map((id) => {
                    const d = dhikrById(id);
                    const on = id === state.dhikr;
                    return (
                      <button
                        key={id}
                        type="button"
                        aria-pressed={on}
                        aria-label={on ? `${d.name}، محدد. اضغط لإلغاء الاختيار` : undefined}
                        className={['tasbih-item', WIDE.includes(id) ? 'span2' : '', on ? 'on' : ''].filter(Boolean).join(' ')}
                        onClick={() => toggleDhikr(id)}
                      >
                        <span>{d.name}</span>
                        <span className="tick" aria-hidden="true">
                          <svg viewBox="0 0 24 24"><path d="M6.4 6.4l11.2 11.2M17.6 6.4L6.4 17.6" /></svg>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
