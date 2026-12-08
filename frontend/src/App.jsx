import { Component, useEffect, useState } from 'react';
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from './store';
import { sessionExpired } from './api';
import Login from './pages/Login';
import Teachers from './pages/Teachers';
import Register from './pages/Register';
import Quran from './pages/Quran';
import Tafsir from './pages/Tafsir';
import Student from './pages/Student';
import Teacher from './pages/Teacher';
import Admin from './pages/Admin';
import Welcome from './pages/Welcome';
import ThemeToggle from './ThemeToggle';
import Logo from './components/Logo';
import { ROLE_TABS, openTab, sameTab, useNavState } from './nav';
import BottomBar from './components/BottomBar';
import Loading from './components/Loading';
import PlayerBar from './components/PlayerBar';
import DailyDua from './DailyDua';
import Hadith from './pages/Hadith';
import Prayer from './pages/Prayer';
import Qibla from './pages/Qibla';
import Wird, { WirdCard } from './pages/Wird';
import Reciters from './pages/Reciters';
import CalendarPage from './pages/CalendarPage';
import Adhkar from './pages/Adhkar';
import MustChangePassword from './components/MustChangePassword';

// المعلمون has no guest version: a guest who lands on the URL goes to the guest landing page.
function SignedIn({ children }) {
  const { user, loading } = useAuth();
  // Wait for the session before deciding: a deep link used to be thrown home while /api/auth/me
  // was still in flight.
  if (loading) return <Loading />;
  return user ? children : <Navigate to="/" replace />;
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
  render() {
    if (this.state.failed) {
      return (
        <div className="center-screen">
          <div className="card auth-card">
            <h1>حدث خطأ غير متوقع</h1>
            <p className="muted">جرّب تحديث الصفحة. بياناتك محفوظة.</p>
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
  useEffect(() => {
    const on = user?.role === 'admin';
    document.body.classList.toggle('qa-header-tabs', on);
    return () => document.body.classList.remove('qa-header-tabs');
  }, [user?.role]);
  // A deep link straight to /home used to be thrown back to the welcome screen while the
  // session was still loading.
  if (loading) return <div className="center-screen"><Loading label="جارٍ تجهيز التطبيق..." /></div>;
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
      {user.role === 'admin' ? (
        /* One header block for the admin: from the right خروج، الوضع الليلي، الصورة والاسم،
           وعلى الشمال شعار التطبيق واسمه، وصف التبويبات جوّه الهيدر نفسه على سطر تاني. */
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
          <nav className="hd-tabs" aria-label="تبويبات الإدارة">
            {ROLE_TABS.admin.map((label) => (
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
      ) : (
        /* The visitor header is laid out like the admin one: from the right خروج، الوضع
           الليلي، الصورة والاسم، وعلى الشمال اسم التطبيق، وروابط المصحف في النص. On a
           phone خروج and the theme control are the two icons alone, with no ring around
           either. */
        <header className="topbar qa-home-header">
          <div className="top-row">
            <div className="who">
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
              {/* The teacher's bar carries the app mark, the same one and the same size as the
                  public header. A student's bar keeps the wordmark alone. */}
              {user.role === 'teacher' && <span className="brand-mark"><Logo size={44} /></span>}
              <div className="brand">قرآناً عربياً</div>
            </div>
          </div>
          <nav className="top-nav">
            <Link className="btn ghost" to="/mushaf">المصحف</Link>
            <Link className="btn ghost" to="/tafsir">المصحف بالتفسير</Link>
          </nav>
        </header>
      )}
      <main className="content">
        {user.role !== 'admin' && <WirdCard />}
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
  if (loading) return <div className="center-screen"><Loading label="جارٍ تجهيز التطبيق..." /></div>;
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
      {/* Keyed by the path, so the error screen clears when the bar moves to another screen. */}
      <ErrorBoundary key={loc.pathname}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/mushaf" element={<Quran />} />
          <Route path="/mushaf/:n" element={<Quran />} />
          <Route path="/tafsir" element={<Tafsir />} />
          <Route path="/tafsir/:n" element={<Tafsir />} />
          <Route path="/hadith" element={<Hadith />} />
          <Route path="/hadith/r/:rootId" element={<Hadith />} />
          <Route path="/hadith/h/:id" element={<Hadith />} />
          <Route path="/prayer" element={<Prayer />} />
          <Route path="/qibla" element={<Qibla />} />
          <Route path="/wird" element={<Wird />} />
          <Route path="/reciters" element={<Reciters />} />
          <Route path="/calendar" element={<CalendarPage />} />
          <Route path="/reciters/:id" element={<Reciters />} />
          <Route path="/adhkar" element={<Adhkar />} />
          <Route path="/teachers" element={<SignedIn><Teachers /></SignedIn>} />
          <Route path="/" element={<Welcome />} />
          <Route path="/home" element={<Home />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </ErrorBoundary>
    </>
  );
}
