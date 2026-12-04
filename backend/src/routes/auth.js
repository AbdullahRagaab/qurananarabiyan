import { Router } from 'express';
import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import { authRequired, signToken } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rateLimit.js';

const router = Router();

function publicUser(u) {
  return { id: u._id, name: u.name, email: u.email, role: u.role, phone: u.phone, teacher: u.teacher };
}

// Public sign-up is closed by default: the admin creates accounts. Set ALLOW_REGISTRATION=true to reopen.
router.post('/register', async (req, res) => {
  if (process.env.ALLOW_REGISTRATION !== 'true') {
    return res.status(403).json({ message: 'التسجيل مقفول. الإدارة هي اللي بتعمل الحسابات، كلمهم.' });
  }
  try {
    const { name, email, password, phone } = req.body || {};
    if (!name || !email || !password) return res.status(400).json({ message: 'الاسم والإيميل وكلمة السر مطلوبين' });
    if (password.length < 6) return res.status(400).json({ message: 'كلمة السر لازم تكون 6 حروف على الأقل' });
    const exists = await User.findOne({ email: email.toLowerCase().trim() });
    if (exists) return res.status(409).json({ message: 'الإيميل ده مسجل قبل كده' });
    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({ name: name.trim(), email, passwordHash, phone: phone || '', role: 'student' });
    res.status(201).json({ token: signToken(user), user: publicUser(user) });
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
