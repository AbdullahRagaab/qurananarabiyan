import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../store';
import { openTab, ROLE_TABS, sameTab, useNavState } from '../nav';
import { SECTION_LINKS, SectionIcon } from './Sections';
import QaDate from './QaDate';
import { setOverlay, useBackClose } from '../overlay';

// Mobile-only bottom bar, the same on every screen a signed-in user can reach: the two
// Quran pages, the three tabs this role uses most, and "المزيد" for everything else.
// The seven extra sections are a permanent row of their own above this bar (SectionsRow).
// Every item on the bar draws the same inline SVG set the section row uses: one stroke
// weight, one size, and no emoji that renders differently on each phone.
const TAB_ICONS = {
  'المصحف': 'mushaf',
  'التفسير': 'tafsir',
  'الرئيسية': 'home',
  'حصصي': 'calendar',
  'تقدمي': 'chart',
  'الاشتراك': 'card',
  'الاشتراكات': 'card',
  'الإشعارات': 'bell',
  'حسابي': 'user',
  'الطلاب': 'people',
  'المستخدمون': 'people',
  'التقارير': 'chart',
  'المدفوعات': 'money',
  'الحصص': 'calendar',
  'تذكيرات': 'bell',
  // تذكراتي is the upcoming-class reminders by time, so it reads as a clock, not the
  // notifications bell it used to share.
  'تذكراتي': 'clock',
  'تقريري الشهري': 'doc',
  'طلبات التسجيل': 'pencil',
  'المعلمون': 'people',
  'كلمات السر': 'pencil',
};

const BarIcon = ({ name }) => (
  <span className="ic"><SectionIcon name={name} /></span>
);

const PINNED = {
  student: ['حصصي', 'الاشتراك', 'تقدمي', 'تقريري الشهري', 'الإشعارات', 'حسابي'],
  teacher: ['حصصي', 'الطلاب', 'التقارير'],
  admin: ['الرئيسية', 'المستخدمون', 'المدفوعات'],
};

