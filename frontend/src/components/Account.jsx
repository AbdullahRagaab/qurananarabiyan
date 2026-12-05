import { useState } from 'react';
import { api } from '../api';
import { useAuth } from '../store';

// The phone shrinks the picture before it is uploaded: 320px square-ish JPEG, a few KB.
function compress(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const max = 320;
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('bad image')); };
    img.src = url;
  });
}

// Only teachers (and admins) have a profile photo; students see it on their teacher.
function PhotoCard() {
  const { user, refresh } = useAuth();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  async function pick(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setMsg('');
    setBusy(true);
    try {
      const dataUrl = await compress(file);
      if (dataUrl.length > 380 * 1024) throw new Error('الصورة كبيرة، جرّب صورة أبسط');
      await api('/api/users/me/photo', { method: 'POST', body: { photo: dataUrl } });
      await refresh();
      setMsg('تم تحديث الصورة.');
    } catch (err) {
      setError(err.message || 'تعذّر رفع الصورة');
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    setError('');
    setMsg('');
    try {
      await api('/api/users/me/photo', { method: 'DELETE' });
      await refresh();
      setMsg('تم حذف الصورة.');
    } catch (err) {
      setError(err.message || 'تعذّر حذف الصورة');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card">
      <h3>صورتي</h3>
      <div className="avatar-row">
        {user?.photo
          ? <img className="avatar avatar-img" src={user.photo} alt="" />
          : <div className="avatar">{(user?.name || '?').charAt(0)}</div>}
        <div>
          <label className="btn small primary" style={{ cursor: 'pointer' }}>
            {busy ? 'جارٍ الحفظ...' : user?.photo ? 'تغيير الصورة' : 'إضافة صورة'}
            <input type="file" accept="image/*" onChange={pick} disabled={busy} style={{ display: 'none' }} />
          </label>
          {user?.photo && (
            <button className="btn small" onClick={remove} disabled={busy} style={{ marginInlineStart: 6 }}>حذف</button>
          )}
        </div>
      </div>
      <p className="muted small-note">تظهر صورتك للطلاب في قائمة المعلمين. تُضغط الصورة على الهاتف قبل الرفع.</p>
      {msg && <p className="success">{msg}</p>}
      {error && <p className="error">{error}</p>}
    </div>
  );
}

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

  const canHavePhoto = user?.role === 'teacher' || user?.role === 'admin';
  return (
    <div>
      <div className="card">
        <h3>حسابي</h3>
        <p className="muted">الاسم: {user?.name || '-'}</p>
        <p className="muted" dir="ltr">{user?.email || '-'}</p>
        {user?.phone && <p className="muted" dir="ltr">{user.phone}</p>}
        <p className="muted">لتغيير الاسم أو الرقم تواصل مع الإدارة.</p>
      </div>

      {canHavePhoto && <PhotoCard />}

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
