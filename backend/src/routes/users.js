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
  if (req.user.role === 'teacher') filter.role = 'student';
  const users = await User.find(filter).select('-passwordHash').populate('teacher', 'name').sort({ createdAt: -1 });
  res.json({ users });
});

// Admin creates a teacher or student account.
router.post('/', requireRole('admin'), async (req, res) => {
  try {
    const { name, email, password, phone, role, teacherId } = req.body || {};
    if (!name || !email || !password || !role) return res.status(400).json({ message: 'البيانات ناقصة' });
    if (!['teacher', 'student', 'admin'].includes(role)) return res.status(400).json({ message: 'نوع الحساب غلط' });
    const exists = await User.findOne({ email: email.toLowerCase().trim() });
    if (exists) return res.status(409).json({ message: 'الإيميل ده مسجل قبل كده' });
    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({
      name: name.trim(), email, passwordHash, phone: phone || '', role,
      teacher: role === 'student' && teacherId ? teacherId : null,
    });
    const out = user.toObject();
    delete out.passwordHash;
    res.status(201).json({ user: out });
  } catch (e) {
    res.status(500).json({ message: 'حصل خطأ' });
  }
});

// Admin edits a user (name/phone/assign teacher/activate-deactivate/reset password).
router.patch('/:id', requireRole('admin'), async (req, res) => {
  try {
    const { name, phone, teacherId, active, password, approval } = req.body || {};
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: 'المستخدم مش موجود' });
    if (name !== undefined) user.name = name.trim();
    if (phone !== undefined) user.phone = phone;
    if (teacherId !== undefined) user.teacher = teacherId || null;
    if (active !== undefined) user.active = !!active;
    if (approval !== undefined) {
      if (!['approved', 'rejected'].includes(approval)) return res.status(400).json({ message: 'القرار غلط' });
      if (user.role === 'admin') return res.status(400).json({ message: 'مينفعش تغيّر حالة أدمن' });
      user.approval = approval;
    }
    if (password) user.passwordHash = await bcrypt.hash(password, 10);
    await user.save();
    const out = user.toObject();
    delete out.passwordHash;
    res.json({ user: out });
  } catch (e) {
    res.status(500).json({ message: 'حصل خطأ' });
  }
});

router.delete('/:id', requireRole('admin'), async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) return res.status(404).json({ message: 'المستخدم مش موجود' });
  if (user.role === 'admin') return res.status(400).json({ message: 'مينفعش تمسح حساب أدمن' });
  await user.deleteOne();
  res.json({ ok: true });
});

export default router;
