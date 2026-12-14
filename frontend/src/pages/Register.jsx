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

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export default function Register() {
  const { register } = useAuth();
  const [form, setForm] = useState({
    name: '', email: '', password: '', confirm: '', dial: '+20', phone: '',
    age: '', quranLevel: '', heardFrom: '', notes: '',
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [showPw, setShowPw] = useState(false);

  function set(k) {
    return (e) => setForm({ ...form, [k]: e.target.value });
  }

  // Every check speaks Arabic: the browser's own bubble is English and says nothing useful
  // about which field is wrong.
  function validate() {
    const name = form.name.trim();
    if (name.length < 2) return 'اكتب اسمك كاملًا (حرفان على الأقل)';
    if (!EMAIL_RE.test(form.email.trim())) return 'أدخل بريدًا إلكترونيًا صحيحًا، مثل name@example.com';
    const digits = String(form.phone || '').replace(/\D/g, '');
    if (!digits) return 'أدخل رقم واتساب مع رمز الدولة';
    if (digits.length < 7 || digits.length > 12) return 'رقم واتساب غير صحيح. اكتب الرقم دون رمز الدولة، مثل ١٠١٢٣٤٥٦٧٨٩';
    const ageNum = Number(form.age);
    if (!form.age || !Number.isInteger(ageNum) || ageNum < 3 || ageNum > 100) return 'أدخل العمر بالأرقام، من ٣ إلى ١٠٠ سنة';
    if (!form.quranLevel) return 'اختر مستوى الطالب في القرآن';
    if (form.password.length < 6) return 'كلمة المرور يجب أن تكون ٦ أحرف على الأقل';
    if (form.password !== form.confirm) return 'كلمتا المرور غير متطابقتين';
    return '';
  }

  async function submit(e) {
    e.preventDefault();
    setError('');
    const problem = validate();
    if (problem) return setError(problem);
    const digits = String(form.phone).replace(/\D/g, '');
    setBusy(true);
    try {
      await register({ ...form, phone: `${form.dial}${digits}`, confirm: undefined });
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
      <form className="card auth-card" onSubmit={submit} noValidate>
        <h1>حساب طالب جديد</h1>
        <label>الاسم
          <input value={form.name} onChange={set('name')} autoComplete="name" />
        </label>
        <label>البريد الإلكتروني
          <input type="email" value={form.email} onChange={set('email')} dir="ltr" autoComplete="email" inputMode="email" />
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
          <input type="number" min="3" max="100" step="1" value={form.age} onChange={set('age')} dir="ltr" inputMode="numeric" />
        </label>
        <label>مستوى الطالب في القرآن
          <select value={form.quranLevel} onChange={set('quranLevel')}>
            <option value="">اختر</option>
            <option value="beginner">مبتدئ</option>
            <option value="intermediate">متوسط</option>
            <option value="advanced">متقدم</option>
          </select>
        </label>
        {/* A list instead of a free-text box: the answers come back tidy and countable, and
            it stays optional, so a student can skip it and still sign up. */}
        <label>كيف عرفت الأكاديمية؟ (اختياري)
          <select value={form.heardFrom} onChange={set('heardFrom')}>
            <option value="">اختر</option>
            <option value="فيسبوك">فيسبوك</option>
            <option value="واتساب">واتساب</option>
            <option value="صديق أو معرفة شخصية">صديق أو معرفة شخصية</option>
            <option value="جوجل أو بحث">جوجل أو بحث</option>
            <option value="أخرى">أخرى</option>
          </select>
        </label>
        <label>ملاحظات (اختياري)
          <textarea value={form.notes} onChange={set('notes')} rows={3} maxLength={1000} />
        </label>
        <label>كلمة المرور
          <span className="pw-field">
            <input
              type={showPw ? 'text' : 'password'}
              value={form.password}
              onChange={set('password')}
              dir="ltr"
              autoComplete="new-password"
            />
            <button
              type="button"
              className="btn small pw-toggle"
              aria-pressed={showPw}
              onClick={() => setShowPw((v) => !v)}
            >
              {showPw ? 'إخفاء' : 'إظهار'}
            </button>
          </span>
        </label>
        <label>تأكيد كلمة المرور
          <input
            type={showPw ? 'text' : 'password'}
            value={form.confirm}
            onChange={set('confirm')}
            dir="ltr"
            autoComplete="new-password"
          />
        </label>
        <p className="muted terms-line">
          بإنشاء الحساب تُرسل بياناتك إلى إدارة الأكاديمية لمراجعتها، ولا يُفعَّل الحساب قبل موافقتها.
        </p>
        {error && <div className="error">{error}</div>}
        <button className="btn primary" disabled={busy}>{busy ? 'لحظة من فضلك...' : 'تسجيل'}</button>
        <p className="muted">هل لديك حساب؟ <Link to="/login">سجّل الدخول</Link></p>
      </form>
    </AuthShell>
  );
}
