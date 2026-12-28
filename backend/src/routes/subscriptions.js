import { Router } from 'express';
import Subscription from '../models/Subscription.js';
import User from '../models/User.js';
import { authRequired, requireRole } from '../middleware/auth.js';
import { uploadReceipt, receiptSignedUrl } from '../services/cloudinary.js';
import { getPlanPrices, expectedForPlan } from '../services/settings.js';
import { notifyUser, siteUrl } from '../services/notify.js';
import { methodAr } from '../helpers/labels.js';
import { monthFees, remindFee } from '../services/fees.js';
import { currentMonthTz, teacherOwnsStudent, teacherStudentIds } from '../services/access.js';
import { readImage } from '../services/image.js';

const router = Router();
router.use(authRequired);

// Student submits a subscription with the transfer screenshot.
router.post('/', requireRole('student'), async (req, res) => {
  try {
    const { month, plan, amount, method, screenshot, senderNumber, paidAt, reference } = req.body || {};
    if (!month || !amount || !method || !screenshot) {
      return res.status(400).json({ message: 'الشهر والمبلغ وطريقة الدفع ولقطة شاشة التحويل مطلوبة' });
    }
    if (!/^\d{4}-\d{2}$/.test(String(month))) {
      return res.status(400).json({ message: 'شهر الاشتراك غير صحيح (YYYY-MM)' });
    }
    const amountValue = Number(amount);
    if (!Number.isFinite(amountValue) || amountValue <= 0 || amountValue > 100000) {
      return res.status(400).json({ message: 'المبلغ غير صحيح' });
    }
    if (!['vodafone_cash', 'instapay'].includes(method)) {
      return res.status(400).json({ message: 'طريقة الدفع غير صحيحة' });
    }
    // The bytes are checked, not the label: an SVG or any non-image payload is refused.
    const shot = readImage(screenshot, { maxBytes: 1_800_000 });
    if (!shot.ok) {
      return shot.reason === 'too-big'
        ? res.status(400).json({ message: 'الصورة كبيرة، ارفع صورة أخرى' })
        : res.status(400).json({ message: 'لقطة الشاشة يجب أن تكون صورة JPG أو PNG' });
    }
    // Every transfer belongs to a teacher: the one the student picked on his subscription
    // screen. Without one there is nobody to review it, so it is refused before the upload.
    const teacher = req.user.teacher
      ? await User.findOne({ _id: req.user.teacher, role: 'teacher', active: true }).select('name').lean()
      : null;
    if (!teacher) {
      return res.status(400).json({ message: 'اختر معلمك أولًا، ثم أرسل التحويل' });
    }
    const existing = await Subscription.findOne({ student: req.user._id, month });
    const planName = (plan || 'شهري').trim();
    const prices = await getPlanPrices();
    const expected = expectedForPlan(prices, planName);
    const amountNum = amountValue;
    const alreadyPaid = existing ? Number(existing.paidTotal || 0) : 0;
    // A month that is already partly paid accepts the rest as a top-up on the same row, and
    // the two amounts together are what the package price is measured against.
    const isTopUp = Boolean(existing && existing.status === 'partial');
    if (existing && !isTopUp && !['rejected', 'void'].includes(existing.status)) {
      return res.status(409).json({ message: 'يوجد اشتراك مسجل لهذا الشهر بالفعل' });
    }
    if (isTopUp && expected != null && alreadyPaid + amountNum > expected) {
      return res.status(409).json({ message: `اشتراك هذا الشهر مكتمل. المطلوب تبقّى ${Math.max(0, expected - alreadyPaid)} جنيه.` });
    }
    // Never auto-rejected, never silently active: a short transfer is recorded as partial and
    // the student keeps seeing what is left. Under half the price, the admin is told.
    const shortfall = expected == null ? null : Math.max(0, expected - (alreadyPaid + amountNum));
    const low = expected != null && amountNum < expected / 2;

    // Screenshots go to Cloudinary (free tier) so the database stays small.
    const upload = await uploadReceipt(screenshot, { studentId: String(req.user._id), month });
    const fields = {
      studentName: req.user.name || '',
      teacher: teacher._id,
      teacherName: teacher.name || '',
      plan: planName,
      amount: amountNum,
      method,
      receiptPublicId: upload.ok ? upload.publicId : '',
      screenshotUrl: '',
      screenshot: upload.ok ? '' : screenshot,
      screenshotBytes: upload.ok ? upload.bytes || null : screenshot.length,
      senderNumber: String(senderNumber || '').trim(),
      reference: String(reference || '').trim(),
      paidAt: String(paidAt || '').trim(),
      expectedAmount: expected,
      amountMatches: expected == null ? null : alreadyPaid + amountNum === expected,
      amount: alreadyPaid + amountNum,
      pendingAmount: amountNum,
      lowFlag: low,
      transfers: [...(existing && isTopUp ? existing.transfers || [] : []), {
        amount: amountNum,
        receiptPublicId: upload.ok ? upload.publicId : '',
        senderNumber: String(senderNumber || '').trim(),
        reference: String(reference || '').trim(),
        paidAt: String(paidAt || '').trim(),
        at: new Date(),
      }],
    };
    let sub;
    if (existing) {
      // Resubmitting a rejected month replaces the old transfer and goes back to review.
      Object.assign(existing, fields, { status: 'pending', adminNote: '', reviewedBy: null, reviewedAt: null });
      await existing.save();
      sub = existing;
    } else {
      sub = await Subscription.create({ student: req.user._id, month, ...fields });
    }

    // Tell the admins there is something waiting for review. A transfer under half the price
    // gets its own heading, so it is not lost among the ordinary rows.
    const admins = await User.find({ role: 'admin', active: true }).select('name email');
    for (const admin of admins) {
      await notifyUser(admin, {
        title: low ? 'تحويل أقل من نصف سعر الباقة' : 'اشتراك جديد يحتاج إلى مراجعة',
        body: `${req.user.name} - ${amountNum} جنيه${expected != null ? ` من ${expected}` : ''}${isTopUp ? ' (استكمال)' : ''} - ${methodAr[method] || method}`,
        url: '/',
      });
    }

    res.status(existing ? 200 : 201).json({ subscription: publicSub(sub), resubmitted: Boolean(existing), uploaded: upload.ok, uploadSkipped: Boolean(upload.skipped) });
  } catch (e) {
    console.error('[subscriptions] create failed:', e.message);
    res.status(500).json({ message: 'حدث خطأ' });
  }
});

