import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import Tabs from '../components/Tabs';
import SessionList from '../components/SessionList';
import SessionForm from '../components/SessionForm';
import Reminders from '../components/Reminders';
import Report from '../components/Report';
import NotifyCard from '../components/NotifyCard';
import { progressTypeAr } from '../helpers';

function MySessions() {
  const [sessions, setSessions] = useState([]);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    api('/api/sessions').then((d) => setSessions(d.sessions)).catch((e) => setError(e.message));
  }, []);
  useEffect(load, [load]);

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
      <h3>حصصي</h3>
      <SessionList sessions={sessions} actions={(s) => s.status === 'scheduled' && (
        <>
          <button className="btn small" onClick={() => setStatus(s._id, 'done')}>تمت</button>
          <button className="btn small danger" onClick={() => setStatus(s._id, 'cancelled')}>إلغاء</button>
        </>
      )} />
    </div>
  );
}

function Students() {
  const [students, setStudents] = useState([]);
  const [target, setTarget] = useState(null);
  const [form, setForm] = useState({ date: new Date().toISOString().slice(0, 10), type: 'hifz', surah: '', fromAyah: '', toAyah: '', grade: '', notes: '' });
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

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
          surah: form.surah,
          fromAyah: form.fromAyah ? Number(form.fromAyah) : null,
          toAyah: form.toAyah ? Number(form.toAyah) : null,
          grade: form.grade ? Number(form.grade) : null,
          notes: form.notes,
        },
      });
      setMsg(`اتسجلت المتابعة لـ ${target.name}`);
      setForm({ ...form, surah: '', fromAyah: '', toAyah: '', grade: '', notes: '' });
      setTarget(null);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div>
      <div className="list">
        {students.map((s) => (
          <div className="card row-card" key={s._id}>
            <div className="row-main">
              <strong>{s.name}</strong>
              <span className="muted" dir="ltr">{s.phone || s.email}</span>
            </div>
            <div className="row-side">
              <button className="btn small primary" onClick={() => { setTarget(s); setMsg(''); setError(''); }}>سجّل متابعة</button>
            </div>
          </div>
        ))}
        {!students.length && <p className="muted">مفيش طلاب لسه.</p>}
      </div>

      {target && (
        <form className="card form-card" onSubmit={submit}>
          <h3>متابعة جديدة لـ {target.name}</h3>
          <div className="grid2">
            <label>التاريخ
              <input type="date" value={form.date} onChange={set('date')} required />
            </label>
            <label>النوع
              <select value={form.type} onChange={set('type')}>
                {Object.entries(progressTypeAr).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>
            <label>السورة
              <input value={form.surah} onChange={set('surah')} placeholder="مثال: الملك" />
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
      {msg && <div className="success">{msg}</div>}
    </div>
  );
}

export default function Teacher() {
  return (
    <Tabs tabs={[
      { label: 'حصصي', content: <MySessions /> },
      { label: 'الطلاب', content: <Students /> },
      { label: 'تذكيرات', content: <Reminders /> },
      { label: 'التقارير', content: <Report fixedStudentId={null} /> },
      { label: 'الإشعارات', content: <NotifyCard /> },
    ]} />
  );
}
