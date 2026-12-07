// Today's date in both calendars, Arabic wording and Arabic-Indic digits like the rest of the
// app. The Hijri side is the Umm al-Qura calendar the browser ships (islamic-umalqura), not an
// arithmetic approximation, so it matches the Saudi calendar.
const HIJRI = 'ar-SA-u-ca-islamic-umalqura';
const GREG = 'ar-EG';

function fmt(locale, options, d) {
  try {
    return new Intl.DateTimeFormat(locale, options).format(d);
  } catch {
    return '';
  }
}

export function hijriDate(d = new Date()) {
  const s = fmt(HIJRI, { day: 'numeric', month: 'long', year: 'numeric' }, d);
  if (!s) return '';
  // Some ICU builds already end with the Hijri marker; never show it twice.
  return /هـ\s*$/.test(s) ? s : s + ' هـ';
}

export function gregorianDate(d = new Date()) {
  return fmt(GREG, { day: 'numeric', month: 'long', year: 'numeric' }, d);
}

export default function QaDate({ className = '', join = ' · ' }) {
  const h = hijriDate();
  const g = gregorianDate();
  if (!h && !g) return null;
  return (
    <span className={('qa-date ' + className).trim()} title="التاريخ الهجري والميلادي">
      {h}{h && g ? join : ''}{g}
    </span>
  );
}
