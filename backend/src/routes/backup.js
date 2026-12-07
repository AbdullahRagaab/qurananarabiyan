import { Router } from 'express';
import { exportAll, serializeExport } from '../services/backup.js';

const router = Router();

// Full export of every collection. Only the dedicated backup key can call it
// (BACKUP_SECRET). The reminder key (CRON_SECRET) must not authorize this route.
router.get('/export', async (req, res) => {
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
