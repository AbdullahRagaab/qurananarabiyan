import { Link } from 'react-router-dom';
import ThemeToggle from '../ThemeToggle';
import NavMenu from '../NavMenu';
import QaDate from './QaDate';

// One green header for every public page. Dark-mode toggle, centred title, الرئيسية: always the
// same markup, so a page can never lose one of them. `extra` = optional wide-screen-only pills.
export default function PageHeader({ title, extra = [] }) {
  return (
    <header className="topbar">
      <div className="brand-wrap">
        <ThemeToggle inline />
        <div className="brand">{title}</div>
        {/* The app's own icon, the same file the favicon and the manifest use. */}
        <img className="brand-icon" src="/icon-192.png" alt="" width="26" height="26" />
      </div>
      <NavMenu inline />
      <div className="who">
        <QaDate className="wide-only" />
        {extra.map((e) => <Link key={e.to} className="btn ghost wide-only" to={e.to}>{e.label}</Link>)}
        <Link className="btn ghost" to="/">الرئيسية</Link>
      </div>
    </header>
  );
}
