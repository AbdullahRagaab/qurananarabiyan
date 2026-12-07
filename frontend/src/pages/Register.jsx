import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../store';
import AuthShell from '../components/AuthShell';

// The number is stored with its country code. Egypt first because that is where the
// academy's students are.
const DIALS = [
  ['+20', 'مصر'], ['+966', 'السعودية'], ['+971', 'الإمارات'], ['+965', 'الكويت'],
  ['+974', 'قطر'], ['+973', 'البحرين'], ['+968', 'عُمان'], ['+962', 'الأردن'],
  ['+961', 'لبنان'], ['+964', 'العراق'], ['+218', 'ليبيا'], ['+216', 'تونس'],
  ['+213', 'الجزائر'], ['+212', 'المغرب'], ['+249', 'السودان'], ['+967', 'اليمن'],
  ['+44', 'بريطانيا'], ['+1', 'أمريكا/كندا'],
];

export default function Register() {
  const { register } = useAuth();
  const [form, setForm] = useState({ name: '', email: '', password: '', dial: '+20', phone: '', age: '', quranLevel: '', heardFrom: '', notes: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  function set(k) {
    return (e) => setForm({ ...form, [k]: e.target.value });
  }

  async function submit(e) {
    e.preventDefault();
    setError('');
    // The phone is kept as country code + number; a local Egyptian 01... is accepted too.
    const digits = String(form.phone || '').replace(/\D/g, '');
    if (!digits) return setError('أدخل رقم واتساب مع رمز الدولة');
    if (digits.length < 7 || digits.length > 12) {
      return setError('رقم واتساب غير صحيح. اكتب الرقم دون رمز الدولة، مثل ١٠١٢٣٤٥٦٧٨٩');
    }
    const ageNum = Number(form.age);
    if (!form.age || !Number.isInteger(ageNum) || ageNum < 3 || ageNum > 100) {
      return setError('أدخل العمر بالأرقام، من ٣ إلى ١٠٠ سنة');
    }
    setBusy(true);
    try {
      await register({ ...form, phone: `${form.dial}${digits}` });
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
        <label>رمز الدولة
          <select value={form.dial} onChange={set('dial')} dir="ltr" autoComplete="tel-country-code">
            {DIALS.map(([code, name]) => <option key={code} value={code}>{code} - {name}</option>)}
          </select>
        </label>
        <label>رقم واتساب (دون رمز الدولة)
          <input value={form.phone} onChange={set('phone')} placeholder="1012345678" dir="ltr" inputMode="tel" autoComplete="tel-national" />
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
