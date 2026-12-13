import Session from '../models/Session.js';
import Subscription from '../models/Subscription.js';
import User from '../models/User.js';

const TZ = process.env.APP_TIMEZONE || 'Africa/Cairo';

// Current month (YYYY-MM) in the academy's timezone.
export function currentMonthTz() {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit' })
      .formatToParts(new Date())
      .map((x) => [x.type, x.value])
  );
  return `${p.year}-${p.month}`;
}

// Ids (as strings) of students who have a confirmed subscription for the current month.
export async function paidStudentIds() {
  const subs = await Subscription.find({ month: currentMonthTz(), status: 'confirmed' }).select('student');
  return new Set(subs.map((s) => String(s.student)));
}

// A teacher's students are the students on the rosters of his own classes, plus the students
// who picked him as their teacher when they subscribed. One answer for the list he sees, the
// picker he chooses from and the permission check, so they can never disagree. A class with an
// empty roster is open to every student, which does not make every student his, and a
// cancelled class still counts: cancelling it must not cut him off from the reports he already
// wrote for those students.
export async function teacherStudentIds(user) {
  if (!user || user.role !== 'teacher') return null;
  const [sessions, assigned] = await Promise.all([
    Session.find({ teacher: user._id, 'students.0': { $exists: true } }).select('students').lean(),
    User.find({ role: 'student', teacher: user._id }).select('_id').lean(),
  ]);
  const ids = new Set();
  for (const s of sessions) for (const id of s.students || []) ids.add(String(id));
  for (const u of assigned) ids.add(String(u._id));
  return ids;
}

// A teacher may only read the students on his own class rosters; admins see everyone.
export async function teacherOwnsStudent(studentId, user) {
  if (!user || user.role !== 'teacher') return true;
  const ids = await teacherStudentIds(user);
  return ids.has(String(studentId));
}

export async function isPaidStudent(userId) {
  const n = await Subscription.countDocuments({ student: userId, month: currentMonthTz(), status: 'confirmed' });
  return n > 0;
}
