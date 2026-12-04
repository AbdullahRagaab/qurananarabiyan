import { fmtDate, fmtTime, sessionStatusAr } from '../helpers';

export default function SessionList({ sessions, actions }) {
  if (!sessions.length) return <p className="muted">لا توجد حصص هنا.</p>;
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
            {s.status === 'scheduled' && (s.meetingLink ? (
              <a className="btn small primary" href={s.meetingLink} target="_blank" rel="noreferrer">دخول الحصة</a>
            ) : (
              <span className="muted">رابط الحصة لم يُحدَّد بعد</span>
            ))}
            {actions && actions(s)}
          </div>
        </div>
      ))}
    </div>
  );
}