// What the client is allowed to see: never the raw receipt bytes or a public image URL.
function publicSub(sub) {
  const doc = sub.toObject ? sub.toObject() : { ...sub };
  const hasReceipt = Boolean(doc.receiptPublicId || doc.screenshotUrl || doc.screenshot);
  delete doc.screenshot;
  delete doc.screenshotUrl;
  delete doc.receiptPublicId;
  // Older confirmed rows were written before paidTotal existed and carry a zero for it: their
  // whole amount was the money received. A row that is not confirmed carries no money of its
  // own, so a rejected or pending transfer reads zero instead of its claimed amount.
  const stored = Number(doc.paidTotal || 0);
  const received = stored === 0 && doc.status === 'confirmed'
    ? Math.max(0, Number(doc.amount || 0) - Number(doc.pendingAmount || 0))
    : stored;
  // What is still owed on the month, so every screen shows the same number.
  const owed = doc.expectedAmount != null
    ? Math.max(0, Number(doc.expectedAmount) - (received + Number(doc.pendingAmount || 0)))
    : null;
  return { ...doc, hasReceipt, paid: received, remaining: owed };
}

// The only way to see a transfer screenshot: signed in, and either the admin or the student who owns it.
router.get('/:id/receipt', async (req, res) => {
  const sub = await Subscription.findById(req.params.id).select(
    'student receiptPublicId screenshot screenshotUrl'
  );
  if (!sub) return res.status(404).json({ message: 'الاشتراك غير موجود' });
  const owns = String(sub.student) === String(req.user._id);
  // The owner and the admin always; a teacher only for a student on his own rosters.
  if (!owns && req.user.role !== 'admin') {
    const teacherMaySee = req.user.role === 'teacher' && (await teacherOwnsStudent(sub.student, req.user));
    if (!teacherMaySee) return res.status(403).json({ message: 'ليس لديك صلاحية' });
  }

  res.set('Cache-Control', 'private, no-store');
  res.set('X-Robots-Tag', 'noindex, nofollow');

  if (sub.receiptPublicId) {
    const url = receiptSignedUrl(sub.receiptPublicId, 300);
    if (!url) return res.status(503).json({ message: 'التخزين غير متاح حاليًا' });
    return res.redirect(302, url);
  }
  if (sub.screenshot && sub.screenshot.startsWith('data:image/')) {
    const m = sub.screenshot.match(/^data:(image\/[a-z0-9.+-]+);base64,([\s\S]+)$/i);
    if (!m || !['image/jpeg', 'image/png', 'image/webp'].includes(m[1].toLowerCase())) {
      return res.status(500).json({ message: 'الصورة غير سليمة' });
    }
    res.set('Content-Type', m[1]);
    return res.send(Buffer.from(m[2], 'base64'));
  }
  if (sub.screenshotUrl) return res.redirect(302, sub.screenshotUrl); // legacy public upload
  return res.status(404).json({ message: 'لا توجد صورة مرفقة' });
});

