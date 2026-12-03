import { useEffect, useState } from 'react';
import { api } from '../api';
import { fmtDate, fmtTime, waLink } from '../helpers';

export default function Reminders() {
  const [sessions, setSessions] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    api('/api/reports/reminders/upcoming').then((d) => setSessions(d.sessions)).catch((e) => setError(e.message));
  }, []);

  if (error) return <div className="error">{error}</div>;
  if (!sessions.length) return <p className="muted">مفيش حصص خلال 48 ساعة الجايين.</p>;

  return (
    <div className="list">
      {sessions.map((s) => (
        <div className="card row-card" key={s._id}>
          <div className="row-main">
            <strong>{s.title}</strong>
            <span className="muted">{fmtDate(s.date)} - {fmtTime(s.time)}</span>
            <span className="muted">المعلم: {s.teacher?.name || '-'}</span>
          </div>
          <div className="row-side wrap">
            {(s.students || []).length === 0 && <span className="muted">حصة لكل الطلاب</span>}
            {(s.students || []).map((st) => {
              const msg = `السلام عليكم ${st.name}، فاكرك بحصة "${s.title}" يوم ${fmtDate(s.date)} الساعة ${fmtTime(s.time)}. لينك الحصة: ${s.meetingLink}`;
              const link = waLink(st.phone, msg);
              return link ? (
                <a key={st._id} className="btn small whats" href={link} target="_blank" rel="noreferrer">
                  فكّر {st.name} واتساب
                </a>
              ) : (
                <span key={st._id} className="muted">{st.name} (مفيش رقم)</span>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
