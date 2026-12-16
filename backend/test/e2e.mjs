import { MongoMemoryServer } from 'mongodb-memory-server';
import { spawn, execFileSync } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';


const mongo = await MongoMemoryServer.create();
const uri = mongo.getUri('quran_academy');
const PORT = 5055;
const BASE = `http://127.0.0.1:${PORT}`;

const png = execFileSync('python3', ['-c', `
from PIL import Image, ImageDraw
im = Image.new('RGB', (600, 800), 'white')
d = ImageDraw.Draw(im)
d.rectangle([40,40,560,200], fill='#d1fae5')
d.text((60,90), 'Vodafone Cash Transfer 500 EGP', fill='black')
im.save('/tmp/receipt.png')
import base64
print(base64.b64encode(open('/tmp/receipt.png','rb').read()).decode())
`]).toString().trim();
const dataUrl = 'data:image/png;base64,' + png;

const env = {
  ...process.env,
  PORT: String(PORT),
  MONGO_URI: uri,
  JWT_SECRET: 'test-secret-123',
  ADMIN_EMAIL: 'admin@test.local',
  ADMIN_PASSWORD: 'adminpass1',
  ADMIN_NAME: 'Admin Test',
  CORS_ORIGINS: 'http://localhost:5173',
  // Throwaway VAPID keys generated for this test file only. No deployment uses them.
  VAPID_PUBLIC_KEY: 'BCBmJeNysbq33q4JKJuGjgLAQrAmqT435RmUBC2RGaEjE8VOLXzyDlQWT9G6cUvWiz-zeD1bmR84ZGLAUMqW11A',
  VAPID_PRIVATE_KEY: 'rbqGHdTmeD4wwriH2PFXqwTmchjoAiW1V4uor8Q2X-g',
  VAPID_SUBJECT: 'mailto:test@test.local',
  PUBLIC_SITE_URL: 'http://localhost:5173',
  APP_TIMEZONE: 'Africa/Cairo',
  REMINDER_HOURS: '24',
};

