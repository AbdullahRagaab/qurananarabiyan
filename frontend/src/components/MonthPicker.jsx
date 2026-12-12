import { currentMonth, fmtMonth } from '../helpers';

// One month either way, keeping the YYYY-MM value the API already filters on.
export function shiftMonth(value, delta) {
  const [y, m] = String(value || currentMonth()).split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

// Arabic month selector: the whole month and year always visible, two arrows to move.
// The browser's own month field cut «ديسمبر ٢٠٢٦» down to «December ٢» on a phone.
export default function MonthPicker({ value, onChange, label = 'الشهر' }) {
  const month = value || currentMonth();
  return (
    <div className="month-field">
      <span className="month-field-label">{label}</span>
      <div className="month-pick">
        <button type="button" className="mp-arrow" aria-label="الشهر السابق" onClick={() => onChange(shiftMonth(month, -1))}>›</button>
        <span className="mp-label" data-month={month}>{fmtMonth(month)}</span>
        <button type="button" className="mp-arrow" aria-label="الشهر التالي" onClick={() => onChange(shiftMonth(month, 1))}>‹</button>
      </div>
    </div>
  );
}