router.get('/mine', requireRole('student'), async (req, res) => {
  const subs = await Subscription.find({ student: req.user._id }).sort({ month: -1 });
  res.json({ subscriptions: subs.map(publicSub) });
});

// Admin lists all, with ?status=, ?month=YYYY-MM and ?q= (name, phone, e-mail, sender
// number or reference). The search looks at the student behind the row and at the name
// snapshot on the row, so a deleted account still turns up.
router.get('/', requireRole('admin', 'teacher'), async (req, res) => {
  const filter = {};
  // A teacher's list is the subscriptions of the students on his own class rosters. The
  // filter stays on the row itself, so the ?q= search below can never reach another student.
  if (req.user.role === 'teacher') {
    // His own transfers, plus today's rows that carry no teacher for a student on his own
    // rosters: the change must not hide a single row he can see now.
    const ids = await teacherStudentIds(req.user);
    filter.$and = [{ $or: [{ teacher: req.user._id }, { teacher: null, student: { $in: [...ids] } }] }];
  }
  if (req.query.status) filter.status = req.query.status;
  if (/^\d{4}-\d{2}$/.test(String(req.query.month || ''))) filter.month = String(req.query.month);
  // One student's rows, for the teacher's file on him. The scoping above still applies, so a
  // teacher can only narrow his own list and never reach another teacher's student.
  if (req.query.studentId) filter.student = String(req.query.studentId);
  const q = String(req.query.q || '').trim();
  if (q) {
    const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    const people = await User.find({ role: 'student', $or: [{ name: rx }, { phone: rx }, { email: rx }] }).select('_id');
    filter.$or = [
      { student: { $in: people.map((u) => u._id) } },
      { studentName: rx },
      { senderNumber: rx },
      { reference: rx },
    ];
  }
  const subs = await Subscription.find(filter).populate('student', 'name email phone').sort({ createdAt: -1 }).limit(500);
  const prices = await getPlanPrices();
  res.json({ subscriptions: subs.map(publicSub), planPrices: prices });
});

// Who paid this month, whose transfer is waiting, and who has not paid yet.
router.get('/overview', requireRole('admin'), async (req, res) => {
  try {
    const month = /^\d{4}-\d{2}$/.test(String(req.query.month || '')) ? String(req.query.month) : currentMonthTz();
    res.json(await monthFees(month));
  } catch (e) {
    console.error('[subscriptions] overview failed:', e.message);
    res.status(500).json({ message: 'حدث خطأ' });
  }
});