const srv = spawn('node', ['src/index.js'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
let log = '';
srv.stdout.on('data', (d) => (log += d));
srv.stderr.on('data', (d) => (log += d));

const results = [];
function check(name, cond, extra = '') {
  results.push({ name, ok: !!cond, extra });
  console.log(`${cond ? 'PASS' : 'FAIL'} - ${name}${extra ? ' :: ' + extra : ''}`);
}

async function req(path, { method = 'GET', body, token, headers = {} } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

try {
  for (let i = 0; i < 60; i++) {
    try { const h = await req('/api/health'); if (h.data.ok) break; } catch {}
    await sleep(500);
  }
  const health = await req('/api/health');
  check('health', health.data.ok === true, JSON.stringify(health.data));

  const cfg = await req('/api/config');
  check('config: plan prices + push key + meet video', !!cfg.data.planPrices && !!cfg.data.pushPublicKey && cfg.data.video?.provider === 'meet', JSON.stringify(cfg.data.video));

  const adminLogin = await req('/api/auth/login', { method: 'POST', body: { email: 'admin@test.local', password: 'adminpass1' } });
  check('admin seeded + login', adminLogin.status === 200 && !!adminLogin.data.token, adminLogin.data.message || '');
  const adminToken = adminLogin.data.token;

  const reg = await req('/api/auth/register', { method: 'POST', body: { name: 'Newcomer', email: 'newcomer@test.local', password: 'pass1234', phone: '01055556666', age: 12, quranLevel: 'beginner', heardFrom: 'friend', notes: 'hello' } });
  check('register creates a pending account with no token', reg.status === 201 && reg.data.pending === true && !reg.data.token, JSON.stringify(reg.data));
  const noAnswers = await req('/api/auth/register', { method: 'POST', body: { name: 'No Answers', email: 'noanswers@test.local', password: 'pass1234' } });
  check('registration needs age, level and how they heard', noAnswers.status === 400, String(noAnswers.status));
  const dupReg = await req('/api/auth/register', { method: 'POST', body: { name: 'Newcomer', email: 'newcomer@test.local', password: 'pass1234', age: 12, quranLevel: 'beginner', heardFrom: 'x' } });
  check('duplicate registration rejected', dupReg.status === 409, String(dupReg.status));
  const pendLogin = await req('/api/auth/login', { method: 'POST', body: { email: 'newcomer@test.local', password: 'pass1234' } });
  check('pending student cannot log in', pendLogin.status === 403 && pendLogin.data.code === 'pending_approval' && !pendLogin.data.token, JSON.stringify(pendLogin.data));
  const pendList = await req('/api/users?approval=pending', { token: adminToken });
  const pendUser = (pendList.data.users || []).find((u) => u.email === 'newcomer@test.local');
  check('admin sees the pending request', !!pendUser, JSON.stringify((pendList.data.users || []).map((u) => u.email)));
  const reg2 = await req('/api/auth/register', { method: 'POST', body: { name: 'Turned Down', email: 'rejectme@test.local', password: 'pass1234', age: 30, quranLevel: 'advanced', heardFrom: 'ad' } });
  const pend2 = ((await req('/api/users?approval=pending', { token: adminToken })).data.users || []).find((u) => u.email === 'rejectme@test.local');
  const pendFull = (pendList.data.users || []).find((u) => u.email === 'newcomer@test.local');
  check('admin sees registration answers', pendFull?.age === 12 && pendFull?.quranLevel === 'beginner' && pendFull?.heardFrom === 'friend' && pendFull?.regNotes === 'hello', JSON.stringify(pendFull));
  const dash = await req('/api/dashboard', { token: adminToken });
  check('admin dashboard loads with counts', dash.status === 200 && dash.data.requests?.pending >= 2 && dash.data.people?.students >= 0 && Array.isArray(dash.data.classes?.upcoming), JSON.stringify(dash.data).slice(0, 200));
  const rejRes = await req('/api/users/' + pend2._id, { method: 'PATCH', token: adminToken, body: { approval: 'rejected' } });
  const rejLogin = await req('/api/auth/login', { method: 'POST', body: { email: 'rejectme@test.local', password: 'pass1234' } });
  check('rejected student cannot log in', rejRes.status === 200 && rejLogin.status === 403 && rejLogin.data.code === 'rejected', JSON.stringify(rejLogin.data));
  const approve = await req('/api/users/' + pendUser._id, { method: 'PATCH', token: adminToken, body: { approval: 'approved' } });
  const okLogin = await req('/api/auth/login', { method: 'POST', body: { email: 'newcomer@test.local', password: 'pass1234' } });
  check('approved student can log in', approve.status === 200 && okLogin.status === 200 && !!okLogin.data.token, JSON.stringify(okLogin.data));
  const dashDenied = await req('/api/dashboard', { token: okLogin.data.token });
  check('dashboard is admin only', dashDenied.status === 403, String(dashDenied.status));
  const badApproval = await req('/api/users/' + pendUser._id, { method: 'PATCH', token: okLogin.data.token, body: { approval: 'approved' } });
  check('student cannot approve anyone', badApproval.status === 403, String(badApproval.status));
  const s1 = await req('/api/users', { method: 'POST', token: adminToken, body: { name: 'Student One', email: 'student1@test.local', password: 'pass1234', role: 'student', phone: '01000000001' } });
  check('admin creates student', s1.status === 201, s1.data.message || '');
  const student = await req('/api/auth/login', { method: 'POST', body: { email: 'student1@test.local', password: 'pass1234' } });
  const studentToken = student.data.token;

  const teacher = await req('/api/users', { method: 'POST', token: adminToken, body: { name: 'Teacher One', email: 'teacher1@test.local', password: 'pass1234', role: 'teacher', phone: '01000000002' } });
  check('admin creates teacher', teacher.status === 201, teacher.data.message || '');

  const session = await req('/api/sessions', { method: 'POST', token: adminToken, body: { title: 'Hifz Al-Mulk', date: new Date().toISOString().slice(0, 10), time: '20:00', durationMin: 60 } });
  check('session created without external link', session.status === 201, session.data.message || '');
  check('session without a link is allowed', session.data.session?.meetingLink === '', JSON.stringify({ link: session.data.session?.meetingLink }));
  const meetSession = await req('/api/sessions', { method: 'POST', token: adminToken, body: { title: 'Meet class', date: new Date().toISOString().slice(0, 10), time: '18:00', meetingLink: 'https://meet.google.com/abc-defg-hij' } });
  check('session stores the Google Meet link', meetSession.status === 201 && meetSession.data.session?.meetingLink === 'https://meet.google.com/abc-defg-hij', meetSession.data.message || '');
  const badLink = await req('/api/sessions', { method: 'POST', token: adminToken, body: { title: 'Bad link', date: new Date().toISOString().slice(0, 10), time: '19:00', meetingLink: 'javascript:alert(1)' } });
  check('bad meeting link rejected', badLink.status === 400, String(badLink.status));

  const setPlans = await req('/api/settings/plans', { method: 'PUT', token: adminToken, body: { planPrices: { 'monthly': 500, 'quarterly': 1400 } } });
  check('admin sets plan prices', setPlans.status === 200 && setPlans.data.planPrices.monthly === 500, JSON.stringify(setPlans.data));

  const sub = await req('/api/subscriptions', { method: 'POST', token: studentToken, body: { month: new Date().toISOString().slice(0, 7), plan: 'monthly', amount: 500, method: 'vodafone_cash', screenshot: dataUrl, senderNumber: '01099998888', paidAt: '2026-12-03T13:20', reference: '998877' } });
  check('subscription submitted', sub.status === 201, sub.data.message || '');
  check('amount matches plan price', sub.data.subscription?.amountMatches === true, JSON.stringify({ expected: sub.data.subscription?.expectedAmount }));
  const storedSafely = sub.data.subscription?.hasReceipt === true && sub.data.subscription?.screenshot === undefined;
  check('receipt stored behind the API (cloudinary id, or inline fallback)', storedSafely, `uploaded=${sub.data.uploaded} skipped=${sub.data.uploadSkipped}`);

  await req('/api/users', { method: 'POST', token: adminToken, body: { name: 'Student Two', email: 'student2@test.local', password: 'pass1234', role: 'student' } });
  const student2 = await req('/api/auth/login', { method: 'POST', body: { email: 'student2@test.local', password: 'pass1234' } });
  const sub2 = await req('/api/subscriptions', { method: 'POST', token: student2.data.token, body: { month: new Date().toISOString().slice(0, 7), plan: 'monthly', amount: 300, method: 'instapay', screenshot: dataUrl, senderNumber: '01011112222' } });
  check('mismatch detected (300 vs 500)', sub2.data.subscription?.amountMatches === false, JSON.stringify({ expected: sub2.data.subscription?.expectedAmount }));

  const list = await req('/api/subscriptions?status=pending', { token: adminToken });
  check('admin pending list + prices', list.data.subscriptions?.length === 2 && list.data.planPrices?.monthly === 500, `n=${list.data.subscriptions?.length}`);

  const confirm = await req(`/api/subscriptions/${sub.data.subscription._id}`, { method: 'PATCH', token: adminToken, body: { status: 'confirmed', adminNote: 'ok' } });
  check('admin confirms', confirm.status === 200 && confirm.data.subscription.status === 'confirmed', confirm.data.message || '');

  // Class access: unassigned class hidden, assigned class only after a confirmed subscription.
  const today = new Date().toISOString().slice(0, 10);
  const assigned = await req('/api/sessions', { method: 'POST', token: adminToken, body: { title: 'Assigned class', date: today, time: '21:00', meetingLink: 'https://meet.google.com/zzz-zzzz-zzz', studentIds: [s1.data.user._id] } });
  const s2List = await req('/api/sessions', { token: student2.data.token });
  check('unpaid student sees no classes (locked)', s2List.data.locked === true && s2List.data.sessions.length === 0, JSON.stringify({ locked: s2List.data.locked }));
  const s1List = await req('/api/sessions', { token: studentToken });
  const titles = (s1List.data.sessions || []).map((x) => x.title);
  check('paid student sees the assigned class', titles.includes('Assigned class'), JSON.stringify(titles));
  check('a class created for everyone is visible to paid students', titles.includes('Hifz Al-Mulk') && titles.includes('Meet class'), JSON.stringify(titles));
  check('unpaid student still sees nothing', s2List.data.sessions.length === 0, JSON.stringify(s2List.data.sessions.length));
  const rej = await req(`/api/subscriptions/${sub2.data.subscription._id}`, { method: 'PATCH', token: adminToken, body: { status: 'rejected', adminNote: 'x' } });
  const s2List2 = await req('/api/sessions', { token: student2.data.token });
  check('rejected subscription stays locked', s2List2.data.locked === true, String(rej.status));

  // ---- Fees: who paid this month, who has not, and reminders for late payers ----
  const fees = await req('/api/subscriptions/overview', { token: adminToken });
  check('fees overview groups the month', fees.data.totals.paid === 1 && fees.data.totals.unpaid >= 1, JSON.stringify(fees.data.totals));
  check('a confirmed student is not asked for money', !fees.data.unpaid.some((u) => String(u._id) === String(student.data.user.id)), JSON.stringify(fees.data.unpaid.map((u) => u.name)));
  const unpaidRow = fees.data.unpaid.find((u) => String(u._id) === String(student2.data.user.id));
  check('a student with a rejected transfer counts as unpaid', !!unpaidRow && unpaidRow.rejected === true, JSON.stringify(unpaidRow));
  const remindOne = await req('/api/subscriptions/remind', { method: 'POST', token: adminToken, body: { studentId: student2.data.user.id } });
  check('admin can remind one late student', remindOne.data.ok === true && remindOne.data.targeted === 1, JSON.stringify(remindOne.data));
  const fees2 = await req('/api/subscriptions/overview', { token: adminToken });
  const remindedRow = fees2.data.unpaid.find((u) => String(u._id) === String(student2.data.user.id));
  check('the reminder is recorded on the student', !!remindedRow?.lastRemindedAt, JSON.stringify(remindedRow));
  const remindForbidden = await req('/api/subscriptions/remind', { method: 'POST', token: studentToken, body: { all: true } });
  check('a student cannot send fee reminders', remindForbidden.status === 403, String(remindForbidden.status));
  const runFees = await req('/api/reminders/run', { method: 'POST', token: adminToken, body: {} });
  check('the reminder tick checks the unpaid students', runFees.data.feeChecked >= 1, JSON.stringify({ c: runFees.data.feeChecked, s: runFees.data.feeSent }));
  check('a student reminded just now is skipped by the automatic pass', runFees.data.feeSkipped >= 1, JSON.stringify({ skipped: runFees.data.feeSkipped }));
  // Login rate limit: repeated wrong passwords get blocked.
  let last = 0;
  for (let i = 0; i < 12; i++) last = (await req('/api/auth/login', { method: 'POST', body: { email: 'ratelimit@test.local', password: 'wrongpass' + i } })).status;
  check('login rate limit kicks in (429)', last === 429, String(last));

  // Receipt privacy: only the owning student and the admin can read a transfer screenshot.
  const subId = sub.data.subscription._id;
  const rawShot = await fetch(`${BASE}/api/subscriptions/${subId}/receipt`, { headers: { Authorization: `Bearer ${studentToken}` }, redirect: 'manual' });
  check('owner can read own receipt', rawShot.status === 200 || rawShot.status === 302, `status=${rawShot.status} type=${rawShot.headers.get('content-type')}`);
  const adminShot = await fetch(`${BASE}/api/subscriptions/${subId}/receipt`, { headers: { Authorization: `Bearer ${adminToken}` }, redirect: 'manual' });
  check('admin can read receipt', adminShot.status === 200 || adminShot.status === 302, `status=${adminShot.status}`);
  const otherShot = await fetch(`${BASE}/api/subscriptions/${subId}/receipt`, { headers: { Authorization: `Bearer ${student2.data.token}` }, redirect: 'manual' });
  check('another student is refused the receipt', otherShot.status === 403, `status=${otherShot.status}`);
  const anonShot = await fetch(`${BASE}/api/subscriptions/${subId}/receipt`, { redirect: 'manual' });
  check('anonymous is refused the receipt', anonShot.status === 401, `status=${anonShot.status}`);
  const listLeak = await req('/api/subscriptions', { token: adminToken });
  const firstSub = listLeak.data.subscriptions?.[0] || {};
  check('list never exposes receipt bytes or public url', firstSub.screenshot === undefined && firstSub.screenshotUrl === undefined && firstSub.receiptPublicId === undefined && firstSub.hasReceipt === true, JSON.stringify(Object.keys(firstSub)));

  const pushSub = await req('/api/notifications/subscribe', { method: 'POST', token: studentToken, body: { subscription: { endpoint: 'https://example.invalid/push/1', keys: { p256dh: 'x'.repeat(20), auth: 'y'.repeat(10) } } } });
  check('push subscription stored', pushSub.status === 201 && pushSub.data.devices === 1, JSON.stringify(pushSub.data));

  const me = await req('/api/notifications/me', { token: studentToken });
  check('notification settings', me.data.devices === 1 && me.data.pushConfigured === true, JSON.stringify(me.data));
  check('the device is recorded with the current push key', me.data.keyMismatch === false, JSON.stringify(me.data));
  execFileSync('node', ['-e', `import('mongoose').then(async m=>{await m.default.connect(${JSON.stringify(uri)});await m.default.connection.collection('pushsubscriptions').updateOne({user:new m.default.Types.ObjectId(${JSON.stringify(String(student.data.user.id))})},{$set:{keyId:'oldkey0000000000'}});process.exit(0)})`]);
  const meStale = await req('/api/notifications/me', { token: studentToken });
  check('a device from an older push key is flagged so the app subscribes again', meStale.data.keyMismatch === true, JSON.stringify(meStale.data));
  const resub = await req('/api/notifications/subscribe', { method: 'POST', token: studentToken, body: { subscription: { endpoint: 'https://example.invalid/push/1', keys: { p256dh: 'x'.repeat(20), auth: 'y'.repeat(10) } } } });
  const meFixed = await req('/api/notifications/me', { token: studentToken });
  check('subscribing again clears the flag', resub.status === 201 && meFixed.data.keyMismatch === false && meFixed.data.devices === 1, JSON.stringify(meFixed.data));

  const test = await req('/api/notifications/test', { method: 'POST', token: studentToken });
  check('test notification is push only', test.data.ok === true && test.data.result.pushFailed === 1 && test.data.result.email === undefined, JSON.stringify(test.data.result));
  const notifMe = await req('/api/notifications/me', { token: studentToken });
  check('notification settings expose no email channel', notifMe.data.emailNotifications === undefined && notifMe.data.mailConfigured === undefined && notifMe.data.devices === 1, JSON.stringify(notifMe.data));
  const cfg2 = await req('/api/config');
  check('config no longer advertises email', cfg2.data.mailConfigured === undefined, Object.keys(cfg2.data).join(','));

  const run = await req('/api/reminders/run', { method: 'POST', token: adminToken, body: {} });
  check('reminder run works', run.data.ok === true, JSON.stringify({ sent: run.data.sent, checked: run.data.checked }));

  const upcoming = await req('/api/reminders/upcoming', { token: adminToken });
  check('upcoming reminders endpoint', Array.isArray(upcoming.data.sessions), `n=${upcoming.data.sessions?.length}`);

  const report = await req(`/api/reports/monthly?studentId=${student.data.user.id}&month=${new Date().toISOString().slice(0, 7)}`, { token: adminToken });
  check('monthly report still works', report.status === 200 && report.data.report?.subscription?.status === 'confirmed', report.data.message || '');

  // ---- Parent report: one ready WhatsApp message per student, nothing auto-sent ----
  const pm = new Date().toISOString().slice(0, 7);
  const beforeGuardian = await req(`/api/reports/parent-overview?month=${pm}`, { token: adminToken });
  const beforeRow = (beforeGuardian.data.students || []).find((r) => String(r._id) === String(student.data.user.id));
  check('no guardian number means no WhatsApp target, even with a student phone', beforeRow && beforeRow.phone === '01000000001' && beforeRow.waPhone === '', JSON.stringify({ phone: beforeRow?.phone, wa: beforeRow?.waPhone }));
  const setGuardian = await req('/api/users/' + student.data.user.id, { method: 'PATCH', token: adminToken, body: { guardianPhone: '01098765432' } });
  check('admin can set a guardian phone', setGuardian.status === 200 && setGuardian.data.user.guardianPhone === '01098765432', String(setGuardian.status));
  const parents = await req(`/api/reports/parent-overview?month=${pm}`, { token: adminToken });
  const pRow = (parents.data.students || []).find((r) => String(r._id) === String(student.data.user.id));
  check('parent overview lists students', parents.status === 200 && !!pRow, `status=${parents.status} n=${parents.data.students?.length}`);
  check('guardian number becomes a wa.me number', pRow && pRow.waPhone === '201098765432', pRow && pRow.waPhone);
  check('the message is written and ready', pRow && pRow.text.includes(pRow.name) && pRow.text.includes('أكاديمية القرآن'), pRow && pRow.text.slice(0, 40));
  check('the message carries the attendance numbers', pRow && pRow.text.includes(`حضر ${pRow.stats.attended} من ${pRow.stats.sessionsTotal}`), pRow && `attended=${pRow.stats.attended}/${pRow.stats.sessionsTotal}`);
  const badMonth = await req('/api/reports/parent-overview?month=xx', { token: adminToken });
  check('parent overview rejects a bad month', badMonth.status === 400, String(badMonth.status));
  const parentAsStudent = await req(`/api/reports/parent-overview?month=${pm}`, { token: studentToken });
  check('a student cannot read parent reports', parentAsStudent.status === 403, String(parentAsStudent.status));
  const tTok = (await req('/api/auth/login', { method: 'POST', body: { email: 'teacher1@test.local', password: 'pass1234' } })).data.token;
  const parentAsTeacher = await req(`/api/reports/parent-overview?month=${pm}`, { token: tTok });
  check('a teacher cannot read parent reports', parentAsTeacher.status === 403, String(parentAsTeacher.status));

  const forbidden = await req('/api/reminders/run', { method: 'POST', token: studentToken, body: {} });
  check('student cannot trigger reminders', forbidden.status === 403, String(forbidden.status));

  const cron = await req('/api/reminders/run', { method: 'POST', body: {}, headers: { 'x-cron-key': 'wrong' } });
  check('bad cron key rejected', cron.status === 401 || cron.status === 403, String(cron.status));

  // ---- Teacher bio + photo set by the admin ----
  const tId = teacher.data.user._id;
  const tinyPhoto = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAA==';
  const setBio = await req('/api/users/' + tId, { method: 'PATCH', token: adminToken, body: { bio: 'يدرّس التجويد والقراءات' } });
  check('admin can set a teacher bio', setBio.status === 200 && setBio.data.user.bio === 'يدرّس التجويد والقراءات', String(setBio.status));
  const adminSetPhoto = await req('/api/users/' + tId, { method: 'PATCH', token: adminToken, body: { photo: tinyPhoto } });
  check('admin can set a teacher photo', adminSetPhoto.status === 200 && adminSetPhoto.data.user.photo === tinyPhoto, String(adminSetPhoto.status));
  const adminBadPhoto = await req('/api/users/' + tId, { method: 'PATCH', token: adminToken, body: { photo: 'not-an-image' } });
  check('a non-image photo is rejected', adminBadPhoto.status === 400, String(adminBadPhoto.status));
  const adminClearPhoto = await req('/api/users/' + tId, { method: 'PATCH', token: adminToken, body: { photo: '' } });
  check('admin can clear a teacher photo', adminClearPhoto.status === 200 && adminClearPhoto.data.user.photo === '', String(adminClearPhoto.status));
  const pub = await req('/api/teachers');
  check('anyone can read the teacher profiles', pub.status === 200 && Array.isArray(pub.data.teachers), String(pub.status));
  check('a public profile carries no email', (pub.data.teachers || []).every((t) => !('email' in t)), '');
  check('the public profile has the photo and bio', (pub.data.teachers || []).some((t) => t.bio === 'يدرّس التجويد والقراءات'), '');
  check('test teachers stay off the public page', (pub.data.teachers || []).every((t) => !/TEST|تجرب/i.test(t.name)), JSON.stringify((pub.data.teachers || []).map((t) => t.name)));
  await req('/api/users/' + student.data.user.id, { method: 'PATCH', token: adminToken, body: { teacherId: tId } });
  const stuLogin = await req('/api/auth/login', { method: 'POST', body: { email: 'student1@test.local', password: 'pass1234' } });
  check('the student sees his teacher profile at login', stuLogin.data.user?.teacherInfo?.name === 'Teacher One' && stuLogin.data.user.teacherInfo.bio === 'يدرّس التجويد والقراءات', JSON.stringify(stuLogin.data.user?.teacherInfo || null));
  const meBio = await req('/api/auth/me', { token: (await req('/api/auth/login', { method: 'POST', body: { email: 'teacher1@test.local', password: 'pass1234' } })).data.token });
  check('the teacher sees his own bio', meBio.status === 200 && meBio.data.user.bio === 'يدرّس التجويد والقراءات', meBio.data.user?.bio || '');
  const bioVisible = await req('/api/users?role=teacher', { token: adminToken });
  check('the bio comes back in the teacher list', (bioVisible.data.users || []).some((u) => u.bio === 'يدرّس التجويد والقراءات'), '');
  const tTok2 = (await req('/api/auth/login', { method: 'POST', body: { email: 'teacher1@test.local', password: 'pass1234' } })).data.token;
  const teacherBioEdit = await req('/api/users/' + tId, { method: 'PATCH', token: tTok2, body: { bio: 'x' } });
  check('a teacher cannot edit profiles', teacherBioEdit.status === 403, String(teacherBioEdit.status));

  // ---- Progress reports + memorization tracker ----
  const tLogin = await req('/api/auth/login', { method: 'POST', body: { email: 'teacher1@test.local', password: 'pass1234' } });
  const teacherToken = tLogin.data.token;
  const sid = student.data.user.id;
  const pr = await req('/api/progress', { method: 'POST', token: teacherToken, body: { studentId: sid, date: today, type: 'hifz', surahNo: 67, pages: 2, grade: 9, notes: 'ممتاز' } });
  check('teacher records class report with pages', pr.status === 201 && pr.data.progress.pages === 2 && pr.data.progress.surah === 'الملك', JSON.stringify(pr.data.progress || pr.data));
  const bad = await req('/api/progress', { method: 'POST', token: teacherToken, body: { studentId: sid, date: today, type: 'hifz', pages: 9999 } });
  check('absurd page count rejected', bad.status === 400, String(bad.status));
  await sleep(300);
  const m1 = await req(`/api/memorization?studentId=${sid}`, { token: teacherToken });
  check('hifz entry puts surah in tracker as learning', m1.data.items?.length === 1 && m1.data.items[0].status === 'learning', JSON.stringify(m1.data.summary));
  const set = await req('/api/memorization/67', { method: 'PUT', token: teacherToken, body: { studentId: sid, status: 'memorized' } });
  check('teacher marks surah memorized', set.status === 200 && set.data.item.status === 'memorized' && set.data.item.due === false, JSON.stringify(set.data.item));
  const sSet = await req('/api/memorization/67', { method: 'PUT', token: studentToken, body: { status: 'none' } });
  check('student cannot edit tracker', sSet.status === 403, String(sSet.status));
  const rev = await req('/api/progress', { method: 'POST', token: teacherToken, body: { studentId: sid, date: today, type: 'revision', surahNo: 1, pages: 0.5 } });
  const m2 = await req('/api/memorization', { token: studentToken });
  check('student sees own tracker; revision entry adds memorized surah', rev.status === 201 && m2.data.items.length === 2 && m2.data.summary.memorized === 2, JSON.stringify(m2.data.summary));
  const other = await req(`/api/memorization?studentId=${sid}`, { token: student2.data.token });
  check('another student only sees own (empty) tracker', other.data.items.length === 0, JSON.stringify(other.data.summary));
  const sum = await req('/api/progress/summary', { token: studentToken });
  check('summary totals pages memorized', sum.data.summary.totalPages === 2 && sum.data.summary.memorized === 2 && sum.data.summary.reports === 2, JSON.stringify(sum.data.summary));
  // make surah 67 overdue by back-dating, then the reminder tick must pick the student up (paid + overdue)
  execFileSync('node', ['-e', `import('mongoose').then(async m=>{await m.default.connect(${JSON.stringify(uri)});await m.default.connection.collection('surahmemos').updateOne({surah:67},{$set:{lastRevisedAt:'2020-01-01',memorizedAt:'2020-01-01'}});process.exit(0)})`]);
  const m3 = await req(`/api/memorization?studentId=${sid}`, { token: teacherToken });
  check('overdue memorized surah is flagged due', m3.data.summary.due === 1 && m3.data.items.find((i) => i.surah === 67).due === true, JSON.stringify(m3.data.summary));
  const run2 = await req('/api/reminders/run', { method: 'POST', token: adminToken, body: {} });
  check('reminder run includes revision digest for the student', run2.data.ok && run2.data.revisionChecked === 1, JSON.stringify({ c: run2.data.revisionChecked, s: run2.data.revisionSent }));
  check('an old review sends the overdue alert, not the plain reminder', run2.data.alerts?.[0]?.late === true && run2.data.alerts[0].overdueDays > 0, JSON.stringify(run2.data.alerts));
  const rt = await req('/api/memorization', { token: studentToken });
  check('what to review today lists the overdue surah first', rt.data.reviewToday?.length === 1 && rt.data.reviewToday[0].surah === 67 && rt.data.reviewToday[0].overdueDays > 0, JSON.stringify(rt.data.reviewToday));
  check('summary counts the overdue review', rt.data.summary.due === 1 && rt.data.summary.overdue === 1, JSON.stringify(rt.data.summary));
  const ov = await req('/api/memorization/overview', { token: teacherToken });
  const ovRow = (ov.data.students || []).find((r) => String(r.student._id) === String(sid));
  check('the teacher overview shows each student memorized and due counts', !!ovRow && ovRow.memorized === 2 && ovRow.due === 1 && ovRow.oldestOverdueDays > 0, JSON.stringify(ovRow));
  check('the most overdue student is listed first', String(ov.data.students?.[0]?.student?._id) === String(sid), JSON.stringify(ov.data.students?.map((r) => r.student.name)));
  const ovForbidden = await req('/api/memorization/overview', { token: studentToken });
  check('a student cannot read the class overview', ovForbidden.status === 403, String(ovForbidden.status));
  const done = await req('/api/memorization/67/revised', { method: 'POST', token: studentToken, body: {} });
  check('student taps revised: no longer due', done.status === 200 && done.data.item.due === false, JSON.stringify(done.data.item));
  const rt2 = await req('/api/memorization', { token: studentToken });
  check('reviewing clears the surah from the today list', rt2.data.reviewToday.length === 0 && rt2.data.summary.overdue === 0, JSON.stringify(rt2.data.summary));

  // ---- One reminder per channel (no duplicate email/push for the same class) ----
  const soon = new Date(Date.now() + 3600 * 1000);
  const soonDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(soon);
  const soonTime = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(soon);
  const remindSession = await req('/api/sessions', {
    method: 'POST',
    token: adminToken,
    body: { title: 'TEST تذكير واحد فقط', date: soonDate, time: soonTime, studentIds: [s1.data.user._id] },
  });
  check('reminder test session created', remindSession.status === 201, remindSession.data.message || '');
  const run3 = await req('/api/reminders/run', { method: 'POST', token: adminToken, body: {} });
  const logRows = JSON.parse(
    execFileSync('node', ['-e', `import('mongoose').then(async m=>{await m.default.connect(${JSON.stringify(uri)});const rows=await m.default.connection.collection('reminderlogs').find({}).toArray();console.log(JSON.stringify(rows.map(r=>({session:String(r.session),channel:r.channel}))));process.exit(0)})`]).toString()
  );
  const forSession = logRows.filter((r) => r.session === String(remindSession.data.session._id));
  check('one reminder per student per class (not two)', run3.data.ok === true && forSession.length === 1, `rows=${JSON.stringify(forSession)}`);
  check('reminders use push only, never email', forSession.every((r) => r.channel === 'push') && !logRows.some((r) => r.channel === 'email'), JSON.stringify([...new Set(logRows.map((r) => r.channel))]));

  // ---- A class created for everyone (no students picked) reminds every subscribed student ----
  const soon2 = new Date(Date.now() + 2 * 3600 * 1000);
  const soon2Date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(soon2);
  const soon2Time = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(soon2);
  const allSession = await req('/api/sessions', {
    method: 'POST',
    token: adminToken,
    body: { title: 'TEST حصة لكل الطلاب', date: soon2Date, time: soon2Time, studentIds: [] },
  });
  check('class for everyone created with no students picked', allSession.status === 201 && allSession.data.session?.students?.length === 0, JSON.stringify(allSession.data.session?.students));
  const run4 = await req('/api/reminders/run', { method: 'POST', token: adminToken, body: {} });
  const allId = String(allSession.data.session._id);
  const rows4 = JSON.parse(
    execFileSync('node', ['-e', `import('mongoose').then(async m=>{await m.default.connect(${JSON.stringify(uri)});const rows=await m.default.connection.collection('reminderlogs').find({session:new m.default.Types.ObjectId(${JSON.stringify(allId)})}).toArray();console.log(JSON.stringify(rows.map(r=>({user:String(r.user),channel:r.channel}))));process.exit(0)})`]).toString()
  );
  check('class for everyone reminds the subscribed student', run4.data.ok === true && rows4.some((r) => r.user === String(sid)), `rows=${JSON.stringify(rows4)}`);
  check('class for everyone skips the unpaid student', !rows4.some((r) => r.user === String(student2.data.user.id)), `rows=${JSON.stringify(rows4)}`);
  const up4 = await req('/api/reminders/upcoming', { token: adminToken });
  const up4row = (up4.data.sessions || []).find((x) => String(x._id) === allId);
  check('the admin reminder list shows the class for everyone', !!up4row && up4row.minutesUntil > 0, JSON.stringify(up4row?.reminders));

  // ---- A rejected transfer can be sent again ----
  const resubmit = await req('/api/subscriptions', {
    method: 'POST',
    token: student2.data.token,
    body: { month: new Date().toISOString().slice(0, 7), plan: 'monthly', amount: 500, method: 'instapay', screenshot: dataUrl, senderNumber: '01011112222', reference: 'new' },
  });
  check('rejected month can be sent again', resubmit.status === 200 && resubmit.data.resubmitted === true && resubmit.data.subscription.status === 'pending', JSON.stringify({ status: resubmit.status, s: resubmit.data.subscription?.status }));
  check('resubmitted transfer is compared with the plan price again', resubmit.data.subscription?.amountMatches === true, JSON.stringify({ expected: resubmit.data.subscription?.expectedAmount }));
  const duplicate = await req('/api/subscriptions', {
    method: 'POST',
    token: student2.data.token,
    body: { month: new Date().toISOString().slice(0, 7), plan: 'monthly', amount: 500, method: 'instapay', screenshot: dataUrl },
  });
  check('a pending month cannot be sent twice', duplicate.status === 409, String(duplicate.status));
  const badAmount = await req('/api/subscriptions', {
    method: 'POST',
    token: student2.data.token,
    body: { month: '2026-13', plan: 'monthly', amount: 'abc', method: 'instapay', screenshot: dataUrl },
  });
  check('bad month or amount rejected', badAmount.status === 400, String(badAmount.status));

  // ---- A user can change their own password ----
  const wrongPwd = await req('/api/auth/password', { method: 'POST', token: student2.data.token, body: { currentPassword: 'nope', newPassword: 'newpass99' } });
  check('password change needs the current password', wrongPwd.status === 400, String(wrongPwd.status));
  const shortPwd = await req('/api/auth/password', { method: 'POST', token: student2.data.token, body: { currentPassword: 'pass1234', newPassword: '123' } });
  check('short new password rejected', shortPwd.status === 400, String(shortPwd.status));
  const pwd = await req('/api/auth/password', { method: 'POST', token: student2.data.token, body: { currentPassword: 'pass1234', newPassword: 'newpass99' } });
  check('user changes own password', pwd.status === 200 && pwd.data.ok === true, JSON.stringify(pwd.data));
  const oldLogin = await req('/api/auth/login', { method: 'POST', body: { email: 'student2@test.local', password: 'pass1234' } });
  check('old password stops working', oldLogin.status === 401, String(oldLogin.status));
  const newLogin = await req('/api/auth/login', { method: 'POST', body: { email: 'student2@test.local', password: 'newpass99' } });
  check('new password works', newLogin.status === 200 && !!newLogin.data.token, JSON.stringify(newLogin.data.message || ''));

  // ---- Input checks that used to slip through ----
  const badDate = await req('/api/progress', { method: 'POST', token: teacherToken, body: { studentId: sid, date: 'اليوم', type: 'hifz' } });
  check('progress entry with a bad date rejected', badDate.status === 400, String(badDate.status));
  const badStatus = await req(`/api/sessions/${remindSession.data.session._id}`, { method: 'PATCH', token: adminToken, body: { status: 'whatever' } });
  check('session with an unknown status rejected', badStatus.status === 400, String(badStatus.status));
  const badEmail = await req('/api/users', { method: 'POST', token: adminToken, body: { name: 'Bad Mail', email: 'not-an-email', password: 'pass1234', role: 'student' } });
  check('account with an invalid email rejected', badEmail.status === 400, String(badEmail.status));

  // ---- A teacher does not see students who are still waiting for approval ----
  await req('/api/auth/register', { method: 'POST', body: { name: 'TEST بانتظار', email: 'waiting@test.local', password: 'pass1234', age: 20, quranLevel: 'beginner', heardFrom: 'test' } });
  const teacherList = await req('/api/users?role=student', { token: teacherToken });
  const listed = teacherList.data.users || [];
  const emails = listed.map((u) => u.email);
  const names = listed.map((u) => u.name);
  check('teacher list hides pending students', !names.some((n) => /بانتظار/.test(n)) && names.length > 0, JSON.stringify(names));
  check('teacher list carries no e-mails or guardian numbers', emails.every((e) => !e) && listed.every((u) => u.guardianPhone === undefined), JSON.stringify(emails));

  // ---- Teacher profile photo (teachers and admins only) ----
  const studentPhoto = await req('/api/users/me/photo', { method: 'POST', token: studentToken, body: { photo: dataUrl } });
  check('a student cannot set a profile photo', studentPhoto.status === 403, String(studentPhoto.status));
  const badPhoto = await req('/api/users/me/photo', { method: 'POST', token: teacherToken, body: { photo: 'not-an-image' } });
  check('a non-image photo is refused', badPhoto.status === 400, String(badPhoto.status));
  const setPhoto = await req('/api/users/me/photo', { method: 'POST', token: teacherToken, body: { photo: dataUrl } });
  check('teacher sets a profile photo', setPhoto.status === 200 && String(setPhoto.data.photoUrl || '').includes('/photo'), String(setPhoto.status));
  const meWithPhoto = await req('/api/auth/me', { token: teacherToken });
  const mePhotoUrl = meWithPhoto.data.user?.photoUrl || '';
  check('own photo comes back on /me as an absolute small URL', /^https?:\/\//.test(mePhotoUrl) && mePhotoUrl.includes('/photo'), mePhotoUrl);
  const photoRes = await fetch(mePhotoUrl.startsWith('http') ? mePhotoUrl : BASE + mePhotoUrl);
  check('the photo URL serves the image with a long cache', photoRes.status === 200 && /^image\/(png|jpeg|webp)/.test(photoRes.headers.get('content-type') || '') && /immutable/.test(photoRes.headers.get('cache-control') || ''), `${photoRes.status} ${photoRes.headers.get('content-type')} ${photoRes.headers.get('cache-control')}`);
  const teachersForStudent = await req('/api/users?role=teacher', { token: studentToken });
  const t1 = (teachersForStudent.data.users || []).find((u) => u.name === 'Teacher One');
  check('student sees the teacher photo in the teacher list', t1 && String(t1.photoUrl || '').includes('/photo'), String(t1?.photoUrl || ''));
  check('the teacher list carries no e-mails for a student', (teachersForStudent.data.users || []).every((u) => !u.email), JSON.stringify((teachersForStudent.data.users || []).map((u) => u.email)));
  const delPhoto = await req('/api/users/me/photo', { method: 'DELETE', token: teacherToken });
  check('teacher removes the photo', delPhoto.status === 200 && delPhoto.data.ok === true, String(delPhoto.status));
  // ---- A teacher only reads his own students ----
  const t2 = await req('/api/users', { method: 'POST', token: adminToken, body: { name: 'Teacher Two', email: 'teacher2@test.local', password: 'pass1234', role: 'teacher' } });
  const t2Id = t2.data.user?._id;
  const s3 = await req('/api/users', { method: 'POST', token: adminToken, body: { name: 'Student Three', email: 'student3@test.local', password: 'pass1234', role: 'student', teacherId: t2Id } });
  const s3Id = s3.data.user?._id;
  const foreignSummary = await req(`/api/progress/summary?studentId=${s3Id}`, { token: teacherToken });
  check('teacher cannot read another teacher student progress', foreignSummary.status === 403, String(foreignSummary.status));
  const foreignReport = await req(`/api/reports/monthly?studentId=${s3Id}&month=${new Date().toISOString().slice(0, 7)}`, { token: teacherToken });
  check('teacher cannot read another teacher student report', foreignReport.status === 403, String(foreignReport.status));
  const ownSummary = await req(`/api/progress/summary?studentId=${sid}`, { token: teacherToken });
  check('teacher still reads his own student', ownSummary.status === 200, String(ownSummary.status));

  // ---- Receipts: the bytes are checked, not the label ----
  const s4 = await req('/api/users', { method: 'POST', token: adminToken, body: { name: 'Student Four', email: 'student4@test.local', password: 'pass1234', role: 'student', teacherId: t2Id } });
  const s4Login = await req('/api/auth/login', { method: 'POST', body: { email: 'student4@test.local', password: 'pass1234' } });
  const svgShot = 'data:image/svg+xml;base64,' + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>').toString('base64');
  const svgSub = await req('/api/subscriptions', { method: 'POST', token: s4Login.data.token, body: { month: '2026-05', plan: 'monthly', amount: 300, method: 'instapay', screenshot: svgShot } });
  check('an SVG receipt is refused', svgSub.status === 400, String(svgSub.status));
  const fakeJpg = 'data:image/jpeg;base64,' + Buffer.from('this is not an image at all').toString('base64');
  const fakeSub = await req('/api/subscriptions', { method: 'POST', token: s4Login.data.token, body: { month: '2026-05', plan: 'monthly', amount: 300, method: 'instapay', screenshot: fakeJpg } });
  check('a renamed text file is refused as a receipt', fakeSub.status === 400, String(fakeSub.status));
  const realSub = await req('/api/subscriptions', { method: 'POST', token: s4Login.data.token, body: { month: '2026-05', plan: 'monthly', amount: 300, method: 'instapay', screenshot: dataUrl } });
  check('a real PNG receipt is accepted', realSub.status === 201 || realSub.status === 200, String(realSub.status));

  // ---- Logout kills the token on the server ----
  const s5 = await req('/api/users', { method: 'POST', token: adminToken, body: { name: 'Student Five', email: 'student5@test.local', password: 'pass1234', role: 'student', teacherId: t2Id } });
  const s5Login = await req('/api/auth/login', { method: 'POST', body: { email: 'student5@test.local', password: 'pass1234' } });
  const s5Token = s5Login.data.token;
  const beforeOut = await req('/api/auth/me', { token: s5Token });
  const out = await req('/api/auth/logout', { method: 'POST', token: s5Token });
  const afterOut = await req('/api/auth/me', { token: s5Token });
  check('logout revokes the token server side', beforeOut.status === 200 && out.status === 200 && afterOut.status === 401, `${beforeOut.status}/${out.status}/${afterOut.status}`);

  // ---- Five wrong passwords lock the account in the database ----
  await req('/api/users', { method: 'POST', token: adminToken, body: { name: 'Lock Me', email: 'lockme@test.local', password: 'pass1234', role: 'student', teacherId: t2Id } });
  const attempts = [];
  for (let i = 0; i < 5; i += 1) {
    attempts.push((await req('/api/auth/login', { method: 'POST', body: { email: 'lockme@test.local', password: 'wrongpass' } })).status);
  }
  const locked = await req('/api/auth/login', { method: 'POST', body: { email: 'lockme@test.local', password: 'pass1234' } });
  check('five wrong passwords lock the account', attempts.slice(0, 4).every((c) => c === 401) && attempts[4] === 403 && locked.status === 403 && locked.data.code === 'locked', `${attempts.join(',')} then ${locked.status}`);

  // ---- Forgot password: request, admin queue, temporary password, forced change ----
  await req('/api/users', { method: 'POST', token: adminToken, body: { name: 'TEST نسي كلمة السر', email: 'resetme@test.local', password: 'pass1234', role: 'student', phone: '01099998888' } });
  const prResetMeLogin = await req('/api/auth/login', { method: 'POST', body: { email: 'resetme@test.local', password: 'pass1234' } });

  const prUnknownAsk = await req('/api/auth/reset-request', { method: 'POST', body: { identifier: 'nobody@test.local' } });
  const prRealAsk = await req('/api/auth/reset-request', { method: 'POST', body: { identifier: 'resetme@test.local' } });
  check('forgot-password answers the same for a real and an unknown account', prUnknownAsk.status === 200 && prRealAsk.status === 200 && prUnknownAsk.data.message === prRealAsk.data.message && /الإدارة/.test(prRealAsk.data.message || ''), JSON.stringify([prUnknownAsk.status, prRealAsk.status, prRealAsk.data.message]));
  const prAskByPhone = await req('/api/auth/reset-request', { method: 'POST', body: { identifier: '01099998888' } });
  check('a request can also be made with the phone number', prAskByPhone.status === 200 && prAskByPhone.data.message === prRealAsk.data.message, String(prAskByPhone.status));

  const prNotAdmin = await req('/api/password-resets', { token: teacherToken });
  check('only an admin sees the password queue', prNotAdmin.status === 403, String(prNotAdmin.status));
  const prQueue = await req('/api/password-resets', { token: adminToken });
  const prRows = prQueue.data.requests || [];
  const prMine = prRows.filter((r) => r.user && r.user.email === 'resetme@test.local');
  check('the request shows up for the admin with the person details', prQueue.status === 200 && prMine.length === 1 && prMine[0].user.name === 'TEST نسي كلمة السر' && prMine[0].user.role === 'student' && !!prMine[0].createdAt, JSON.stringify({ status: prQueue.status, count: prMine.length, name: prMine[0] && prMine[0].user.name }));
  check('an unknown account leaves no request behind', !prRows.some((r) => r.identifier === 'nobody@test.local'), '');

  const prApprove = await req(`/api/password-resets/${prMine[0]._id}/approve`, { method: 'POST', token: adminToken });
  const prTemp = prApprove.data.tempPassword;
  check('approving gives a temporary password once', prApprove.status === 200 && /^[a-z2-9]{5}-[a-z2-9]{5}$/.test(prTemp || '') && !!prApprove.data.handledAt, JSON.stringify({ status: prApprove.status, hasTemp: !!prTemp }));
  const prApproveAgain = await req(`/api/password-resets/${prMine[0]._id}/approve`, { method: 'POST', token: adminToken });
  check('the same request cannot be approved twice', prApproveAgain.status === 404, String(prApproveAgain.status));
  const prQueue2 = await req('/api/password-resets', { token: adminToken });
  check('an approved request leaves the queue', !(prQueue2.data.requests || []).some((r) => r._id === prMine[0]._id), '');

  const prTempLogin = await req('/api/auth/login', { method: 'POST', body: { email: 'resetme@test.local', password: prTemp } });
  check('the temporary password logs in and is flagged for change', prTempLogin.status === 200 && prTempLogin.data.user.mustChangePassword === true, JSON.stringify({ status: prTempLogin.status, flag: prTempLogin.data.user && prTempLogin.data.user.mustChangePassword }));
  const prBlocked = await req('/api/sessions', { token: prTempLogin.data.token });
  check('nothing else opens until the password is changed', prBlocked.status === 403 && prBlocked.data.code === 'password_change_required', `${prBlocked.status} ${prBlocked.data.code}`);
  const prDeadSession = await req('/api/sessions', { token: prResetMeLogin.data.token });
  check('the old session dies when a temporary password is issued', prDeadSession.status === 401, String(prDeadSession.status));
  const prChange = await req('/api/auth/password', { method: 'POST', token: prTempLogin.data.token, body: { newPassword: 'resetpass77' } });
  check('the temporary password is replaced without asking for the old one', prChange.status === 200 && !!prChange.data.token, String(prChange.status));
  const prAfterChange = await req('/api/sessions', { token: prChange.data.token });
  check('after the change the app works normally', prAfterChange.status === 200, String(prAfterChange.status));
  const prTempDead = await req('/api/auth/login', { method: 'POST', body: { email: 'resetme@test.local', password: prTemp } });
  check('the temporary password stops working after the change', prTempDead.status === 401, String(prTempDead.status));

  // ---- Dismissing a request leaves the account alone ----
  await req('/api/users', { method: 'POST', token: adminToken, body: { name: 'TEST طلب ملغي', email: 'dismissme@test.local', password: 'pass1234', role: 'student' } });
  await req('/api/auth/reset-request', { method: 'POST', body: { identifier: 'dismissme@test.local' } });
  const prQueue3 = await req('/api/password-resets', { token: adminToken });
  const prDRow = (prQueue3.data.requests || []).find((r) => r.user && r.user.email === 'dismissme@test.local');
  const prDismiss = await req(`/api/password-resets/${prDRow._id}/dismiss`, { method: 'POST', token: adminToken });
  const prQueue4 = await req('/api/password-resets', { token: adminToken });
  const prStillWorks = await req('/api/auth/login', { method: 'POST', body: { email: 'dismissme@test.local', password: 'pass1234' } });
  check('dismissing a request leaves the account alone', prDismiss.status === 200 && !(prQueue4.data.requests || []).some((r) => r.user && r.user.email === 'dismissme@test.local') && prStillWorks.status === 200, JSON.stringify({ dismiss: prDismiss.status, login: prStillWorks.status }));

  // ---- The request endpoint is rate limited ----
  const prBurst = [];
  for (let i = 0; i < 4; i++) prBurst.push((await req('/api/auth/reset-request', { method: 'POST', body: { identifier: `burst${i}@test.local` } })).status);
  check('too many reset requests from one device are stopped', prBurst.includes(429), prBurst.join(','));

  // ---- Admin passwords must be long ----
  const weakAdmin = await req('/api/users', { method: 'POST', token: adminToken, body: { name: 'Admin Two', email: 'admin2@test.local', password: 'short1234', role: 'admin' } });
  check('a short admin password is refused', weakAdmin.status === 400, String(weakAdmin.status));
} catch (e) {
  console.error('TEST ERROR', e);
} finally {
  srv.kill('SIGKILL');
  await mongo.stop();
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  if (failed.length) console.log('SERVER LOG (tail):\n' + log.split('\n').slice(-40).join('\n'));
  process.exit(failed.length ? 1 : 0);
}
