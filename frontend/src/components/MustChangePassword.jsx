import { useState } from 'react';
import { api, setToken } from '../api';
import { useAuth } from '../store';
import AuthShell from './AuthShell';

// Shown right after signing in with a temporary password: nothing else opens until
// the person picks a password of their own.
export default function MustChangePassword() {
  const { user, refresh, logout } = useAuth();
  const [pw, setPw] = useState('');
  const [repeat, setRepeat] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError('');
    if (pw.length < 6) {
      setError('كلمة المرور 6 أحرف على الأقل');
      return;
    }
    if (pw !== repeat) {
      setError('كلمتا المرور غير متطابقتين');
      return;
    }
    setBusy(true);
    try {
      const res = await api('/api/auth/password', { method: 'POST', body: { newPassword: pw } });
      if (res && res.token) setToken(res.token);
      await refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell>
      <form className="card auth-card" onSubmit={submit}>
        <h1>كلمة مرور جديدة</h1>
        <p className="muted">
          {user?.name ? `${user.name}، ` : ''}أنت داخل بكلمة مرور مؤقتة. اختار كلمة مرور خاصة بيك دلوقتي.
        </p>
        <label>كلمة المرور الجديدة
          <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} required dir="ltr" autoComplete="new-password" />
        </label>
        <label>تأكيد كلمة المرور
          <input type="password" value={repeat} onChange={(e) => setRepeat(e.target.value)} required dir="ltr" autoComplete="new-password" />
        </label>
        {error && <div className="error">{error}</div>}
        <button className="btn primary" disabled={busy}>{busy ? 'جارٍ الحفظ...' : 'حفظ كلمة المرور'}</button>
        <p className="muted"><button type="button" className="btn ghost small" onClick={logout}>خروج</button></p>
      </form>
    </AuthShell>
  );
}
