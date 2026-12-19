import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { arNum } from '../prayer';

// The daily wird: two pages of the Quran a day, the same page order as the printed Mushaf.
// The page starts come from Tanzil's quran-data.xml (604 pages), the text is the same
// unmodified Tanzil file the reader uses, so this works offline like the rest of the Mushaf.
function dayNumber(d = new Date()) {
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
}

export function todayPages() {
  const idx = dayNumber() * 2;
  const first = (idx % 604) + 1;
  const second = first === 604 ? 1 : first + 1;
  return [first, second];
}

export function todayKey() {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `qa_wird_${d.getFullYear()}-${mm}-${dd}`;
}

export function isWirdDone() {
  try { return localStorage.getItem(todayKey()) === '1'; } catch (e) { return false; }
}

export function setWirdDone(on) {
  try {
    if (on) localStorage.setItem(todayKey(), '1');
    else localStorage.removeItem(todayKey());
  } catch (e) {
    /* ignore */
  }
}

export function WirdCard() {
  const [pages] = useState(todayPages);
  const [done, setDone] = useState(isWirdDone);

  function toggle() {
    const next = !done;
    setDone(next);
    setWirdDone(next);
  }

  // Once the student ticks the daily wird the card leaves the home page for the rest of
  // the day. tomorrow has a new key, so it comes back with the next two pages.
  if (done) return null;

  return (
    <div className="card wird-card">
      <div className="hadith-row-head">
        <strong>ورد اليوم: صفحة {arNum(pages[0])} و{arNum(pages[1])}</strong>
        <Link className="btn small" to="/wird">اقرأ الورد</Link>
      </div>
      <label className="wird-check" style={{ marginTop: 8 }}>
        <input type="checkbox" checked={done} onChange={toggle} />
        ضع علامة بعد الانتهاء من القراءة
      </label>
    </div>
  );
}

export default function Wird() {
  // ورد اليوم يفتح على الصفحة المطبوعة مباشرة: صفحة الورد الأولى اليوم، والتقليب يمشي على
  // صفحات الورد نفسها.
  const [pages] = useState(todayPages);
  return <Navigate to={`/wird/page/${pages[0]}`} replace />;
}
