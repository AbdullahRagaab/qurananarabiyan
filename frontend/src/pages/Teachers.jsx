import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import PageHeader from '../components/PageHeader';
import { api } from '../api';
import { useAuth } from '../store';
import { Skeleton } from '../components/Loading';

// Who teaches at the academy: photo, name and a short bio. The list itself has no page frame,
// so the same markup is the public page below and the admin's المعلمون tab inside the app shell.
export function TeachersList() {
  const [teachers, setTeachers] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api('/api/teachers')
      .then((d) => setTeachers(d.teachers || []))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  return (
    <>
      <p className="muted">معلّمو أكاديمية القرآن</p>
      {error && <div className="error">{error}</div>}
      {loading && <Skeleton variant="list" rows={3} />}
      {!loading && !error && teachers.length === 0 && <p className="muted">لا يوجد معلمون مضافون بعد.</p>}
      <div className="teacher-cards">
        {teachers.map((t) => (
          <div className="card teacher-card" key={t._id}>
            {t.photoUrl
              ? <img className="avatar avatar-img lg" src={t.photoUrl} alt="" />
              : <div className="avatar lg">{(t.name || '?').charAt(0)}</div>}
            <strong>{t.name}</strong>
            {t.bio && <p className="teacher-bio">{t.bio}</p>}
          </div>
        ))}
      </div>
    </>
  );
}

// Public page, no login needed.
export default function Teachers() {
  const { user } = useAuth();
  return (
    <div className="layout">
      <PageHeader title="المعلمون" homeLink />
      <main className="content">
        <TeachersList />
        <p className="muted small-note">
          {user ? <Link to="/home">رجوع للرئيسية</Link> : <Link to="/">رجوع للصفحة الرئيسية</Link>}
        </p>
      </main>
    </div>
  );
}
