import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { DESKTOP_LINKS, SectionIcon } from './components/Sections';

// The seven sections sit as one centred group in the middle of the page's own green header.
// Every header calls this with inline: the phone wraps the group onto a second line inside the
// same green bar, the wide screen keeps it on the header row. Same list, same icons everywhere.
export default function NavMenu({ inline = false }) {
  const loc = useLocation();
  if (!inline) return null;
  return (
    <nav className="qa-sections" aria-label="أقسام التطبيق">
      {DESKTOP_LINKS.map((l) => (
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
    </nav>
  );
}
