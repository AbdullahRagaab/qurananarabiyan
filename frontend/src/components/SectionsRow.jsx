import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { SECTION_LINKS, SectionIcon } from './Sections';

// The seven public sections: one row pinned at the very bottom, only on the public screens.
// The signed-in dashboards have their own bottom bar and never get this row.
const PUBLIC = ['/mushaf', '/tafsir', '/hadith', '/prayer', '/qibla', '/wird', '/reciters', '/adhkar', '/teachers'];
export const isPublicPath = (p) => PUBLIC.some((x) => p === x || p.startsWith(x + '/'));

export default function SectionsRow() {
  const loc = useLocation();
  const show = isPublicPath(loc.pathname);
  useEffect(() => {
    if (!show) return undefined;
    document.body.classList.add('qa-has-bottom-nav', 'qa-public');
    return () => document.body.classList.remove('qa-has-bottom-nav', 'qa-public');
  }, [show]);
  if (!show) return null;
  return (
    <nav className="bottom-nav public" aria-label="أقسام التطبيق">
      {SECTION_LINKS.map((l) => (
        <Link key={l.to} to={l.to} className={loc.pathname === l.to ? 'active' : ''} aria-current={loc.pathname === l.to ? 'page' : undefined}>
          <span className="ic"><SectionIcon name={l.icon} /></span>
          <span className="lbl">{l.label}</span>
        </Link>
      ))}
    </nav>
  );
}
