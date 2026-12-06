import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../store';
import AuthShell from '../components/AuthShell';

export default function Register() {
  const { register } = useAuth();
  const [form, setForm] = useState({ name: '', email: '', password: '', phone: '', age: '', quranLevel: '', heardFrom: '', notes: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  function set(k) {
    return (e) => setForm({ ...form, [k]: e.target.value });
  }

  async function submit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await register(form);
      setDone(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <AuthShell>
        <div className="card auth-card">
          <h1>تم استلام طلبك</h1>
          <div className="info-note">حسابك بانتظار موافقة الإدارة. ستتمكن من الدخول بمجرد موافقتهم عليه.</div>
          <p className="muted"><Link to="/login">رجوع لتسجيل الدخول</Link></p>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell>
      <form className="card auth-card" onSubmit={submit}>
        <h1>حساب طالب جديد</h1>
        <label>الاسم
          <input value={form.name} onChange={set('name')} required />
        </label>
        <label>البريد الإلكتروني
          <input type="email" value={form.email} onChange={set('email')} required dir="ltr" />
        </label>
        <label>رقم واتساب
          <input value={form.phone} onChange={set('phone')} placeholder="01xxxxxxxxx" dir="ltr" />
        </label>
        <label>العمر
          <input type="number" min="3" max="100" value={form.age} onChange={set('age')} required dir="ltr" />
        </label>
        <label>مستوى الطالب في القرآن
          <select value={form.quranLevel} onChange={set('quranLevel')} required>
            <option value="">اختر</option>
            <option value="beginner">مبتدئ</option>
            <option value="intermediate">متوسط</option>
            <option value="advanced">متقدم</option>
          </select>
        </label>
        <label>كيف عرفت الأكاديمية؟
          <input value={form.heardFrom} onChange={set('heardFrom')} required placeholder="صديق، فيسبوك، واتساب..." />
        </label>
        <label>ملاحظات (اختياري)
          <textarea value={form.notes} onChange={set('notes')} rows={3} maxLength={1000} />
        </label>
        <label>كلمة المرور
          <input type="password" value={form.password} onChange={set('password')} required minLength={6} dir="ltr" />
        </label>
        {error && <div className="error">{error}</div>}
        <button className="btn primary" disabled={busy}>{busy ? 'لحظة من فضلك...' : 'تسجيل'}</button>
        <p className="muted">عندك حساب؟ <Link to="/login">سجّل الدخول</Link></p>
      </form>
    </AuthShell>
  );
}
