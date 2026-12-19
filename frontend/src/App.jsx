import { Component, useEffect, useState } from 'react';
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from './store';
import { sessionExpired } from './api';
import Login from './pages/Login';
import Teachers from './pages/Teachers';
import Register from './pages/Register';
import Quran from './pages/Quran';
import MushafPage from './pages/MushafPage';
import { Privacy, Terms } from './pages/Legal';
import Tafsir from './pages/Tafsir';
import Student from './pages/Student';
import Teacher from './pages/Teacher';
import Admin from './pages/Admin';
import Welcome from './pages/Welcome';
import ThemeToggle from './ThemeToggle';
import Logo from './components/Logo';
import brandIcon from './assets/brandIconData';
import { ROLE_TABS, openTab, sameTab, useNavState } from './nav';
import BottomBar from './components/BottomBar';
import Loading from './components/Loading';
import PlayerBar from './components/PlayerBar';
import DailyDua from './DailyDua';
import Hadith from './pages/Hadith';
import Prayer from './pages/Prayer';
import Qibla from './pages/Qibla';
import Wird, { WirdEntry } from './pages/Wird';
import Reciters from './pages/Reciters';
import CalendarPage from './pages/CalendarPage';
import Adhkar from './pages/Adhkar';
import Tasbih from './pages/Tasbih';
import MustChangePassword from './components/MustChangePassword';
import ConfirmHost from './components/Confirm';
import ToastHost from './components/Toast';
import { readingFocusRoute } from './readingFocus';

// المعلمون has no guest version: a guest who lands on the URL goes to the guest landing page.
function SignedIn({ children }) {
  const { user, loading } = useAuth();
  // Wait for the session before deciding: a deep link used to be thrown home while /api/auth/me
  // was still in flight.
  if (loading) return <Loading />;
  return user ? children : <Navigate to="/" replace />;
}

