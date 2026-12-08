import { arDigits } from '../helpers';

// A session's roster: one row per student with حاضر/غائب. حضور writes the same attendance
// entry the app already keeps for a student and a day, so reports and fees keep one source;
// غائب takes the entry off. Nothing new is stored for a class.
export default function AttendanceRoster({ session, students, marks, onMark, busyKey }) {
  if (!students.length) {
    return <div className="attendance"><span className="muted">لا يوجد طلاب في هذه الحصة بعد.</span></div>;
  }
  const present = students.filter((st) => marks[`${st._id}|${session.date}`]).length;
  return (
    <div className="attendance">
      <div className="attendance-head">
        <strong className="attendance-count">حضر {arDigits(present)} من {arDigits(students.length)}</strong>
      </div>
      <div className="attendance-rows">
        {students.map((st) => {
          const k = `${st._id}|${session.date}`;
          const here = !!marks[k];
          const busy = busyKey === k;
          return (
            <div className="attendance-row" key={st._id}>
              <span className="attendance-name">{st.name}</span>
              <span className="attendance-actions">
                <button
                  type="button"
                  className={`chip tiny ${here ? 'on' : ''}`}
                  disabled={busy}
                  onClick={() => onMark(session, st, true)}
                >
                  حاضر
                </button>
                <button
                  type="button"
                  className={`chip tiny absent ${here ? '' : 'on'}`}
                  disabled={busy}
                  onClick={() => onMark(session, st, false)}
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
