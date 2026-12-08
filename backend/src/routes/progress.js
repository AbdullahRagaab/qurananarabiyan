import { Router } from 'express';
import Progress from '../models/Progress.js';
import User from '../models/User.js';
import SurahMemo from '../models/SurahMemo.js';
import { applyProgressToMemo, decorate, surahName } from '../services/memorization.js';
import { notifyUser, siteUrl } from '../services/notify.js';
import { authRequired, requireRole } from '../middleware/auth.js';
import { currentMonthTz, teacherOwnsStudent } from '../services/access.js';

const router = Router();
router.use(authRequired);

// Teacher or admin records progress for a student.
router.post('/', requireRole('teacher', 'admin'), async (req, res) => {
  try {
    const { studentId, date, type, surah, fromAyah, toAyah, grade, notes, sessionId, pages, surahNo } = req.body || {};
    if (!studentId || !date || !type) return res.status(400).json({ message: 'الطالب والتاريخ والنوع مطلوبين' });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date))) return res.status(400).json({ message: 'التاريخ غير صحيح' });
    if (!['hifz', 'revision', 'tajweed', 'attendance'].includes(type)) {
      return res.status(400).json({ message: 'نوع المتابعة غير صحيح' });
    }
    const student = await User.findOne({ _id: studentId, role: 'student' });
    if (!student) return res.status(404).json({ message: 'الطالب غير موجود' });
    const pagesNum = pages === '' || pages == null ? null : Number(pages);
    if (pagesNum != null && (!Number.isFinite(pagesNum) || pagesNum < 0 || pagesNum > 604)) {
      return res.status(400).json({ message: 'عدد الصفحات غير صحيح' });
    }
    const surahNum = surahNo ? Number(surahNo) : null;
    if (surahNum != null && (!Number.isInteger(surahNum) || surahNum < 1 || surahNum > 114)) {
      return res.status(400).json({ message: 'رقم السورة غير صحيح' });
    }
    // Attendance is a yes/no for the day: a second click updates the same mark instead of
    // stacking duplicates, so the roster stays a clean list.
    if (type === 'attendance') {
      const existing = await Progress.findOne({ student: studentId, date, type: 'attendance' });
      if (existing) {
        existing.teacher = req.user._id;
        if (sessionId) existing.session = sessionId;
        if (notes) existing.notes = notes;
        await existing.save();
        return res.json({ progress: existing, existing: true });
      }
    }
    const entry = await Progress.create({
      student: studentId, teacher: req.user._id, session: sessionId || null,
      date, type, surah: surah || (surahNum ? surahName(surahNum) : ''), surahNo: surahNum, pages: pagesNum,
      fromAyah: fromAyah ?? null, toAyah: toAyah ?? null,
      grade: grade ?? null, notes: notes || '',
    });
    const full = await entry.populate([{ path: 'student', select: 'name' }, { path: 'teacher', select: 'name' }]);
    // Keep the memorization tracker in step, and tell the student about the new class report.
    applyProgressToMemo({ studentId, surahNo: surahNum, type, date }).catch((e) => console.error('[progress] memo update failed:', e.message));
    if (type !== 'attendance') {
      const typeAr = { hifz: 'حفظ', revision: 'مراجعة', tajweed: 'تجويد' }[type];
      const bits = [typeAr, entry.surah && `سورة ${entry.surah}`, pagesNum != null && `${pagesNum} صفحة`, grade && `التقييم ${grade}/10`].filter(Boolean);
      notifyUser(student, {
        title: 'تقرير الحصة الجديد',
        body: bits.join(' - ') + (notes ? ` - ${notes}` : ''),
        url: '/',
        tag: `progress-${entry._id}`,
      }).catch(() => {});
    }
    res.status(201).json({ progress: full });
  } catch (e) {
    res.status(500).json({ message: 'حدث خطأ' });
  }
});

