import { useState } from 'react';
import { api, setToken } from '../api';
import { useAuth } from '../store';
import PhotoCrop from './PhotoCrop';

// The teacher's own transfer numbers: the students linked to him transfer here, and the
// academy's numbers are used for a teacher who leaves these empty.
function WalletCard() {
  const { user, refresh } = useAuth();
  const [wallet, setWallet] = useState(user?.payWallet || '');
  const [instapay, setInstapay] = useState(user?.payInstapay || '');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  async function save(e) {
    e.preventDefault();
    setError('');
    setMsg('');
    setBusy(true);
    try {
      await api('/api/users/me/wallet', { method: 'PATCH', body: { payWallet: wallet, payInstapay: instapay } });
      await refresh();
      setMsg('تم حفظ أرقام التحويل. يراها الطلاب المربوطون بك.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card form-card" onSubmit={save} noValidate>
      <h3>أرقام التحويل</h3>
      <p className="muted">هذه الأرقام يراها الطالب المربوط بك ليحوّل عليها اشتراكه. لو تركتها فارغة يظهر للطالب أرقام الأكاديمية.</p>
      <div className="grid2">
        <label>فودافون كاش
          <input value={wallet} onChange={(e) => setWallet(e.target.value)} dir="ltr" placeholder="01xxxxxxxxx" />
        </label>
        <label>إنستاباي
          <input value={instapay} onChange={(e) => setInstapay(e.target.value)} dir="ltr" placeholder="name@instapay" />
        </label>
      </div>
      {error && <div className="error">{error}</div>}
      {msg && <div className="success">{msg}</div>}
      <button className="btn primary" disabled={busy}>{busy ? 'جارٍ الحفظ...' : 'حفظ الأرقام'}</button>
    </form>
  );
}

// Only teachers (and admins) have a profile photo; students see it on their teacher.
function PhotoCard() {
  const { user, refresh } = useAuth();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [cropFile, setCropFile] = useState(null);

  function pick(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setMsg('');
    setCropFile(file);
  }

  async function savePhoto(dataUrl) {
    setBusy(true);
    setError('');
    try {
      await api('/api/users/me/photo', { method: 'POST', body: { photo: dataUrl } });
      await refresh();
      setMsg('تم تحديث الصورة.');
      setCropFile(null);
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
    <div className="card account-card photo-card">
      <h3>صورتي</h3>
      <div className="photo-center">
        {user?.photoUrl
          ? <img className="avatar avatar-xl avatar-img" src={user.photoUrl} alt="" />
          : <div className="avatar avatar-xl">{(user?.name || '?').charAt(0)}</div>}
        <div className="photo-actions">
          <label className="btn small primary" style={{ cursor: 'pointer' }}>
            {busy ? 'جارٍ الحفظ...' : user?.photoUrl ? 'تغيير الصورة' : 'إضافة صورة'}
            <input type="file" accept="image/*" onChange={pick} disabled={busy} style={{ display: 'none' }} />
          </label>
          {user?.photoUrl && (
            <button className="btn small" onClick={remove} disabled={busy}>حذف</button>
          )}
        </div>
      </div>
      <p className="muted small-note photo-note">تظهر صورتك للطلاب في قائمة المعلمين. اضغط «تغيير الصورة» واضبطها من نافذة الاقتصاص.</p>
      {user?.bio && (
        <div className="user-bio">
          <strong>نبذتي:</strong> {user.bio}
        </div>
      )}
      {msg && <p className="success">{msg}</p>}
      {error && <p className="error">{error}</p>}
      {cropFile && (
        <PhotoCrop file={cropFile} title="اضبط صورتك" onCancel={() => setCropFile(null)} onSave={savePhoto} />
      )}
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
      const res = await api('/api/auth/password', {
        method: 'POST',
        body: { currentPassword: form.currentPassword, newPassword: form.newPassword },
      });
      // Changing the password signs out every other device; this session keeps a fresh token.
      if (res && res.token) setToken(res.token);
      setMsg('تم تغيير كلمة المرور. تم تسجيل الخروج من الأجهزة الأخرى، وهذا الجهاز ما زال مسجلًا.');
      setForm({ currentPassword: '', newPassword: '', repeat: '' });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const canHavePhoto = user?.role === 'teacher' || user?.role === 'admin';
  return (
    <div className="account-page">
      <div className="card account-card">
        <h3>حسابي</h3>
        <div className="account-facts">
          <div className="fact"><span className="muted">الاسم</span><b>{user?.name || '-'}</b></div>
          <div className="fact"><span className="muted">البريد</span><b dir="ltr">{user?.email || '-'}</b></div>
          {user?.phone && <div className="fact"><span className="muted">الهاتف</span><b dir="ltr">{user.phone}</b></div>}
        </div>
        <p className="muted small-note">لتغيير الاسم أو الرقم تواصل مع الإدارة.</p>
      </div>

      {user?.role === 'teacher' && <WalletCard />}
      {canHavePhoto && <PhotoCard />}

      <form className="card account-card form-card" onSubmit={submit}>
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
