import { useEffect, useState } from 'react';
import { api } from '../api';
import { myTeacherId, studentTeacherId } from './useAttendance';
import { DateFields, TimeFields } from './DateTimeFields';

export default function SessionForm({ isAdmin, onCreated }) {
  const [students, setStudents] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [form, setForm] = useState({
    title: '', date: '', time: '', durationMin: 60, meetingLink: '', notes: '', teacherId: '',
  });
  const [selected, setSelected] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const mine = myTeacherId();
    api('/api/users?role=student')
      .then((d) => setStudents((d.users || []).filter((u) => !mine || studentTeacherId(u) === mine)))
      .catch(() => {});
    if (isAdmin) api('/api/users?role=teacher').then((d) => setTeachers(d.users)).catch(() => {});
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
    if (!form.date) return setError('اختر يوم الحصة');
    if (!form.time) return setError('اختر وقت الحصة');
    setBusy(true);
    try {
      await api('/api/sessions', {
        method: 'POST',
        body: { ...form, durationMin: Number(form.durationMin) || 60, studentIds: selected, teacherId: form.teacherId || undefined },
      });
      setForm({ title: '', date: '', time: '', durationMin: 60, meetingLink: '', notes: '', teacherId: '' });
      setSelected([]);
      onCreated && onCreated();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card form-card" onSubmit={submit} noValidate>
      <h3>حصة جديدة</h3>
      <div className="grid2">
        <label>عنوان الحصة
          <input value={form.title} onChange={set('title')} required placeholder="مثال: حفظ سورة الملك" />
        </label>
        {isAdmin && (
          <label>المعلم
            <select value={form.teacherId} onChange={set('teacherId')}>
              <option value="">أنا (الأدمن)</option>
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
        <label>رابط الحصة (جوجل ميت)
          <input value={form.meetingLink} onChange={set('meetingLink')} dir="ltr" placeholder="https://meet.google.com/xxx-xxxx-xxx" />
        </label>
      </div>
      <label>ملاحظات
        <input value={form.notes} onChange={set('notes')} />
      </label>
      <div>
        <span className="muted">الطلاب (إن لم تحدد أحدًا، تظهر الحصة لكل الطلاب):</span>
        <div className="chips">
          {students.map((s) => (
            <button type="button" key={s._id} className={`chip ${selected.includes(s._id) ? 'on' : ''}`} onClick={() => toggleStudent(s._id)}>
              {s.name}
            </button>
          ))}
        </div>
      </div>
      {error && <div className="error">{error}</div>}
      <button className="btn primary" disabled={busy}>{busy ? 'جارٍ الحفظ...' : 'إضافة الحصة'}</button>
    </form>
  );
}
