import { Router } from 'express';
import { rateLimit } from '../middleware/rateLimit.js';
import { exportAll, serializeExport } from '../services/backup.js';

const router = Router();

// Full export of every collection. Only the dedicated backup key can call it
// (BACKUP_SECRET). The reminder key (CRON_SECRET) must not authorize this route.
// The export is heavy (reads every collection), so a leaked key must not be able to
// hammer it. Ten calls an hour per IP: the daily backup uses one, manual runs a few.
const exportPerIp = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 10,
  key: (r) => `backup:${r.ip}`,
  message: 'طلبات نسخ احتياطي كثيرة من نفس الجهاز، حاول بعد ساعة',
});

router.get('/export', exportPerIp, async (req, res) => {
  const key = (process.env.BACKUP_SECRET || '').trim();
  const header = String(req.headers['x-cron-key'] || '').trim();
  if (!key || !header || header !== key) return res.status(403).json({ message: 'ليس لديك صلاحية' });
  try {
    const data = await exportAll();
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.send(serializeExport(data));
  } catch (e) {
    res.status(500).json({ message: 'backup failed' });
  }
});

export default router;