// A student's account carries no Quran page and no daily wird: a typed /mushaf, /tafsir or
// /wird goes home instead of opening it. Guests and the other roles keep them as they are.
function NoQuranForStudent({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <Loading />;
  if (user && user.role === 'student') return <Navigate to="/home" replace />;
  return children;
}

// A crash inside one screen must not leave a blank white page.
class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error, info) {
    console.error('screen crashed', error, info);
  }

  // The error screen clears when the bar moves to another screen, without rebuilding the screen
  // that is already on: a page turn inside the mushaf must not tear the page down and redraw it.
  componentDidUpdate(prev) {
    if (prev.resetKey !== this.props.resetKey && this.state.failed) this.setState({ failed: false });
  }
  render() {
    if (this.state.failed) {
      return (
        <div className="center-screen">
          <div className="card auth-card">
            <h1>حدث خطأ غير متوقع</h1>
            <p className="muted">حاول تحديث الصفحة. بياناتك محفوظة.</p>
            <button className="btn primary" onClick={() => window.location.reload()}>تحديث الصفحة</button>
            <Link className="btn" to="/">الصفحة الرئيسية</Link>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// A quiet strip while the phone has no internet.
// The green launch screen is for the installed app only. In a browser tab the old loading
// screen stays exactly as it was, so the desktop page is untouched.
const installedApp = () => {
  try {
    return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  } catch (e) {
    return false;
  }
};
const LaunchScreen = () => (
  <div
    style={{
      position: 'fixed', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: '#14532d', zIndex: 9999,
    }}
  >
    <img src={brandIcon} alt="" style={{ width: '40vmin', height: '40vmin', display: 'block' }} />
  </div>
);

function OfflineStrip() {
  const [offline, setOffline] = useState(typeof navigator !== 'undefined' && navigator.onLine === false);
  useEffect(() => {
    const on = () => setOffline(false);
    const off = () => setOffline(true);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  if (!offline) return null;
  return <div className="offline-strip">لا يوجد اتصال بالإنترنت - الصفحات المحفوظة تعمل، والتحديثات تنتظر الشبكة.</div>;
}

function Home() {
  const { user, loading, logout, authError, refresh } = useAuth();
  const navigate = useNavigate();
  // The open tab, for the admin's tab row in the header. Called before any early return so
  // the hook order never changes between renders.
  const { tab } = useNavState();

  // The admin's tab row lives in the header, so the strip inside the screen is not drawn.
  // The body also carries the signed-in role, so a header rule can be scoped to the screens
  // that need it without touching the others.
  useEffect(() => {
    const role = user?.role;
    const on = !!user && ['admin', 'teacher', 'student'].includes(role);
    const roles = ['qa-role-student', 'qa-role-teacher', 'qa-role-admin'];
    document.body.classList.toggle('qa-header-tabs', on);
    roles.forEach((c) => document.body.classList.remove(c));
    if (on) document.body.classList.add(`qa-role-${role}`);
    return () => {
      document.body.classList.remove('qa-header-tabs');
      roles.forEach((c) => document.body.classList.remove(c));
    };
  }, [user?.role]);
  // A deep link straight to /home used to be thrown back to the welcome screen while the
  // session was still loading.
  if (loading) return installedApp() ? <LaunchScreen /> : <div className="center-screen"><Loading label="جارٍ تجهيز التطبيق..." /></div>;
  if (!user && authError) {
    return (
      <div className="center-screen">
        <div className="card auth-card">
          <h1>تعذّر الاتصال</h1>
          <p className="muted">لم نتمكن من الوصول إلى الخادم. تأكد من الإنترنت ثم حاول مرة أخرى.</p>
          <button className="btn primary" onClick={refresh}>إعادة المحاولة</button>
          <Link className="btn" to="/">رجوع للصفحة الرئيسية</Link>
        </div>
      </div>
    );
  }
  if (!user) return <Navigate to={sessionExpired() ? '/login?expired=1' : '/'} replace />;
  const roleAr = { student: 'طالب', teacher: 'معلم', admin: 'إدارة' };
  const roleTabs = ROLE_TABS[user.role] || [];
  const accountButton = (
    <button
      className="who-btn"
      title="ملفي"
      onClick={() => window.dispatchEvent(new CustomEvent('qa:tab', { detail: 'حسابي' }))}
    >
      {user.photoUrl
        ? <img className="avatar avatar-img sm" src={user.photoUrl} alt="" />
        : <span className="avatar sm">{(user.name || '?').charAt(0)}</span>}
      <span className="uname">{user.name}</span>
    </button>
  );
  return (
    <div className="layout">
      {/* One header for every signed-in role: from the right خروج، الوضع الليلي، الصورة
          والاسم، وعلى الشمال شعار التطبيق واسمه، وتبويبات الدور نفسه في النص. The Quran
          reader keeps its own pages; it is not part of this bar any more. */}
      <header className="topbar qa-home-header qa-header-admin">
        <div className="hd-main">
          <div className="who">
            {/* On a phone خروج is the icon alone: the label is hidden, the 44px target and the
                accessible name stay. A wide screen keeps the word. */}
            <button
              className="btn ghost small hd-exit"
              aria-label="خروج"
              title="خروج"
              onClick={() => { logout(); navigate('/'); }}
            >
              <span className="hd-exit-txt">خروج</span>
              <span className="hd-exit-ic" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M10 5H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h4" />
                  <path d="M20 12H9" />
                  <path d="M12 8l-4 4 4 4" />
                </svg>
              </span>
            </button>
            <ThemeToggle inline />
            {accountButton}
          </div>
          <div className="brand-wrap">
            <span className="brand-mark"><Logo size={44} /></span>
            <span className="brand">قرآناً عربياً</span>
          </div>
        </div>
        <nav className="hd-tabs" aria-label={`تبويبات ${roleAr[user.role]}`}>
          {roleTabs.map((label) => (
            <button
              key={label}
              type="button"
              className={`hd-tab ${sameTab(tab, label) ? 'active' : ''}`}
              aria-current={sameTab(tab, label) ? 'page' : undefined}
              onClick={() => openTab(label)}
            >
              {label}
            </button>
          ))}
        </nav>
      </header>
      <main className="content">
        {user.role === 'admin' ? <Admin /> : user.role === 'teacher' ? <Teacher /> : <Student />}
      </main>
    </div>
  );
}

export default function App() {
  const { loading, user } = useAuth();
  const loc = useLocation();

  // Desktop app shell: on a wide screen the window itself does not scroll on any screen
  // built on .layout. The header and the bar are the frame, and one content container
  // owns the scroll, so the scrollbar cannot change shape from one tab to the next.
  useEffect(() => {
    const shell = !!document.querySelector('.layout');
    document.body.classList.toggle('qa-shell', shell);
    // The scrolling region has to be reachable from the keyboard on a wide screen: the
    // window no longer scrolls, so PageDown and the arrows need something to move. The
    // phone keeps the document as its scroller and needs none of this.
    const wide = window.matchMedia('(min-width: 768px)').matches;
    document.querySelectorAll('.content').forEach((el) => {
      if (shell && wide) el.setAttribute('tabindex', '0');
      else el.removeAttribute('tabindex');
    });
  }, [loc.pathname, loading, user]);

  // A screen always opens at the top of its own scroll container, never at the offset the
  // previous tab left behind, and a tab switch inside /home does the same.
  useEffect(() => {
    const toTop = () => {
      document.querySelectorAll('.content').forEach((el) => { el.scrollTop = 0; });
      window.scrollTo(0, 0);
    };
    toTop();
    // The phone's reading mode belongs to the mushaf page alone; every other screen gets its
    // header, bars and toolbar back.
    readingFocusRoute(loc.pathname);
    // Put the cursor in the scrolling region itself, so PageDown, the arrows and the
    // space bar move the content on the first press instead of hitting a window that
    // no longer scrolls. Nothing is taken from a field the user is already in.
    const el = document.querySelector('.content');
    const idle = !document.activeElement || document.activeElement === document.body || document.activeElement === document.documentElement;
    const wide = window.matchMedia('(min-width: 768px)').matches;
    if (el && idle && wide && document.body.classList.contains('qa-shell')) el.focus({ preventScroll: true });
    window.addEventListener('qa:tab', toTop);
    return () => window.removeEventListener('qa:tab', toTop);
  }, [loc.pathname]);

  // The window no longer scrolls, so a scroll key pressed while nothing inside the page has
  // focus (the usual state right after the daily-dua popup closes) is handed to the content
  // region by hand. Keys pressed inside a field or on a button keep their own meaning.
  useEffect(() => {
    if (!document.body.classList.contains('qa-shell')) return undefined;
    if (!window.matchMedia('(min-width: 768px)').matches) return undefined;
    const STEPS = { PageDown: 0.9, PageUp: -0.9, ' ': 0.9, ArrowDown: 60, ArrowUp: -60 };
    const onKey = (e) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const t = e.target;
      if (t !== document.body && t !== document.documentElement) return;
      const el = document.querySelector('.content');
      if (!el || el.scrollHeight <= el.clientHeight) return;
      if (e.key === 'Home' || e.key === 'End') el.scrollTop = e.key === 'Home' ? 0 : el.scrollHeight;
      else if (e.key in STEPS) {
        const step = STEPS[e.key];
        el.scrollTop += Math.abs(step) < 1 ? step * el.clientHeight : step;
      } else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [loc.pathname, loading, user]);
  if (loading) return installedApp() ? <LaunchScreen /> : <div className="center-screen"><Loading label="جارٍ تجهيز التطبيق..." /></div>;
  // A temporary password from the admin has to be replaced before anything else opens.
  if (user && user.mustChangePassword) return <MustChangePassword />;
  return (
    <>
      {/* Only the landing page carries the theme toggle and the menu; the sign-in screens have no app navigation. */}
      {loc.pathname === '/' && (
        <>
          <ThemeToggle />
        </>
      )}
      <OfflineStrip />
      <DailyDua />
      {/* The mini player is not tied to an account: a guest who plays a surah gets the same bar. */}
      {!['/', '/login', '/register'].includes(loc.pathname) && <PlayerBar />}
      {!['/login', '/register'].includes(loc.pathname) && <BottomBar />}
      {/* Told the path instead of keyed by it: the error screen still clears when the bar moves,
          but a turn inside the mushaf keeps the page it already has instead of rebuilding it. */}
      <ErrorBoundary resetKey={loc.pathname}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          {/* /mushaf picks up where the reader left off, in the view he was reading; the surah
              index keeps its own path so it is still one tap away. */}
          <Route path="/mushaf" element={<NoQuranForStudent><Quran resume /></NoQuranForStudent>} />
          <Route path="/mushaf/index" element={<NoQuranForStudent><Quran /></NoQuranForStudent>} />
          <Route path="/mushaf/:n" element={<NoQuranForStudent><Quran /></NoQuranForStudent>} />
          {/* The printed page: one page of fifteen lines at a time. Its own path, so the verse
              view stays reachable at /mushaf/:n and a link can point at either. */}
          <Route path="/mushaf/page" element={<NoQuranForStudent><MushafPage /></NoQuranForStudent>} />
          <Route path="/mushaf/page/:p" element={<NoQuranForStudent><MushafPage /></NoQuranForStudent>} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/terms" element={<Terms />} />
          <Route path="/tafsir" element={<NoQuranForStudent><Tafsir /></NoQuranForStudent>} />
          <Route path="/tafsir/:n" element={<NoQuranForStudent><Tafsir /></NoQuranForStudent>} />
          <Route path="/hadith" element={<Hadith />} />
          <Route path="/hadith/r/:rootId" element={<Hadith />} />
          <Route path="/hadith/h/:id" element={<Hadith />} />
          <Route path="/prayer" element={<Prayer />} />
          <Route path="/qibla" element={<Qibla />} />
          <Route path="/wird" element={<NoQuranForStudent><WirdEntry /></NoQuranForStudent>} />
          {/* The wird's own scrolling text view, opened from وضع الآيات inside the page view. */}
          <Route path="/wird/text" element={<NoQuranForStudent><Wird /></NoQuranForStudent>} />
          {/* ورد اليوم in the printed page view: today's first page, turning through the wird. */}
          <Route path="/wird/page" element={<NoQuranForStudent><MushafPage wird /></NoQuranForStudent>} />
          <Route path="/wird/page/:p" element={<NoQuranForStudent><MushafPage wird /></NoQuranForStudent>} />
          <Route path="/reciters" element={<Reciters />} />
          <Route path="/calendar" element={<CalendarPage />} />
          <Route path="/reciters/:id" element={<Reciters />} />
          <Route path="/adhkar" element={<Adhkar />} />
          <Route path="/tasbih" element={<Tasbih />} />
          <Route path="/teachers" element={<SignedIn><Teachers /></SignedIn>} />
          <Route path="/" element={<Welcome />} />
          <Route path="/home" element={<Home />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </ErrorBoundary>
      {/* One dialog for the whole app: a crash inside a screen must not take it down. */}
      <ConfirmHost />
      <ToastHost />
    </>
  );
}
