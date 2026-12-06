import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';

// The extra sections, permanently at the bottom of every app screen on a phone: nothing
// opens it and nothing closes it. It sits above the app's own bottom bar, and the mini
// player sits above it (styles.css), so all three can be on screen at once.
import { SECTION_LINKS, SectionIcon } from './Sections';

const phoneQuery = () => window.matchMedia('(max-width: 767px)').matches;

export default function SectionsRow() {
  const loc = useLocation();
  const [phone, setPhone] = useState(phoneQuery);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const on = () => setPhone(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  useEffect(() => {
    if (!phone) return;
    document.body.classList.add('qa-has-sections');
    return () => document.body.classList.remove('qa-has-sections');
  }, [phone]);

  if (!phone) return null;
  return (
    <nav className="more-row" aria-label="أقسام التطبيق">
      <div className="more-row-list">
        {SECTION_LINKS.map((l) => (
          <Link
            key={l.to}
            to={l.to}
            className={loc.pathname === l.to ? 'on' : ''}
            aria-current={loc.pathname === l.to ? 'page' : undefined}
          >
            <span className="ic"><SectionIcon name={l.icon} /></span>
            <span className="lbl">{l.label}</span>
          </Link>
        ))}
      </div>
    </nav>
  );
}
