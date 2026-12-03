import { Router } from 'express';
import Progress from '../models/Progress.js';
import User from '../models/User.js';
import { authRequired, requireRole } from '../middleware/auth.js';

const router = Router();
router.use(authRequired);

// Teacher or admin records progress for a student.
router.post('/', requireRole('teacher', 'admin'), async (req, res) => {
  try {
    const { studentId, date, type, surah, fromAyah, toAyah, grade, notes, sessionId } = req.body || {};
    if (!studentId || !date || !type) return res.status(400).json({ message: 'الطالب والتاريخ والنوع مطلوبين' });
    if (!['hifz', 'revision', 'tajweed', 'attendance'].includes(type)) {
      return res.status(400).json({ message: 'نوع المتابعة غلط' });
    }
    const student = await User.findOne({ _id: studentId, role: 'student' });
    if (!student) return res.status(404).json({ message: 'الطالب مش موجود' });
    const entry = await Progress.create({
      student: studentId, teacher: req.user._id, session: sessionId || null,
      date, type, surah: surah || '',
      fromAyah: fromAyah ?? null, toAyah: toAyah ?? null,
      grade: grade ?? null, notes: notes || '',
    });
    const full = await entry.populate([{ path: 'student', select: 'name' }, { path: 'teacher', select: 'name' }]);
    res.status(201).json({ progress: full });
  } catch (e) {
    res.status(500).json({ message: 'حصل خطأ' });
  }
});

// Read progress. Student reads own; teacher/admin read any student's.
router.get('/', async (req, res) => {
  let studentId = req.query.studentId;
  if (req.user.role === 'student') studentId = String(req.user._id);
  if (!studentId) return res.status(400).json({ message: 'حدّد الطالب' });
  const filter = { student: studentId };
  if (req.query.month) filter.date = { $regex: `^${req.query.month}` };
  const entries = await Progress.find(filter)
    .populate('teacher', 'name')
    .sort({ date: -1, createdAt: -1 });
  res.json({ progress: entries });
});

export default router;
