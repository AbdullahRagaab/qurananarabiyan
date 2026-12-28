import { useEffect, useState } from 'react';
import { api, getCachedUser } from '../api';
import { DateFields, TimeFields } from './DateTimeFields';
import { isRosteredStudent, myTeacherId } from './useAttendance';

// Fix a class after it was created: its wording, its time, its Meet link, and who it is for.
export default function SessionEdit({ session, isAdmin, onClose, onSaved }) {
  const cached = getCachedUser();
  const me = (cached && (cached.user || cached)) || null;
  const myId = me ? String(me._id || me.id || '') : '';
  const [students, setStudents] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [selected, setSelected] = useState((session.students || []).map((x) => String(x._id || x)));
  const [form, setForm] = useState({
    title: session.title || '',
    date: session.date || '',
    time: session.time || '',
    durationMin: session.durationMin || 60,
    meetingLink: session.meetingLink || '',
    notes: session.notes || '',
    teacherId: String(session.teacher?._id || session.teacher || ''),
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const mine = myTeacherId();
    // The server already narrowed this list to the teacher's own students, so the form shows
    // exactly who he teaches instead of re-filtering by the teacher on the account.
    api('/api/users?role=student')
      .then((d) => setStudents((d.users || []).filter((u) => (mine ? isRosteredStudent(u) : u.active))))
      .catch(() => {});
    if (isAdmin) api('/api/users?role=teacher').then((d) => setTeachers((d.users || []).filter((t) => t.active))).catch(() => {});
  }, [isAdmin]);

  function set(k) {
    return (e) => setForm({ ...form, [k]: e.target.value });
  }

  function toggleStudent(id) {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function submit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const body = { ...form, durationMin: Number(form.durationMin) || 60, studentIds: selected };
      if (!isAdmin) delete body.teacherId;
      if (!body.teacherId) delete body.teacherId;
      await api(`/api/sessions/${session._id}`, { method: 'PATCH', body });
      onSaved && onSaved();
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <form className="modal" onSubmit={submit}>
        <div className="modal-head">
          <strong>تعديل الحصة</strong>
          <button type="button" className="btn small" onClick={onClose}>إغلاق</button>
        </div>
        <div className="grid2">
          <label>عنوان الحصة
            <input value={form.title} onChange={set('title')} required />
          </label>
          {isAdmin && (
            <label>المعلم
              <select value={form.teacherId} onChange={set('teacherId')}>
                {myId && <option value={myId}>أنا (الأدمن)</option>}
                {teachers.map((t) => <option key={t._id} value={t._id}>{t.name}</option>)}
              </select>
            </label>
          )}
          <label>التاريخ
            <DateFields value={form.date} onChange={(v) => setForm({ ...form, date: v })} required />
          </label>
          <label>الوقت
            <TimeFields value={form.time} onChange={(v) => setForm({ ...form, time: v })} required />
          </label>
          <label>المدة (دقيقة)
            <input type="number" min="15" step="15" value={form.durationMin} onChange={set('durationMin')} />
          </label>
        </div>
        <label>رابط الحصة (جوجل ميت)
          <input value={form.meetingLink} onChange={set('meetingLink')} dir="ltr" placeholder="https://meet.google.com/xxx-xxxx-xxx" />
        </label>
        <label>ملاحظات
          <input value={form.notes} onChange={set('notes')} />
        </label>
        <div>
          <span className="muted">الطلاب (إن لم تحدد أحدًا، تظهر الحصة لكل الطلاب):</span>
          <div className="chips">
            {students.map((s) => (
              <button type="button" key={s._id} className={`chip ${selected.includes(String(s._id)) ? 'on' : ''}`} onClick={() => toggleStudent(String(s._id))}>
                {s.name}
              </button>
            ))}
          </div>
        </div>
        {error && <div className="error">{error}</div>}
        <div className="btn-row">
          <button className="btn primary" disabled={busy}>{busy ? 'جارٍ الحفظ...' : 'حفظ التعديل'}</button>
          <button type="button" className="btn ghost" onClick={onClose}>إلغاء</button>
        </div>
      </form>
    </div>
  );
}
