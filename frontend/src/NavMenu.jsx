import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { SECTION_LINKS, SectionIcon } from './components/Sections';

// The extra sections: a bar of its own under the header on a wide screen, and on a phone one
// horizontal row at the bottom (like the app's own bar) that closes on the X, an item, a swipe
// down or the phone back button.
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
          {SECTION_LINKS.map((l) => (
            <Link key={l.to} to={l.to} className={loc.pathname === l.to ? 'on' : ''} aria-current={loc.pathname === l.to ? 'page' : undefined}>
              <span className="ic"><SectionIcon name={l.icon} /></span><span className="lbl">{l.label}</span>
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
              {SECTION_LINKS.map((l) => (
                <Link key={l.to} to={l.to} onClick={() => { pushed.current = false; setOpen(false); }}>
                  <span className="ic"><SectionIcon name={l.icon} /></span> {l.label}
                </Link>
              ))}
            </nav>
          </>
        )}
      </div>
    );
  }

  // On a phone the seven items are a permanent row (SectionsRow); this component only
  // carries the wide-screen bar and the wide-screen menu.
  return null;
}
