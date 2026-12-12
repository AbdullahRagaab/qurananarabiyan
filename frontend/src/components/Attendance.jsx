import { arDigits, fmtClock } from '../helpers';
import { myTeacherId } from './useAttendance';

// A session's roster: the progress bar, then one row per student with two buttons.
// A mark belongs to this class, so two classes on the same day never share one. A student who
// pressed «دخول الحصة» arrives here already حاضر with the time he came in; anybody else is
// «لم يدخل بعد» until a teacher or the admin presses one of the two buttons.
export default function AttendanceRoster({ session, students, marks, onMark, busyKey }) {
  if (!students.length) {
    return <div className="attendance"><span className="muted">لا يوجد طلاب في هذه الحصة بعد.</span></div>;
  }
  const keyOf = (st) => `${st._id}|${session._id}`;
  const markOf = (st) => marks[keyOf(st)] || null;
  const present = students.filter((st) => (markOf(st) || {}).status === 'present').length;
  const absent = students.filter((st) => (markOf(st) || {}).status === 'absent').length;
  const rest = students.length - present - absent;
  const pct = (n) => `${(n / students.length) * 100}%`;

  function line(st) {
    const m = markOf(st);
    if (!m) return { text: 'لم يدخل بعد', tone: '' };
    if (m.status === 'present' && m.source === 'auto') {
      return { text: `دخل ${fmtClock(m.joinedAt)} · تلقائي`, tone: 'auto' };
    }
    return { text: 'سجّلها المعلم', tone: 'manual' };
  }

  if (!students.length) {
    return (
      <div className="attendance">
        <p className="muted attendance-empty">{myTeacherId() ? 'لا يوجد طلاب من طلابك في هذه الحصة.' : 'لا يوجد طلاب في هذه الحصة.'}</p>
      </div>
    );
  }

  return (
    <div className="attendance">
      <div className="attendance-legend">
        <span><b>حضر {arDigits(present)}</b> · غاب {arDigits(absent)} · لم يُسجل {arDigits(rest)}</span>
        <span>{arDigits(present)} من {arDigits(students.length)}</span>
      </div>
      <div className="attendance-bar" role="img" aria-label={`حضر ${arDigits(present)} من ${arDigits(students.length)}`}>
        <i className="bar-present" style={{ width: pct(present) }} />
        <i className="bar-absent" style={{ width: pct(absent) }} />
      </div>
      <div className="attendance-rows">
        {students.map((st) => {
          const k = keyOf(st);
          const m = markOf(st) || {};
          const here = m.status === 'present';
          const away = m.status === 'absent';
          const busy = busyKey === k;
          const l = line(st);
          return (
            <div className="attendance-row" key={st._id}>
              <span className="attendance-who">
                <span className="attendance-name">{st.name}</span>
                <span className={`attendance-sub ${l.tone}`}>{l.text}</span>
              </span>
              <span className="attendance-actions">
                <button
                  type="button"
                  className={`attendance-btn ${here ? 'on-p' : ''}`}
                  aria-pressed={here}
                  disabled={busy}
                  onClick={() => onMark(session, st, 'present')}
                >
                  حاضر
                </button>
                <button
                  type="button"
                  className={`attendance-btn ${away ? 'on-a' : ''}`}
                  aria-pressed={away}
                  disabled={busy}
                  onClick={() => onMark(session, st, 'absent')}
                >
                  غائب
                </button>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
