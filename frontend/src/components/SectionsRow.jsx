import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { SECTION_LINKS, SectionIcon } from './Sections';

// The seven extra sections: one bar, pinned at the top of every screen and at every width,
// sitting on the green header. Nothing opens it and nothing closes it. The same list and the
// same inline-SVG icons are used on a phone and on a wide screen.
export default function SectionsRow() {
  const loc = useLocation();

  useEffect(() => {
    document.body.classList.add('qa-has-sections');
    return () => document.body.classList.remove('qa-has-sections');
  }, []);

  return (
    <nav className="sections-bar" aria-label="أقسام التطبيق">
      <div className="sections-bar-list">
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
