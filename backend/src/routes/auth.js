import { Router } from 'express';
import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import { authRequired, signToken } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rateLimit.js';
import { notifyUser } from '../services/notify.js';
import { absolutePhotoUrl } from '../services/photos.js';
import PasswordReset from '../models/PasswordReset.js';
import { tempPasswordProblem } from '../helpers/tempPassword.js';

const router = Router();

// Adds the student's own teacher (name, photo, bio) so the app can show his teacher card.
async function withTeacher(u, req) {
  const out = publicUser(u, req);
  if (u && u.teacher) {
    const t = await User.findById(u.teacher).select('name photo bio').lean();
    if (t) out.teacherInfo = { _id: t._id, name: t.name, photoUrl: absolutePhotoUrl(req, t), bio: t.bio || '' };
  }
  return out;
}

function publicUser(u, req) {
  return { id: u._id, name: u.name, email: u.email, role: u.role, phone: u.phone, teacher: u.teacher, photoUrl: absolutePhotoUrl(req, u), bio: u.bio || '', payWallet: u.payWallet || '', payInstapay: u.payInstapay || '', mustChangePassword: !!u.mustChangePassword };
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// Five wrong passwords lock the account for 15 minutes, and the lock lives in the database.
const LOCK_AFTER = 5;
const LOCK_MINUTES = 15;
// Admin accounts carry the whole academy, so their password has to be a long one.
const ADMIN_PASSWORD_MIN = 12;

// Students sign up themselves, then wait for the admin to approve the account.
// One shape for a stored phone: Egyptian local numbers become +20..., anything else
// must already carry its country code. Returns null when the number is junk.
function normPhone(raw) {
  const s = String(raw || '').replace(/[\s\-().]/g, '');
  if (!s) return '';
  if (/^01[0125]\d{8}$/.test(s)) return '+20' + s.slice(1);
  if (/^20\d{10}$/.test(s)) return '+' + s;
  if (/^\+20\d{10}$/.test(s)) return s;
  if (/^\+\d{9,15}$/.test(s)) return s;
  return null;
}

const registerPerIp = rateLimit({ windowMs: 60 * 60 * 1000, max: 10, key: (r) => `reg:${r.ip}` });
router.post('/register', registerPerIp, async (req, res) => {
  try {
    const { name, email, password, phone, age, quranLevel, heardFrom, notes } = req.body || {};
    if (!name || !email || !password) return res.status(400).json({ message: 'الاسم والبريد الإلكتروني وكلمة المرور مطلوبة' });
    if (!EMAIL_RE.test(String(email).trim())) return res.status(400).json({ message: 'أدخل بريدًا إلكترونيًا صحيحًا' });
    const phoneNorm = normPhone(phone);
    if (phoneNorm === null) return res.status(400).json({ message: 'رقم واتساب غير صحيح. اكتب الرقم مع رمز الدولة، مثل ‎+201012345678' });
    const ageNum = Number(age);
    if (!age || !Number.isInteger(ageNum) || ageNum < 3 || ageNum > 100) return res.status(400).json({ message: 'أدخل العمر بالأرقام، من 3 إلى 100 سنة' });
    if (!['beginner', 'intermediate', 'advanced'].includes(quranLevel)) return res.status(400).json({ message: 'اختر مستوى الطالب في القرآن' });
    if (password.length < 6) return res.status(400).json({ message: 'يجب أن تكون كلمة المرور 6 أحرف على الأقل' });
    const exists = await User.findOne({ email: String(email).toLowerCase().trim() });
    if (exists) return res.status(409).json({ message: 'هذا البريد الإلكتروني مسجل مسبقًا' });
    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({ name: name.trim(), email, passwordHash, phone: phoneNorm, role: 'student', approval: 'pending',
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
    if (user.lockUntil && user.lockUntil.getTime() > Date.now()) {
      const mins = Math.max(1, Math.ceil((user.lockUntil.getTime() - Date.now()) / 60000));
      return res.status(403).json({ code: 'locked', message: `الحساب مقفول مؤقتًا بعد محاولات دخول خاطئة. حاول بعد ${mins} ${mins === 1 ? 'دقيقة' : mins === 2 ? 'دقيقتين' : mins <= 10 ? 'دقائق' : 'دقيقة'}.` });
    }
    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) {
      const failed = (user.failedLogins || 0) + 1;
      user.failedLogins = failed >= LOCK_AFTER ? 0 : failed;
      if (failed >= LOCK_AFTER) user.lockUntil = new Date(Date.now() + LOCK_MINUTES * 60000);
      await user.save();
      if (failed >= LOCK_AFTER) {
        return res.status(403).json({ code: 'locked', message: `الحساب مقفول ${LOCK_MINUTES} دقيقة بعد ${LOCK_AFTER} محاولات خاطئة.` });
      }
      return res.status(401).json({ message: 'البريد الإلكتروني أو كلمة المرور غير صحيحة' });
    }
    if (user.mustChangePassword) {
      const problem = tempPasswordProblem(user);
      if (problem === 'used') {
        return res.status(403).json({ code: 'temp_password_used', message: 'كلمة المرور المؤقتة استُخدمت مرة واحدة. اطلب كلمة مؤقتة جديدة من الإدارة.' });
      }
      if (problem === 'expired') {
        return res.status(403).json({ code: 'temp_password_expired', message: 'كلمة المرور المؤقتة انتهت صلاحيتها. اطلب كلمة مؤقتة جديدة من الإدارة.' });
      }
      // One login only: the session it opens is the proof for changing it.
      user.tempPasswordUsedAt = new Date();
      await user.save();
    }
    if (user.approval === 'pending') return res.status(403).json({ code: 'pending_approval', message: 'حسابك بانتظار موافقة الإدارة. ستتمكن من الدخول فور الموافقة.' });
    if (user.approval === 'rejected') return res.status(403).json({ code: 'rejected', message: 'تم رفض طلب التسجيل. تواصل مع الإدارة عند الحاجة.' });
    if (!user.active) return res.status(403).json({ message: 'الحساب موقوف، تواصل مع الإدارة' });
    if (user.failedLogins || user.lockUntil) {
      user.failedLogins = 0;
      user.lockUntil = null;
      await user.save();
    }
    res.json({ token: signToken(user), user: await withTeacher(user, req) });
  } catch (e) {
    res.status(500).json({ message: 'حدث خطأ، حاول مرة أخرى' });
  }
});

router.get('/me', authRequired, async (req, res) => {
  res.json({ user: await withTeacher(req.user, req) });
});

// "I forgot my password": the answer is always the same, so it never reveals whether
// an account exists. A real request shows up in the admin panel.
const resetPerIp = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 6,
  key: (r) => `reset:${r.ip}`,
  message: 'طلبات كثيرة من نفس الجهاز، حاول بعد ساعة',
});
const RESET_ANSWER = 'إن كان الحساب مسجلًا عندنا، فستجهّز الإدارة كلمة مرور مؤقتة وتوصلها إليك.';

