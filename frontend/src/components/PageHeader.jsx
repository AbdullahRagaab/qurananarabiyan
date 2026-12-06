import { Link } from 'react-router-dom';
import ThemeToggle from '../ThemeToggle';
import NavMenu from '../NavMenu';

// One green header for every public page. Dark-mode toggle, centred title, الرئيسية: always the
// same markup, so a page can never lose one of them. `extra` = optional wide-screen-only pills.
export default function PageHeader({ title, extra = [] }) {
  return (
    <header className="topbar">
      <div className="brand-wrap"><ThemeToggle inline /><div className="brand">{title}</div></div>
      <NavMenu inline />
      <div className="who">
        {extra.map((e) => <Link key={e.to} className="btn ghost wide-only" to={e.to}>{e.label}</Link>)}
        <Link className="btn ghost" to="/">الرئيسية</Link>
      </div>
    </header>
  );
}
