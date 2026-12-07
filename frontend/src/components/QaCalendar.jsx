import { useEffect, useMemo, useState } from 'react';
import { setOverlay } from '../overlay';

// A month calendar that shows both calendars at once. The grid is drawn in whichever calendar
// the user is browsing (Hijri by default), and every cell carries the other calendar's day in
// small type, so the Hijri month heading and the Gregorian month it falls in are both readable
// without leaving the view. The Hijri side is the Umm al-Qura table the browser ships
// (islamic-umalqura), not an arithmetic approximation, and it is read in both directions
// through Intl: no hand-rolled month lengths and no off-by-one at the boundaries.
const HIJRI = 'ar-SA-u-ca-islamic-umalqura';
const GREG = 'ar-EG';
// Latin digits for reading the parts back, Arabic-Indic for everything on screen.
const PARTS = 'en-u-ca-islamic-umalqura';

const nf = (n) => {
  try { return new Intl.NumberFormat('ar-EG', { useGrouping: false }).format(n); } catch { return String(n); }
};
const fmt = (locale, options, d) => {
  try { return new Intl.DateTimeFormat(locale, options).format(d); } catch { return ''; }
};
const midnight = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d, n) => midnight(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n));

export function hijriParts(d) {
  // formatToParts, not the formatted string: the string carries the era ("AH") and a naive
  // split turns the year into NaN.
  try {
    const parts = new Intl.DateTimeFormat(PARTS, { day: 'numeric', month: 'numeric', year: 'numeric' }).formatToParts(d);
    const get = (t) => Number((parts.find((p) => p.type === t) || {}).value);
    return { y: get('year'), m: get('month'), d: get('day') };
  } catch {
    return { y: 0, m: 0, d: 0 };
  }
}

const hijriMonthName = (d) => fmt(HIJRI, { month: 'long' }, d);
const hijriYear = (d) => fmt(HIJRI, { year: 'numeric' }, d);
// ar-SA already ends its year with the Hijri marker; never print it twice.
const hy = (d) => { const s = hijriYear(d); return /هـ\s*$/.test(s) ? s : s + ' هـ'; };
const gregMonthName = (d) => fmt(GREG, { month: 'long' }, d);
const gregYear = (d) => fmt(GREG, { year: 'numeric' }, d);
const weekdayName = (i) => fmt(GREG, { weekday: 'short' }, new Date(2024, 0, 7 + i)); // 7 Jan 2024 = Sunday

// The days of the Hijri month that contains `anchor`, found by walking to day 1 and then
// forward until the month changes: 29 or 30 days, exactly as the table says.
function hijriMonth(anchor) {
  const target = hijriParts(anchor);
  let first = midnight(anchor);
  let guard = 0;
  while (hijriParts(first).d !== 1 && guard++ < 40) first = addDays(first, -1);
  const days = [];
  let cur = first;
  guard = 0;
  while (guard++ < 40) {
    const p = hijriParts(cur);
    if (p.y !== target.y || p.m !== target.m) break;
    days.push(cur);
    cur = addDays(cur, 1);
  }
  return { first, days };
}

function gregMonth(anchor) {
  const y = anchor.getFullYear();
  const m = anchor.getMonth();
  const len = new Date(y, m + 1, 0).getDate();
  return { first: new Date(y, m, 1), days: Array.from({ length: len }, (_, i) => new Date(y, m, i + 1)) };
}

// "ديسمبر ٢٠٢٦" or "ديسمبر ٢٠٢٦ – يناير ٢٠٢٧" when the month straddles two Gregorian months.
function spanLabel(days, monthName, yearName) {
  const a = days[0];
  const b = days[days.length - 1];
  const one = monthName(a) === monthName(b) && yearName(a) === yearName(b);
  if (one) return monthName(a) + ' ' + yearName(a);
  return monthName(a) + ' ' + yearName(a) + ' – ' + monthName(b) + ' ' + yearName(b);
}

