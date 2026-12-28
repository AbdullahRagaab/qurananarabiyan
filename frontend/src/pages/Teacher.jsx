import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import Tabs from '../components/Tabs';
import SessionList from '../components/SessionList';
import { askConfirm } from '../components/Confirm';
import useAttendance from '../components/useAttendance';
import SessionForm from '../components/SessionForm';
import SessionEdit from '../components/SessionEdit';
import { DateFields } from '../components/DateTimeFields';
import Reminders from '../components/Reminders';
import Report from '../components/Report';
import NotifyCard from '../components/NotifyCard';
import Account from '../components/Account';
import TeacherSubscriptions from '../components/TeacherSubscriptions';
import Memorization, { useSurahs } from '../components/Memorization';
import StudentFile from '../components/StudentFile';
import { progressTypeAr, todayLocal } from '../helpers';

function MySessions() {
  const [sessions, setSessions] = useState([]);
  const [error, setError] = useState('');
  const [edit, setEdit] = useState(null);

  const load = useCallback(() => {
    api('/api/sessions').then((d) => setSessions(d.sessions)).catch((e) => setError(e.message));
  }, []);
  useEffect(load, [load]);

  // His own classes only: the server hands a teacher his classes and his students.
  const att = useAttendance(sessions);

  // Cancelling cannot be undone from this screen, so it asks first.
  async function cancelSession(s) {
    const ok = await askConfirm({
      message: 'سيتم إلغاء الحصة. لا يمكن التراجع عن الإلغاء بعد تنفيذه.',
      danger: true,
      confirmLabel: 'إلغاء الحصة',
      cancelLabel: 'تراجع',
    });
    if (ok) await setStatus(s._id, 'cancelled');
  }

  async function setStatus(id, status) {
    try {
      await api(`/api/sessions/${id}`, { method: 'PATCH', body: { status } });
      load();
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <div>
      <SessionForm isAdmin={false} onCreated={load} />
      {error && <div className="error">{error}</div>}
      {att.error && <div className="error">{att.error}</div>}
      <h3>حصصي</h3>
      <SessionList
        sessions={sessions}
        attendance={{ rosterOf: att.rosterOf, marks: att.marks, onMark: att.mark, busyKey: att.busyKey }}
        actions={(s) => (
          <>
            {s.status === 'scheduled' && <button className="btn small" onClick={() => setEdit(s)}>تعديل</button>}
            {s.status === 'scheduled' && <button className="btn small" onClick={() => setStatus(s._id, 'done')}>تمت</button>}
            {s.status === 'scheduled' && <button className="btn small danger" onClick={() => cancelSession(s)}>إلغاء</button>}
          </>
        )}
      />
      {edit && <SessionEdit session={edit} onClose={() => setEdit(null)} onSaved={load} />}
    </div>
  );
}

// Every student at a glance: how much is memorized and what is waiting for review today,
// the most overdue student first. Tapping a student opens their tracker.
function ReviewOverview({ onPick, version }) {
  const [rows, setRows] = useState([]);

  useEffect(() => {
    api('/api/memorization/overview').then((d) => setRows(d.students || [])).catch(() => {});
  }, [version]);

  const withWork = rows.filter((r) => r.due > 0);
  if (!rows.length) return null;

  return (
    <div className="card" data-testid="review-overview">
      <h3>مراجعة اليوم عند الطلاب</h3>
      {withWork.length === 0 ? (
        <p className="muted">لا توجد سور مستحقة للمراجعة اليوم.</p>
      ) : (
        <div className="list">
          {withWork.map((r) => (
            <div className="row-card" key={r.student._id} data-student={r.student.name}>
              <div className="row-main">
                <strong>{r.student.name}</strong>
                <span className="muted">
                  {r.due} سورة للمراجعة{r.overdue ? ` - ${r.overdue} متأخرة` : ''} · محفوظ {r.memorized} · قيد الحفظ {r.learning}
                </span>
                <span className="muted">
                  {r.reviewToday.map((i) => i.name + (i.overdueDays > 0 ? ` (متأخرة ${i.overdueDays} يومًا)` : '')).join('، ')}
                </span>
              </div>
              <div className="row-side">
                <button className="btn small" onClick={() => onPick(r.student)}>فتح</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Students() {
  const [students, setStudents] = useState([]);
  const surahs = useSurahs();
  const [target, setTarget] = useState(null);
  const [memoFor, setMemoFor] = useState(null);
  const [form, setForm] = useState({ date: todayLocal(), type: 'hifz', surah: '', pages: '', fromAyah: '', toAyah: '', grade: '', notes: '' });
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [memoVersion, setMemoVersion] = useState(0);
  const [fileFor, setFileFor] = useState(null);

  useEffect(() => {
    api('/api/users?role=student').then((d) => setStudents(d.users)).catch((e) => setError(e.message));
  }, []);

  function set(k) {
    return (e) => setForm({ ...form, [k]: e.target.value });
  }

  async function submit(e) {
    e.preventDefault();
    setError('');
    setMsg('');
    try {
      await api('/api/progress', {
        method: 'POST',
        body: {
          studentId: target._id,
          date: form.date,
          type: form.type,
          surahNo: form.surah ? Number(form.surah) : null,
          pages: form.pages === '' ? null : Number(form.pages),
          fromAyah: form.fromAyah ? Number(form.fromAyah) : null,
          toAyah: form.toAyah ? Number(form.toAyah) : null,
          grade: form.grade ? Number(form.grade) : null,
          notes: form.notes,
        },
      });
      setMsg(`تم تسجيل المتابعة لـ ${target.name}`);
      setMemoVersion((v) => v + 1);
      setForm({ ...form, surah: '', pages: '', fromAyah: '', toAyah: '', grade: '', notes: '' });
      setTarget(null);
    } catch (err) {
      setError(err.message);
    }
  }

  const needle = q.trim().toLowerCase();
  const shown = needle
    ? students.filter((s) => `${s.name} ${s.phone || ''} ${s.email || ''}`.toLowerCase().includes(needle))
    : students;

  return (
    <div>
      <ReviewOverview version={memoVersion} onPick={(st) => { setMemoFor(st); setTarget(null); setMsg(''); setError(''); }} />
      {students.length > 3 && (
        <input
          className="quran-search"
          placeholder="ابحث عن طالب بالاسم أو الرقم"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      )}
      <div className="list">
        {shown.map((s) => (
          <div className="card row-card" key={s._id}>
            <div className="row-main">
              <strong>{s.name}</strong>
              <span className="muted" dir="ltr">{s.phone || s.email}</span>
            </div>
            <div className="row-side wrap">
              <button className="btn small primary" onClick={() => { setTarget(s); setMemoFor(null); setFileFor(null); setMsg(''); setError(''); }}>تقرير الحصة</button>
              <button className="btn small" onClick={() => { setMemoFor(s); setTarget(null); setFileFor(null); setMsg(''); }}>الحفظ والمراجعة</button>
              <button className="btn small" onClick={() => { setFileFor(s); setTarget(null); setMemoFor(null); setMsg(''); setError(''); }}>ملف الطالب</button>
            </div>
          </div>
        ))}
        {!students.length && (
          <div className="card empty-state">
            <p className="muted">لم تُسند إليك حصص بطلاب بعد. عندما تُضاف حصة باسمك ويُحدد طلابها، سيظهرون هنا.</p>
          </div>
        )}
        {students.length > 0 && !shown.length && <p className="muted">لا توجد نتائج مطابقة.</p>}
      </div>

      {fileFor && (
        <div style={{ marginTop: 10 }}>
          <StudentFile student={fileFor} onClose={() => setFileFor(null)} />
        </div>
      )}

      {target && (
        <form className="card form-card" onSubmit={submit}>
          <h3>تقرير حصة {target.name}</h3>
          <div className="grid2">
            <label>التاريخ
              <DateFields value={form.date} onChange={(v) => setForm({ ...form, date: v })} required />
            </label>
            <label>النوع
              <select value={form.type} onChange={set('type')}>
                {Object.entries(progressTypeAr).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>
            <label>السورة
              <select value={form.surah} onChange={set('surah')}>
                <option value="">بدون</option>
                {surahs.map((x) => <option key={x.i} value={x.i}>{x.i}. {x.name}</option>)}
              </select>
            </label>
            <label>عدد الصفحات
              <input type="number" min="0" max="604" step="0.5" value={form.pages} onChange={set('pages')} placeholder="مثال: 2" />
            </label>
            <label>التقييم (من 10)
              <input type="number" min="1" max="10" value={form.grade} onChange={set('grade')} />
            </label>
            <label>من آية
              <input type="number" min="1" value={form.fromAyah} onChange={set('fromAyah')} />
            </label>
            <label>إلى آية
              <input type="number" min="1" value={form.toAyah} onChange={set('toAyah')} />
            </label>
          </div>
          <label>ملاحظات
            <input value={form.notes} onChange={set('notes')} />
          </label>
          {error && <div className="error">{error}</div>}
          <div className="btn-row">
            <button className="btn primary">حفظ</button>
            <button type="button" className="btn ghost" onClick={() => setTarget(null)}>إلغاء</button>
          </div>
        </form>
      )}
      {memoFor && (
        <div>
          <h3>{memoFor.name} <button className="btn small ghost" onClick={() => setMemoFor(null)}>إغلاق</button></h3>
          <Memorization key={memoFor._id} studentId={memoFor._id} canEdit onChanged={() => setMemoVersion((v) => v + 1)} />
        </div>
      )}
      {msg && <div className="success">{msg}</div>}
    </div>
  );
}

export default function Teacher() {
  return (
    <Tabs tabs={[
      { label: 'حصصي', content: <MySessions /> },
      { label: 'الطلاب', content: <Students /> },
      { label: 'الاشتراكات', content: <TeacherSubscriptions /> },
      { label: 'تذكراتي', content: <Reminders /> },
      { label: 'التقارير', content: <Report fixedStudentId={null} /> },
      { label: 'الإشعارات', content: <NotifyCard /> },
      { label: 'حسابي', content: <Account /> },
    ]} />
  );
}