export default function BottomBar() {
  const { user } = useAuth();
  const loc = useLocation();
  const navigate = useNavigate();
  const { tab, labels, role: labelsRole } = useNavState();
  const [open, setOpen] = useState(false);
  const navRef = useRef(null);

  useEffect(() => {
    document.body.classList.add('qa-has-bottom-nav');
    return () => document.body.classList.remove('qa-has-bottom-nav');
  }, []);

  // The bar's real height, published as --nav-h-real: the reserve (--nav-h) is a round
  // number, and anything that has to sit flush on top of the bar reads the measured one.
  useEffect(() => {
    const el = navRef.current;
    if (!el) return undefined;
    const root = document.documentElement;
    const set = () => {
      if (getComputedStyle(el).display === 'none') { root.style.removeProperty('--nav-h-real'); return; }
      root.style.setProperty('--nav-h-real', Math.round(el.getBoundingClientRect().height) + 'px');
    };
    set();
    let ro = null;
    if (typeof ResizeObserver === 'function') { ro = new ResizeObserver(set); ro.observe(el); }
    window.addEventListener('resize', set);
    return () => {
      if (ro) ro.disconnect();
      window.removeEventListener('resize', set);
      root.style.removeProperty('--nav-h-real');
    };
  }, []);
  useEffect(() => setOpen(false), [loc.pathname, tab]);

  // The page chrome (mushaf toolbar, player) steps aside while the sheet or the calendar is open.
  useEffect(() => { setOverlay('more-sheet', open); return () => setOverlay('more-sheet', false); }, [open]);
  // Back closes the calendar first, then the sheet (each owns one history entry).
  useBackClose(open, () => setOpen(false));

  const role = user?.role || 'student';
  const wanted = PINNED[role] || PINNED.student;
  const guest = !user;
  // المزيد is built from the viewer's own role, never from whatever tab list happens to be
  // registered: a guest has no role tabs at all, and a member only ever sees their role's.
  // The registered list is used only when it belongs to the signed-in role, so its live
  // counts ("الطلبات (3)") still show; otherwise the role's own names are the source.
  const allowed = guest ? [] : ROLE_TABS[role] || [];
  const own = !guest && labelsRole === role
    ? labels.filter((l) => allowed.some((a) => sameTab(l, a)))
    : [];
  // The standalone pages (المصحف، التفسير، ...) have no Tabs mounted, so fall back to
  // the role's own tab names: the bar must look the same there and keep the way back.
  const roleLabels = own.length ? own : allowed;
  // The admin's phone footer is his own tab row, in the header's order: the first five fit on
  // the bar with the open one marked, and the rest live behind المزيد. Every other role keeps
  // the three pinned tabs it has always had, except the teacher: his bar is the whole tab row
  // the desktop header shows, with no Quran links and no المزيد, so the two match exactly.
  const adminBar = !guest && role === 'admin' ? roleLabels.slice(0, 5) : null;
  const teacherBar = !guest && role === 'teacher' ? roleLabels : null;
  // A student's bar is his header tab row, whole: the same six items in the same order, with
  // nothing behind المزيد. He has no Quran page anywhere, so no المصحف and no التفسير either.
  const studentBar = !guest && role === 'student' ? roleLabels : null;
  const noQuran = Boolean(adminBar) || Boolean(teacherBar) || Boolean(studentBar);
  const pinned = adminBar || teacherBar || studentBar || (guest ? [] : wanted.map((w) => roleLabels.find((l) => sameTab(l, w))).filter(Boolean));
  const rest = adminBar ? roleLabels.slice(5) : teacherBar || studentBar ? [] : roleLabels.filter((l) => !pinned.includes(l));
  // guests: two Quran pages + three sections on the bar, in this order, then المزيد;
  // everything else (المواقيت included) lives in المزيد
  const GUEST_BAR = ['/adhkar', '/wird', '/reciters'];
  const barLinks = guest ? GUEST_BAR.map((to) => SECTION_LINKS.find((l) => l.to === to)).filter(Boolean) : [];
  // A guest has no teachers page: it is not in the sheet and has no route. A role that has
  // المعلمون as one of its own tabs (the admin) gets it from `rest` below, so it is not
  // listed twice.
  const teacherIsTab = !guest && allowed.some((a) => sameTab(a, 'المعلمون'));
  const sheetLinks = SECTION_LINKS.filter((l) => !barLinks.includes(l)
    && !(l.to === '/teachers' && (guest || teacherIsTab)));
  // A bar item is the open one anywhere under its own path, not only on its root: the wird
  // opens on /wird/page/:p and its text view on /wird/text, and القراء opens on /reciters/:id.
  const isHere = (to) => loc.pathname === to || loc.pathname.startsWith(to + '/');
  const onPage = loc.pathname === '/home';
  const isQuran = loc.pathname === '/mushaf' || loc.pathname.startsWith('/mushaf/');
  const isTafsir = loc.pathname === '/tafsir' || loc.pathname.startsWith('/tafsir/');
  // The admin's sheet holds his own tabs only: the public pages were never part of his nav.
  // المزيد is marked while a tab it holds is the open one, so the bar never looks idle.
  const moreActive = open || (!!adminBar && onPage && !adminBar.some((l) => sameTab(tab, l)));

  const goTab = (label) => {
    if (!onPage) navigate('/home');
    openTab(label);
  };

  // Swipe between the bar's own tabs, in the order the bar draws them (right to left). One
  // swipe moves one tab; the first and last do nothing. Phone only: the listener checks the
  // viewport on every touch. A ref keeps the handler current without re-binding it.
  const swipeItems = [
    ...(noQuran ? [] : [
      { active: isQuran, go: () => navigate('/mushaf') },
      { active: isTafsir, go: () => navigate('/tafsir') },
    ]),
    ...barLinks.map((l) => ({ active: isHere(l.to), go: () => navigate(l.to) })),
    ...pinned.map((label) => ({ active: onPage && tab === label, go: () => goTab(label) })),
  ];
  const swipeRef = useRef(null);
  // On the page-turn screens the horizontal swipe turns a page, so the bar leaves it alone
  // there: the mushaf reader, the mushaf page and the wird page.
  const pageTurnScreen = /^\/mushaf\/[^/]+/.test(loc.pathname) || /^\/wird\/page(\/|$)/.test(loc.pathname);
  swipeRef.current = { items: swipeItems, blocked: open, reading: pageTurnScreen };
  useEffect(() => {
    let start = null;
    // A touch that begins on something that scrolls sideways, a field, a slider or a dialog
    // is that thing's gesture, not a tab swipe.
    const owned = (el) => {
      for (let n = el; n && n !== document.body; n = n.parentElement) {
        if (n.nodeType !== 1) continue;
        const tag = n.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'AUDIO' || n.isContentEditable) return true;
        if (n.matches('[role="dialog"], .modal, .modal-backdrop, .bottom-sheet, [data-no-swipe]')) return true;
        const ox = getComputedStyle(n).overflowX;
        if ((ox === 'auto' || ox === 'scroll') && n.scrollWidth > n.clientWidth + 1) return true;
      }
      return false;
    };
    const onStart = (e) => {
      start = null;
      if (e.touches.length !== 1 || !window.matchMedia('(max-width: 767px)').matches) return;
      const st = swipeRef.current;
      if (!st || st.blocked || st.reading || !st.items.some((i) => i.active)) return;
      if (owned(e.target)) return;
      const t = e.touches[0];
      start = { x: t.clientX, y: t.clientY, at: Date.now() };
    };
    const onEnd = (e) => {
      const s0 = start; start = null;
      if (!s0 || e.changedTouches.length !== 1) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - s0.x, dy = t.clientY - s0.y;
      // a clear, quick, mostly horizontal gesture; anything slanted is a scroll
      if (Math.abs(dx) < 70 || Math.abs(dy) > Math.abs(dx) * 0.45 || Date.now() - s0.at > 900) return;
      const st = swipeRef.current;
      if (!st || st.blocked) return;
      const at = st.items.findIndex((i) => i.active);
      if (at < 0) return;
      // A swipe to the right moves to the next tab and a swipe to the left to the one before it.
      const to = dx < 0 ? at - 1 : at + 1;
      if (to < 0 || to >= st.items.length) return;
      st.items[to].go();
    };
    const onCancel = () => { start = null; };
    document.addEventListener('touchstart', onStart, { passive: true });
    document.addEventListener('touchend', onEnd, { passive: true });
    document.addEventListener('touchcancel', onCancel, { passive: true });
    return () => {
      document.removeEventListener('touchstart', onStart);
      document.removeEventListener('touchend', onEnd);
      document.removeEventListener('touchcancel', onCancel);
    };
  }, []);

  // The calendar entry: next to تسجيل الدخول for a guest, at the top of the sheet for a member.
  const calItem = (
    <Link to="/calendar" className="sheet-item" onClick={() => setOpen(false)}>
      <BarIcon name="calendar" />
      <span>التقويم</span>
    </Link>
  );

  return (
    <>
      {open && !teacherBar && !studentBar && (
        <>
          <div className="bottom-sheet-backdrop" onClick={() => setOpen(false)} />
          <div className="bottom-sheet" role="dialog" aria-label="المزيد">
            <div className="sheet-title">المزيد</div>
            <div className="sheet-date"><QaDate /></div>
            {!guest && !adminBar && calItem}
            {!adminBar && sheetLinks.map((l) => (
              <Link key={l.to} to={l.to} className="sheet-item" onClick={() => setOpen(false)}>
                <span className="ic"><SectionIcon name={l.icon} /></span>
                <span>{l.label}</span>
              </Link>
            ))}
            {guest && calItem}
            {guest && (
              <Link to="/login" className="sheet-item" onClick={() => setOpen(false)}>
                <BarIcon name="user" />
                <span>تسجيل الدخول</span>
              </Link>
            )}
            {rest.map((label) => (
              <button key={label} type="button" className="sheet-item" onClick={() => { goTab(label); setOpen(false); }}>
                <BarIcon name={TAB_ICONS[label] || 'more'} />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </>
      )}
      <nav className="bottom-nav" aria-label="التنقل السفلي" ref={navRef}>
        {/* The admin's bar is his tab row, and his Quran pages sit in the sheet instead.
            The teacher's bar is his tab row too, and he has no Quran pages on it at all. */}
        {!noQuran && (
          <>
            <Link className={isQuran ? 'active' : ''} to="/mushaf">
              <BarIcon name="mushaf" />
              <span className="lbl">المصحف</span>
            </Link>
            <Link className={isTafsir ? 'active' : ''} to="/tafsir">
              <BarIcon name="tafsir" />
              <span className="lbl">التفسير</span>
            </Link>
          </>
        )}
        {barLinks.map((l) => (
          <Link key={l.to} className={isHere(l.to) ? 'active' : ''} to={l.to}>
            <span className="ic"><SectionIcon name={l.icon} /></span>
            <span className="lbl">{l.label}</span>
          </Link>
        ))}
        {pinned.map((label) => (
          <button
            key={label}
            type="button"
            className={onPage && tab === label ? 'active' : ''}
            aria-current={onPage && tab === label ? 'page' : undefined}
            onClick={() => goTab(label)}
          >
            <BarIcon name={TAB_ICONS[label] || 'more'} />
            <span className="lbl">{label}</span>
          </button>
        ))}
        {!teacherBar && !studentBar && (
          <button type="button" className={moreActive ? 'active' : ''} onClick={() => setOpen(!open)} aria-expanded={open}>
            <BarIcon name="more" />
            <span className="lbl">المزيد</span>
          </button>
        )}
      </nav>
    </>
  );
}
