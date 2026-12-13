import { Router } from 'express';
import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import { authRequired, requireRole } from '../middleware/auth.js';
import { teacherStudentIds } from '../services/access.js';
import { photoUrlOf, absolutePhotoUrl, photoSignatureValid } from '../services/photos.js';
import { notifyUser } from '../services/notify.js';
import { applyTempPassword } from '../services/tempPassword.js';
import { readImage } from '../services/image.js';
import { uploadPhoto, cloudinaryConfigured } from '../services/cloudinary.js';
import Session from '../models/Session.js';
import Progress from '../models/Progress.js';
import SurahMemo from '../models/SurahMemo.js';
import PaymentReminder from '../models/PaymentReminder.js';
import ReminderLog from '../models/ReminderLog.js';
import DigestLog from '../models/DigestLog.js';
import PushSubscription from '../models/PushSubscription.js';
import PasswordReset from '../models/PasswordReset.js';
import Subscription from '../models/Subscription.js';

const router = Router();

// A photo is served as its own cached image, so no list has to carry the bytes.
// It is not open any more: the request must come from a signed-in user, or carry the
// signature the API minted for this exact photo (?s=), which is what <img src> on the
// academy page can send. Only teacher and admin photos exist; students have none.
function photoGate(req, res, next) {
  if (photoSignatureValid(req.params.id, req.query.v, req.query.s)) return next();
  return authRequired(req, res, next);
}

router.get('/:id/photo', photoGate, async (req, res) => {
  try {
    const u = await User.findById(req.params.id).select('photo role');
    if (!u || !u.photo) return res.status(404).end();
    if (!['teacher', 'admin'].includes(u.role)) return res.status(404).end();
    const photo = String(u.photo);
    if (photo.startsWith('http')) return res.redirect(302, photo);
    const m = /^data:(image\/[a-z0-9.+-]+);base64,(.+)$/i.exec(photo);
    if (!m) return res.status(404).end();
    res.set('Content-Type', m[1]);
    res.set('Cache-Control', 'public, max-age=31536000, immutable');
    return res.send(Buffer.from(m[2], 'base64'));
  } catch (e) {
    return res.status(404).end();
  }
});

router.use(authRequired);

// List users. Admin sees everyone; teacher sees students; student can list teachers.
router.get('/', async (req, res) => {
  const { role } = req.query;
  const filter = {};
  if (role) filter.role = role;
  if (req.user.role === 'admin' && req.query.approval) filter.approval = req.query.approval;
  if (req.user.role === 'student') filter.role = 'teacher';
  if (req.user.role === 'teacher') {
    // A teacher sees the students on his own class rosters: approved, active students only,
    // and never another teacher's. The same helper answers the report permission check.
    filter.role = 'student';
    filter.approval = { $nin: ['pending', 'rejected'] };
    filter.active = true;
    filter._id = { $in: [...(await teacherStudentIds(req.user))] };
  }
  // Each role gets only what its screens need: no e-mails, guardian numbers or notes
  // for students and teachers.
  const FIELDS = {
    admin: 'name email phone guardianPhone role teacher photo bio active approval age quranLevel heardFrom regNotes createdAt',
    teacher: 'name phone role teacher photo active approval age quranLevel createdAt',
    student: 'name role teacher photo bio createdAt',
  };
  const users = await User.find(filter)
    .select(FIELDS[req.user.role] || FIELDS.student)
    .populate('teacher', 'name')
    .sort({ createdAt: -1 })
    .lean();
  res.json({ users: users.map((u) => ({ ...u, photo: undefined, photoUrl: absolutePhotoUrl(req, u) })) });
});

// The teachers a student can pick from, with the numbers he transfers to. Never public: the
// public /api/teachers keeps names and photos only. A teacher who has not set his own numbers
// is shown the academy's, so a student always has something to transfer to.
router.get('/teachers/directory', async (req, res) => {
  if (!['student', 'teacher', 'admin'].includes(req.user.role)) {
    return res.status(403).json({ message: 'ليس لديك صلاحية' });
  }
  const teachers = await User.find({ role: 'teacher', active: true, approval: { $nin: ['pending', 'rejected'] } })
    .select('name photo bio payWallet payInstapay')
    .sort({ name: 1 })
    .lean();
  res.json({
    teachers: teachers.map((t) => ({
      _id: t._id,
      name: t.name,
      photoUrl: absolutePhotoUrl(req, t),
      bio: t.bio || '',
      payWallet: t.payWallet || '',
      payInstapay: t.payInstapay || '',
    })),
    fallback: {
      vodafoneCashNumber: process.env.VODAFONE_CASH_NUMBER || '',
      instapayHandle: process.env.INSTAPAY_HANDLE || '',
    },
  });
});

