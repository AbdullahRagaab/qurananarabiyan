import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../store';
import { openTab, useNavState } from '../nav';

// Mobile-only bottom bar, the same on every screen a signed-in user can reach: the two
// Quran pages, the three tabs this role uses most, and "المزيد" for everything else.
// It is the last element on the page, so nothing floating (offline strip, install
// banner, a player later) can sit on top of it - those stack above it (styles.css).
const ICONS = {
  'المصحف': '📖',
  'التفسير': '📗',
  'الرئيسية': '🏠',
  'حصصي': '🗓️',
  'تقدمي': '📈',
  'الاشتراك': '💳',
  'الإشعارات': '🔔',
  'حسابي': '👤',
  'الطلاب': '👥',
  'المستخدمون': '👥',
  'التقارير': '📊',
  'المدفوعات': '💰',
  'الحصص': '🗓️',
  'تذكيرات': '⏰',
  'تقريري الشهري': '📄',
  'طلبات التسجيل': '📝',
};

const PINNED = {
  student: ['حصصي', 'تقدمي', 'الاشتراك'],
  teacher: ['حصصي', 'الطلاب', 'التقارير'],
  admin: ['الرئيسية', 'المستخدمون', 'المدفوعات'],
};

const SECTIONS = [
  { to: '/reciters', label: 'القراء', ic: '🎧' },
  { to: '/adhkar', label: 'الأذكار', ic: '📿' },
  { to: '/hadith', label: 'الأحاديث', ic: '📜' },
  { to: '/prayer', label: 'المواقيت', ic: '🕐' },
  { to: '/qibla', label: 'القبلة', ic: '🧭' },
  { to: '/wird', label: 'ورد اليوم', ic: '🌿' },
  { to: '/teachers', label: 'المعلمون', ic: '👨‍🏫' },
];

export default function BottomBar() {
  const { user } = useAuth();
  const loc = useLocation();
  const navigate = useNavigate();
  const { tab, labels } = useNavState();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    document.body.classList.add('qa-has-bottom-nav');
    return () => document.body.classList.remove('qa-has-bottom-nav');
  }, []);
  useEffect(() => setOpen(false), [loc.pathname, tab]);

  const role = user?.role || 'student';
  const wanted = PINNED[role] || PINNED.student;
  // The standalone pages (المصحف، التفسير، ...) have no Tabs mounted, so fall back to
  // the role's own tab names: the bar must look the same there and keep the way back.
  const pinned = wanted.map((w) => labels.find((l) => l === w || l.startsWith(w)) || w);
  const rest = labels.filter((l) => !pinned.includes(l));
  const onPage = loc.pathname === '/home';
  const isQuran = loc.pathname === '/mushaf' || loc.pathname.startsWith('/mushaf/');
  const isTafsir = loc.pathname === '/tafsir' || loc.pathname.startsWith('/tafsir/');

  const goTab = (label) => {
    if (!onPage) navigate('/home');
    openTab(label);
  };

  return (
    <>
      {open && (
        <>
          <div className="bottom-sheet-backdrop" onClick={() => setOpen(false)} />
          <div className="bottom-sheet" role="dialog" aria-label="المزيد">
            <div className="sheet-title">المزيد</div>
            {rest.map((label) => (
              <button key={label} type="button" className="sheet-item" onClick={() => { goTab(label); setOpen(false); }}>
                <span className="ic">{ICONS[label] || '•'}</span>
                <span>{label}</span>
              </button>
            ))}
            {SECTIONS.map((s) => (
              <Link key={s.to} className="sheet-item" to={s.to} onClick={() => setOpen(false)}>
                <span className="ic">{s.ic}</span>
                <span>{s.label}</span>
              </Link>
            ))}
          </div>
        </>
      )}
      <nav className="bottom-nav" aria-label="التنقل السفلي">
        <Link className={isQuran ? 'active' : ''} to="/mushaf">
          <span className="ic">{ICONS['المصحف']}</span>
          <span className="lbl">المصحف</span>
        </Link>
        <Link className={isTafsir ? 'active' : ''} to="/tafsir">
          <span className="ic">{ICONS['التفسير']}</span>
          <span className="lbl">التفسير</span>
        </Link>
        {pinned.map((label) => (
          <button
            key={label}
            type="button"
            className={onPage && tab === label ? 'active' : ''}
            aria-current={onPage && tab === label ? 'page' : undefined}
            onClick={() => goTab(label)}
          >
            <span className="ic">{ICONS[label] || '•'}</span>
            <span className="lbl">{label}</span>
          </button>
        ))}
        <button type="button" className={open ? 'active' : ''} onClick={() => setOpen(!open)} aria-expanded={open}>
          <span className="ic">⋯</span>
          <span className="lbl">المزيد</span>
        </button>
      </nav>
    </>
  );
}
