import { Router } from 'express';
import Session from '../models/Session.js';
import Progress from '../models/Progress.js';
import Subscription from '../models/Subscription.js';
import User from '../models/User.js';
import { authRequired } from '../middleware/auth.js';

const router = Router();
router.use(authRequired);

// Monthly report for one student: sessions, attendance, progress, subscription status.
router.get('/monthly', async (req, res) => {
  let studentId = req.query.studentId;
  if (req.user.role === 'student') studentId = String(req.user._id);
  const month = req.query.month; // YYYY-MM
  if (!studentId || !month || !/^\d{4}-\d{2}$/.test(month)) {
    return res.status(400).json({ message: 'حدّد الطالب والشهر (YYYY-MM)' });
  }
  const student = await User.findOne({ _id: studentId, role: 'student' }).select('name email phone').populate('teacher', 'name');
  if (!student) return res.status(404).json({ message: 'الطالب مش موجود' });

  const [sessions, progress, subscription] = await Promise.all([
    Session.find({ date: { $regex: `^${month}` }, $or: [{ students: studentId }, { students: { $size: 0 } }] })
      .populate('teacher', 'name').sort({ date: 1, time: 1 }),
    Progress.find({ student: studentId, date: { $regex: `^${month}` } }).populate('teacher', 'name').sort({ date: 1 }),
    Subscription.findOne({ student: studentId, month }),
  ]);

  const done = sessions.filter((s) => s.status === 'done');
  const attendance = progress.filter((p) => p.type === 'attendance').length;
  const grades = progress.filter((p) => p.grade != null).map((p) => p.grade);
  const avgGrade = grades.length ? Math.round((grades.reduce((a, b) => a + b, 0) / grades.length) * 10) / 10 : null;

  res.json({
    report: {
      month,
      student,
      sessionsTotal: sessions.length,
      sessionsDone: done.length,
      attendanceMarks: attendance,
      averageGrade: avgGrade,
      subscription: subscription ? { status: subscription.status, amount: subscription.amount, method: subscription.method } : null,
      sessions,
      progress,
    },
  });
});

// Upcoming sessions (next 48h) with student phones, for WhatsApp reminders.
router.get('/reminders/upcoming', async (req, res) => {
  if (req.user.role === 'student') return res.status(403).json({ message: 'ليس لديك صلاحية' });
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const dayStr = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const today = dayStr(now);
  const after = new Date(now.getTime() + 48 * 3600 * 1000);
  const endDay = dayStr(after);
  const filter = { status: 'scheduled', date: { $gte: today, $lte: endDay } };
  if (req.user.role === 'teacher') filter.teacher = req.user._id;
  const sessions = await Session.find(filter)
    .populate('teacher', 'name')
    .populate('students', 'name phone')
    .sort({ date: 1, time: 1 });
  res.json({ sessions });
});

export default router;
