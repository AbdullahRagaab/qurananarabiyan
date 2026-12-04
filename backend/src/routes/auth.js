import { Router } from 'express';
import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import { authRequired, signToken } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rateLimit.js';
import { notifyUser } from '../services/notify.js';

const router = Router();

function publicUser(u) {
  return { id: u._id, name: u.name, email: u.email, role: u.role, phone: u.phone, teacher: u.teacher };
}

// Students sign up themselves, then wait for the admin to approve the account.
const registerPerIp = rateLimit({ windowMs: 60 * 60 * 1000, max: 10, key: (r) => `reg:${r.ip}` });
router.post('/register', registerPerIp, async (req, res) => {
  try {
    const { name, email, password, phone, age, quranLevel, heardFrom, notes } = req.body || {};
    if (!name || !email || !password) return res.status(400).json({ message: 'الاسم والإيميل وكلمة السر مطلوبين' });
    const ageNum = Number(age);
    if (!age || !Number.isFinite(ageNum) || ageNum < 3 || ageNum > 100) return res.status(400).json({ message: 'اكتب السن صح (من 3 لـ 100)' });
    if (!['beginner', 'intermediate', 'advanced'].includes(quranLevel)) return res.status(400).json({ message: 'اختار مستوى الطالب في القرآن' });
    if (!String(heardFrom || '').trim()) return res.status(400).json({ message: 'قولنا عرفت الأكاديمية منين' });
    if (password.length < 6) return res.status(400).json({ message: 'كلمة السر لازم تكون 6 حروف على الأقل' });
    const exists = await User.findOne({ email: String(email).toLowerCase().trim() });
    if (exists) return res.status(409).json({ message: 'الإيميل ده مسجل قبل كده' });
    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({ name: name.trim(), email, passwordHash, phone: phone || '', role: 'student', approval: 'pending',
      age: ageNum, quranLevel, heardFrom: String(heardFrom).trim().slice(0, 200), regNotes: String(notes || '').trim().slice(0, 1000) });
    // Push the admin(s): a new student is waiting. Never blocks or fails the sign-up.
    try {
      const admins = await User.find({ role: 'admin', active: true });
      for (const a of admins) {
        await notifyUser(a, {
          title: 'طالب جديد مستني موافقتك',
          body: `${user.name}${user.phone ? ' - ' + user.phone : ''} (سن ${ageNum}) سجّل في الأكاديمية. افتح "طلبات التسجيل" للموافقة أو الرفض.`,
          url: '/',
          tag: 'new-registration',
        });
      }
    } catch (e) {
      console.error('[register] admin notify failed:', e.message);
    }
    res.status(201).json({ pending: true, message: 'تم استلام طلبك. هتقدر تدخل بعد ما الإدارة توافق على حسابك.' });
  } catch (e) {
    res.status(500).json({ message: 'حصل خطأ، جرّب تاني' });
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
    if (!email || !password) return res.status(400).json({ message: 'الإيميل وكلمة السر مطلوبين' });
    const user = await User.findOne({ email: email.toLowerCase().trim() });
    if (!user) return res.status(401).json({ message: 'الإيميل أو كلمة السر غلط' });
    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) return res.status(401).json({ message: 'الإيميل أو كلمة السر غلط' });
    if (user.approval === 'pending') return res.status(403).json({ code: 'pending_approval', message: 'حسابك مستني موافقة الإدارة. هنقدر ندخلك أول ما يوافقوا.' });
    if (user.approval === 'rejected') return res.status(403).json({ code: 'rejected', message: 'طلب التسجيل اترفض. كلّم الإدارة لو محتاج.' });
    if (!user.active) return res.status(403).json({ message: 'الحساب متوقف، كلم الإدارة' });
    res.json({ token: signToken(user), user: publicUser(user) });
  } catch (e) {
    res.status(500).json({ message: 'حصل خطأ، جرّب تاني' });
  }
});

router.get('/me', authRequired, (req, res) => {
  res.json({ user: publicUser(req.user) });
});

export default router;