// The student picks the teacher his subscription goes to. He may change it himself only while
// no transfer is waiting for review, so a payment under review cannot be re-pointed.
router.patch('/me/teacher', requireRole('student'), async (req, res) => {
  try {
    const { teacherId } = req.body || {};
    const teacher = teacherId
      ? await User.findOne({ _id: teacherId, role: 'teacher', active: true }).select('name')
      : null;
    if (!teacher) return res.status(400).json({ message: 'اختر معلمًا من القائمة' });
    const pending = await Subscription.countDocuments({ student: req.user._id, status: 'pending' });
    if (pending) {
      return res.status(409).json({ message: 'لا يمكن تغيير المعلم وتحويل قيد المراجعة. انتظر مراجعته أو تواصل مع الإدارة.' });
    }
    await User.updateOne({ _id: req.user._id }, { teacher: teacher._id });
    res.json({ ok: true, teacher: { _id: teacher._id, name: teacher.name } });
  } catch (e) {
    console.error('[users] pick teacher failed:', e.message);
    res.status(500).json({ message: 'حدث خطأ' });
  }
});

// A teacher sets the numbers his students transfer to.
router.patch('/me/wallet', requireRole('teacher'), async (req, res) => {
  try {
    const wallet = String(req.body?.payWallet || '').replace(/[\s-]/g, '');
    const instapay = String(req.body?.payInstapay || '').trim();
    if (wallet && !/^0\d{9,12}$/.test(wallet)) {
      return res.status(400).json({ message: 'رقم المحفظة غير صحيح. اكتبه بالأرقام، مثل 01012345678' });
    }
    if (instapay && !/^[\w.\-+@]{3,60}$/.test(instapay)) {
      return res.status(400).json({ message: 'عنوان إنستاباي غير صحيح' });
    }
    await User.updateOne({ _id: req.user._id }, { payWallet: wallet, payInstapay: instapay });
    res.json({ ok: true, payWallet: wallet, payInstapay: instapay });
  } catch (e) {
    console.error('[users] wallet failed:', e.message);
    res.status(500).json({ message: 'حدث خطأ' });
  }
});

// Admin creates a teacher or student account.
router.post('/', requireRole('admin'), async (req, res) => {
  try {
    const { name, email, password, phone, role, teacherId } = req.body || {};
    if (!name || !email || !password || !role) return res.status(400).json({ message: 'البيانات غير مكتملة' });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(email).trim())) {
      return res.status(400).json({ message: 'أدخل بريدًا إلكترونيًا صحيحًا' });
    }
    if (String(password).length < 6) return res.status(400).json({ message: 'كلمة المرور 6 أحرف على الأقل' });
    if (!['teacher', 'student', 'admin'].includes(role)) return res.status(400).json({ message: 'نوع الحساب غير صحيح' });
    if (role === 'admin' && String(password).length < 12) return res.status(400).json({ message: 'كلمة مرور الإدارة 12 حرفًا على الأقل' });
    const exists = await User.findOne({ email: email.toLowerCase().trim() });
    if (exists) return res.status(409).json({ message: 'هذا البريد الإلكتروني مسجل مسبقًا' });
    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({
      name: name.trim(), email, passwordHash, phone: phone || '', role,
      teacher: role === 'student' && teacherId ? teacherId : null,
    });
    const out = user.toObject();
    delete out.passwordHash;
    res.status(201).json({ user: out });
  } catch (e) {
    res.status(500).json({ message: 'حدث خطأ' });
  }
});

// A teacher (or admin) sets their own profile photo. The phone compresses it first, so
// what arrives is a small JPEG data URL; anything bigger is refused.
const PHOTO_MAX = 400 * 1024;

// Store a photo as a cached image URL when Cloudinary is configured (it re-encodes the
// file), and only as inline data when it is not. Either way the bytes are checked first.
async function storePhoto(dataUrl, userId) {
  const img = readImage(dataUrl, { maxBytes: PHOTO_MAX });
  if (!img.ok) return { ok: false, reason: img.reason };
  if (cloudinaryConfigured()) {
    const up = await uploadPhoto(dataUrl, { userId: String(userId) });
    if (up.ok) return { ok: true, photo: up.url };
  }
  return { ok: true, photo: dataUrl };
}

router.post('/me/photo', requireRole('teacher', 'admin'), async (req, res) => {
  try {
    const data = String((req.body || {}).photo || '');
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ message: 'المستخدم غير موجود' });
    const stored = await storePhoto(data, user._id);
    if (!stored.ok) {
      return stored.reason === 'too-big'
        ? res.status(413).json({ message: 'الصورة كبيرة، جرّب صورة أصغر' })
        : res.status(400).json({ message: 'الصورة غير صالحة، استخدم صورة JPG أو PNG' });
    }
    user.photo = stored.photo;
    await user.save();
    res.json({ photoUrl: absolutePhotoUrl(req, user) });
  } catch (e) {
    res.status(500).json({ message: 'حدث خطأ' });
  }
});

router.delete('/me/photo', requireRole('teacher', 'admin'), async (req, res) => {
  const user = await User.findById(req.user._id);
  if (!user) return res.status(404).json({ message: 'المستخدم غير موجود' });
  user.photo = '';
  await user.save();
  res.json({ ok: true });
});

