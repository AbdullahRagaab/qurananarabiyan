import { Router } from 'express';
import Session from '../models/Session.js';
import Progress from '../models/Progress.js';
import Subscription from '../models/Subscription.js';
import User from '../models/User.js';
import { authRequired, requireRole } from '../middleware/auth.js';
import { monthAr } from '../helpers/labels.js';
import { teacherOwnsStudent } from '../services/access.js';
import { absolutePhotoUrl } from '../services/photos.js';
import { effectiveStatus } from '../services/attendance.js';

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
  const student = await User.findOne({ _id: studentId, role: 'student' }).select('name email phone').populate('teacher', 'name photo bio');
  if (!student) return res.status(404).json({ message: 'الطالب غير موجود' });
  // The same rule the list uses: his students are the rosters of his own classes.
  if (req.user.role === 'teacher' && !(await teacherOwnsStudent(studentId, req.user))) {
    return res.status(403).json({ message: 'هذا الطالب ليس من طلابك' });
  }
  // The teacher's photo travels as a cached URL, not as bytes inside the report.
  if (student.teacher) student.teacher.photo = absolutePhotoUrl(req, student.teacher);

  const [sessions, progress, subscription] = await Promise.all([
    Session.find({ date: { $regex: `^${month}` }, $or: [{ students: studentId }, { students: { $size: 0 } }] })
      .populate('teacher', 'name').sort({ date: 1, time: 1 }),
    Progress.find({ student: studentId, date: { $regex: `^${month}` } }).populate('teacher', 'name').sort({ date: 1 }),
    Subscription.findOne({ student: studentId, month }),
  ]);

  const done = sessions.filter((s) => effectiveStatus(s) === 'done');
  // A mark belongs to one class: an absence is its own record, so only real attendances
  // are counted as attendance.
  const absences = progress.filter((p) => p.type === 'attendance' && p.status === 'absent').length;
  const attendance = progress.filter((p) => p.type === 'attendance' && p.status !== 'absent').length;
  const grades = progress.filter((p) => p.grade != null).map((p) => p.grade);
  const avgGrade = grades.length ? Math.round((grades.reduce((a, b) => a + b, 0) / grades.length) * 10) / 10 : null;

  res.json({
    report: {
      month,
      student,
      sessionsTotal: sessions.length,
      sessionsDone: done.length,
      attendanceMarks: attendance,
      absences,
      averageGrade: avgGrade,
      subscription: subscription ? { status: subscription.status, amount: subscription.amount, method: subscription.method } : null,
      sessions: sessions.map((s) => ({ ...s.toObject(), status: effectiveStatus(s) })),
      progress,
    },
  });
});


// ---------------------------------------------------------------------------
// Monthly report for parents. Builds a ready WhatsApp message per student.
// Nothing is sent from the server: the admin taps the wa.me link himself.
// ---------------------------------------------------------------------------

// '01012345678' / '+20 101 234 5678' / '201012345678' -> '201012345678'
function waDigits(raw) {
  let d = String(raw || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('0')) d = '20' + d.slice(1);
  else if (d.length === 10 && d.startsWith('1')) d = '20' + d;
  return d;
}

function parentMessage({ studentName, month, stats, sub, teacherName }) {
  const lines = [`السلام عليكم ورحمة الله،`, `تقرير ${studentName} عن شهر ${monthAr(month)} في أكاديمية القرآن:`, ''];
  if (stats.sessionsTotal) {
    const abs = stats.absences ? `، وغاب عن ${stats.absences}` : '';
    lines.push(`• الحصص: حضر ${stats.attended} من ${stats.sessionsTotal} حصة${abs}`);
  } else lines.push('• الحصص: لا توجد حصص مسجّلة هذا الشهر');
  if (stats.surahs.length) lines.push(`• الحفظ الجديد: ${stats.surahs.map((x) => `سورة ${x}`).join('، ')}`);
  else if (stats.hifzClasses) lines.push(`• الحفظ الجديد: ${stats.hifzClasses} حصة حفظ`);
  lines.push(`• المراجعة: ${stats.revisions} مرة`);
  if (stats.averageGrade != null) lines.push(`• متوسط التقييم: ${stats.averageGrade} من 10`);
  if (sub) {
    const label = sub.status === 'confirmed' ? 'مدفوع ومؤكد' : sub.status === 'pending' ? 'التحويل تحت المراجعة' : 'لم يُدفع';
    lines.push(`• اشتراك الشهر: ${label}`);
  } else {
    lines.push('• اشتراك الشهر: لم يُسجّل بعد');
  }
  if (stats.notes.length) {
    lines.push('');
    lines.push('ملاحظات المعلم:');
    stats.notes.slice(0, 3).forEach((n) => lines.push(`- ${n}`));
  }
  lines.push('');
  lines.push(teacherName ? `${teacherName} - أكاديمية القرآن` : 'أكاديمية القرآن');
  lines.push('لأي استفسار ردّ على هذه الرسالة.');
  return lines.join('\n');
}

