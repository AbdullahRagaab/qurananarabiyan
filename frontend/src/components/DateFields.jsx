import { useMemo } from 'react';
import { MONTHS_AR, fmtMonth } from '../helpers';

// One place for every date/month/time control in the app, so nothing falls back to the
// browser's English widget (a raw <input type="month"> shows "December 2026" on Android
// and its picker does not list every month). Everything here is a normal <select> with
// Arabic labels, which opens the phone's own list and can be themed like the other fields.

const pad = (n) => String(n).padStart(2, '0');

function monthList(back, forward) {
  const now = new Date();
  const out = [];
  for (let i = -back; i <= forward; i += 1) {
    const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
    out.push(`${d.getFullYear()}-${pad(d.getMonth() + 1)}`);
  }
  return out.reverse();
}

// A month as YYYY-MM: a full list of months, newest first.
export function MonthField({ value, onChange, back = 24, forward = 3, id }) {
  const options = useMemo(() => {
    const list = monthList(back, forward);
    if (value && !list.includes(value)) list.unshift(value);
    return list;
  }, [back, forward, value]);
  return (
    <select className="field-select" id={id} value={value || ''} onChange={(e) => onChange(e.target.value)}>
      {options.map((m) => (
        <option key={m} value={m}>{fmtMonth(m)}</option>
      ))}
    </select>
  );
}

function yearOptions(value, back, forward) {
  const now = new Date().getFullYear();
  const set = new Set();
  for (let y = now - back; y <= now + forward; y += 1) set.add(y);
  if (value) set.add(value);
  return Array.from(set).sort((a, b) => a - b);
}

// A date as YYYY-MM-DD, chosen from day / month / year lists.
export function DateField({ value, onChange, yearsBack = 3, yearsForward = 2, allowEmpty = false, ariaLabel = 'التاريخ' }) {
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(String(value || ''));
  const [vy, vm, vd] = valid ? String(value).split('-').map(Number) : [0, 0, 0];
  const today = new Date();
  const year = vy || today.getFullYear();
  const month = vm || today.getMonth() + 1;
  const daysIn = new Date(year, month, 0).getDate();
  const day = Math.min(vd || 1, daysIn);

  const emit = (y, m, d) => {
    const max = new Date(y, m, 0).getDate();
    onChange(`${y}-${pad(m)}-${pad(Math.min(d, max))}`);
  };

  return (
    <span className="field-row" aria-label={ariaLabel}>
      <select
        className="field-select"
        aria-label="اليوم"
        value={valid ? day : ''}
        onChange={(e) => emit(year, month, Number(e.target.value))}
      >
        {allowEmpty && <option value="">—</option>}
        {Array.from({ length: daysIn }, (_, i) => i + 1).map((n) => (
          <option key={n} value={n}>{n}</option>
        ))}
      </select>
      <select
        className="field-select"
        aria-label="الشهر"
        value={valid ? month : ''}
        onChange={(e) => emit(year, Number(e.target.value), day)}
      >
        {allowEmpty && <option value="">—</option>}
        {MONTHS_AR.map((name, i) => (
          <option key={name} value={i + 1}>{name}</option>
        ))}
      </select>
      <select
        className="field-select"
        aria-label="السنة"
        value={valid ? year : ''}
        onChange={(e) => emit(Number(e.target.value), month, day)}
      >
        {allowEmpty && <option value="">—</option>}
        {yearOptions(valid ? year : null, yearsBack, yearsForward).map((y) => (
          <option key={y} value={y}>{y}</option>
        ))}
      </select>
    </span>
  );
}

// A time as HH:mm (24h on the wire, 12h + ص/م on screen).
export function TimeField({ value, onChange, allowEmpty = false, ariaLabel = 'الوقت' }) {
  const valid = /^\d{2}:\d{2}$/.test(String(value || ''));
  const [h24, min] = valid ? String(value).split(':').map(Number) : [9, 0];
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  const isPm = h24 >= 12;

  const emit = (nextH12, nextMin, nextPm) => {
    let h = nextH12 % 12;
    if (nextPm) h += 12;
    onChange(`${pad(h)}:${pad(nextMin)}`);
  };

  return (
    <span className="field-row" aria-label={ariaLabel}>
      <select
        className="field-select"
        aria-label="الساعة"
        value={valid ? h12 : ''}
        onChange={(e) => emit(Number(e.target.value), min, isPm)}
      >
        {allowEmpty && <option value="">—</option>}
        {Array.from({ length: 12 }, (_, i) => i + 1).map((h) => (
          <option key={h} value={h}>{h}</option>
        ))}
      </select>
      <select
        className="field-select"
        aria-label="الدقيقة"
        value={valid ? min : ''}
        onChange={(e) => emit(h12, Number(e.target.value), isPm)}
      >
        {allowEmpty && <option value="">—</option>}
        {Array.from({ length: 12 }, (_, i) => i * 5).map((m) => (
          <option key={m} value={m}>{pad(m)}</option>
        ))}
      </select>
      <select
        className="field-select"
        aria-label="صباحًا أو مساءً"
        value={valid ? (isPm ? 'pm' : 'am') : ''}
        onChange={(e) => emit(h12, min, e.target.value === 'pm')}
      >
        {allowEmpty && <option value="">—</option>}
        <option value="am">ص</option>
        <option value="pm">م</option>
      </select>
    </span>
  );
}

// A date and a time as YYYY-MM-DDTHH:mm.
export function DateTimeField({ value, onChange, allowEmpty = false }) {
  const v = String(value || '');
  const [datePart, timePart] = v.includes('T') ? v.split('T') : ['', ''];
  return (
    <span className="field-row wrap">
      <DateField
        value={datePart}
        allowEmpty={allowEmpty}
        onChange={(d) => onChange(timePart ? `${d}T${timePart}` : d)}
      />
      <TimeField
        value={timePart}
        allowEmpty={allowEmpty}
        onChange={(t) => onChange(datePart ? `${datePart}T${t}` : t)}
      />
    </span>
  );
}
