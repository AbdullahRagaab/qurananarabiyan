import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';

// The extra sections live in one small menu so the headers and the welcome screen stay
// tidy: a hamburger that opens the four links, on phones and on desktop alike.
const LINKS = [
  { to: '/reciters', label: 'القراء' },
  { to: '/teachers', label: 'المعلمون' },
  { to: '/adhkar', label: 'الأذكار' },
  { to: '/hadith', label: 'الأحاديث' },
  { to: '/wird', label: 'ورد اليوم' },
  { to: '/prayer', label: 'المواقيت' },
  { to: '/qibla', label: 'القبلة' },
];

export default function NavMenu({ inline = false }) {
  const [open, setOpen] = useState(false);
  const loc = useLocation();

  useEffect(() => { setOpen(false); }, [loc.pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <div className={inline ? 'nav-menu inline' : 'nav-menu'}>
      <button
        type="button"
        className="nav-menu-btn"
        aria-label={open ? 'إغلاق القائمة' : 'القائمة'}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {open ? '✕' : '☰'}
      </button>
      {open && (
        <>
          <div className="nav-menu-backdrop" onClick={() => setOpen(false)} />
          <nav className="nav-menu-panel" aria-label="أقسام التطبيق">
            {LINKS.map((l) => (
              <Link key={l.to} to={l.to} onClick={() => setOpen(false)}>{l.label}</Link>
            ))}
          </nav>
        </>
      )}
    </div>
  );
}
