import { Router } from 'express';
import PushSubscription from '../models/PushSubscription.js';
import { authRequired, requireRole } from '../middleware/auth.js';
import Notification from '../models/Notification.js';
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
        delivered: r.delivered || 0,
        failed: r.failed || 0,
        at: r.createdAt,
      })),
    });
  } catch (e) {
    console.error('[notify] log read failed:', e.message);
    res.status(500).json({ message: 'تعذر تحميل سجل الإشعارات' });
  }
});

// Sends a real test push notification to the signed-in user.
router.post('/test', authRequired, async (req, res) => {
  const result = await notifyUser(req.user, {
    title: 'اختبار إشعارات قرآناً عربياً',
    body: `إشعار تجريبي إلى ${req.user.name}. إذا وصلك هذا الإشعار فالإشعارات تعمل.`,
    url: '/',
  });
  res.json({ ok: true, result });
});

export default router;
