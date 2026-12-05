import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../store';
import { useInstall } from '../install';

export default function Welcome() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const inst = useInstall();
  if (user) return <Navigate to="/home" replace />;
  return (
    <div className="center-screen">
      <div className="welcome">
        <img className="welcome-logo" src="/icon-192.png" alt="" width="84" height="84" />
        <h1>قرآناً عربياً</h1>
        <p className="muted">اختر طريقة الدخول</p>
        <button className="choice choice-main" onClick={() => navigate('/login')}>
          <strong>دخول الأكاديمية</strong>
          <span>للطلاب والمعلمين والإدارة، بحساب وكلمة مرور</span>
        </button>
        <button className="choice" onClick={() => navigate('/mushaf')}>
          <strong>دخول كزائر</strong>
          <span>المصحف والتفسير والأحاديث، بدون حساب وبدون أي نظام الأكاديمية</span>
        </button>
        <div className="welcome-links">
          <Link className="btn small" to="/hadith">الأحاديث</Link>
          <Link className="btn small" to="/wird">ورد اليوم</Link>
          <Link className="btn small" to="/prayer">المواقيت</Link>
          <Link className="btn small" to="/qibla">القبلة</Link>
        </div>
        {!inst.installed && inst.canPrompt && (
          <button className="btn small" onClick={inst.install}>تثبيت التطبيق على الهاتف</button>
        )}
        {!inst.installed && !inst.canPrompt && inst.ios && (
          <p className="muted small-note">للتثبيت على الآيفون: من سفاري اضغط زر المشاركة ثم "إضافة إلى الشاشة الرئيسية".</p>
        )}
        <p className="muted small-note"><Link to="/register">طالب جديد؟ أنشئ حسابًا</Link></p>
        <p className="credits">القرآن: tanzil.net · التفسير الميسر: QuranEnc · الأدعية: حصن المسلم (<a href="https://github.com/asellam/HisnElMuslim" target="_blank" rel="noreferrer">HisnElMuslim</a>، MIT، <a href="/dua/LICENSE-HisnElMuslim.txt" target="_blank" rel="noreferrer">الترخيص</a>) · الأحاديث: <a href="https://hadeethenc.com" target="_blank" rel="noreferrer">HadeethEnc.com</a></p>
      </div>
    </div>
  );
}
