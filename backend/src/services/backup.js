import mongoose from 'mongoose';

const { BSON } = mongoose.mongo;

// The whole database as Extended JSON: ObjectIds stay ObjectIds and dates stay dates,
// so a restore gives back exactly what was saved. Plain JSON would turn both into
// strings, which quietly breaks date comparisons after a restore.
export async function exportAll() {
  const db = mongoose.connection.db;
  const cols = await db.listCollections({}, { nameOnly: true }).toArray();
  const out = { format: 'ejson', version: 1, exportedAt: new Date().toISOString(), collections: {} };
  for (const c of cols) {
    if (c.name.startsWith('system.')) continue;
    out.collections[c.name] = await db.collection(c.name).find({}).toArray();
  }
  return out;
}

export function serializeExport(data) {
  return BSON.EJSON.stringify(data, { relaxed: false });
}

// Refuses anything that is not one of our exports, so a wrong file fails loudly
// instead of restoring an empty database.
export function parseExport(text) {
  let data;
  try {
    data = BSON.EJSON.parse(text);
  } catch {
    throw new Error('الملف ليس ملف نسخة احتياطية صالحًا (EJSON)');
  }
  if (!data || typeof data !== 'object' || !data.collections || typeof data.collections !== 'object') {
    throw new Error('الملف ليس نسخة من /api/backup/export');
  }
  return data;
}
