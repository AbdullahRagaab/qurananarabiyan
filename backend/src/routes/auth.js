import { Router } from 'express';
import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import { authRequired, signToken } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rateLimit.js';
import { notifyUser } from '../services/notify.js';

const router = Router();

// Adds the student's own teacher (name, photo, bio) so the app can show his teacher card.
async function withTeacher(u) {
  const out = publicUser(u);
  if (u && u.teacher) {
    const t = await User.findById(u.teacher).select('name photo bio').lean();
    if (t) out.teacherInfo = { _id: t._id, name: t.name, photo: t.photo || '', bio: t.bio || '' };
  }
  return out;
}

function publicUser(u) {
  return { id: u._id, name: u.name, email: u.email, role: u.role, phone: u.phone, teacher: u.teacher, photo: u.photo || '', bio: u.bio || '' };
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// Students sign up themselves, then wait for the admin to approve the account.
const registerPerIp = rateLimit({ windowMs: 60 * 60 * 1000, max: 10, key: (r) => `reg:${r.ip}` });
router.post('/register', registerPerIp, async (req, res) => {
  try {
    const { name, email, password, phone, age, quranLevel, heardFrom, notes } = req.body || {};
    if (!name || !email || !password) return res.status(400).json({ message: 'الاسم والبريد الإلكتروني وكلمة المرور مطلوبة' });
    if (!EMAIL_RE.test(String(email).trim())) return res.status(400).json({ message: 'أدخل بريدًا إلكترونيًا صحيحًا' });
    const ageNum = Number(age);
    if (!age || !Number.isFinite(ageNum) || ageNum < 3 || ageNum > 100) return res.status(400).json({ message: 'أدخل العمر بشكل صحيح (من 3 إلى 100)' });
    if (!['beginner', 'intermediate', 'advanced'].includes(quranLevel)) return res.status(400).json({ message: 'اختر مستوى الطالب في القرآن' });
    if (!String(heardFrom || '').trim()) return res.status(400).json({ message: 'اذكر كيف عرفت الأكاديمية' });
    if (password.length < 6) return res.status(400).json({ message: 'يجب أن تكون كلمة المرور 6 أحرف على الأقل' });
    const exists = await User.findOne({ email: String(email).toLowerCase().trim() });
    if (exists) return res.status(409).json({ message: 'هذا البريد الإلكتروني مسجل مسبقًا' });
    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({ name: name.trim(), email, passwordHash, phone: phone || '', role: 'student', approval: 'pending',
      age: ageNum, quranLevel, heardFrom: String(heardFrom).trim().slice(0, 200), regNotes: String(notes || '').trim().slice(0, 1000) });
    // Push the admin(s): a new student is waiting. Never blocks or fails the sign-up.
    try {
      const admins = await User.find({ role: 'admin', active: true });
      for (const a of admins) {
        await notifyUser(a, {
          title: 'طالب جديد بانتظار موافقتك',
          body: `${user.name}${user.phone ? ' - ' + user.phone : ''} (العمر ${ageNum}) سجّل في الأكاديمية. افتح "طلبات التسجيل" للموافقة أو الرفض.`,
          url: '/',
          tag: 'new-registration',
        });
      }
    } catch (e) {
      console.error('[register] admin notify failed:', e.message);
    }
    res.status(201).json({ pending: true, message: 'تم استلام طلبك. ستتمكن من الدخول بعد موافقة الإدارة على حسابك.' });
  } catch (e) {
    res.status(500).json({ message: 'حدث خطأ، حاول مرة أخرى' });
  }
});

const loginPerIp = rateLimit({ windowMs: 15 * 60 * 1000, max: 40, key: (r) => `ip:${r.ip}` });
const loginPerAccount = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  key: (r) => `acct:${String(r.body?.email || '').toLowerCase().trim()}`,
});
router.post('/login', loginPerIp, loginPerAccount, async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) return res.status(400).json({ message: 'البريد الإلكتروني وكلمة المرور مطلوبان' });
    const user = await User.findOne({ email: email.toLowerCase().trim() });
    if (!user) return res.status(401).json({ message: 'البريد الإلكتروني أو كلمة المرور غير صحيحة' });
    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) return res.status(401).json({ message: 'البريد الإلكتروني أو كلمة المرور غير صحيحة' });
    if (user.approval === 'pending') return res.status(403).json({ code: 'pending_approval', message: 'حسابك بانتظار موافقة الإدارة. ستتمكن من الدخول فور الموافقة.' });
    if (user.approval === 'rejected') return res.status(403).json({ code: 'rejected', message: 'تم رفض طلب التسجيل. تواصل مع الإدارة عند الحاجة.' });
    if (!user.active) return res.status(403).json({ message: 'الحساب موقوف، تواصل مع الإدارة' });
    res.json({ token: signToken(user), user: await withTeacher(user) });
  } catch (e) {
    res.status(500).json({ message: 'حدث خطأ، حاول مرة أخرى' });
  }
});

router.get('/me', authRequired, async (req, res) => {
  res.json({ user: await withTeacher(req.user) });
});

// The signed-in user changes their own password (needs the current one).
const passwordPerUser = rateLimit({ windowMs: 15 * 60 * 1000, max: 10, key: (r) => `pwd:${r.user?._id || r.ip}` });
router.post('/password', authRequired, passwordPerUser, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ message: 'كلمة المرور الحالية والجديدة مطلوبتان' });
    }
    if (String(newPassword).length < 6) {
      return res.status(400).json({ message: 'يجب أن تكون كلمة المرور الجديدة 6 أحرف على الأقل' });
    }
    if (String(newPassword) === String(currentPassword)) {
      return res.status(400).json({ message: 'كلمة المرور الجديدة مثل القديمة' });
    }
    const me = await User.findById(req.user._id).select('passwordHash');
    if (!me) return res.status(401).json({ message: 'جلسة غير صالحة، سجّل الدخول من جديد' });
    const ok = await bcrypt.compare(String(currentPassword), me.passwordHash);
    if (!ok) return res.status(400).json({ message: 'كلمة المرور الحالية غير صحيحة' });
    me.passwordHash = await bcrypt.hash(String(newPassword), 10);
    await me.save();
    res.json({ ok: true });
  } catch (e) {
    console.error('[auth] password change failed:', e.message);
    res.status(500).json({ message: 'حدث خطأ، حاول مرة أخرى' });
  }
});

export default router;