// Reminder to the students who have not paid: one student, or everyone still unpaid.
router.post('/remind', requireRole('admin'), async (req, res) => {
  try {
    const month = /^\d{4}-\d{2}$/.test(String(req.body?.month || '')) ? String(req.body.month) : currentMonthTz();
    const fees = await monthFees(month);
    const targets = req.body?.all
      ? fees.unpaid
      : fees.unpaid.filter((u) => String(u._id) === String(req.body?.studentId || ''));
    if (!targets.length) return res.status(404).json({ message: 'لا يوجد طالب مستحق للتذكير' });
    let sent = 0;
    for (const u of targets) {
      const student = await User.findOne({ _id: u._id, role: 'student' }).select('name email phone');
      if (!student) continue;
      const r = await remindFee(student, month, { by: 'admin' });
      if (r.push > 0) sent += 1;
    }
    res.json({ ok: true, month, targeted: targets.length, sent });
  } catch (e) {
    console.error('[subscriptions] remind failed:', e.message);
    res.status(500).json({ message: 'حدث خطأ في إرسال التذكير' });
  }
});

// The admin confirms or rejects any transfer; a teacher only a student on his own rosters.
router.patch('/:id', requireRole('admin', 'teacher'), async (req, res) => {
  const { status, adminNote } = req.body || {};
  if (!['confirmed', 'rejected'].includes(status)) {
    return res.status(400).json({ message: 'يجب أن تكون الحالة confirmed أو rejected' });
  }
  const sub = await Subscription.findById(req.params.id);
  if (!sub) return res.status(404).json({ message: 'الاشتراك غير موجود' });
  if (req.user.role === 'teacher' && !(await teacherOwnsStudent(sub.student, req.user))) {
    return res.status(403).json({ message: 'هذا الطالب ليس من طلابك' });
  }
  const arriving = Number(sub.pendingAmount || sub.amount || 0);
  if (status === 'confirmed') {
    sub.paidTotal = Number(sub.paidTotal || 0) + arriving;
    sub.pendingAmount = 0;
    // The month only becomes active once the package price is covered.
    sub.status = sub.expectedAmount != null && sub.paidTotal < Number(sub.expectedAmount) ? 'partial' : 'confirmed';
  } else {
    sub.pendingAmount = 0;
    // Rejecting one transfer must not throw away money already received this month.
    sub.status = Number(sub.paidTotal || 0) > 0 ? 'partial' : 'rejected';
  }
  sub.adminNote = adminNote || '';
  sub.reviewedBy = req.user._id;
  sub.reviewedAt = new Date();
  await sub.save();
  const full = await sub.populate('student', 'name email phone');

  if (full.student) {
    const covered = sub.status === 'confirmed';
    const left = sub.expectedAmount != null ? Math.max(0, Number(sub.expectedAmount) - Number(sub.paidTotal || 0)) : null;
    await notifyUser(full.student, {
      title: covered ? 'تم تأكيد اشتراكك' : (sub.status === 'partial' ? 'تم استلام تحويلك، والمتبقي مبلغ' : 'تم رفض اشتراكك'),
      body: covered
        ? `تم تأكيد اشتراك شهر ${sub.month}. شكرًا لك.`
        : sub.status === 'partial'
          ? `استلمنا ${sub.paidTotal} جنيه من ${sub.expectedAmount} لشهر ${sub.month}. المتبقي ${left} جنيه لإكمال الاشتراك.`
          : `تم رفض اشتراك شهر ${sub.month}. ${adminNote ? 'السبب: ' + adminNote : 'تواصل مع الإدارة.'}`,
      url: '/',
    });
  }

  res.json({ subscription: publicSub(full) });
});

// Admin removes a payment record from the books, but not from the archive: the row and its
// private receipt stay, marked void, so a mis-click never destroys a transfer screenshot and
// the month's history still shows what was removed.
router.delete('/:id', requireRole('admin'), async (req, res) => {
  try {
    const sub = await Subscription.findById(req.params.id);
    if (!sub) return res.status(404).json({ message: 'الاشتراك غير موجود' });
    if (sub.status === 'void') return res.json({ ok: true, alreadyVoid: true });
    sub.status = 'void';
    sub.adminNote = String(req.body?.adminNote || sub.adminNote || '').slice(0, 400);
    sub.reviewedBy = req.user._id;
    sub.reviewedAt = new Date();
    await sub.save();
    res.json({ ok: true, archived: true });
  } catch (e) {
    console.error('[subscriptions] archive failed:', e.message);
    res.status(500).json({ message: 'حدث خطأ' });
  }
});

export default router;
