import { Router } from 'express';
import { createHash } from 'node:crypto';
import { rateLimit } from '../middleware/rateLimit.js';
import { exportAll, serializeExport } from '../services/backup.js';

const router = Router();

// The presented key is checked first, so a wrong guess is a cheap 403 that never
// touches the limit. The ten-an-hour limit is then counted against a hash of the key
// itself, not the IP: the API sits behind a shared proxy address, so a per-IP bucket
// would be one bucket for every caller and a wrong-key spammer could block the real
// backup. The real key gets its own bucket.
const exportPerKey = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 10,
  key: (r) =>
    `backup:${createHash('sha256').update(String(r.headers['x-cron-key'] || '')).digest('hex').slice(0, 16)}`,
  message: 'طلبات نسخ احتياطي كثيرة، حاول بعد ساعة',
});

// Full export of every collection. Only the dedicated backup key can call it
// (BACKUP_SECRET). The reminder key (CRON_SECRET) must not authorize this route.
function requireBackupKey(req, res, next) {
  const key = (process.env.BACKUP_SECRET || '').trim();
  const header = String(req.headers['x-cron-key'] || '').trim();
  if (!key || !header || header !== key) return res.status(403).json({ message: 'ليس لديك صلاحية' });
  next();
}

router.get('/export', requireBackupKey, exportPerKey, async (req, res) => {
  try {
    const data = await exportAll();
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.send(serializeExport(data));
  } catch (e) {
    res.status(500).json({ message: 'backup failed' });
  }
});

export default router;
