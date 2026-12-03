import { useState } from 'react';
import { fmtDate, fmtTime, sessionStatusAr } from '../helpers';
import { useAuth } from '../store';
import VideoRoom from './VideoRoom';

export default function SessionList({ sessions, actions }) {
  const { user } = useAuth();
  const [openSession, setOpenSession] = useState(null);
  if (!sessions.length) return <p className="muted">مفيش حصص هنا.</p>;
  return (
    <div className="list">
      {sessions.map((s) => (
        <div className="card row-card" key={s._id}>
          <div className="row-main">
            <strong>{s.title}</strong>
            <span className="muted">
              {fmtDate(s.date)} - {fmtTime(s.time)} ({s.durationMin} دقيقة)
            </span>
            <span className="muted">المعلم: {s.teacher?.name || '-'}</span>
            {s.students?.length > 0 && (
              <span className="muted">الطلاب: {s.students.map((st) => st.name).join('، ')}</span>
            )}
            {s.notes && <span className="muted">{s.notes}</span>}
          </div>
          <div className="row-side">
            <span className={`badge ${s.status}`}>{sessionStatusAr[s.status]}</span>
            {s.status === 'scheduled' && (
              <button className="btn small primary" onClick={() => setOpenSession(s)}>دخول الحصة</button>
            )}
            {actions && actions(s)}
          </div>
        </div>
      ))}
      {openSession && (
        <VideoRoom session={openSession} displayName={user?.name} onClose={() => setOpenSession(null)} />
      )}
    </div>
  );
}
