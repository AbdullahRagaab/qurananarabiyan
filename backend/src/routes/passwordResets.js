import { Router } from 'express';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import PasswordReset from '../models/PasswordReset.js';
import User from '../models/User.js';
import { notifyUser } from '../services/notify.js';
import { authRequired, requireRole } from '../middleware/auth.js';

const router = Router();
router.use(authRequired, requireRole('admin'));

// A readable temporary password: no 0/O, 1/l/i, so it can be typed from a WhatsApp message.
// A temporary password dies after a week.
const TEMP_PASSWORD_DAYS = 7;

const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
function makeTempPassword() {
  const pick = () => ALPHABET[crypto.randomInt(0, ALPHABET.length)];
  const block = (n) => Array.from({ length: n }, pick).join('');
  return `${block(5)}-${block(5)}`;
}

// The queue of people waiting for a password.
router.get('/', async (req, res) => {
  try {
    const requests = await PasswordReset.find({ status: 'pending' })
      .sort({ createdAt: -1 })
      .limit(50)
      .populate('user', 'name email phone role active')
      .lean();
    res.json({
      requests: requests
        .filter((r) => r.user)
        .map((r) => ({
          _id: r._id,
          identifier: r.identifier,
          createdAt: r.createdAt,
          user: r.user,
        })),
    });
  } catch (e) {
    res.status(500).json({ message: 'حدث خطأ' });
  }
});

// Issue a temporary password. It is shown once in this response and stored only hashed.
router.post('/:id/approve', async (req, res) => {
  try {
    const doc = await PasswordReset.findById(req.params.id);
    if (!doc || doc.status !== 'pending') return res.status(404).json({ message: 'الطلب غير موجود' });
    const user = await User.findById(doc.user);
    if (!user) return res.status(404).json({ message: 'الحساب غير موجود' });
    const tempPassword = makeTempPassword();
    user.passwordHash = await bcrypt.hash(tempPassword, 10);
    // The next login must change it before anything else, and every old session dies.
    user.mustChangePassword = true;
    user.tempPasswordUsedAt = null;
    user.tempPasswordExpiresAt = new Date(Date.now() + TEMP_PASSWORD_DAYS * 24 * 60 * 60 * 1000);
    user.failedLogins = 0;
    user.lockUntil = null;
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    await user.save();
    doc.status = 'issued';
    doc.handledBy = req.user._id;
    doc.handledAt = new Date();
    await doc.save();
    // Best effort: the person should not find out only when the message reaches them.
    try {
      await notifyUser(user, {
        title: 'كلمة مرور مؤقتة',
        body: 'الإدارة أصدرت لك كلمة مرور مؤقتة، وهتوصلك على واتساب. غيّرها أول ما تدخل.',
        url: '/',
        tag: 'temp-password',
      });
    } catch (e) {
      console.error('[password-resets] notify failed:', e.message);
    }
    res.json({
      tempPassword,
      name: user.name,
      email: user.email,
      phone: user.phone || '',
      handledAt: doc.handledAt,
    });
  } catch (e) {
    console.error('[password-resets] approve failed:', e.message);
    res.status(500).json({ message: 'حدث خطأ' });
  }
});

// Drop a request without touching the account.
router.post('/:id/dismiss', async (req, res) => {
  try {
    const doc = await PasswordReset.findById(req.params.id);
    if (!doc || doc.status !== 'pending') return res.status(404).json({ message: 'الطلب غير موجود' });
    doc.status = 'dismissed';
    doc.handledBy = req.user._id;
    doc.handledAt = new Date();
    await doc.save();
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ message: 'حدث خطأ' });
  }
});

export default router;
