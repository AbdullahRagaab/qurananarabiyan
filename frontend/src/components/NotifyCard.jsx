import { useEffect, useState } from 'react';
import { api } from '../api';
import { disablePush, enablePush, getSubscription, isIOS, isStandalone, pushSupported, registerServiceWorker, syncPush } from '../push';

// "Enable notifications on your phone" card. Notifications are mobile push only.
export default function NotifyCard() {
  const [state, setState] = useState({ devices: 0, pushConfigured: false });
  const [subscribed, setSubscribed] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');

  useEffect(() => {
    registerServiceWorker();
    api('/api/notifications/me')
      .then(async (d) => {
        let cur = d;
        // The push keys changed on the server, or this phone's registration was dropped:
        // subscribe again silently (the phone already allows notifications) instead of
        // asking the person to allow notifications a second time.
        if (pushSupported() && Notification.permission === 'granted' && (d.keyMismatch || d.devices === 0)) {
          await syncPush();
          const sub = await getSubscription().catch(() => null);
          if (sub) await api('/api/notifications/subscribe', { method: 'POST', body: { subscription: sub.toJSON() } }).catch(() => {});
          const me = await api('/api/notifications/me').catch(() => null);
          if (me) cur = me;
        }
        setState(cur);
        if (cur.devices > 0) setSubscribed(true);
      })
      .catch(() => {});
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
        setMsg('تم إيقاف الإشعارات على هذا الجهاز.');
      } else {
        const cfg = await api('/api/notifications/public-key');
        const sub = await enablePush(cfg.publicKey);
        await api('/api/notifications/subscribe', { method: 'POST', body: { subscription: sub.toJSON() } });
        setSubscribed(true);
        setMsg('تم تفعيل الإشعارات على هذا الجهاز.');
        const me = await api('/api/notifications/me');
        setState(me);
      }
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
      if (d.result.push) parts.push(`إشعار على الهاتف (${d.result.push})`);
      if (!parts.length && d.result.pushFailed) parts.push('فشل الإرسال إلى الجهاز المسجل');
      setMsg(parts.length ? `تم الإرسال: ${parts.join(' + ')}. تحقق من الإشعار.` : 'لم يصل شيء، تحقق من الإعدادات.');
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
      <p className="muted">سنرسل لك إشعارًا على الهاتف قبل موعد الحصة، وعند تأكيد الاشتراك أو رفضه، وعند تسجيل تقرير جديد.</p>

      {!pushSupported() && <div className="info-note">هذا المتصفح لا يدعم إشعارات الهاتف، فجرّب متصفحًا آخر أو ثبّت التطبيق على الشاشة الرئيسية.</div>}
      {iosNeedsInstall && (
        <div className="info-note">
          على الآيفون: من سفاري اضغط زر المشاركة ثم "إضافة إلى الشاشة الرئيسية"، ثم افتح الموقع من الأيقونة وفعّل الإشعارات.
        </div>
      )}

      <div className="notify-rows">
        <div className="notify-row">
          <div>
            <b>إشعارات الهاتف</b>
            <span className="muted">{subscribed ? 'مفعّلة على هذا الجهاز' : state.devices ? `مفعّلة على ${state.devices} جهاز` : 'متوقفة'}</span>
          </div>
          <button className={`btn small ${subscribed ? '' : 'primary'}`} onClick={togglePush} disabled={!pushSupported() || busy === 'push'}>
            {busy === 'push' ? 'لحظة من فضلك...' : subscribed ? 'إيقاف على هذا الجهاز' : 'تفعيل الإشعارات'}
          </button>
        </div>
      </div>

      {msg && <div className="success">{msg}</div>}
      {error && <div className="error">{error}</div>}
      <button className="btn small" onClick={sendTest} disabled={busy === 'test'}>
        {busy === 'test' ? 'جارٍ الإرسال...' : 'إرسال إشعار تجريبي'}
      </button>
    </div>
  );
}