// Admin edits a user (name/phone/assign teacher/activate-deactivate/reset password).
router.patch('/:id', requireRole('admin'), async (req, res) => {
  try {
    const { name, phone, guardianPhone, teacherId, active, password, approval, bio, photo, payWallet, payInstapay } = req.body || {};
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: 'المستخدم غير موجود' });
    if (name !== undefined) user.name = name.trim();
    if (phone !== undefined) user.phone = phone;
    if (guardianPhone !== undefined) user.guardianPhone = guardianPhone;
    if (bio !== undefined) user.bio = String(bio).slice(0, 400);
    if (photo !== undefined) {
      const data = String(photo || '');
      if (data) {
        const stored = await storePhoto(data, user._id);
        if (!stored.ok) {
          return stored.reason === 'too-big'
            ? res.status(413).json({ message: 'الصورة كبيرة، جرّب صورة أصغر' })
            : res.status(400).json({ message: 'الصورة غير صالحة، استخدم صورة JPG أو PNG' });
        }
        user.photo = stored.photo;
      } else {
        user.photo = '';
      }
    }
    if (teacherId !== undefined) {
      if (teacherId) {
        const t = await User.findOne({ _id: teacherId, role: 'teacher' }).select('_id');
        if (!t) return res.status(400).json({ message: 'المعلم غير موجود' });
      }
      user.teacher = teacherId || null;
    }
    if (payWallet !== undefined) user.payWallet = String(payWallet || '').replace(/[\s-]/g, '');
    if (payInstapay !== undefined) user.payInstapay = String(payInstapay || '').trim();
    if (active !== undefined) user.active = !!active;
    if (approval !== undefined) {
      if (!['approved', 'rejected'].includes(approval)) return res.status(400).json({ message: 'القرار غير صحيح' });
      if (user.role === 'admin') return res.status(400).json({ message: 'لا يمكن تغيير حالة حساب الإدارة' });
      user.approval = approval;
    }
    if (password) {
      if (user.role === 'admin' && String(password).length < 12) {
        return res.status(400).json({ message: 'كلمة مرور الإدارة 12 حرفًا على الأقل' });
      }
      user.passwordHash = await bcrypt.hash(password, 10);
    }
    await user.save();
    const out = user.toObject();
    delete out.passwordHash;
    res.json({ user: out });
  } catch (e) {
    res.status(500).json({ message: 'حدث خطأ' });
  }
});

// Deleting an account takes everything that only existed for it, and leaves nothing
// pointing at a user that is gone.
// The admin hands out a temporary password without waiting for a request: the person
// called because they cannot get in. Same rules as an approved request: stored as a
// hash, one sign-in, must be changed at once, every old session dies.
router.post('/:id/temp-password', requireRole('admin'), async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: 'المستخدم غير موجود' });
    if (user.role === 'admin' && String(user._id) !== String(req.user._id)) {
      return res.status(400).json({ message: 'لا يمكن إصدار كلمة مرور لحساب إدارة آخر' });
    }
    const tempPassword = await applyTempPassword(user);
    await user.save();
    notifyUser(user, {
      title: 'كلمة مرور مؤقتة',
      body: 'الإدارة أصدرت لك كلمة مرور مؤقتة، وخدها من الإدارة. غيّرها أول ما تدخل.',
      url: '/',
      tag: 'temp-password',
    }).catch(() => {});
    res.json({ tempPassword, name: user.name, email: user.email || '', phone: user.phone || '' });
  } catch (e) {
    console.error('[users] temp password failed:', e.message);
    res.status(500).json({ message: 'حدث خطأ' });
  }
});

router.delete('/:id', requireRole('admin'), async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: 'المستخدم غير موجود' });
    if (user.role === 'admin') return res.status(400).json({ message: 'لا يمكن حذف حساب الإدارة' });
    // A teacher who already taught is history, not an account: remove the students first.
    if (user.role === 'teacher') {
      const taught = await Session.countDocuments({ teacher: user._id });
      if (taught) return res.status(400).json({ message: 'لا يمكن حذف معلم له حصص مسجلة' });
    }

    // Money rows stay, and stay readable: the name is snapshotted on each one.
    await Subscription.updateMany({ student: user._id }, { $set: { studentName: user.name || '' } });
    // A class keeps its roster for everyone else; the deleted student simply leaves it.
    await Session.updateMany({ students: user._id }, { $pull: { students: user._id } });

    await Promise.all([
      Progress.deleteMany({ $or: [{ student: user._id }, { teacher: user._id }] }),
      SurahMemo.deleteMany({ student: user._id }),
      PaymentReminder.deleteMany({ student: user._id }),
      ReminderLog.deleteMany({ user: user._id }),
      DigestLog.deleteMany({ user: user._id }),
      PushSubscription.deleteMany({ user: user._id }),
      PasswordReset.deleteMany({ user: user._id }),
      User.updateMany({ teacher: user._id }, { $set: { teacher: null } }),
    ]);
    await user.deleteOne();
    res.json({ ok: true });
  } catch (e) {
    console.error('[users] delete failed:', e.message);
    res.status(500).json({ message: 'حدث خطأ' });
  }
});

export default router;
