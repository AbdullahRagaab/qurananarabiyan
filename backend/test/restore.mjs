// Restore test: takes a real export, restores it into a temporary database, and checks
// that the data comes back identical, ObjectIds and dates included. It never touches the
// live database: both sides are throwaway in-memory MongoDB servers.
import { MongoMemoryServer } from 'mongodb-memory-server';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import zlib from 'node:zlib';
import mongoose from 'mongoose';
import { exportAll, serializeExport } from '../src/services/backup.js';

const ObjectId = mongoose.Types.ObjectId;
let failures = 0;
const check = (ok, label) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}`);
  if (!ok) failures += 1;
};

const source = await MongoMemoryServer.create();
const target = await MongoMemoryServer.create();
const sourceUri = source.getUri('quran_academy');
const targetUri = target.getUri('restore_test');

// 1. Seed a source database with the kinds of values a real one holds.
await mongoose.connect(sourceUri, { serverSelectionTimeoutMS: 15000 });
const db = mongoose.connection.db;
const userId = new ObjectId();
const sessionId = new ObjectId();
await db.collection('users').insertMany([
  { _id: userId, name: 'طالب تجربة', email: 'student@test.local', role: 'student', createdAt: new Date('2026-12-01T09:00:00Z'), lastSeen: new Date('2026-12-05T18:30:00Z'), tokens: 3 },
  { _id: new ObjectId(), name: 'معلم تجربة', email: 'teacher@test.local', role: 'teacher', createdAt: new Date('2026-11-20T07:15:00Z'), teacherOf: [userId] },
]);
await db.collection('sessions').insertMany([
  { _id: sessionId, student: userId, startsAt: new Date('2026-12-08T16:00:00Z'), note: 'حصة مراجعة' },
]);
await db.collection('subscriptions').insertOne({
  _id: new ObjectId(), student: userId, month: '2026-12', amount: 600, paidAt: new Date('2026-12-02T11:45:00Z'), receiptPublicId: 'quran-academy/receipts/x',
});
const expected = {
  users: await db.collection('users').countDocuments(),
  sessions: await db.collection('sessions').countDocuments(),
  subscriptions: await db.collection('subscriptions').countDocuments(),
};

// 2. Export it the same way the backup route does, as .json and .json.gz.
const exported = await exportAll();
const json = serializeExport(exported);
fs.writeFileSync('/tmp/qa-restore-test.json', json);
fs.writeFileSync('/tmp/qa-restore-test.json.gz', zlib.gzipSync(json, { level: 9 }));
await mongoose.disconnect();
check(json.includes('$oid') && json.includes('$date'), 'النسخة بتحفظ أنواع البيانات (ObjectId والتواريخ)');

// 3. Restore the gzipped file into the temporary target database.
const run = (args, env = {}) =>
  spawnSync('node', ['scripts/restore.mjs', ...args], {
    env: { ...process.env, MONGO_URI: '', ...env },
    encoding: 'utf8',
  });

const restored = run(['--file', '/tmp/qa-restore-test.json.gz', '--uri', targetUri, '--drop']);
console.log(restored.stdout.trim());
if (restored.status !== 0) console.log(restored.stderr.trim());
check(restored.status === 0, 'الاسترجاع اشتغل من غير أخطاء');

// 4. Read the target back and compare.
const back = mongoose.createConnection(targetUri, { serverSelectionTimeoutMS: 15000 });
await back.asPromise();
const bdb = back.db;
const got = {
  users: await bdb.collection('users').countDocuments(),
  sessions: await bdb.collection('sessions').countDocuments(),
  subscriptions: await bdb.collection('subscriptions').countDocuments(),
};
check(JSON.stringify(got) === JSON.stringify(expected), `العدد زي ما هو (${JSON.stringify(got)})`);

const u = await bdb.collection('users').findOne({ _id: userId });
check(!!u, 'المستند رجع بنفس الـ_id');
check(u && u._id instanceof ObjectId, 'الـ_id رجع ObjectId مش نص');
check(u && u.createdAt instanceof Date, 'التواريخ رجعت Date مش نص');
check(u && u.name === 'طالب تجربة', 'النص العربي رجع زي ما هو');
check(u && u.lastSeen instanceof Date && u.lastSeen.toISOString() === '2026-12-05T18:30:00.000Z', 'قيمة التاريخ نفسه ما اتغيرتش');
const t = await bdb.collection('users').findOne({ email: 'teacher@test.local' });
check(t && Array.isArray(t.teacherOf) && t.teacherOf[0] instanceof ObjectId, 'المصفوفات جوه المستند رجعت بأنواعها');

// 5. A plain .json file works too.
const plain = run(['--file', '/tmp/qa-restore-test.json', '--uri', targetUri, '--drop']);
check(plain.status === 0, 'الاسترجاع من ملف .json من غير ضغط شغال');

// 6. An old plain-JSON backup is refused unless the caller insists.
const legacy = JSON.parse(json);
legacy.format = undefined;
fs.writeFileSync('/tmp/qa-restore-legacy.json', JSON.stringify(legacy));
const old = run(['--file', '/tmp/qa-restore-legacy.json', '--uri', targetUri, '--drop']);
check(old.status === 4, 'نسخة قديمة بصيغة JSON عادي بتترفض من غير --allow-old-format');
fs.rmSync('/tmp/qa-restore-legacy.json', { force: true });

// 7. The guard: the same host and database as the app's own MONGO_URI is refused.
const blocked = run(['--file', '/tmp/qa-restore-test.json', '--uri', sourceUri, '--drop'], { MONGO_URI: sourceUri });
check(blocked.status === 3, 'الاسترجاع على داتابيز السيرفر نفسه مرفوض');
check((await bdb.collection('users').countDocuments()) === expected.users, 'الداتابيز المصدر ما اتلمستش');

await back.close();
await source.stop();
await target.stop();
fs.rmSync('/tmp/qa-restore-test.json', { force: true });
fs.rmSync('/tmp/qa-restore-test.json.gz', { force: true });
console.log(failures ? `\n${failures} فشل` : '\nكله تمام');
process.exit(failures ? 1 : 0);
