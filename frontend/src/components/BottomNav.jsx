import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

// Mobile-only bottom bar: the five tabs a role uses most, plus "المزيد" for the rest.
// It is the last thing on the page, so nothing floating (offline strip, install banner,
// a player later) can sit on top of it - those stack above it instead (see styles.css).
const ICONS = {
  'الرئيسية': '🏠',
  'المصحف': '📖',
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

const SECTIONS = [
  { to: '/mushaf', label: 'المصحف' },
  { to: '/tafsir', label: 'المصحف بالتفسير' },
  { to: '/hadith', label: 'الأحاديث' },
  { to: '/prayer', label: 'المواقيت' },
  { to: '/qibla', label: 'القبلة' },
  { to: '/wird', label: 'ورد اليوم' },
  { to: '/teachers', label: 'المعلمون' },
];

export default function BottomNav({ tabs, active, onSelect, pinned }) {
  const [open, setOpen] = useState(false);
  const pinnedIndexes = pinned.map((label) => tabs.findIndex((t) => t.label === label)).filter((i) => i >= 0);
  const rest = tabs.map((t, i) => ({ tab: t, i })).filter(({ i }) => !pinnedIndexes.includes(i));

  // While the bar is on screen, the floating hamburger is redundant on a phone.
  useEffect(() => {
    document.body.classList.add('qa-has-bottom-nav');
    return () => document.body.classList.remove('qa-has-bottom-nav');
  }, []);
  useEffect(() => setOpen(false), [active]);

  return (
    <>
      {open && (
        <>
          <div className="bottom-sheet-backdrop" onClick={() => setOpen(false)} />
          <div className="bottom-sheet" role="dialog" aria-label="المزيد">
            <div className="sheet-title">المزيد</div>
            {rest.map(({ tab, i }) => (
              <button key={tab.label} type="button" className="sheet-item" onClick={() => { onSelect(i); setOpen(false); }}>
                <span className="ic">{ICONS[tab.label] || '•'}</span>
                <span>{tab.label}</span>
              </button>
            ))}
            {SECTIONS.map((s) => (
              <Link key={s.to} className="sheet-item" to={s.to} onClick={() => setOpen(false)}>
                <span className="ic">↗</span>
                <span>{s.label}</span>
              </Link>
            ))}
          </div>
        </>
      )}
      <nav className="bottom-nav" aria-label="التنقل السفلي">
        {pinnedIndexes.map((i) => (
          <button
            key={tabs[i].label}
            type="button"
            className={i === active ? 'active' : ''}
            aria-current={i === active ? 'page' : undefined}
            onClick={() => onSelect(i)}
          >
            <span className="ic">{ICONS[tabs[i].label] || '•'}</span>
            <span className="lbl">{tabs[i].label}</span>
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
