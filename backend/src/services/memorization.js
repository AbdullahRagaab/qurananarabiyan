import { readFileSync } from 'node:fs';
import SurahMemo from '../models/SurahMemo.js';
import User from '../models/User.js';
import { notifyUser, siteUrl } from './notify.js';
import { paidStudentIds } from './access.js';

export const SURAHS = JSON.parse(readFileSync(new URL('../helpers/surahs.json', import.meta.url), 'utf8'));
export const surahName = (n) => SURAHS.find((s) => s.i === n)?.name || String(n);

const TZ = process.env.APP_TIMEZONE || 'Africa/Cairo';
export function todayTz() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

export function revisionDays() {
  return Number(process.env.REVISION_DAYS || 14);
}

// How many days past its revision date a surah has to be before it counts as an old,
// overdue review worth its own alert (default: twice the revision interval).
export function overdueAlertDays() {
  return Number(process.env.OVERDUE_ALERT_DAYS || revisionDays());
}

function daysBetween(a, b) {
  return Math.floor((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
}

// The day the revision clock starts: the last revision, or the day it was memorized.
function sinceDate(memo, today) {
  return memo.lastRevisedAt || memo.memorizedAt || (memo.updatedAt ? new Date(memo.updatedAt).toISOString().slice(0, 10) : today);
}

// A memorized surah is due for revision when it was not revised for REVISION_DAYS days.
export function isDue(memo, today = todayTz(), days = revisionDays()) {
  if (memo.status !== 'memorized') return false;
  return daysBetween(sinceDate(memo, today), today) >= days;
}

// Days past the revision date (0 while it is not due yet).
export function overdueDays(memo, today = todayTz(), days = revisionDays()) {
  if (!isDue(memo, today, days)) return 0;
  return Math.max(0, daysBetween(sinceDate(memo, today), today) - days);
}

export function decorate(memo, today = todayTz()) {
  const days = revisionDays();
  return {
    surah: memo.surah,
    name: surahName(memo.surah),
    status: memo.status,
    memorizedAt: memo.memorizedAt,
    lastRevisedAt: memo.lastRevisedAt,
    daysSinceRevision: daysBetween(sinceDate(memo, today), today),
    due: isDue(memo, today, days),
    overdueDays: overdueDays(memo, today, days),
  };
}

// What this student should review today: the surahs that are due, the most overdue first.
export function reviewToday(memos, today = todayTz()) {
  return memos
    .map((m) => decorate(m, today))
    .filter((i) => i.due)
    .sort((a, b) => b.overdueDays - a.overdueDays || a.surah - b.surah)
    .map((i) => ({ surah: i.surah, name: i.name, overdueDays: i.overdueDays, lastRevisedAt: i.lastRevisedAt }));
}

// Called when the teacher records a progress entry that names a surah.
export async function applyProgressToMemo({ studentId, surahNo, type, date }) {
  if (!surahNo || surahNo < 1 || surahNo > 114) return;
  if (type === 'hifz') {
    await SurahMemo.findOneAndUpdate(
      { student: studentId, surah: surahNo },
      { $setOnInsert: { status: 'learning' } },
      { upsert: true }
    );
  } else if (type === 'revision') {
    const memo = await SurahMemo.findOne({ student: studentId, surah: surahNo });
    if (!memo) {
      await SurahMemo.create({ student: studentId, surah: surahNo, status: 'memorized', memorizedAt: date, lastRevisedAt: date });
    } else {
      if (memo.status !== 'memorized') {
        memo.status = 'memorized';
        memo.memorizedAt = memo.memorizedAt || date;
      }
      memo.lastRevisedAt = date;
      await memo.save();
    }
  }
}

// One digest per student, at most one every 3 days, listing the surahs that need revision.
export async function runRevisionTick({ force = false } = {}) {
  const out = { revisionChecked: 0, revisionSent: 0, alerts: [] };
  const today = todayTz();
  const paid = await paidStudentIds();
  const memos = await SurahMemo.find({ status: 'memorized', student: { $in: [...paid] } });
  const byStudent = new Map();
  for (const m of memos) {
    if (!isDue(m, today)) continue;
    const k = String(m.student);
    byStudent.set(k, [...(byStudent.get(k) || []), m]);
  }
  out.revisionChecked = byStudent.size;
  for (const [studentId, due] of byStudent) {
    const user = await User.findById(studentId);
    if (!user || !user.active) continue;
    const todayItems = reviewToday(due, today);
    const oldest = todayItems[0] || { overdueDays: 0 };
    // A review that is far past its date gets its own alert, and one every day until it is done.
    const late = oldest.overdueDays >= overdueAlertDays();
    const every = late ? 1 : 3;
    if (!force && user.revisionRemindedAt && daysBetween(user.revisionRemindedAt, today) < every) continue;
    const list = todayItems.slice(0, 5).map((i) => i.name).join('، ') + (todayItems.length > 5 ? ` و${todayItems.length - 5} أخرى` : '');
    const res = await notifyUser(user, {
      title: late ? 'مراجعة متأخرة للحفظ' : 'وقت مراجعة الحفظ',
      body: late
        ? `${oldest.name} متأخرة ${oldest.overdueDays} يومًا عن موعد مراجعتها. راجع: ${list}`
        : `تحتاج إلى مراجعة: ${list}`,
      url: '/',
      tag: late ? 'revision-late' : 'revision',
    });
    if (res.push > 0) {
      user.revisionRemindedAt = today;
      await user.save();
      out.revisionSent += 1;
    }
    // What the tick decided, so a run can be checked without reading a phone.
    out.alerts.push({ student: user.name, late, overdueDays: oldest.overdueDays, due: todayItems.length, sent: res.push });
  }
  return out;
}
