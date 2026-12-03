import { useEffect, useState } from 'react';
import { api } from '../api';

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
    api('/api/users?role=student').then((d) => setStudents(d.users)).catch(() => {});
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
    <form className="card form-card" onSubmit={submit}>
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
          <input type="date" value={form.date} onChange={set('date')} required />
        </label>
        <label>الوقت
          <input type="time" value={form.time} onChange={set('time')} required />
        </label>
        <label>المدة (دقيقة)
          <input type="number" min="15" step="15" value={form.durationMin} onChange={set('durationMin')} />
        </label>
        <label>لينك خارجي (اختياري - ميت / زووم)
          <input value={form.meetingLink} onChange={set('meetingLink')} dir="ltr" placeholder="سيبه فاضي والحصة هتفتح جوه الموقع" />
        </label>
      </div>
      <label>ملاحظات
        <input value={form.notes} onChange={set('notes')} />
      </label>
      <div>
        <span className="muted">الطلاب (لو محددتش حد، الحصة تظهر لكل الطلاب):</span>
        <div className="chips">
          {students.map((s) => (
            <button type="button" key={s._id} className={`chip ${selected.includes(s._id) ? 'on' : ''}`} onClick={() => toggleStudent(s._id)}>
              {s.name}
            </button>
          ))}
        </div>
      </div>
      {error && <div className="error">{error}</div>}
      <button className="btn primary" disabled={busy}>{busy ? 'جاري الحفظ...' : 'إضافة الحصة'}</button>
    </form>
  );
}
