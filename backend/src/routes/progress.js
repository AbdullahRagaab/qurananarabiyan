import { Router } from 'express';
import Progress from '../models/Progress.js';
import Session from '../models/Session.js';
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
    // Every entry a teacher writes is about a student he teaches: the same rule for a class
    // report as for an attendance mark, so a report can never land on somebody else's student.
    if (req.user.role === 'teacher' && !(await teacherOwnsStudent(studentId, req.user))) {
      return res.status(403).json({ message: 'هذا الطالب ليس من طلابك' });
    }
    const pagesNum = pages === '' || pages == null ? null : Number(pages);
    if (pagesNum != null && (!Number.isFinite(pagesNum) || pagesNum < 0 || pagesNum > 604)) {
      return res.status(400).json({ message: 'عدد الصفحات غير صحيح' });
    }
    const surahNum = surahNo ? Number(surahNo) : null;
    if (surahNum != null && (!Number.isInteger(surahNum) || surahNum < 1 || surahNum > 114)) {
      return res.status(400).json({ message: 'رقم السورة غير صحيح' });
    }
    // Attendance belongs to the class, not to the day: two classes on one date keep two
    // marks, and an absence is a real record instead of a deleted one.
    if (type === 'attendance') {
      const status = req.body.status === 'absent' ? 'absent' : 'present';
      const session = sessionId || null;
      // A teacher marks his own class only; the admin marks any class.
      if (req.user.role === 'teacher') {
        if (session) {
          const owned = await Session.findOne({ _id: session, teacher: req.user._id }).select('_id');
          if (!owned) return res.status(403).json({ message: 'هذه الحصة ليست من حصصك' });
        }
      }
      let existing = await Progress.findOne({ student: studentId, date, type: 'attendance', session });
      if (!existing && session) {
        // A mark written before a class kept its own attendance carries no class: adopt it
        // into this class rather than leave two marks for one day.
        existing = await Progress.findOne({ student: studentId, date, type: 'attendance', session: null });
        if (existing) existing.session = session;
      }
      if (existing) {
        existing.teacher = req.user._id;
        existing.status = status;
        existing.source = 'manual';
        if (notes) existing.notes = notes;
        await existing.save();
        return res.json({ progress: existing, existing: true });
      }
      const entry = await Progress.create({
        student: studentId, teacher: req.user._id, session, date, type: 'attendance', status, source: 'manual', notes: notes || '',
      });
      return res.status(201).json({ progress: entry });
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
    return res.status(403).json({ message: 'هذا الطالب ليس من طلابك' });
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

// The attendance marks for the classes on screen, so the roster draws itself without one
// request per class. Marks are read per class: same-day classes never share one.
router.get('/attendance', async (req, res) => {
  if (req.user.role === 'student') return res.status(403).json({ message: 'ليس لديك صلاحية' });
  const sessionIds = String(req.query.sessionIds || '').split(',').map((x) => x.trim()).filter(Boolean);
  const dates = String(req.query.dates || '').split(',').map((d) => d.trim()).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d));
  const ids = String(req.query.studentIds || '').split(',').map((x) => x.trim()).filter(Boolean);
  const filter = { type: 'attendance' };
  if (sessionIds.length) {
    // A teacher reads the marks of his own classes only.
    if (req.user.role === 'teacher') {
      const mine = await Session.find({ _id: { $in: sessionIds }, teacher: req.user._id }).select('_id');
      filter.session = { $in: mine.map((s) => s._id) };
      if (!mine.length) return res.json({ marks: [] });
    } else {
      filter.session = { $in: sessionIds };
    }
  } else if (dates.length) filter.date = { $in: dates };
  else return res.json({ marks: [] });
  if (ids.length) filter.student = { $in: ids };
  const rows = await Progress.find(filter).select('student date session status source joinedAt notes');
  const allowed = [];
  for (const m of rows) {
    const key = String(m.student);
    if (allowed.includes(key)) continue;
    if (await teacherOwnsStudent(key, req.user)) allowed.push(key);
  }
  res.json({
    marks: rows
      .filter((m) => allowed.includes(String(m.student)))
      .map((m) => ({
        student: String(m.student),
        date: m.date,
        session: m.session ? String(m.session) : '',
        status: m.status === 'absent' ? 'absent' : 'present',
        source: m.source === 'auto' ? 'auto' : 'manual',
        joinedAt: m.joinedAt ? m.joinedAt.toISOString() : '',
      })),
  });
});

// Taking a student off the roster: the mark is removed, not archived.
// Removing a wrong entry. A teacher may remove only what he recorded himself; an admin may
// remove any entry. Without this a mistyped mark stays and skews the student's averages.
router.delete('/:id', async (req, res) => {
  try {
    const entry = await Progress.findById(req.params.id).select('teacher student');
    if (!entry) return res.status(404).json({ message: 'التسجيل غير موجود' });
    if (req.user.role !== 'admin') {
      if (req.user.role !== 'teacher') return res.status(403).json({ message: 'ليس لديك صلاحية' });
      if (String(entry.teacher || '') !== String(req.user._id)) {
        return res.status(403).json({ message: 'هذا التسجيل ليس من تسجيلاتك' });
      }
    }
    await Progress.deleteOne({ _id: entry._id });
    res.json({ ok: true });
  } catch (e) {
    console.error('[progress] delete failed:', e.message);
    res.status(500).json({ message: 'تعذر حذف التسجيل' });
  }
});

router.delete('/attendance', async (req, res) => {
  if (req.user.role === 'student') return res.status(403).json({ message: 'ليس لديك صلاحية' });
  const studentId = String(req.query.studentId || '');
  const date = String(req.query.date || '');
  if (!studentId || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return res.status(400).json({ message: 'الطالب والتاريخ مطلوبين' });
  if (!(await teacherOwnsStudent(studentId, req.user))) return res.status(403).json({ message: 'هذا الطالب ليس من طلابك' });
  await Progress.deleteMany({ student: studentId, date, type: 'attendance' });
  res.json({ ok: true });
});

// Read progress. Student reads own; teacher/admin read any student's.
router.get('/', async (req, res) => {
  let studentId = req.query.studentId;
  if (req.user.role === 'student') studentId = String(req.user._id);
  if (!studentId) return res.status(400).json({ message: 'حدّد الطالب' });
  if (!(await teacherOwnsStudent(studentId, req.user))) {
    return res.status(403).json({ message: 'هذا الطالب ليس من طلابك' });
  }
  const filter = { student: studentId };
  if (req.query.month) filter.date = { $regex: `^${req.query.month}` };
  const entries = await Progress.find(filter)
    .populate('teacher', 'name')
    .sort({ date: -1, createdAt: -1 });
  res.json({ progress: entries });
});

export default router;
