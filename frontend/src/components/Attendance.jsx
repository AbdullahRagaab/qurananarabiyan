import { arDigits } from '../helpers';

// A session's roster: one row per student with حاضر/غائب. The mark belongs to this class, so
// two classes on the same day never share one. A student with no mark yet is neutral: nothing
// is red and nothing counts as an absence until somebody presses one of the two.
export default function AttendanceRoster({ session, students, marks, onMark, busyKey }) {
  if (!students.length) {
    return <div className="attendance"><span className="muted">لا يوجد طلاب في هذه الحصة بعد.</span></div>;
  }
  const keyOf = (st) => `${st._id}|${session._id}`;
  const statusOf = (st) => (marks[keyOf(st)] || {}).status || '';
  const present = students.filter((st) => statusOf(st) === 'present').length;
  return (
    <div className="attendance">
      <div className="attendance-head">
        <strong className="attendance-count">حضر {arDigits(present)} من {arDigits(students.length)}</strong>
      </div>
      <div className="attendance-rows">
        {students.map((st) => {
          const k = keyOf(st);
          const here = statusOf(st) === 'present';
          const away = statusOf(st) === 'absent';
          const busy = busyKey === k;
          return (
            <div className="attendance-row" key={st._id}>
              <span className="attendance-name">{st.name}</span>
              <span className="attendance-actions">
                <button
                  type="button"
                  className={`chip tiny ${here ? 'on' : ''}`}
                  aria-pressed={here}
                  disabled={busy}
                  onClick={() => onMark(session, st, 'present')}
                >
                  حاضر
                </button>
                <button
                  type="button"
                  className={`chip tiny absent ${away ? 'on' : ''}`}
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
