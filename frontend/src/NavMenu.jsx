import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from './store';
import { DESKTOP_LINKS, SectionIcon } from './components/Sections';

// The seven sections sit as one centred group in the middle of the page's own green header.
// Every header calls this with inline: the phone wraps the group onto a second line inside the
// same green bar, the wide screen keeps it on the header row. Same list, same icons everywhere.
export default function NavMenu({ inline = false, onCalendar = null }) {
  const loc = useLocation();
  const { user } = useAuth();
  if (!inline) return null;
  // المعلمون is for signed-in users only: a guest never gets the link
  const links = user ? DESKTOP_LINKS : DESKTOP_LINKS.filter((l) => l.to !== '/teachers');
  return (
    <nav className="qa-sections" aria-label="أقسام التطبيق">
      {links.map((l) => (
        <Link
          key={l.to}
          to={l.to}
          className={(loc.pathname === l.to || loc.pathname.startsWith(l.to + '/')) ? 'on' : ''}
          aria-current={(loc.pathname === l.to || loc.pathname.startsWith(l.to + '/')) ? 'page' : undefined}
        >
          <span className="ic"><SectionIcon name={l.icon} /></span>
          <span className="lbl">{l.label}</span>
        </Link>
      ))}
      {/* The calendar sits in the same group as the sections, same glyph and label style,
          and it is a button: it opens the dialog rather than navigating. */}
      {onCalendar && (
        <button type="button" className="qa-cal-link" onClick={onCalendar} aria-haspopup="dialog">
          <span className="ic"><SectionIcon name="calendar" /></span>
          <span className="lbl">التقويم</span>
        </button>
      )}
    </nav>
  );
}
