import { Router } from 'express';
import { authRequired, requireRole } from '../middleware/auth.js';
import { getPlanPrices, setPlanPrices } from '../services/settings.js';

const router = Router();
router.use(authRequired);

router.get('/plans', async (req, res) => {
  res.json({ planPrices: await getPlanPrices() });
});

router.put('/plans', requireRole('admin'), async (req, res) => {
  const prices = req.body?.planPrices;
  if (!prices || typeof prices !== 'object') return res.status(400).json({ message: 'الأسعار مطلوبة' });
  res.json({ planPrices: await setPlanPrices(prices) });
});

export default router;
