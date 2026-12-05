import { Router } from 'express';
import Progress from '../models/Progress.js';
import User from '../models/User.js';
import SurahMemo from '../models/SurahMemo.js';
import { applyProgressToMemo, decorate, surahName } from '../services/memorization.js';
import { notifyUser, emailShell, siteUrl } from '../services/notify.js';
import { authRequired, requireRole } from '../middleware/auth.js';
import { currentMonthTz } from '../services/access.js';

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
        emailSubject: 'تقرير حصتك الجديد',
        emailHtml: emailShell({
          title: 'تقرير حصتك الجديد',
          intro: `السلام عليكم ${student.name}، المعلم ${req.user.name} سجّل تقرير الحصة.`,
          rows: [
            { label: 'النوع', value: typeAr },
            ...(entry.surah ? [{ label: 'السورة', value: entry.surah }] : []),
            ...(pagesNum != null ? [{ label: 'الصفحات', value: String(pagesNum) }] : []),
            ...(grade ? [{ label: 'التقييم', value: `${grade}/10` }] : []),
            ...(notes ? [{ label: 'ملاحظة المعلم', value: String(notes).replace(/[<>]/g, '') }] : []),
          ],
          ctaUrl: siteUrl('/'),
          ctaText: 'اطّلع على تقدمك',
        }),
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
