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

// A teacher may only read the students assigned to him; admins see everyone.
export async function teacherOwnsStudent(studentId, user) {
  if (!user || user.role !== 'teacher') return true;
  const n = await User.countDocuments({ _id: studentId, teacher: user._id });
  return n > 0;
}

export async function isPaidStudent(userId) {
  const n = await Subscription.countDocuments({ student: userId, month: currentMonthTz(), status: 'confirmed' });
  return n > 0;
}