router.post('/reset-request', resetPerIp, async (req, res) => {
  try {
    const identifier = String((req.body || {}).identifier || '').trim();
    if (!identifier) return res.status(400).json({ message: 'اكتب بريدك الإلكتروني أو رقم هاتفك' });
    const digits = identifier.replace(/[^0-9]/g, '');
    const or = [{ email: identifier.toLowerCase() }];
    if (digits.length >= 8) or.push({ phone: identifier }, { phone: digits });
    const user = await User.findOne({ $or: or }).select('_id name');
    if (user) {
      const open = await PasswordReset.findOne({ user: user._id, status: 'pending' });
      if (!open) {
        await PasswordReset.create({ user: user._id, identifier });
        // Tell the admins quietly: never blocks and never changes the answer.
        try {
          const admins = await User.find({ role: 'admin', active: true });
          for (const a of admins) {
            await notifyUser(a, {
              title: 'طلب كلمة سر جديد',
              body: 'نسي أحد المستخدمين كلمة المرور وينتظر منك كلمة مرور مؤقتة. افتح "كلمات السر" في لوحة الإدارة.',
              url: '/',
              tag: 'password-reset',
            });
          }
        } catch (e) {
          console.error('[reset] admin notify failed:', e.message);
        }
      }
    }
    res.json({ message: RESET_ANSWER });
  } catch (e) {
    res.json({ message: RESET_ANSWER });
  }
});

// The signed-in user changes their own password (needs the current one).
const passwordPerUser = rateLimit({ windowMs: 15 * 60 * 1000, max: 10, key: (r) => `pwd:${r.user?._id || r.ip}` });
router.post('/password', authRequired, passwordPerUser, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    // With a temporary password the session itself is the proof, so only the new one is needed.
    const temporary = !!req.user.mustChangePassword;
    if (!newPassword || (!currentPassword && !temporary)) {
      return res.status(400).json({ message: 'كلمة المرور الحالية والجديدة مطلوبتان' });
    }
    if (String(newPassword).length < 6) {
      return res.status(400).json({ message: 'يجب أن تكون كلمة المرور الجديدة 6 أحرف على الأقل' });
    }
    if (currentPassword && String(newPassword) === String(currentPassword)) {
      return res.status(400).json({ message: 'كلمة المرور الجديدة مثل القديمة' });
    }
    if (req.user.role === 'admin' && String(newPassword).length < ADMIN_PASSWORD_MIN) {
      return res.status(400).json({ message: `كلمة مرور الإدارة ${ADMIN_PASSWORD_MIN} حرفًا على الأقل` });
    }
    const me = await User.findById(req.user._id);
    if (!me) return res.status(401).json({ message: 'جلسة غير صالحة، سجّل الدخول من جديد' });
    if (!temporary) {
      const ok = await bcrypt.compare(String(currentPassword), me.passwordHash);
      if (!ok) return res.status(400).json({ message: 'كلمة المرور الحالية غير صحيحة' });
    }
    me.passwordHash = await bcrypt.hash(String(newPassword), 10);
    me.mustChangePassword = false;
    me.tempPasswordUsedAt = null;
    me.tempPasswordExpiresAt = null;
    // Every other device is signed out; this session gets a fresh token.
    me.tokenVersion = (me.tokenVersion || 0) + 1;
    await me.save();
    res.json({ ok: true, token: signToken(me) });
  } catch (e) {
    console.error('[auth] password change failed:', e.message);
    res.status(500).json({ message: 'حدث خطأ، حاول مرة أخرى' });
  }
});

// Signing out kills the token on the server, not only in the browser.
router.post('/logout', authRequired, async (req, res) => {
  try {
    await User.updateOne({ _id: req.user._id }, { $inc: { tokenVersion: 1 } });
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ message: 'حدث خطأ' });
  }
});

export default router;
