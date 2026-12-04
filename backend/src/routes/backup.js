import { Router } from 'express';
import mongoose from 'mongoose';

const router = Router();

// Full JSON export of every collection. Only the dedicated backup key can call it
// (BACKUP_SECRET). The reminder key (CRON_SECRET) must not authorize this route.
router.get('/export', async (req, res) => {
  const key = (process.env.BACKUP_SECRET || '').trim();
  const header = String(req.headers['x-cron-key'] || '').trim();
  if (!key || !header || header !== key) return res.status(403).json({ message: 'ليس لديك صلاحية' });
  try {
    const db = mongoose.connection.db;
    const cols = await db.listCollections({}, { nameOnly: true }).toArray();
    const out = { exportedAt: new Date().toISOString(), collections: {} };
    for (const c of cols) {
      if (c.name.startsWith('system.')) continue;
      out.collections[c.name] = await db.collection(c.name).find({}).toArray();
    }
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.send(JSON.stringify(out));
  } catch (e) {
    res.status(500).json({ message: 'backup failed' });
  }
});

export default router;
