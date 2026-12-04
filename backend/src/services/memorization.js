import { readFileSync } from 'node:fs';
import SurahMemo from '../models/SurahMemo.js';
import User from '../models/User.js';
import { notifyUser, emailShell, siteUrl } from './notify.js';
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

function daysBetween(a, b) {
  return Math.floor((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
}

// A memorized surah is due for revision when it was not revised for REVISION_DAYS days
// (counted from the last revision, or from the day it was memorized).
export function isDue(memo, today = todayTz(), days = revisionDays()) {
  if (memo.status !== 'memorized') return false;
  const since = memo.lastRevisedAt || memo.memorizedAt || (memo.updatedAt ? new Date(memo.updatedAt).toISOString().slice(0, 10) : today);
  return daysBetween(since, today) >= days;
}

export function decorate(memo, today = todayTz()) {
  return {
    surah: memo.surah,
    name: surahName(memo.surah),
    status: memo.status,
    memorizedAt: memo.memorizedAt,
    lastRevisedAt: memo.lastRevisedAt,
    due: isDue(memo, today),
  };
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
  const out = { revisionChecked: 0, revisionSent: 0 };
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
    if (!force && user.revisionRemindedAt && daysBetween(user.revisionRemindedAt, today) < 3) continue;
    const names = due.sort((a, b) => a.surah - b.surah).map((m) => surahName(m.surah));
    const list = names.slice(0, 5).join('، ') + (names.length > 5 ? ` و${names.length - 5} أخرى` : '');
    const res = await notifyUser(user, {
      title: 'وقت مراجعة الحفظ',
      body: `تحتاج إلى مراجعة: ${list}`,
      url: '/',
      tag: 'revision',
      emailSubject: 'وقت مراجعة الحفظ',
      emailHtml: emailShell({
        title: 'وقت مراجعة الحفظ',
        intro: `السلام عليكم ${user.name}، هذه السور تحتاج إلى مراجعة: ${list}.`,
        ctaUrl: siteUrl('/'),
        ctaText: 'فتح متابعة الحفظ',
      }),
    });
    if (res.push > 0 || res.email === 'sent') {
      user.revisionRemindedAt = today;
      await user.save();
      out.revisionSent += 1;
    }
  }
  return out;
}
