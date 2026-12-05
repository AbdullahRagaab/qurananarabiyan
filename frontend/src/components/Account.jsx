import { useState } from 'react';
import { api } from '../api';
import { useAuth } from '../store';

// The signed-in person changes their own password.
export default function Account() {
  const { user } = useAuth();
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', repeat: '' });
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  function set(k) {
    return (e) => setForm({ ...form, [k]: e.target.value });
  }

  async function submit(e) {
    e.preventDefault();
    setError('');
    setMsg('');
    if (form.newPassword !== form.repeat) {
      setError('كلمتا المرور الجديدتان غير متطابقتين');
      return;
    }
    setBusy(true);
    try {
      await api('/api/auth/password', {
        method: 'POST',
        body: { currentPassword: form.currentPassword, newPassword: form.newPassword },
      });
      setMsg('تم تغيير كلمة المرور. استخدمها في الدخول من المرة القادمة.');
      setForm({ currentPassword: '', newPassword: '', repeat: '' });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="card">
        <h3>حسابي</h3>
        <p className="muted">الاسم: {user?.name || '-'}</p>
        <p className="muted" dir="ltr">{user?.email || '-'}</p>
        {user?.phone && <p className="muted" dir="ltr">{user.phone}</p>}
        <p className="muted">لتغيير الاسم أو الرقم تواصل مع الإدارة.</p>
      </div>

      <form className="card form-card" onSubmit={submit}>
        <h3>تغيير كلمة المرور</h3>
        <label>كلمة المرور الحالية
          <input type="password" value={form.currentPassword} onChange={set('currentPassword')} required dir="ltr" autoComplete="current-password" />
        </label>
        <label>كلمة المرور الجديدة (6 أحرف على الأقل)
          <input type="password" value={form.newPassword} onChange={set('newPassword')} required minLength={6} dir="ltr" autoComplete="new-password" />
        </label>
        <label>تأكيد كلمة المرور الجديدة
          <input type="password" value={form.repeat} onChange={set('repeat')} required minLength={6} dir="ltr" autoComplete="new-password" />
        </label>
        {error && <div className="error">{error}</div>}
        {msg && <div className="success">{msg}</div>}
        <button className="btn primary" disabled={busy}>{busy ? 'جارٍ الحفظ...' : 'حفظ كلمة المرور'}</button>
      </form>
    </div>
  );
}
