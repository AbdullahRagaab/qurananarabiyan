import { useEffect, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../store';
import { disablePush, enablePush, getSubscription, isIOS, isStandalone, pushSupported, registerServiceWorker, syncPush } from '../push';
import { arDigits, fmtDateTime } from '../helpers';

// "Enable notifications on your phone" card. Notifications are mobile push only.
export default function NotifyCard() {
  const [state, setState] = useState({ devices: 0, pushConfigured: false });
  const [subscribed, setSubscribed] = useState(false);
  // Nothing about this device's state is known until both calls come back, so the row shows a
  // neutral waiting state. Rendering the green «تفعيل» button first made it flash on every open.
  const [ready, setReady] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [log, setLog] = useState([]);
  const [logLoaded, setLogLoaded] = useState(false);
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const [bc, setBc] = useState({ audience: 'students', title: '', body: '' });
  const [bcBusy, setBcBusy] = useState(false);
  const [bcMsg, setBcMsg] = useState('');

  // The history is admin-only: a student's request is refused and the section stays hidden.
  const loadLog = () => {
    api('/api/notifications/log')
      .then((d) => { setLog(d.notifications || []); setLogLoaded(true); })
      .catch(() => setLogLoaded(true));
  };

  useEffect(() => {
    registerServiceWorker();
    const meReq = api('/api/notifications/me')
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
    const subReq = getSubscription().then((s) => setSubscribed(!!s)).catch(() => {});
    Promise.allSettled([meReq, subReq]).then(() => setReady(true));
    loadLog();
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
      loadLog();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy('');
    }
  }

  async function sendBroadcast(e) {
    e.preventDefault();
    setBcMsg('');
    setError('');
    if (!bc.title.trim() || !bc.body.trim()) {
      setError('اكتب عنوان الإشعار ونصه');
      return;
    }
    setBcBusy(true);
    try {
      const d = await api('/api/notifications/broadcast', { method: 'POST', body: bc });
      setBcMsg(
        d.reached
          ? `تم الإرسال إلى ${arDigits(d.targeted)} مستخدمًا، ووصل إلى ${arDigits(d.reached)} منهم (${arDigits(d.devices)} جهاز).`
          : `تم الإرسال إلى ${arDigits(d.targeted)} مستخدمًا، لكن لم يصل إلى أي جهاز مفعّل.`
      );
      setBc({ ...bc, title: '', body: '' });
      loadLog();
    } catch (err) {
      setError(err.message);
    } finally {
      setBcBusy(false);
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
            <span className="muted">{!ready ? 'جارٍ التحقق...' : subscribed ? 'مفعّلة على هذا الجهاز' : state.devices ? `مفعّلة على ${state.devices} جهاز` : 'متوقفة'}</span>
          </div>
          {!ready ? (
            <button className="btn small" disabled>لحظة من فضلك...</button>
          ) : (
            <button className={`btn small ${subscribed ? '' : 'primary'}`} onClick={togglePush} disabled={!pushSupported() || busy === 'push'}>
              {busy === 'push' ? 'لحظة من فضلك...' : subscribed ? 'إيقاف على هذا الجهاز' : 'تفعيل الإشعارات'}
            </button>
          )}
        </div>
      </div>

      {msg && <div className="success">{msg}</div>}
      {error && <div className="error">{error}</div>}
      <button className="btn small" onClick={sendTest} disabled={busy === 'test'}>
        {busy === 'test' ? 'جارٍ الإرسال...' : 'إرسال إشعار تجريبي'}
      </button>

      {isAdmin && (
        <form className="card broadcast-card" onSubmit={sendBroadcast} noValidate>
          <h3>إرسال إشعار لكل الطلاب أو المعلمين</h3>
          <p className="muted">يصل كإشعار على هواتف من فعّلوا الإشعارات، ويُسجَّل في السجل بالأسفل.</p>
          <div className="grid2">
            <label>الفئة
              <select value={bc.audience} onChange={(e) => setBc({ ...bc, audience: e.target.value })}>
                <option value="students">كل الطلاب</option>
                <option value="teachers">كل المعلمين</option>
                <option value="all">الطلاب والمعلمون</option>
              </select>
            </label>
            <label>عنوان الإشعار
              <input value={bc.title} onChange={(e) => setBc({ ...bc, title: e.target.value })} maxLength={120} placeholder="مثال: موعد اختبار الحفظ" />
            </label>
          </div>
          <label>نص الإشعار
            <textarea value={bc.body} onChange={(e) => setBc({ ...bc, body: e.target.value })} rows={3} maxLength={400} />
          </label>
          {bcMsg && <div className="success">{bcMsg}</div>}
          <button className="btn primary" disabled={bcBusy}>{bcBusy ? 'جارٍ الإرسال...' : 'إرسال الإشعار'}</button>
        </form>
      )}

      <div className="notify-log">
        <h4>سجل الإشعارات المرسلة</h4>
        {!logLoaded && <p className="muted">جارٍ التحميل...</p>}
        {logLoaded && log.length === 0 && (
          <p className="muted">لا توجد إشعارات بعد. سيظهر هنا كل إشعار يرسله النظام: لمن، وماذا، وكم جهازًا وصله.</p>
        )}
        {log.length > 0 && <p className="muted">آخر {arDigits(log.length)} إشعارًا أرسلها النظام، ومن وصل إليه.</p>}
        <div className="list">
            {log.map((n) => (
              <div className="card row-card" key={n._id}>
                <div className="row-main">
                  <strong>{n.title || 'إشعار'}</strong>
                  <span className="muted">
                    {n.name || 'بدون اسم'}
                    {n.role ? ` - ${n.role === 'admin' ? 'إدارة' : n.role === 'teacher' ? 'معلم' : 'طالب'}` : ''}
                  </span>
                  {n.body && <span className="muted">{n.body}</span>}
                  <span className="muted">
                    {n.delivered > 0
                      ? `وصل إلى ${arDigits(n.delivered)} جهاز${n.failed ? `، وفشل ${arDigits(n.failed)}` : ''}`
                      : 'لم يصل إلى أي جهاز (لا يوجد جهاز مشترك)'}
                  </span>
                  <span className="muted">{fmtDateTime(n.at)}</span>
                </div>
              </div>
            ))}
        </div>
      </div>
    </div>
  );
}
