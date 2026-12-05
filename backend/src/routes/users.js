import { Router } from 'express';
import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import { authRequired, requireRole } from '../middleware/auth.js';

const router = Router();
router.use(authRequired);

// List users. Admin sees everyone; teacher sees students; student can list teachers.
router.get('/', async (req, res) => {
  const { role } = req.query;
  const filter = {};
  if (role) filter.role = role;
  if (req.user.role === 'admin' && req.query.approval) filter.approval = req.query.approval;
  if (req.user.role === 'student') filter.role = 'teacher';
  if (req.user.role === 'teacher') {
    // A teacher works with approved students only, not with pending or rejected sign-ups.
    filter.role = 'student';
    filter.approval = { $nin: ['pending', 'rejected'] };
  }
  const users = await User.find(filter).select('-passwordHash').populate('teacher', 'name').sort({ createdAt: -1 });
  res.json({ users });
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
const PHOTO_RE = /^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/;
const PHOTO_MAX = 400 * 1024;

router.post('/me/photo', requireRole('teacher', 'admin'), async (req, res) => {
  try {
    const data = String((req.body || {}).photo || '');
    if (!PHOTO_RE.test(data)) return res.status(400).json({ message: 'الصورة غير صالحة' });
    if (data.length > PHOTO_MAX) return res.status(413).json({ message: 'الصورة كبيرة، جرّب صورة أصغر' });
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ message: 'المستخدم غير موجود' });
    user.photo = data;
    await user.save();
    res.json({ photo: user.photo });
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
    const { name, phone, guardianPhone, teacherId, active, password, approval, bio, photo } = req.body || {};
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: 'المستخدم غير موجود' });
    if (name !== undefined) user.name = name.trim();
    if (phone !== undefined) user.phone = phone;
    if (guardianPhone !== undefined) user.guardianPhone = guardianPhone;
    if (bio !== undefined) user.bio = String(bio).slice(0, 400);
    if (photo !== undefined) {
      const data = String(photo || '');
      if (data) {
        if (!PHOTO_RE.test(data)) return res.status(400).json({ message: 'الصورة غير صالحة' });
        if (data.length > PHOTO_MAX) return res.status(413).json({ message: 'الصورة كبيرة، جرّب صورة أصغر' });
      }
      user.photo = data;
    }
    if (teacherId !== undefined) user.teacher = teacherId || null;
    if (active !== undefined) user.active = !!active;
    if (approval !== undefined) {
      if (!['approved', 'rejected'].includes(approval)) return res.status(400).json({ message: 'القرار غير صحيح' });
      if (user.role === 'admin') return res.status(400).json({ message: 'لا يمكن تغيير حالة حساب الإدارة' });
      user.approval = approval;
    }
    if (password) user.passwordHash = await bcrypt.hash(password, 10);
    await user.save();
    const out = user.toObject();
    delete out.passwordHash;
    res.json({ user: out });
  } catch (e) {
    res.status(500).json({ message: 'حدث خطأ' });
  }
});

router.delete('/:id', requireRole('admin'), async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) return res.status(404).json({ message: 'المستخدم غير موجود' });
  if (user.role === 'admin') return res.status(400).json({ message: 'لا يمكن حذف حساب الإدارة' });
  await user.deleteOne();
  res.json({ ok: true });
});

export default router;
