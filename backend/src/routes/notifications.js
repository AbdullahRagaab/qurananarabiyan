import { Router } from 'express';
import PushSubscription from '../models/PushSubscription.js';
import { authRequired } from '../middleware/auth.js';
import { publicKey, pushConfigured } from '../config/push.js';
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
  const devices = await PushSubscription.countDocuments({ user: req.user._id });
  res.json({ devices, pushConfigured: pushConfigured() });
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
