import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../store';

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '', phone: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  function set(k) {
    return (e) => setForm({ ...form, [k]: e.target.value });
  }

  async function submit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await register(form.name, form.email, form.password, form.phone);
      navigate('/');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="center-screen">
      <form className="card auth-card" onSubmit={submit}>
        <h1>حساب طالب جديد</h1>
        <label>الاسم
          <input value={form.name} onChange={set('name')} required />
        </label>
        <label>الإيميل
          <input type="email" value={form.email} onChange={set('email')} required dir="ltr" />
        </label>
        <label>رقم الواتساب
          <input value={form.phone} onChange={set('phone')} placeholder="01xxxxxxxxx" dir="ltr" />
        </label>
        <label>كلمة السر
          <input type="password" value={form.password} onChange={set('password')} required minLength={6} dir="ltr" />
        </label>
        {error && <div className="error">{error}</div>}
        <button className="btn primary" disabled={busy}>{busy ? 'لحظة...' : 'تسجيل'}</button>
        <p className="muted">عندك حساب؟ <Link to="/login">سجّل الدخول</Link></p>
      </form>
    </div>
  );
}