// Totals for the progress tab: pages memorized, this month, last class note, tracker counts.
router.get('/summary', async (req, res) => {
  let studentId = req.query.studentId;
  if (req.user.role === 'student') studentId = String(req.user._id);
  if (!studentId) return res.status(400).json({ message: 'حدّد الطالب' });
  if (!(await teacherOwnsStudent(studentId, req.user))) {
    return res.status(403).json({ message: 'الطالب ده مش من طلابك' });
  }
  const entries = await Progress.find({ student: studentId }).populate('teacher', 'name').sort({ date: -1, createdAt: -1 });
  const month = currentMonthTz();
  const sum = (arr) => arr.reduce((a, e) => a + (e.pages || 0), 0);
  const hifz = entries.filter((e) => e.type === 'hifz');
  const memos = (await SurahMemo.find({ student: studentId })).map((m) => decorate(m));
  const last = entries.find((e) => e.type !== 'attendance') || null;
  res.json({
    summary: {
      totalPages: sum(hifz),
      monthPages: sum(hifz.filter((e) => e.date.startsWith(month))),
      reports: entries.filter((e) => e.type !== 'attendance').length,
      memorized: memos.filter((m) => m.status === 'memorized').length,
      due: memos.filter((m) => m.due).length,
      last: last && { date: last.date, type: last.type, surah: last.surah, pages: last.pages, grade: last.grade, notes: last.notes, teacher: last.teacher?.name || '' },
    },
  });
});

// The attendance marks for a set of class dates and students, so the sessions screen can
// draw its roster without one request per class.
router.get('/attendance', async (req, res) => {
  if (req.user.role === 'student') return res.status(403).json({ message: 'ليس لديك صلاحية' });
  const dates = String(req.query.dates || '').split(',').map((d) => d.trim()).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d));
  const ids = String(req.query.studentIds || '').split(',').map((x) => x.trim()).filter(Boolean);
  if (!dates.length || !ids.length) return res.json({ marks: [] });
  const students = await User.find({ _id: { $in: ids }, role: 'student' }).select('_id');
  const allowed = [];
  for (const st of students) if (await teacherOwnsStudent(st._id, req.user)) allowed.push(st._id);
  if (!allowed.length) return res.json({ marks: [] });
  const marks = await Progress.find({ type: 'attendance', date: { $in: dates }, student: { $in: allowed } })
    .select('student date session notes');
  res.json({
    marks: marks.map((m) => ({ student: String(m.student), date: m.date, session: m.session ? String(m.session) : '' })),
  });
});

// Taking a student off the roster: the mark is removed, not archived.
router.delete('/attendance', async (req, res) => {
  if (req.user.role === 'student') return res.status(403).json({ message: 'ليس لديك صلاحية' });
  const studentId = String(req.query.studentId || '');
  const date = String(req.query.date || '');
  if (!studentId || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return res.status(400).json({ message: 'الطالب والتاريخ مطلوبين' });
  if (!(await teacherOwnsStudent(studentId, req.user))) return res.status(403).json({ message: 'الطالب ده مش من طلابك' });
  await Progress.deleteMany({ student: studentId, date, type: 'attendance' });
  res.json({ ok: true });
});

// Read progress. Student reads own; teacher/admin read any student's.
router.get('/', async (req, res) => {
  let studentId = req.query.studentId;
  if (req.user.role === 'student') studentId = String(req.user._id);
  if (!studentId) return res.status(400).json({ message: 'حدّد الطالب' });
  if (!(await teacherOwnsStudent(studentId, req.user))) {
    return res.status(403).json({ message: 'الطالب ده مش من طلابك' });
  }
  const filter = { student: studentId };
  if (req.query.month) filter.date = { $regex: `^${req.query.month}` };
  const entries = await Progress.find(filter)
    .populate('teacher', 'name')
    .sort({ date: -1, createdAt: -1 });
  res.json({ progress: entries });
});

export default router;
