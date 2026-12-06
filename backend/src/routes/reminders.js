import { Router } from 'express';
import Session from '../models/Session.js';
import ReminderLog from '../models/ReminderLog.js';
import { authRequired } from '../middleware/auth.js';
import { runReminderTick, minutesUntil } from '../services/reminders.js';
import { runDailyDigest } from '../services/digest.js';

const router = Router();

// External free cron (cron-job.org etc.) can trigger reminders with the shared key.
function cronOrStaff(req, res, next) {
  const key = (process.env.CRON_SECRET || '').trim();
  const header = String(req.headers['x-cron-key'] || '').trim();
  if (key && header && header === key) {
    req.isCron = true;
    return next();
  }
  return authRequired(req, res, () => {
    if (!['admin', 'teacher'].includes(req.user.role)) return res.status(403).json({ message: 'ليس لديك صلاحية' });
    next();
  });
}

router.get('/upcoming', authRequired, async (req, res) => {
  if (req.user.role === 'student') return res.status(403).json({ message: 'ليس لديك صلاحية' });
  const filter = { status: 'scheduled' };
  if (req.user.role === 'teacher') filter.teacher = req.user._id;
  const sessions = await Session.find(filter)
    .populate('teacher', 'name')
    .populate('students', 'name email')
    .sort({ date: 1, time: 1 });
  const logs = await ReminderLog.find({ session: { $in: sessions.map((s) => s._id) }, ok: true }).select(
    'session user channel'
  );
  const reminded = {};
  for (const l of logs) {
    const k = String(l.session);
    reminded[k] = reminded[k] || { email: 0, push: 0 };
    reminded[k][l.channel] += 1;
  }
  const out = sessions
    .map((s) => {
      const mins = minutesUntil(s);
      return {
        _id: s._id,
        title: s.title,
        date: s.date,
        time: s.time,
        durationMin: s.durationMin,
        status: s.status,
        teacher: s.teacher,
        students: s.students,
        minutesUntil: mins,
        reminders: reminded[String(s._id)] || { email: 0, push: 0 },
      };
    })
    .filter((s) => s.minutesUntil !== null && s.minutesUntil > -1 && s.minutesUntil <= 48 * 60);
  res.json({ sessions: out, windowHours: Number(process.env.REMINDER_HOURS || 24) });
});

// Sends the reminders for the window right now (button in the admin panel, or cron).
router.post('/run', cronOrStaff, async (req, res) => {
  try {
    // The daily schedule sends {"digest":true}: one combined notification per student.
    // Anything else keeps the older per-item behaviour for the admin buttons.
    const result = req.body?.digest
      ? await runDailyDigest({ force: Boolean(req.body?.force) })
      : await runReminderTick({ hours: req.body?.hours, force: Boolean(req.body?.force) });
    res.json({ ok: true, ...result });
  } catch (e) {
    console.error('[reminders] manual run failed:', e.message);
    res.status(500).json({ message: 'حدث خطأ في إرسال التذكيرات' });
  }
});

export default router;
