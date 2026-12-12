import { fmtDate, fmtTime, sessionStatusAr, arDigits } from '../helpers';
import AttendanceRoster from './Attendance';

export default function SessionList({ sessions, actions, attendance, onEnter }) {
  if (!sessions.length) return <p className="muted">لا توجد حصص هنا.</p>;
  return (
    <div className="list">
      {sessions.map((s) => {
        const roster = attendance ? attendance.rosterOf(s) : [];
        const present = attendance
          ? roster.filter((st) => (attendance.marks[`${st._id}|${s._id}`] || {}).status === 'present').length
          : 0;
        return (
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
            {attendance && roster.length > 0 && (
              <span className="badge attendance-badge">حضر {arDigits(present)} من {arDigits(roster.length)}</span>
            )}
            {s.status === 'scheduled' && !s.meetingLink && (
              <span className="muted">رابط الحصة لم يُحدَّد بعد</span>
            )}
          </div>
          {attendance && (
            <AttendanceRoster
              session={s}
              students={roster}
              marks={attendance.marks}
              onMark={attendance.onMark}
              busyKey={attendance.busyKey}
            />
          )}
          <div className="session-actions">
            {s.status === 'scheduled' && s.meetingLink && (
              <a
                className="btn small primary"
                href={s.meetingLink}
                target="_blank"
                rel="noreferrer"
                onClick={() => onEnter && onEnter(s)}
              >
                دخول الحصة
              </a>
            )}
            {actions && actions(s)}
          </div>
        </div>
        );
      })}
    </div>
  );
}
