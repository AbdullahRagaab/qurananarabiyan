import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from './store';
import { DESKTOP_LINKS, SectionIcon, visibleLinks } from './components/Sections';

// The seven sections sit as one centred group in the middle of the page's own green header.
// Every header calls this with inline: the phone wraps the group onto a second line inside the
// same green bar, the wide screen keeps it on the header row. Same list, same icons everywhere.
export default function NavMenu({ inline = false }) {
  const loc = useLocation();
  const { user } = useAuth();
  if (!inline) return null;
  // المعلمون is for signed-in users only: a guest never gets the link. A student's row
  // carries no Quran page, because his account has none.
  const links = visibleLinks(user ? DESKTOP_LINKS : DESKTOP_LINKS.filter((l) => l.to !== '/teachers'), user?.role);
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
    </nav>
  );
}
