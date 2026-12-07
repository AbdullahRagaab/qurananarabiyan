import { arDigits } from '../helpers';

const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

const pad = (n) => String(n).padStart(2, '0');

// A native date input shows mm/dd/yyyy and opens a browser calendar that ignores the
// page's Arabic direction. These two pickers are three lists each, in Arabic.
export function DateFields({ value, onChange, required }) {
  const hit = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''));
  const now = new Date();
  const year = hit ? hit[1] : String(now.getFullYear());
  const month = hit ? hit[2] : pad(now.getMonth() + 1);
  const day = hit ? hit[3] : '';
  const years = [now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1];
  const days = Array.from({ length: 31 }, (_, i) => i + 1);

  function put({ y = year, m = month, d = day }) {
    onChange(d ? `${y}-${m}-${pad(d)}` : '');
  }

  return (
    <span className="dt-fields">
      <select aria-label="اليوم" value={day} onChange={(e) => put({ d: e.target.value })} required={required}>
        <option value="">اليوم</option>
        {days.map((d) => <option key={d} value={d}>{arDigits(d)}</option>)}
      </select>
      <select aria-label="الشهر" value={month} onChange={(e) => put({ m: e.target.value })}>
        {MONTHS.map((name, i) => <option key={name} value={pad(i + 1)}>{name}</option>)}
      </select>
      <select aria-label="السنة" value={year} onChange={(e) => put({ y: e.target.value })}>
        {years.map((y) => <option key={y} value={y}>{arDigits(y)}</option>)}
      </select>
    </span>
  );
}

export function TimeFields({ value, onChange, required }) {
  const hit = /^(\d{2}):(\d{2})$/.exec(String(value || ''));
  const h24 = hit ? Number(hit[1]) : null;
  const minute = hit ? hit[2] : '00';
  const hour = h24 === null ? '' : String(h24 % 12 === 0 ? 12 : h24 % 12);
  const ap = h24 === null ? 'ص' : h24 >= 12 ? 'م' : 'ص';
  const hours = Array.from({ length: 12 }, (_, i) => i + 1);
  const minutes = Array.from({ length: 12 }, (_, i) => pad(i * 5));

  function put({ h = hour, m = minute, p = ap }) {
    if (!h) {
      onChange('');
      return;
    }
    let hh = Number(h) % 12;
    if (p === 'م') hh += 12;
    onChange(`${pad(hh)}:${m}`);
  }

  return (
    <span className="dt-fields">
      <select aria-label="الساعة" value={hour} onChange={(e) => put({ h: e.target.value })} required={required}>
        <option value="">الساعة</option>
        {hours.map((h) => <option key={h} value={h}>{arDigits(h)}</option>)}
      </select>
      <select aria-label="الدقيقة" value={minute} onChange={(e) => put({ m: e.target.value })}>
        {minutes.map((m) => <option key={m} value={m}>{arDigits(m)}</option>)}
      </select>
      <select aria-label="صباحًا أو مساءً" value={ap} onChange={(e) => put({ p: e.target.value })}>
        <option value="ص">ص</option>
        <option value="م">م</option>
      </select>
    </span>
  );
}
