import { Router } from 'express';
import PushSubscription from '../models/PushSubscription.js';
import { authRequired, requireRole } from '../middleware/auth.js';
import Notification from '../models/Notification.js';
import User from '../models/User.js';
import { keyId, publicKey, pushConfigured } from '../config/push.js';
import { notifyUser } from '../services/notify.js';

const router = Router();

// The browser needs the VAPID public key before it can subscribe.
router.get('/public-key', (req, res) => {
  res.json({ publicKey: publicKey(), pushConfigured: pushConfigured() });
});

router.post('/subscribe', authRequired, async (req, res) => {
  try {
    const sub = req.body?.subscription || req.body || {};
    const endpoint = sub.endpoint;
    const keys = sub.keys || {};
    if (!endpoint || !keys.p256dh || !keys.auth) {
      return res.status(400).json({ message: 'بيانات الإشعارات ناقصة' });
    }
    await PushSubscription.findOneAndUpdate(
      { endpoint },
      {
        user: req.user._id,
        endpoint,
        keys: { p256dh: keys.p256dh, auth: keys.auth },
        userAgent: String(req.headers['user-agent'] || '').slice(0, 300),
        keyId: keyId(),
      },
      { upsert: true, new: true }
    );
    const devices = await PushSubscription.countDocuments({ user: req.user._id });
    res.status(201).json({ ok: true, devices });
  } catch (e) {
    console.error('[push] subscribe failed:', e.message);
    res.status(500).json({ message: 'حدث خطأ في تفعيل الإشعارات' });
  }
});

router.post('/unsubscribe', authRequired, async (req, res) => {
  const endpoint = req.body?.endpoint;
  if (endpoint) await PushSubscription.deleteOne({ endpoint, user: req.user._id });
  const devices = await PushSubscription.countDocuments({ user: req.user._id });
  res.json({ ok: true, devices });
});

router.get('/me', authRequired, async (req, res) => {
  const subs = await PushSubscription.find({ user: req.user._id }).select('keyId');
  // Devices registered before the push keys were changed cannot receive notifications
  // until the browser subscribes again with the current key.
  const keyMismatch = subs.some((s) => (s.keyId || '') !== keyId());
  res.json({ devices: subs.length, pushConfigured: pushConfigured(), keyMismatch });
});

// One message to every student, every teacher, or everyone. Each send is logged by
// notifyUser, so the history shows one row per person with its own delivery count.
router.post('/broadcast', authRequired, requireRole('admin'), async (req, res) => {
  try {
    const title = String(req.body?.title || '').trim().slice(0, 120);
    const body = String(req.body?.body || '').trim().slice(0, 400);
    const audience = ['students', 'teachers', 'all'].includes(req.body?.audience) ? req.body.audience : 'students';
    if (!title || !body) return res.status(400).json({ message: 'اكتب عنوان الإشعار ونصه' });
    const filter = { active: true };
    if (audience === 'students') filter.role = 'student';
    else if (audience === 'teachers') filter.role = 'teacher';
    else filter.role = { $in: ['student', 'teacher'] };
    const users = await User.find(filter).select('name role');
    if (!users.length) return res.status(404).json({ message: 'لا يوجد مستلمون في هذه الفئة' });
    let reached = 0;
    let devices = 0;
    for (const u of users) {
      const r = await notifyUser(u, { title, body, url: '/', tag: 'broadcast', audience, audienceTotal: users.length });
      if (r.push > 0) {
        reached += 1;
        devices += r.push;
      }
    }
    res.json({ ok: true, audience, targeted: users.length, reached, devices });
  } catch (e) {
    console.error('[notify] broadcast failed:', e.message);
    res.status(500).json({ message: 'حدث خطأ في إرسال الإشعار' });
  }
});

// The last notifications the API sent: who, when, what, and how many devices got it.
router.get('/log', authRequired, requireRole('admin'), async (req, res) => {
  try {
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 40));
    const rows = await Notification.find({}).sort({ createdAt: -1 }).limit(limit).lean();
    res.json({
      notifications: rows.map((r) => ({
        _id: r._id,
        name: r.userName,
        role: r.role,
        title: r.title,
        body: r.body,
        tag: r.tag || '',
        delivered: r.delivered || 0,
        failed: r.failed || 0,
        skipped: r.skipped || 0,
        audience: r.audience || '',
        audienceTotal: r.audienceTotal || 0,
        at: r.createdAt,
      })),
    });
  } catch (e) {
    console.error('[notify] log read failed:', e.message);
    res.status(500).json({ message: 'تعذر تحميل سجل الإشعارات' });
  }
});

// Removing a log row only removes the history entry. The push itself was already delivered
// by the push service and is never read back from here, so a student's notification is not
// affected by anything deleted here.
router.delete('/log/:id', authRequired, requireRole('admin'), async (req, res) => {
  try {
    const gone = await Notification.findByIdAndDelete(req.params.id);
    if (!gone) return res.status(404).json({ message: 'الإشعار غير موجود في السجل' });
    res.json({ ok: true, deleted: String(gone._id) });
  } catch (e) {
    console.error('[notify] log delete failed:', e.message);
    res.status(500).json({ message: 'تعذر حذف الإشعار من السجل' });
  }
});

// Clear the whole history.
router.delete('/log', authRequired, requireRole('admin'), async (req, res) => {
  try {
    const r = await Notification.deleteMany({});
    res.json({ ok: true, deleted: r.deletedCount || 0 });
  } catch (e) {
    console.error('[notify] log clear failed:', e.message);
    res.status(500).json({ message: 'تعذر مسح السجل' });
  }
});

// Sends a real test push notification to the signed-in user (admin only: it is a probe, not
// something a student needs).
router.post('/test', authRequired, requireRole('admin'), async (req, res) => {
  const result = await notifyUser(req.user, {
    title: 'اختبار إشعارات قرآناً عربياً',
    body: `إشعار تجريبي إلى ${req.user.name}. إذا وصلك هذا الإشعار فالإشعارات تعمل.`,
    url: '/',
  });
  res.json({ ok: true, result });
});

export default router;
