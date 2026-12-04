import { Router } from 'express';
import SurahMemo from '../models/SurahMemo.js';
import User from '../models/User.js';
import { authRequired } from '../middleware/auth.js';
import { decorate, todayTz } from '../services/memorization.js';

const router = Router();
router.use(authRequired);

async function resolveStudent(req, res) {
  let studentId = req.query.studentId || req.body?.studentId;
  if (req.user.role === 'student') studentId = String(req.user._id);
  if (!studentId) {
    res.status(400).json({ message: 'حدّد الطالب' });
    return null;
  }
  const student = await User.findOne({ _id: studentId, role: 'student' }).select('_id name');
  if (!student) {
    res.status(404).json({ message: 'الطالب غير موجود' });
    return null;
  }
  return student;
}

// The student's surah list with status and "needs revision" flags.
router.get('/', async (req, res) => {
  const student = await resolveStudent(req, res);
  if (!student) return;
  const memos = await SurahMemo.find({ student: student._id }).sort({ surah: 1 });
  const items = memos.map((m) => decorate(m));
  res.json({
    items,
    summary: {
      memorized: items.filter((i) => i.status === 'memorized').length,
      learning: items.filter((i) => i.status === 'learning').length,
      due: items.filter((i) => i.due).length,
    },
  });
});

// Teacher/admin sets a surah's status: learning, memorized, or none (removes it).
router.put('/:surah', async (req, res) => {
  if (req.user.role === 'student') return res.status(403).json({ message: 'ليس لديك صلاحية' });
  const surah = Number(req.params.surah);
  if (!Number.isInteger(surah) || surah < 1 || surah > 114) return res.status(400).json({ message: 'رقم السورة غير صحيح' });
  const student = await resolveStudent(req, res);
  if (!student) return;
  const { status } = req.body || {};
  if (status === 'none') {
    await SurahMemo.deleteOne({ student: student._id, surah });
    return res.json({ ok: true, item: null });
  }
  if (!['learning', 'memorized'].includes(status)) return res.status(400).json({ message: 'الحالة غير صحيحة' });
  const today = todayTz();
  const memo = (await SurahMemo.findOne({ student: student._id, surah })) || new SurahMemo({ student: student._id, surah });
  memo.status = status;
  if (status === 'memorized') memo.memorizedAt = memo.memorizedAt || today;
  else {
    memo.memorizedAt = '';
    memo.lastRevisedAt = '';
  }
  await memo.save();
  res.json({ ok: true, item: decorate(memo) });
});

// "Revised today": the teacher, or the student for their own surahs.
router.post('/:surah/revised', async (req, res) => {
  const surah = Number(req.params.surah);
  if (!Number.isInteger(surah) || surah < 1 || surah > 114) return res.status(400).json({ message: 'رقم السورة غير صحيح' });
  const student = await resolveStudent(req, res);
  if (!student) return;
  const memo = await SurahMemo.findOne({ student: student._id, surah });
  if (!memo || memo.status !== 'memorized') return res.status(400).json({ message: 'هذه السورة غير محفوظة بعد' });
  memo.lastRevisedAt = todayTz();
  await memo.save();
  res.json({ ok: true, item: decorate(memo) });
});

export default router;
