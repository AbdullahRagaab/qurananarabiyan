import { Router } from 'express';
import Session from '../models/Session.js';
import { authRequired, requireRole } from '../middleware/auth.js';
import { isPaidStudent } from '../services/access.js';

const router = Router();
router.use(authRequired);

// List sessions scoped by role. Optional ?from=&to= (YYYY-MM-DD) and ?month=YYYY-MM
router.get('/', async (req, res) => {
  const filter = {};
  if (req.user.role === 'teacher') filter.teacher = req.user._id;
  if (req.user.role === 'student') {
    // Students only see classes they are assigned to, and only with a confirmed subscription this month.
    if (!(await isPaidStudent(req.user._id))) {
      return res.json({ sessions: [], locked: true, reason: 'subscription' });
    }
    // A class created without picking students is for everyone (that is what the admin form says).
    filter.$or = [{ students: req.user._id }, { students: { $size: 0 } }];
  }
  if (req.query.month) {
    filter.date = { $regex: `^${req.query.month}` };
  } else if (req.query.from || req.query.to) {
    filter.date = {};
    if (req.query.from) filter.date.$gte = req.query.from;
    if (req.query.to) filter.date.$lte = req.query.to;
  }
  const sessions = await Session.find(filter)
    .populate('teacher', 'name')
    .populate('students', 'name phone')
    .sort({ date: 1, time: 1 });
  res.json({ sessions });
});

router.post('/', requireRole('admin', 'teacher'), async (req, res) => {
  try {
    const { title, date, time, durationMin, meetingLink, studentIds, notes } = req.body || {};
    if (!title || !date || !time) {
      return res.status(400).json({ message: 'العنوان والتاريخ والوقت مطلوبين' });
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date)) || !/^\d{2}:\d{2}$/.test(String(time))) {
      return res.status(400).json({ message: 'التاريخ أو الوقت غير صحيح' });
    }
    const link = String(meetingLink || '').trim();
    if (link && !/^https?:\/\//i.test(link)) {
      return res.status(400).json({ message: 'رابط الحصة يجب أن يبدأ بـ https://' });
    }
    const teacherId = req.user.role === 'teacher' ? req.user._id : (req.body.teacherId || req.user._id);
    const session = await Session.create({
      title: title.trim(), teacher: teacherId, date, time,
      durationMin: durationMin || 60,
      meetingLink: link,
      students: Array.isArray(studentIds) ? studentIds : [], notes: notes || '',
    });
    const full = await session.populate([{ path: 'teacher', select: 'name' }, { path: 'students', select: 'name phone' }]);
    res.status(201).json({ session: full });
  } catch (e) {
    res.status(500).json({ message: 'حدث خطأ' });
  }
});

router.patch('/:id', requireRole('admin', 'teacher'), async (req, res) => {
  try {
    const session = await Session.findById(req.params.id);
    if (!session) return res.status(404).json({ message: 'الحصة غير موجودة' });
    if (req.user.role === 'teacher' && String(session.teacher) !== String(req.user._id)) {
      return res.status(403).json({ message: 'ليس لديك صلاحية' });
    }
    if (req.body.status !== undefined && !['scheduled', 'done', 'cancelled'].includes(req.body.status)) {
      return res.status(400).json({ message: 'حالة الحصة غير صحيحة' });
    }
    if (req.body.date !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(String(req.body.date))) {
      return res.status(400).json({ message: 'التاريخ غير صحيح' });
    }
    if (req.body.time !== undefined && !/^\d{2}:\d{2}$/.test(String(req.body.time))) {
      return res.status(400).json({ message: 'الوقت غير صحيح' });
    }
    const fields = ['title', 'date', 'time', 'durationMin', 'meetingLink', 'status', 'notes'];
    if (req.body.meetingLink !== undefined) {
      const link = String(req.body.meetingLink || '').trim();
      if (link && !/^https?:\/\//i.test(link)) {
        return res.status(400).json({ message: 'رابط الحصة يجب أن يبدأ بـ https://' });
      }
      session.meetingLink = link;
    }
    for (const f of fields) if (req.body[f] !== undefined && f !== 'meetingLink') session[f] = req.body[f];
    if (Array.isArray(req.body.studentIds)) session.students = req.body.studentIds;
    if (req.user.role === 'admin' && req.body.teacherId) session.teacher = req.body.teacherId;
    await session.save();
    const full = await session.populate([{ path: 'teacher', select: 'name' }, { path: 'students', select: 'name phone' }]);
    res.json({ session: full });
  } catch (e) {
    res.status(500).json({ message: 'حدث خطأ' });
  }
});

router.delete('/:id', requireRole('admin'), async (req, res) => {
  const session = await Session.findById(req.params.id);
  if (!session) return res.status(404).json({ message: 'الحصة غير موجودة' });
  await session.deleteOne();
  res.json({ ok: true });
});

export default router;
