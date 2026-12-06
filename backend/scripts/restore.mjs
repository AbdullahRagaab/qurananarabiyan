// Restore a backup made by GET /api/backup/export into a database.
//
//   node scripts/restore.mjs --file quran-academy-backup-2026-12-07.json.gz \
//                            --uri "mongodb://127.0.0.1:27017/restore_test" --drop
//
// Rules that keep this safe:
//  - The target comes only from --uri. If it points at the same host and database as the
//    app's own MONGO_URI, the script refuses and stops, so a restore can never overwrite
//    the live database by accident.
//  - --drop empties every collection that exists in the backup before inserting, which is
//    what a clean restore needs. Without it, documents are added next to what is there.
//  - .gz files are read directly, no need to unpack them first.
//  - Indexes are not in the backup: Mongoose rebuilds them when the app starts.
import fs from 'node:fs';
import zlib from 'node:zlib';
import mongoose from 'mongoose';
import { parseExport } from '../src/services/backup.js';

function arg(name) {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? String(process.argv[i + 1] || '') : '';
}

function target(uri) {
  try {
    const u = new URL(uri);
    const db = (u.pathname || '').replace(/^\//, '') || 'test';
    return { host: u.host, db };
  } catch {
    return null;
  }
}

const file = arg('file');
const uri = arg('uri');
const drop = process.argv.includes('--drop');

if (!file || !uri) {
  console.error('usage: node scripts/restore.mjs --file <backup.json|backup.json.gz> --uri <mongodb://...> [--drop]');
  process.exit(2);
}

const live = process.env.MONGO_URI || process.env.MONGODB_URI || '';
const here = target(uri);
if (!here) {
  console.error('--uri مش رابط مونجو صالح');
  process.exit(2);
}
if (live) {
  const liveTarget = target(live);
  if (liveTarget && liveTarget.host === here.host && liveTarget.db === here.db) {
    console.error('مرفوض: الهدف هو نفس داتابيز السيرفر. الاسترجاع لازم يكون على داتابيز تانية.');
    process.exit(3);
  }
}
if (!fs.existsSync(file)) {
  console.error(`مفيش ملف بالمسار: ${file}`);
  process.exit(2);
}

const raw = fs.readFileSync(file);
const text = (file.endsWith('.gz') ? zlib.gunzipSync(raw) : raw).toString('utf8');
let data;
try {
  data = parseExport(text);
} catch (e) {
  console.error(e.message);
  process.exit(2);
}

// Backups made before 7 Dec 2026 are plain JSON: their ObjectIds and dates are text, so
// restoring one would leave ids and dates as strings. That needs an explicit flag.
const oldFormat = data.format !== 'ejson';
if (oldFormat && !process.argv.includes('--allow-old-format')) {
  console.error('الملف ده بنسخة قديمة (JSON عادي): الـ_id والتواريخ فيه نص، والاسترجاع بيهم هيبقى ناقص.');
  console.error('لو متأكد إنك عايزه، ضيف --allow-old-format. الأفضل تاخد نسخة جديدة بالصيغة الجديدة.');
  process.exit(4);
}

const names = Object.keys(data.collections);
if (!names.length) {
  console.error('النسخة فاضية، مش هستورد حاجة');
  process.exit(2);
}

await mongoose.connect(uri, { serverSelectionTimeoutMS: 15000 });
const db = mongoose.connection.db;
console.log(`استرجاع نسخة ${data.exportedAt || '(بدون تاريخ)'} إلى ${here.host}/${here.db}`);
let total = 0;
for (const name of names) {
  const docs = data.collections[name] || [];
  const col = db.collection(name);
  if (drop) await col.deleteMany({});
  let inserted = 0;
  for (let i = 0; i < docs.length; i += 500) {
    const batch = docs.slice(i, i + 500);
    if (!batch.length) continue;
    try {
      await col.insertMany(batch, { ordered: false });
      inserted += batch.length;
    } catch (e) {
      const wrote = e.result?.insertedCount ?? 0;
      inserted += wrote;
      const skipped = batch.length - wrote;
      if (skipped) console.log(`  ${name}: ${skipped} مستند موجود بالفعل واتخطى`);
    }
  }
  total += inserted;
  console.log(`  ${name}: ${inserted}/${docs.length}`);
}
console.log(`خلص: ${total} مستند في ${names.length} مجموعة`);
await mongoose.disconnect();
