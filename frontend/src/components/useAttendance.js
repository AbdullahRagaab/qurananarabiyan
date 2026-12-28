import { useCallback, useEffect, useState } from 'react';
import { api, getCachedUser } from '../api';

// Who belongs on a class roster: approved and not stopped. An account that is still waiting
// for approval, or was rejected, is not a student of the academy yet.
export const isRosteredStudent = (u) => u.active !== false && (u.approval === 'approved' || !u.approval);

// The teacher id of whoever is signed in, or '' for the admin and the students. A teacher
// takes attendance for his own students only, so a class never offers him a name he cannot mark.
export function myTeacherId() {
  const cached = getCachedUser();
  const u = cached && (cached.user || cached);
  if (!u || u.role !== 'teacher') return '';
  return String(u._id || u.id || '');
}

// The roster and its marks for the classes on screen, shared by the admin's «الحصص» tab and
// the teacher's «حصصي»: one request draws every roster, and a mark belongs to one class.
// For a teacher the server answers with his own students only (his class rosters and the ones
// who picked him), so the roster is not filtered again here: that hid every student who never
// picked him and left him a class he could not take attendance for.
export default function useAttendance(sessions) {
  const [students, setStudents] = useState([]);
  const [marks, setMarks] = useState({});
  const [busyKey, setBusyKey] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    api('/api/users?role=student')
      .then((d) => setStudents((d.users || []).filter(isRosteredStudent)))
      .catch(() => {});
  }, []);

  const loadMarks = useCallback(() => {
    const sessionIds = sessions.map((s) => s._id).filter(Boolean);
    const ids = students.map((st) => st._id);
    if (!sessionIds.length || !ids.length) {
      setMarks({});
      return;
    }
    api(`/api/progress/attendance?sessionIds=${sessionIds.join(',')}&studentIds=${ids.join(',')}`)
      .then((d) => {
        const next = {};
        for (const m of d.marks || []) {
          next[`${m.student}|${m.session}`] = { status: m.status, source: m.source, joinedAt: m.joinedAt };
        }
        setMarks(next);
      })
      .catch(() => {});
  }, [sessions, students]);
  useEffect(loadMarks, [loadMarks]);

  // A teacher or the admin correcting a mark: this class only, never another class of the day.
  const mark = useCallback(async (session, student, status) => {
    const key = `${student._id}|${session._id}`;
    setBusyKey(key);
    setError('');
    try {
      await api('/api/progress', {
        method: 'POST',
        body: { studentId: student._id, date: session.date, type: 'attendance', sessionId: session._id, status },
      });
      setMarks((m) => ({ ...m, [key]: { status, source: 'manual', joinedAt: (m[key] || {}).joinedAt || '' } }));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusyKey('');
    }
  }, []);

  // A class with no students listed is for everyone, so its roster is the whole school.
  const rosterOf = useCallback((s) => (s.students && s.students.length
    ? students.filter((st) => s.students.some((x) => String(x._id || x) === String(st._id)))
    : students), [students]);

  return { students, marks, busyKey, error, setError, mark, rosterOf, reload: loadMarks };
}
