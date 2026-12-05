import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from './store';
import Login from './pages/Login';
import Register from './pages/Register';
import Quran from './pages/Quran';
import Tafsir from './pages/Tafsir';
import Student from './pages/Student';
import Teacher from './pages/Teacher';
import Admin from './pages/Admin';
import Welcome from './pages/Welcome';
import ThemeToggle from './ThemeToggle';
import DailyDua from './DailyDua';

function Home() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  if (!user) return <Navigate to="/" replace />;
  const roleAr = { student: 'طالب', teacher: 'معلم', admin: 'إدارة' };
  return (
    <div className="layout">
      <header className="topbar">
        <div className="top-row">
          <div className="brand-wrap"><ThemeToggle inline /><div className="brand">قرآناً عربياً</div></div>
          <div className="who">
            <span className="uname">{user.name} ({roleAr[user.role] || user.role})</span>
            <button className="btn ghost small" onClick={() => { logout(); navigate('/'); }}>خروج</button>
          </div>
        </div>
        <nav className="top-nav">
          <Link className="btn ghost" to="/mushaf">المصحف</Link>
          <Link className="btn ghost" to="/tafsir">المصحف بالتفسير</Link>
        </nav>
      </header>
      <main className="content">
        {user.role === 'admin' ? <Admin /> : user.role === 'teacher' ? <Teacher /> : <Student />}
      </main>
    </div>
  );
}

export default function App() {
  const { loading } = useAuth();
  const loc = useLocation();
  if (loading) return <div className="center-screen">جارٍ التحميل...</div>;
  return (
    <>
    {['/', '/login', '/register'].includes(loc.pathname) && <ThemeToggle />}
    <DailyDua />
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/mushaf" element={<Quran />} />
      <Route path="/mushaf/:n" element={<Quran />} />
      <Route path="/tafsir" element={<Tafsir />} />
      <Route path="/tafsir/:n" element={<Tafsir />} />
      <Route path="/" element={<Welcome />} />
      <Route path="/home" element={<Home />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </>
  );
}
