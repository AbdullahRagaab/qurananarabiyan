// A teacher builds his own classes and reads everything about his own students.
//
// This file covers the rule from one end to the other: a teacher creates a class for students
// he actually teaches (single and repeating), edits and cancels his own classes only, reads a
// student's progress, monthly report, subscription and attendance, and is refused the moment
// the class or the student is not his. The admin keeps every power he had.
import { MongoMemoryServer } from 'mongodb-memory-server';
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';

const mongo = await MongoMemoryServer.create();
const uri = mongo.getUri('quran_academy');
const PORT = 5056;
const BASE = `http://127.0.0.1:${PORT}`;

// A real 1x1 PNG: the API checks the bytes, not the label.
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

const env = {
  ...process.env,
  PORT: String(PORT),
  MONGO_URI: uri,
  JWT_SECRET: 'test-secret-teacher',
  ADMIN_EMAIL: 'admin@test.local',
  ADMIN_PASSWORD: 'adminpass1',
  ADMIN_NAME: 'Admin Test',
  CORS_ORIGINS: 'http://localhost:5173',
  PUBLIC_SITE_URL: 'http://localhost:5173',
  APP_TIMEZONE: 'Africa/Cairo',
};

const srv = spawn('node', ['src/index.js'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
let log = '';
srv.stdout.on('data', (d) => (log += d));
srv.stderr.on('data', (d) => (log += d));

const results = [];
function check(name, cond, extra = '') {
  results.push({ name, ok: !!cond });
  console.log(`${cond ? 'PASS' : 'FAIL'} - ${name}${extra ? ' :: ' + extra : ''}`);
}

async function req(path, { method = 'GET', body, token } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

const today = new Date().toISOString().slice(0, 10);
const month = today.slice(0, 7);
const dow = new Date(`${today}T00:00:00Z`).getUTCDay();

try {
  for (let i = 0; i < 60; i += 1) {
    try { const h = await req('/api/health'); if (h.data.ok) break; } catch { /* still booting */ }
    await sleep(500);
  }

  const adminToken = (await req('/api/auth/login', { method: 'POST', body: { email: 'admin@test.local', password: 'adminpass1' } })).data.token;
  check('admin can sign in', !!adminToken);

  const mkTeacher = async (name, email) => (await req('/api/users', {
    method: 'POST', token: adminToken, body: { name, email, password: 'pass1234', role: 'teacher' },
  })).data.user;
  const mkStudent = async (name, email, teacherId) => (await req('/api/users', {
    method: 'POST', token: adminToken, body: { name, email, password: 'pass1234', role: 'student', teacherId },
  })).data.user;

  const tA = await mkTeacher('Teacher A', 'ta@test.local');
  const tB = await mkTeacher('Teacher B', 'tb@test.local');
  const s1 = await mkStudent('Student One', 's1@test.local');
  const s2 = await mkStudent('Student Two', 's2@test.local', tB._id);
  check('admin creates two teachers and two students', !!tA && !!tB && !!s1 && !!s2);

  const login = async (email) => (await req('/api/auth/login', { method: 'POST', body: { email, password: 'pass1234' } })).data.token;
  const tAToken = await login('ta@test.local');
  const tBToken = await login('tb@test.local');

  // The admin sets up a class for Teacher A: from here on Student One is one of his students.
  const adminClass = await req('/api/sessions', {
    method: 'POST', token: adminToken,
    body: { title: 'Admin setup class', teacherId: tA._id, date: today, time: '16:00', studentIds: [s1._id] },
  });
  check('admin still creates a class for any teacher', adminClass.status === 201 && String(adminClass.data.session.teacher._id) === String(tA._id), String(adminClass.status));
  const bClass = await req('/api/sessions', {
    method: 'POST', token: adminToken,
    body: { title: 'Teacher B class', teacherId: tB._id, date: today, time: '17:00', studentIds: [s2._id] },
  });
  check('admin creates a class for the other teacher', bClass.status === 201, String(bClass.status));

  // ---- 1. The teacher's picker is his own students ----
  const mine = await req('/api/users?role=student', { token: tAToken });
  const mineNames = (mine.data.users || []).map((u) => u.name);
  check('the teacher is offered his roster student', mineNames.includes('Student One'), JSON.stringify(mineNames));
  check('the teacher is not offered another teacher student', !mineNames.includes('Student Two'), JSON.stringify(mineNames));

  // ---- 2. He creates his own class, single and repeating ----
  const own = await req('/api/sessions', {
    method: 'POST', token: tAToken,
    body: { title: 'My own class', date: today, time: '18:00', durationMin: 45, studentIds: [s1._id] },
  });
  check('teacher creates his own class', own.status === 201, own.data.message || String(own.status));
  check('the class is assigned to him automatically', own.data.session && String(own.data.session.teacher._id) === String(tA._id), JSON.stringify(own.data.session?.teacher));

  const foreign = await req('/api/sessions', {
    method: 'POST', token: tAToken,
    body: { title: 'Not my student', date: today, time: '19:00', studentIds: [s2._id] },
  });
  check('teacher cannot put another teacher student on a class', foreign.status === 403, String(foreign.status));

  const noStudents = await req('/api/sessions', { method: 'POST', token: tAToken, body: { title: 'Nobody', date: today, time: '19:30' } });
  check('a class still cannot be created with no students', noStudents.status === 400, String(noStudents.status));

  const repeat = await req('/api/sessions', {
    method: 'POST', token: tAToken,
    body: { title: 'Repeating class', date: today, time: '21:00', studentIds: [s1._id], repeat: { weekdays: [dow], weeks: 3 } },
  });
  check('teacher creates a repeating series', repeat.status === 201 && repeat.data.created === 3, JSON.stringify({ status: repeat.status, created: repeat.data.created, skipped: repeat.data.skipped }));
  check('every class in the series is his', (repeat.data.sessions || []).every((s) => String(s.teacher._id) === String(tA._id)), '');

  // ---- 3. Edit and cancel his own class only ----
  const edit = await req(`/api/sessions/${own.data.session._id}`, { method: 'PATCH', token: tAToken, body: { title: 'My own class (edited)', studentIds: [s1._id] } });
  check('teacher edits his own class', edit.status === 200 && edit.data.session.title === 'My own class (edited)', edit.data.message || String(edit.status));

  const editForeign = await req(`/api/sessions/${bClass.data.session._id}`, { method: 'PATCH', token: tAToken, body: { title: 'hijacked' } });
  check('teacher cannot edit another teacher class', editForeign.status === 403, String(editForeign.status));

  const addForeignStudent = await req(`/api/sessions/${own.data.session._id}`, { method: 'PATCH', token: tAToken, body: { studentIds: [s2._id] } });
  check('teacher cannot move another teacher student onto his class', addForeignStudent.status === 403, String(addForeignStudent.status));

  const cancel = await req(`/api/sessions/${own.data.session._id}`, { method: 'PATCH', token: tAToken, body: { status: 'cancelled' } });
  check('teacher cancels his own class', cancel.status === 200 && cancel.data.session.status === 'cancelled', String(cancel.status));

  const cancelForeign = await req(`/api/sessions/${bClass.data.session._id}`, { method: 'PATCH', token: tAToken, body: { status: 'cancelled' } });
  check('teacher cannot cancel another teacher class', cancelForeign.status === 403, String(cancelForeign.status));

  const del = await req(`/api/sessions/${own.data.session._id}`, { method: 'DELETE', token: tAToken });
  check('deleting a class stays admin only', del.status === 403, String(del.status));

  const list = await req('/api/sessions', { token: tAToken });
  const listTeacherIds = [...new Set((list.data.sessions || []).map((s) => String(s.teacher._id)))];
  check('his list holds his classes only', listTeacherIds.length === 1 && listTeacherIds[0] === String(tA._id), JSON.stringify(listTeacherIds));

  // ---- 4. Everything about his own students ----
  const report = await req('/api/progress', {
    method: 'POST', token: tAToken,
    body: { studentId: s1._id, date: today, type: 'hifz', surahNo: 67, pages: 2, grade: 9, notes: 'ممتاز' },
  });
  check('teacher records a class report for his student', report.status === 201, report.data.message || String(report.status));

  const reportForeign = await req('/api/progress', {
    method: 'POST', token: tAToken,
    body: { studentId: s2._id, date: today, type: 'hifz', pages: 1 },
  });
  check('teacher cannot record a report for another teacher student', reportForeign.status === 403, String(reportForeign.status));

  const sum = await req(`/api/progress/summary?studentId=${s1._id}`, { token: tAToken });
  check('teacher reads his student progress', sum.status === 200 && sum.data.summary.totalPages === 2, JSON.stringify(sum.data.summary || sum.status));
  const sumForeign = await req(`/api/progress/summary?studentId=${s2._id}`, { token: tAToken });
  check('teacher cannot read another teacher student progress', sumForeign.status === 403, String(sumForeign.status));

  const entries = await req(`/api/progress?studentId=${s1._id}`, { token: tAToken });
  check('teacher reads the reports he wrote', entries.status === 200 && (entries.data.progress || []).length === 1, String((entries.data.progress || []).length));

  const monthly = await req(`/api/reports/monthly?studentId=${s1._id}&month=${month}`, { token: tAToken });
  check('teacher reads his student monthly report', monthly.status === 200 && monthly.data.report.student.name === 'Student One', monthly.data.message || String(monthly.status));
  const monthlyForeign = await req(`/api/reports/monthly?studentId=${s2._id}&month=${month}`, { token: tAToken });
  check('teacher cannot read another teacher student report', monthlyForeign.status === 403, String(monthlyForeign.status));

  // Attendance, on his own class only.
  const mark = await req('/api/progress', {
    method: 'POST', token: tAToken,
    body: { studentId: s1._id, date: today, type: 'attendance', sessionId: adminClass.data.session._id, status: 'absent' },
  });
  check('teacher marks attendance on his own class', mark.status === 201 && mark.data.progress.status === 'absent', mark.data.message || String(mark.status));
  const markForeign = await req('/api/progress', {
    method: 'POST', token: tAToken,
    body: { studentId: s2._id, date: today, type: 'attendance', sessionId: bClass.data.session._id, status: 'present' },
  });
  check('teacher cannot mark attendance on another teacher class', markForeign.status === 403, String(markForeign.status));

  const marks = await req(`/api/progress/attendance?sessionIds=${adminClass.data.session._id},${bClass.data.session._id}&studentIds=${s1._id},${s2._id}`, { token: tAToken });
  const markStudents = [...new Set((marks.data.marks || []).map((m) => m.student))];
  check('the attendance list carries his students only', markStudents.length === 1 && markStudents[0] === String(s1._id), JSON.stringify(markStudents));

  // Subscriptions: the student picks his teacher, then sends the transfer.
  await req('/api/users/me/teacher', { method: 'PATCH', token: (await login('s1@test.local')), body: { teacherId: tA._id } });
  const sub1 = await req('/api/subscriptions', {
    method: 'POST', token: await login('s1@test.local'),
    body: { month, plan: 'monthly', amount: 500, method: 'vodafone_cash', screenshot: PNG, senderNumber: '01099998888' },
  });
  check('his student sends a subscription', sub1.status === 201, sub1.data.message || String(sub1.status));
  await req('/api/users/me/teacher', { method: 'PATCH', token: await login('s2@test.local'), body: { teacherId: tB._id } });
  const sub2 = await req('/api/subscriptions', {
    method: 'POST', token: await login('s2@test.local'),
    body: { month, plan: 'monthly', amount: 500, method: 'instapay', screenshot: PNG },
  });
  check('the other teacher student sends a subscription', sub2.status === 201, sub2.data.message || String(sub2.status));

  const subsMine = await req(`/api/subscriptions?studentId=${s1._id}`, { token: tAToken });
  check('teacher reads his student subscriptions', subsMine.status === 200 && (subsMine.data.subscriptions || []).length === 1 && subsMine.data.subscriptions[0].student.name === 'Student One', JSON.stringify((subsMine.data.subscriptions || []).map((s) => s.student?.name)));
  const subsForeign = await req(`/api/subscriptions?studentId=${s2._id}`, { token: tAToken });
  check('asking for another teacher student returns nothing', subsForeign.status === 200 && (subsForeign.data.subscriptions || []).length === 0, JSON.stringify((subsForeign.data.subscriptions || []).length));

  // ---- 5. The admin is unchanged ----
  const adminStudents = await req('/api/users?role=student', { token: adminToken });
  check('admin still sees every student', (adminStudents.data.users || []).length >= 2, String((adminStudents.data.users || []).length));
  const adminAnyClass = await req('/api/sessions', {
    method: 'POST', token: adminToken,
    body: { title: 'Admin class for anyone', date: today, time: '22:00', teacherId: tB._id, studentIds: [s1._id, s2._id] },
  });
  check('admin still builds a class for any teacher with any students', adminAnyClass.status === 201, adminAnyClass.data.message || String(adminAnyClass.status));
  const adminMoves = await req(`/api/sessions/${adminAnyClass.data.session._id}`, { method: 'PATCH', token: adminToken, body: { teacherId: tA._id } });
  check('admin still reassigns a class to another teacher', adminMoves.status === 200 && String(adminMoves.data.session.teacher._id) === String(tA._id), String(adminMoves.status));
  const adminSubs = await req(`/api/subscriptions?studentId=${s2._id}`, { token: adminToken });
  check('admin reads any student subscriptions', adminSubs.status === 200 && (adminSubs.data.subscriptions || []).length === 1, String((adminSubs.data.subscriptions || []).length));
} catch (e) {
  console.log('TEST ERROR', e);
} finally {
  const passed = results.filter((r) => r.ok).length;
  console.log(`\n${passed}/${results.length} passed`);
  srv.kill('SIGTERM');
  await mongo.stop();
  if (passed !== results.length) {
    console.log('SERVER LOG (tail):\n' + log.slice(-2000));
    process.exitCode = 1;
  }
}