export default function QaCalendar({ onClose }) {
  const [mode, setMode] = useState('hijri'); // the calendar the grid is drawn in
  const [anchor, setAnchor] = useState(() => midnight(new Date()));

  useEffect(() => {
    setOverlay('calendar', true);
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      setOverlay('calendar', false);
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const view = useMemo(() => (mode === 'hijri' ? hijriMonth(anchor) : gregMonth(anchor)), [mode, anchor]);
  const today = midnight(new Date());
  const todayKey = today.getTime();

  const title = mode === 'hijri'
    ? hijriMonthName(view.first) + ' ' + hy(view.first)
    : gregMonthName(view.first) + ' ' + gregYear(view.first);
  const sub = mode === 'hijri'
    ? spanLabel(view.days, gregMonthName, gregYear)
    : spanLabel(view.days, hijriMonthName, hy);

  // Step a whole month, not 30 days: the next month starts the day after this one ends.
  const step = (dir) => {
    if (mode === 'hijri') {
      setAnchor(addDays(view.days[dir > 0 ? view.days.length - 1 : 0], dir));
    } else {
      const d = view.first;
      setAnchor(new Date(d.getFullYear(), d.getMonth() + dir, 1));
    }
  };

  const lead = view.first.getDay(); // 0 = Sunday, the first column on the right in RTL
  const cells = [];
  for (let i = 0; i < lead; i += 1) cells.push(null);
  view.days.forEach((d) => cells.push(d));

  return (
    <div className="qa-cal-backdrop" onClick={onClose}>
      <div
        className="qa-cal"
        role="dialog"
        aria-modal="true"
        aria-label="التقويم الهجري والميلادي"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="qa-cal-head">
          <div>
            <div className="qa-cal-eyebrow">التقويم</div>
            <div className="qa-cal-month">{title}</div>
            <div className="qa-cal-sub">{sub}</div>
          </div>
          <button type="button" className="qa-cal-x" onClick={onClose} aria-label="إغلاق">×</button>
        </div>

        <div className="qa-cal-modes" role="group" aria-label="التقويم المعروض">
          <button type="button" className={'qa-cal-chip' + (mode === 'hijri' ? ' on' : '')} aria-pressed={mode === 'hijri'} onClick={() => setMode('hijri')}>هجري</button>
          <button type="button" className={'qa-cal-chip' + (mode === 'greg' ? ' on' : '')} aria-pressed={mode === 'greg'} onClick={() => setMode('greg')}>ميلادي</button>
        </div>

        <div className="qa-cal-nav">
          <button type="button" onClick={() => step(-1)}>السابق</button>
          <button type="button" onClick={() => setAnchor(midnight(new Date()))}>اليوم</button>
          <button type="button" onClick={() => step(1)}>التالي</button>
        </div>

        <div className="qa-cal-week" aria-hidden="true">
          {[0, 1, 2, 3, 4, 5, 6].map((i) => <span key={i}>{weekdayName(i)}</span>)}
        </div>

        <div className="qa-cal-grid" role="grid" aria-label={title}>
          {cells.map((d, i) => {
            if (!d) return <div key={'b' + i} className="qa-cal-cell blank" />;
            const isToday = d.getTime() === todayKey;
            const cls = 'qa-cal-cell' + (isToday ? ' today' : '') + (d.getDay() === 5 ? ' fri' : '');
            const main = mode === 'hijri' ? hijriParts(d).d : d.getDate();
            const other = mode === 'hijri' ? d.getDate() : hijriParts(d).d;
            return (
              <div key={d.getTime()} className={cls} role="gridcell" aria-label={fmt(GREG, { day: 'numeric', month: 'long', year: 'numeric' }, d)}>
                <span className="d">{nf(main)}</span>
                <span className="g">{nf(other)}</span>
              </div>
            );
          })}
        </div>

        <div className="qa-cal-foot">
          <button type="button" className="qa-cal-close" onClick={onClose}>إغلاق</button>
        </div>
      </div>
    </div>
  );
}
