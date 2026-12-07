import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import ThemeToggle from '../ThemeToggle';
import NavMenu from '../NavMenu';
import QaDate from './QaDate';
import QaCalendar from './QaCalendar';
import { SectionIcon } from './Sections';

// One green header for every public page. Dark-mode toggle, centred title, الرئيسية: always the
// same markup, so a page can never lose one of them. `extra` = optional wide-screen-only pills.
// The bar is pinned on every screen (the phone used to scroll it away), so its real height is
// published as --topbar-h for the strips that stick directly under it.
export default function PageHeader({ title, extra = [] }) {
  const [cal, setCal] = useState(false);
  const barRef = useRef(null);

  useEffect(() => {
    const el = barRef.current;
    if (!el) return undefined;
    const set = () => {
      document.documentElement.style.setProperty('--topbar-h', Math.round(el.getBoundingClientRect().height) + 'px');
    };
    set();
    let ro = null;
    if (typeof ResizeObserver === 'function') { ro = new ResizeObserver(set); ro.observe(el); }
    window.addEventListener('resize', set);
    return () => {
      if (ro) ro.disconnect();
      window.removeEventListener('resize', set);
    };
  }, []);

  return (
    <>
      <header className="topbar" ref={barRef}>
        <div className="brand-wrap">
          <ThemeToggle inline />
          <div className="brand">{title}</div>
          {/* The app's own icon, the same file the favicon and the manifest use. */}
          <img className="brand-icon" src="/icon-192.png" alt="" width="26" height="26" />
        </div>
        <NavMenu inline />
        <div className="who">
          <QaDate className="wide-only" />
          <button type="button" className="qa-cal-btn" onClick={() => setCal(true)} aria-haspopup="dialog">
            <span className="ic"><SectionIcon name="calendar" /></span>
            <span>التقويم</span>
          </button>
          {extra.map((e) => <Link key={e.to} className="btn ghost wide-only" to={e.to}>{e.label}</Link>)}
          <Link className="btn ghost" to="/">الرئيسية</Link>
        </div>
      </header>
      {cal && <QaCalendar onClose={() => setCal(false)} />}
    </>
  );
}
