import { useEffect, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../store';
import { disablePush, enablePush, getSubscription, isIOS, isStandalone, pushSupported, registerServiceWorker, syncPush } from '../push';
import { arCount, arDigits, fmtDateTime } from '../helpers';
import { askConfirm } from './Confirm';

// "a device / two devices / 3 devices / 11 devices": the noun changes with the count.
const DEVICE = ['جهاز واحد', 'جهازين', 'أجهزة', 'جهازًا'];

const AUDIENCE = {
  students: 'كل الطلاب',
  teachers: 'كل المعلمين',
  all: 'الطلاب والمعلمون',
};
const ROLE_AR = { admin: 'إدارة', teacher: 'معلم', student: 'طالب' };

// Who the notification was addressed to, spelled out, so a broadcast row cannot be mistaken
// for a single message and a named row always shows the name.
function audienceLine(n) {
  const who = AUDIENCE[n.audience];
  if (who) {
    const total = n.audienceTotal ? ` (${arDigits(n.audienceTotal)})` : '';
    return `إلى ${who}${total}، ومنهم ${n.name || 'بدون اسم'}`;
  }
  return `إلى ${n.name || 'بدون اسم'}${n.role ? ` - ${ROLE_AR[n.role] || n.role}` : ''}`;
}

// What actually happened on the devices. Four different sentences, because «لم يصل» alone
// covered both "he has no phone registered" and "his phone is registered but notifications
// are off", and those need different fixes.
function reachLine(n) {
  const delivered = n.delivered || 0;
  const failed = n.failed || 0;
  const skipped = n.skipped || 0;
  if (delivered && failed) return { text: `وصل إلى ${arCount(delivered, DEVICE)}، وفشل الإرسال إلى ${arCount(failed, DEVICE)}`, tone: 'warn-line' };
  if (delivered) {
    return {
      text: skipped
        ? `وصل إلى ${arCount(delivered, DEVICE)}، ويوجد ${arCount(skipped, DEVICE)} مسجل والإشعارات غير مفعّلة عليه`
        : `وصل إلى ${arCount(delivered, DEVICE)}`,
      tone: 'ok-line',
    };
  }
  if (failed) return { text: `لم يصل: فشل الإرسال إلى ${arCount(failed, DEVICE)}`, tone: 'warn-line' };
  if (skipped) return { text: 'لم يصل: الجهاز مسجل لكن الإشعارات غير مفعّلة عليه', tone: 'warn-line' };
  return { text: 'لم يصل: لا يوجد جهاز مسجل له', tone: 'warn-line' };
}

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
    if (isAdmin) loadLog();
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

  async function deleteLogRow(n) {
    const ok = await askConfirm({
      message: 'سيتم حذف هذا الإشعار من السجل فقط. الإشعار الذي استلمه الطالب لن يتأثر ولن يُحذف من عنده.',
      danger: true,
      confirmLabel: 'حذف',
    });
    if (!ok) return;
    setError('');
    setMsg('');
    setBusy(n._id);
    try {
      await api(`/api/notifications/log/${n._id}`, { method: 'DELETE' });
      setLog((prev) => prev.filter((x) => x._id !== n._id));
      setMsg('تم حذف الإشعار من السجل.');
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy('');
    }
  }

  async function clearLog() {
    const ok = await askConfirm({
      message: 'سيتم مسح سجل الإشعارات بالكامل. الإشعارات التي وصلت الطلاب لن تتأثر ولن تُحذف من أجهزتهم.',
      danger: true,
      confirmLabel: 'مسح الكل',
    });
    if (!ok) return;
    setError('');
    setMsg('');
    setBusy('clear');
    try {
      const d = await api('/api/notifications/log', { method: 'DELETE' });
      setLog([]);
      setMsg(`تم مسح السجل${d && d.deleted ? ` (${arDigits(d.deleted)} إشعار)` : ''}.`);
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

      {!pushSupported() && <div className="info-note">هذا المتصفح لا يدعم إشعارات الهاتف، فحاول استخدام متصفح آخر أو ثبّت التطبيق على الشاشة الرئيسية.</div>}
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

      {/* The history belongs to the admin: the API refuses it for anyone else, so a student
          or a teacher must not see a section that can never fill. */}
      {isAdmin && (
      <div className="notify-log">
        <h4>سجل الإشعارات المرسلة</h4>
        {!logLoaded && <p className="muted">جارٍ التحميل...</p>}
        {logLoaded && log.length === 0 && (
          <p className="muted">لا توجد إشعارات بعد. سيظهر هنا كل إشعار يرسله النظام: لمن، وماذا، وكم جهازًا وصله.</p>
        )}
        {log.length > 0 && (
          <div className="log-head">
            <p className="muted">آخر {arDigits(log.length)} إشعارًا أرسلها النظام، لمن، ومن وصل إليه.</p>
            <button className="btn small" onClick={clearLog} disabled={busy === 'clear'}>
              {busy === 'clear' ? 'جارٍ المسح...' : 'مسح السجل بالكامل'}
            </button>
          </div>
        )}
        <div className="list">
            {log.map((n) => {
              const reach = reachLine(n);
              return (
                <div className="card row-card notify-log-row" key={n._id}>
                  <div className="row-main">
                    <strong>{n.title || 'إشعار'}</strong>
                    <span className="muted">{audienceLine(n)}</span>
                    {n.body && <span className="muted">{n.body}</span>}
                    <span className={reach.tone}>{reach.text}</span>
                    <span className="muted">{fmtDateTime(n.at)}</span>
                  </div>
                  <button className="btn small" onClick={() => deleteLogRow(n)} disabled={busy === n._id}>
                    {busy === n._id ? 'جارٍ الحذف...' : 'حذف'}
                  </button>
                </div>
              );
            })}
        </div>
      </div>
      )}
    </div>
  );
}
