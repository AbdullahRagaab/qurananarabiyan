import { Component, useEffect, useState } from 'react';
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from './store';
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
import BottomBar from './components/BottomBar';
import Loading from './components/Loading';
import PlayerBar from './components/PlayerBar';
import DailyDua from './DailyDua';
import Hadith from './pages/Hadith';
import Prayer from './pages/Prayer';
import Qibla from './pages/Qibla';
import Wird, { WirdCard } from './pages/Wird';
import Reciters from './pages/Reciters';
import Adhkar from './pages/Adhkar';
import MustChangePassword from './components/MustChangePassword';

// المعلمون has no guest version: a guest who lands on the URL goes to the guest landing page.
function SignedIn({ children }) {
  const { user } = useAuth();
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
  const { user, logout, authError, refresh } = useAuth();
  const navigate = useNavigate();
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
  if (!user) return <Navigate to="/" replace />;
  const roleAr = { student: 'طالب', teacher: 'معلم', admin: 'إدارة' };
  return (
    <div className="layout">
      <header className="topbar">
        <div className="top-row">
          <div className="brand-wrap"><ThemeToggle inline /><div className="brand">قرآناً عربياً</div></div>
          <div className="who">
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
            <button className="btn ghost small" onClick={() => { logout(); navigate('/'); }}>خروج</button>
          </div>
        </div>
        <nav className="top-nav">
          <Link className="btn ghost" to="/mushaf">المصحف</Link>
          <Link className="btn ghost" to="/tafsir">المصحف بالتفسير</Link>
        </nav>
      </header>
      <main className="content">
        <WirdCard />
        {user.role === 'admin' ? <Admin /> : user.role === 'teacher' ? <Teacher /> : <Student />}
      </main>
    </div>
  );
}

export default function App() {
  const { loading, user } = useAuth();
  const loc = useLocation();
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
