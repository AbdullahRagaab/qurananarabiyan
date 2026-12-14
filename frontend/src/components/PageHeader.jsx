import { useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import ThemeToggle from '../ThemeToggle';
import NavMenu from '../NavMenu';
import { useAuth } from '../store';
import { visibleLinks } from './Sections';
import brandIcon from '../assets/brandIconData';

// One green header for every public page. Centred title, dark-mode toggle and خروج: always the
// same markup, so a page can never lose one of them. `extra` = optional wide-screen-only pills.
// `homeLink` keeps the old الرئيسية link for the one signed-in page that shares this header.
// The bar is pinned on every screen (the phone used to scroll it away), so its real height is
// published as --topbar-h for the strips that stick directly under it.
export default function PageHeader({ title, extra = [], homeLink = false }) {
  const barRef = useRef(null);
  const navigate = useNavigate();
  const { logout, user } = useAuth();
  // A student's screen has no Quran page and no daily wird, so a page that offers one does
  // not offer it to him.
  const pills = visibleLinks(extra, user?.role);
  // What the app's own خروج does: end the session, then land on the entry screen. A guest has
  // no session to end, so the same press simply takes them there.
  const exit = () => { logout(); navigate('/'); };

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
          {/* The app's own icon, the same artwork the favicon and the manifest use, bundled in
              the JS as a data URI: the header draws it even with the network gone. */}
          <img className="brand-icon" src={brandIcon} alt="" width="26" height="26" />
        </div>
        <NavMenu inline />
        <div className="who">
          {pills.map((e) => <Link key={e.to} className="btn ghost wide-only" to={e.to}>{e.label}</Link>)}
          {homeLink ? (
            <Link className="btn ghost" to="/">الرئيسية</Link>
          ) : (
            /* خروج: the word on a wide screen, the icon alone on a phone, exactly like the
               admin header. */
            <button className="btn ghost hd-exit" aria-label="خروج" title="خروج" onClick={exit}>
              <span className="hd-exit-txt">خروج</span>
              <span className="hd-exit-ic" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M10 5H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h4" />
                  <path d="M20 12H9" />
                  <path d="M12 8l-4 4 4 4" />
                </svg>
              </span>
            </button>
          )}
        </div>
      </header>
    </>
  );
}
