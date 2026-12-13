import { Router } from 'express';
import SurahMemo from '../models/SurahMemo.js';
import User from '../models/User.js';
import { authRequired } from '../middleware/auth.js';
import { decorate, overdueAlertDays, reviewToday, revisionDays, todayTz } from '../services/memorization.js';
import { teacherOwnsStudent } from '../services/access.js';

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
  if (!(await teacherOwnsStudent(student._id, req.user))) {
    res.status(403).json({ message: 'هذا الطالب ليس من طلابك' });
    return null;
  }
  return student;
}

// The student's surah list with status and "needs revision" flags, plus what to review today.
router.get('/', async (req, res) => {
  const student = await resolveStudent(req, res);
  if (!student) return;
  const today = todayTz();
  const memos = await SurahMemo.find({ student: student._id }).sort({ surah: 1 });
  const items = memos.map((m) => decorate(m, today));
  const todayList = reviewToday(memos, today);
  res.json({
    student: { _id: student._id, name: student.name },
    items,
    reviewToday: todayList,
    revisionDays: revisionDays(),
    overdueAlertDays: overdueAlertDays(),
    summary: {
      memorized: items.filter((i) => i.status === 'memorized').length,
      learning: items.filter((i) => i.status === 'learning').length,
      due: todayList.length,
      overdue: todayList.filter((i) => i.overdueDays > 0).length,
    },
  });
});

// Every student at a glance for the teacher and the admin: how much is memorized and
// what is waiting for review today, the most overdue student first.
router.get('/overview', async (req, res) => {
  if (req.user.role === 'student') return res.status(403).json({ message: 'ليس لديك صلاحية' });
  const filter = { role: 'student', active: true };
  if (req.user.role === 'teacher') filter.approval = { $nin: ['pending', 'rejected'] };
  const students = await User.find(filter).select('_id name').sort({ name: 1 });
  const today = todayTz();
  const memos = await SurahMemo.find({ student: { $in: students.map((s) => s._id) } });
  const byStudent = new Map(students.map((s) => [String(s._id), []]));
  for (const m of memos) {
    const list = byStudent.get(String(m.student));
    if (list) list.push(m);
  }
  const rows = students.map((s) => {
    const items = (byStudent.get(String(s._id)) || []).map((m) => decorate(m, today));
    const due = reviewToday(byStudent.get(String(s._id)) || [], today);
    return {
      student: { _id: s._id, name: s.name },
      memorized: items.filter((i) => i.status === 'memorized').length,
      learning: items.filter((i) => i.status === 'learning').length,
      due: due.length,
      overdue: due.filter((i) => i.overdueDays > 0).length,
      oldestOverdueDays: due.length ? due[0].overdueDays : 0,
      reviewToday: due.slice(0, 6),
    };
  });
  rows.sort((a, b) => b.oldestOverdueDays - a.oldestOverdueDays || b.due - a.due || b.memorized - a.memorized);
  res.json({ students: rows, today, revisionDays: revisionDays(), overdueAlertDays: overdueAlertDays() });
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
