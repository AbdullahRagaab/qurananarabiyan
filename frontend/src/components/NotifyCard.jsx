import { useEffect, useState } from 'react';
import { api } from '../api';
import { disablePush, enablePush, getSubscription, isIOS, isStandalone, pushSupported, registerServiceWorker } from '../push';

// "Enable notifications on your phone" card: web push + email on/off.
export default function NotifyCard() {
  const [state, setState] = useState({ emailNotifications: true, devices: 0, pushConfigured: false, mailConfigured: false });
  const [subscribed, setSubscribed] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');

  useEffect(() => {
    registerServiceWorker();
    api('/api/notifications/me').then(setState).catch(() => {});
    getSubscription().then((s) => setSubscribed(!!s)).catch(() => {});
  }, []);

  async function togglePush() {
    setError('');
    setMsg('');
    setBusy('push');
    try {
      if (subscribed) {
        await disablePush();
        await api('/api/notifications/unsubscribe', { method: 'POST', body: {} }).catch(() => {});
        setSubscribed(false);
        setMsg('اتقفلت الإشعارات على الجهاز ده.');
      } else {
        const cfg = await api('/api/notifications/public-key');
        const sub = await enablePush(cfg.publicKey);
        await api('/api/notifications/subscribe', { method: 'POST', body: { subscription: sub.toJSON() } });
        setSubscribed(true);
        setMsg('الإشعارات اتفعّلت على الجهاز ده.');
        const me = await api('/api/notifications/me');
        setState(me);
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy('');
    }
  }

  async function toggleEmail() {
    setBusy('email');
    try {
      const next = !state.emailNotifications;
      await api('/api/notifications/me', { method: 'PATCH', body: { emailNotifications: next } });
      setState({ ...state, emailNotifications: next });
      setMsg(next ? 'إشعارات الإيميل اتفعّلت.' : 'إشعارات الإيميل اتقفلت.');
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy('');
    }
  }

  async function sendTest() {
    setBusy('test');
    setError('');
    setMsg('');
    try {
      const d = await api('/api/notifications/test', { method: 'POST', body: {} });
      const parts = [];
      if (d.result.push) parts.push(`إشعار موبايل (${d.result.push})`);
      if (d.result.email === 'sent') parts.push('إيميل');
      setMsg(parts.length ? `اتبعت: ${parts.join(' + ')}. شوف الإشعار أو الإيميل.` : 'مفيش قناة وصلت - اتأكد من الإعدادات.');
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy('');
    }
  }

  const iosNeedsInstall = isIOS() && !isStandalone();

  return (
    <div className="card notify-card">
      <h3>الإشعارات</h3>
      <p className="muted">
        {state.mailConfigured ? 'هنبعتلك إيميل وإشعار على الموبايل' : 'هنبعتلك إشعار على الموبايل'} قبل الحصة، ولو الاشتراك اتأكد أو اترفض.
      </p>

      {!pushSupported() && <div className="info-note">المتصفح ده مش بيدعم إشعارات الموبايل. الإيميل مش متاح دلوقتي، فجرّب متصفح تاني.</div>}
      {iosNeedsInstall && (
        <div className="info-note">
          على الآيفون: من سفاري اضغط زر المشاركة ثم "إضافة إلى الشاشة الرئيسية"، وبعدين افتح الموقع من الأيقونة وفعّل الإشعارات.
        </div>
      )}

      <div className="notify-rows">
        <div className="notify-row">
          <div>
            <b>إشعارات الموبايل</b>
            <span className="muted">{subscribed ? 'مفعّلة على الجهاز ده' : state.devices ? `مفعّلة على ${state.devices} جهاز` : 'مقفولة'}</span>
          </div>
          <button className={`btn small ${subscribed ? '' : 'primary'}`} onClick={togglePush} disabled={!pushSupported() || busy === 'push'}>
            {busy === 'push' ? 'لحظة...' : subscribed ? 'إيقاف على الجهاز ده' : 'تفعيل الإشعارات'}
          </button>
        </div>
        <div className="notify-row">
          <div>
            <b>إشعارات الإيميل</b>
            <span className="muted">
              {!state.mailConfigured ? 'مش متاحة دلوقتي - الإشعارات بتوصل على الموبايل' : state.emailNotifications ? `مفعّلة على ${state.email || 'إيميلك'}` : 'مقفولة'}
            </span>
          </div>
          <button className="btn small" onClick={toggleEmail} disabled={busy === 'email' || !state.mailConfigured}>
            {state.emailNotifications ? 'إيقاف الإيميل' : 'تفعيل الإيميل'}
          </button>
        </div>
      </div>

      {msg && <div className="success">{msg}</div>}
      {error && <div className="error">{error}</div>}
      <button className="btn small" onClick={sendTest} disabled={busy === 'test'}>
        {busy === 'test' ? 'جاري الإرسال...' : 'ابعت إشعار تجريبي'}
      </button>
    </div>
  );
}
