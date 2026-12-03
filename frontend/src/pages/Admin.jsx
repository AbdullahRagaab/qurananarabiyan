import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import Tabs from '../components/Tabs';
import SessionList from '../components/SessionList';
import SessionForm from '../components/SessionForm';
import Reminders from '../components/Reminders';
import Report from '../components/Report';
import { methodAr, subStatusAr } from '../helpers';

function Payments() {
  const [subs, setSubs] = useState([]);
  const [filter, setFilter] = useState('pending');
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');

  const load = useCallback(() => {
    const q = filter ? `?status=${filter}` : '';
    api(`/api/subscriptions${q}`).then((d) => setSubs(d.subscriptions)).catch((e) => setError(e.message));
  }, [filter]);
  useEffect(load, [load]);

  async function review(id, status) {
    const adminNote = status === 'rejected' ? window.prompt('سبب الرفض (اختياري):') || '' : '';
    setError('');
    setMsg('');
    try {
      await api(`/api/subscriptions/${id}`, { method: 'PATCH', body: { status, adminNote } });
      setMsg(status === 'confirmed' ? 'تم تأكيد الاشتراك' : 'تم رفض الاشتراك');
      load();
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <div>
      <div className="chips">
        {[['pending', 'قيد المراجعة'], ['confirmed', 'مؤكد'], ['rejected', 'مرفوض'], ['', 'الكل']].map(([v, l]) => (
          <button key={v} className={`chip ${filter === v ? 'on' : ''}`} onClick={() => setFilter(v)}>{l}</button>
        ))}
      </div>
      {error && <div className="error">{error}</div>}
      {msg && <div className="success">{msg}</div>}
      {!subs.length && <p className="muted">مفيش اشتراكات هنا.</p>}
      <div className="list">
        {subs.map((s) => (
          <div className="card sub-card" key={s._id}>
            <div className="row-main">
              <strong>{s.student?.name || 'طالب'} - شهر {s.month}</strong>
              <span className="muted">{s.amount} جنيه - {methodAr[s.method]} - {s.plan}</span>
              <span className="muted" dir="ltr">{s.student?.phone || s.student?.email}</span>
              {s.adminNote && <span className="muted">ملاحظة: {s.adminNote}</span>}
              <span className={`badge ${s.status}`}>{subStatusAr[s.status]}</span>
            </div>
            <a className="shot" href={s.screenshot} target="_blank" rel="noreferrer">
              <img src={s.screenshot} alt="سكرين شوت التحويل" />
            </a>
            {s.status === 'pending' && (
              <div className="btn-row">
                <button className="btn small primary" onClick={() => review(s._id, 'confirmed')}>تأكيد</button>
                <button className="btn small danger" onClick={() => review(s._id, 'rejected')}>رفض</button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function Users() {
  const [users, setUsers] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [form, setForm] = useState({ name: '', email: '', password: '', phone: '', role: 'teacher', teacherId: '' });
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');

  const load = useCallback(() => {
    api('/api/users').then((d) => {
      setUsers(d.users);
      setTeachers(d.users.filter((u) => u.role === 'teacher'));
    }).catch((e) => setError(e.message));
  }, []);
  useEffect(load, [load]);

  function set(k) {
    return (e) => setForm({ ...form, [k]: e.target.value });
  }

  async function create(e) {
    e.preventDefault();
    setError('');
    setMsg('');
    try {
      await api('/api/users', { method: 'POST', body: { ...form, teacherId: form.teacherId || undefined } });
      setMsg('تم إنشاء الحساب');
      setForm({ name: '', email: '', password: '', phone: '', role: 'teacher', teacherId: '' });
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function toggleActive(u) {
    try {
      await api(`/api/users/${u._id}`, { method: 'PATCH', body: { active: !u.active } });
      load();
    } catch (e) {
      setError(e.message);
    }
  }

  async function remove(u) {
    if (!window.confirm(`متأكد إنك عايز تمسح ${u.name}؟`)) return;
    try {
      await api(`/api/users/${u._id}`, { method: 'DELETE' });
      load();
    } catch (e) {
      setError(e.message);
    }
  }

  async function assignTeacher(u, teacherId) {
    try {
      await api(`/api/users/${u._id}`, { method: 'PATCH', body: { teacherId } });
      load();
    } catch (e) {
      setError(e.message);
    }
  }

  const roleAr = { student: 'طالب', teacher: 'معلم', admin: 'إدارة' };

  return (
    <div>
      <form className="card form-card" onSubmit={create}>
        <h3>حساب جديد</h3>
        <div className="grid2">
          <label>النوع
            <select value={form.role} onChange={set('role')}>
              <option value="teacher">معلم</option>
              <option value="student">طالب</option>
              <option value="admin">إدارة</option>
            </select>
          </label>
          <label>الاسم
            <input value={form.name} onChange={set('name')} required />
          </label>
          <label>الإيميل
            <input type="email" value={form.email} onChange={set('email')} required dir="ltr" />
          </label>
          <label>كلمة السر
            <input value={form.password} onChange={set('password')} required minLength={6} dir="ltr" />
          </label>
          <label>رقم الواتساب
            <input value={form.phone} onChange={set('phone')} dir="ltr" />
          </label>
          {form.role === 'student' && (
            <label>المعلم المسؤول
              <select value={form.teacherId} onChange={set('teacherId')}>
                <option value="">من غير</option>
                {teachers.map((t) => <option key={t._id} value={t._id}>{t.name}</option>)}
              </select>
            </label>
          )}
        </div>
        {error && <div className="error">{error}</div>}
        {msg && <div className="success">{msg}</div>}
        <button className="btn primary">إنشاء</button>
      </form>

      <h3>المستخدمون</h3>
      <div className="list">
        {users.map((u) => (
          <div className="card row-card" key={u._id}>
            <div className="row-main">
              <strong>{u.name} <span className="badge role">{roleAr[u.role]}</span></strong>
              <span className="muted" dir="ltr">{u.email}{u.phone ? ` - ${u.phone}` : ''}</span>
              {u.role === 'student' && (
                <label className="inline">المعلم:
                  <select value={u.teacher?._id || u.teacher || ''} onChange={(e) => assignTeacher(u, e.target.value)}>
                    <option value="">من غير</option>
                    {teachers.map((t) => <option key={t._id} value={t._id}>{t.name}</option>)}
                  </select>
                </label>
              )}
            </div>
            <div className="row-side">
              {u.role !== 'admin' && (
                <>
                  <button className="btn small" onClick={() => toggleActive(u)}>{u.active ? 'إيقاف' : 'تفعيل'}</button>
                  <button className="btn small danger" onClick={() => remove(u)}>مسح</button>
                </>
              )}
              {!u.active && <span className="badge cancelled">موقوف</span>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function Sessions() {
  const [sessions, setSessions] = useState([]);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    api('/api/sessions').then((d) => setSessions(d.sessions)).catch((e) => setError(e.message));
  }, []);
  useEffect(load, [load]);

  async function remove(id) {
    if (!window.confirm('متأكد إنك عايز تمسح الحصة؟')) return;
    try {
      await api(`/api/sessions/${id}`, { method: 'DELETE' });
      load();
    } catch (e) {
      setError(e.message);
    }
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
      <SessionForm isAdmin onCreated={load} />
      {error && <div className="error">{error}</div>}
      <h3>كل الحصص</h3>
      <SessionList sessions={sessions} actions={(s) => (
        <>
          {s.status === 'scheduled' && <button className="btn small" onClick={() => setStatus(s._id, 'done')}>تمت</button>}
          {s.status === 'scheduled' && <button className="btn small" onClick={() => setStatus(s._id, 'cancelled')}>إلغاء</button>}
          <button className="btn small danger" onClick={() => remove(s._id)}>مسح</button>
        </>
      )} />
    </div>
  );
}

export default function Admin() {
  return (
    <Tabs tabs={[
      { label: 'المدفوعات', content: <Payments /> },
      { label: 'المستخدمون', content: <Users /> },
      { label: 'الحصص', content: <Sessions /> },
      { label: 'تذكيرات', content: <Reminders /> },
      { label: 'التقارير', content: <Report fixedStudentId={null} /> },
    ]} />
  );
}
