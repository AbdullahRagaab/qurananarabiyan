import { Router } from 'express';
import Subscription from '../models/Subscription.js';
import { authRequired, requireRole } from '../middleware/auth.js';

const router = Router();
router.use(authRequired);

// Student submits a subscription with the transfer receipt screenshot.
router.post('/', requireRole('student'), async (req, res) => {
  try {
    const { month, plan, amount, method, screenshot } = req.body || {};
    if (!month || !amount || !method || !screenshot) {
      return res.status(400).json({ message: 'الشهر والمبلغ وطريقة الدفع وسكرين شوت التحويل مطلوبين' });
    }
    if (!['vodafone_cash', 'instapay'].includes(method)) {
      return res.status(400).json({ message: 'طريقة الدفع غلط' });
    }
    if (typeof screenshot !== 'string' || !screenshot.startsWith('data:image/') || screenshot.length > 6_000_000) {
      return res.status(400).json({ message: 'السكرين شوت لازم تكون صورة أقل من 4 ميجا تقريباً' });
    }
    const existing = await Subscription.findOne({ student: req.user._id, month });
    if (existing) return res.status(409).json({ message: 'في اشتراك مسجل للشهر ده بالفعل' });
    const sub = await Subscription.create({
      student: req.user._id, month, plan: plan || 'شهري', amount, method, screenshot,
    });
    res.status(201).json({ subscription: sub });
  } catch (e) {
    res.status(500).json({ message: 'حصل خطأ' });
  }
});

router.get('/mine', requireRole('student'), async (req, res) => {
  const subs = await Subscription.find({ student: req.user._id }).sort({ month: -1 });
  res.json({ subscriptions: subs });
});

// Admin lists all, optional ?status=pending
router.get('/', requireRole('admin'), async (req, res) => {
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  const subs = await Subscription.find(filter).populate('student', 'name email phone').sort({ createdAt: -1 });
  res.json({ subscriptions: subs });
});

// Admin confirms or rejects.
router.patch('/:id', requireRole('admin'), async (req, res) => {
  const { status, adminNote } = req.body || {};
  if (!['confirmed', 'rejected'].includes(status)) {
    return res.status(400).json({ message: 'الحالة لازم تكون confirmed أو rejected' });
  }
  const sub = await Subscription.findById(req.params.id);
  if (!sub) return res.status(404).json({ message: 'الاشتراك مش موجود' });
  sub.status = status;
  sub.adminNote = adminNote || '';
  sub.reviewedBy = req.user._id;
  sub.reviewedAt = new Date();
  await sub.save();
  const full = await sub.populate('student', 'name email phone');
  res.json({ subscription: full });
});

export default router;
