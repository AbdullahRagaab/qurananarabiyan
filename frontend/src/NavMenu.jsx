import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';

// The extra sections: a bar of its own under the header on a wide screen, and on a phone one
// horizontal row at the bottom (like the app's own bar) that closes on the X, an item, a swipe
// down or the phone back button.
const LINKS = [
  { to: '/reciters', label: 'القراء', ic: '🎧' },
  { to: '/teachers', label: 'المعلمون', ic: '👥' },
  { to: '/adhkar', label: 'الأذكار', ic: '📿' },
  { to: '/hadith', label: 'الأحاديث', ic: '📖' },
  { to: '/wird', label: 'ورد اليوم', ic: '🌱' },
  { to: '/prayer', label: 'المواقيت', ic: '🕌' },
  { to: '/qibla', label: 'القبلة', ic: '🧭' },
];

const phoneQuery = () => window.matchMedia('(max-width: 767px)').matches;

export default function NavMenu({ inline = false }) {
  const [open, setOpen] = useState(false);
  const [phone, setPhone] = useState(phoneQuery);
  const loc = useLocation();
  const pushed = useRef(false);
  const startY = useRef(0);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const on = () => setPhone(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  useEffect(() => { setOpen(false); }, [loc.pathname]);

  function shut() {
    setOpen(false);
    if (pushed.current) { pushed.current = false; window.history.back(); }
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === 'Escape') shut(); };
    const onPop = () => { pushed.current = false; setOpen(false); };
    window.addEventListener('keydown', onKey);
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('popstate', onPop);
    };
  }, [open]);

  function openSheet() {
    setOpen(true);
    window.history.pushState({ moreSheet: true }, '');
    pushed.current = true;
  }

  if (!phone) {
    // Inside a page header the seven items get their own full-width bar under the green row.
    if (inline) {
      return (
        <nav className="more-tabs inline" aria-label="أقسام التطبيق">
          {LINKS.map((l) => (
            <Link key={l.to} to={l.to} className={loc.pathname === l.to ? 'on' : ''} aria-current={loc.pathname === l.to ? 'page' : undefined}>
              <span className="ic">{l.ic}</span><span className="lbl">{l.label}</span>
            </Link>
          ))}
        </nav>
      );
    }
    return (
      <div className="nav-menu">
        <button type="button" className="nav-menu-btn" aria-label={open ? 'إغلاق القائمة' : 'المزيد'} aria-expanded={open} onClick={() => (open ? shut() : openSheet())}>
          {open ? '✕' : '☰'}
        </button>
        {open && (
          <>
            <div className="nav-menu-backdrop" onClick={shut} />
            <nav className="nav-menu-panel" aria-label="أقسام التطبيق">
              {LINKS.map((l) => (
                <Link key={l.to} to={l.to} onClick={() => { pushed.current = false; setOpen(false); }}>
                  <span className="ic">{l.ic}</span> {l.label}
                </Link>
              ))}
            </nav>
          </>
        )}
      </div>
    );
  }

  return (
    <div className={inline ? 'nav-menu inline' : 'nav-menu'}>
      <button
        type="button"
        className="nav-menu-btn"
        aria-label={open ? 'إغلاق القائمة' : 'المزيد'}
        aria-expanded={open}
        onClick={() => (open ? shut() : openSheet())}
      >
        {open ? '✕' : '☰'}
      </button>
      {open && (
        <>
          <div className="more-row-backdrop" onClick={shut} />
          <div
            className="more-row"
            role="dialog"
            aria-label="المزيد"
            onTouchStart={(e) => { startY.current = e.touches[0].clientY; }}
            onTouchEnd={(e) => { if (e.changedTouches[0].clientY - startY.current > 60) shut(); }}
          >
            <nav className="more-row-list" aria-label="أقسام التطبيق">
              {LINKS.map((l) => (
                <Link
                  key={l.to}
                  to={l.to}
                  className={loc.pathname === l.to ? 'on' : ''}
                  onClick={() => { pushed.current = false; setOpen(false); }}
                >
                  <span className="ic">{l.ic}</span>
                  <span className="lbl">{l.label}</span>
                </Link>
              ))}
            </nav>
            <button type="button" className="more-row-x" onClick={shut} aria-label="إغلاق">✕</button>
          </div>
        </>
      )}
    </div>
  );
}