// One row per student with the numbers, the message, and the WhatsApp digits.
router.get('/parent-overview', requireRole('admin'), async (req, res) => {
  const month = String(req.query.month || '');
  if (!/^\d{4}-\d{2}$/.test(month)) return res.status(400).json({ message: 'حدّد الشهر (YYYY-MM)' });
  try {
    const students = await User.find({ role: 'student', approval: { $ne: 'rejected' } })
      .select('name phone guardianPhone teacher').populate('teacher', 'name').sort({ name: 1 }).lean();
    const ids = students.map((s) => s._id);

    const [sessions, progress, subs] = await Promise.all([
      Session.find({ date: { $regex: `^${month}` }, $or: [{ students: { $in: ids } }, { students: { $size: 0 } }] })
        .select('students status').lean(),
      Progress.find({ student: { $in: ids }, date: { $regex: `^${month}` } })
        .select('student type surah grade notes session status').lean(),
      Subscription.find({ student: { $in: ids }, month }).select('student status amount').lean(),
    ]);

    const rows = students.map((s) => {
      const sid = String(s._id);
      const mine = sessions.filter((x) => x.students.length === 0 || x.students.some((id) => String(id) === sid));
      const mineIds = new Set(mine.map((x) => String(x._id)));
      const pr = progress.filter((p) => String(p.student) === sid);
      const hifz = pr.filter((p) => p.type === 'hifz');
      const surahs = [...new Set(hifz.map((p) => p.surah).filter(Boolean))];
      const grades = pr.filter((p) => p.grade != null).map((p) => p.grade);
      // One mark is one class: a student can be present in one class and absent in another on
      // the same day, so both are counted per class, not per day.
      const att = pr.filter((p) => p.type === 'attendance' && p.session && mineIds.has(String(p.session)));
      const attended = new Set(att.filter((p) => p.status !== 'absent').map((p) => String(p.session))).size;
      const absences = new Set(att.filter((p) => p.status === 'absent').map((p) => String(p.session))).size;
      const stats = {
        sessionsTotal: mine.length,
        sessionsDone: mine.filter((x) => effectiveStatus(x) === 'done').length,
        attended,
        absences,
        hifzClasses: hifz.length,
        surahs,
        revisions: pr.filter((p) => p.type === 'revision').length,
        averageGrade: grades.length ? Math.round((grades.reduce((a, b) => a + b, 0) / grades.length) * 10) / 10 : null,
        notes: pr.map((p) => (p.notes || '').trim()).filter(Boolean),
      };
      const sub = subs.find((x) => String(x.student) === sid) || null;
      const teacherName = s.teacher?.name || '';
      return {
        _id: sid,
        name: s.name,
        phone: s.phone || '',
        guardianPhone: s.guardianPhone || '',
        // Only a saved guardian number is used. Never fall back to the student's own phone.
        waPhone: waDigits(s.guardianPhone),
        stats,
        subscription: sub ? { status: sub.status, amount: sub.amount } : null,
        text: parentMessage({ studentName: s.name, month, stats, sub, teacherName }),
      };
    });

    res.json({ month, monthLabel: monthAr(month), students: rows });
  } catch (e) {
    res.status(500).json({ message: 'حدث خطأ' });
  }
});

export default router;
