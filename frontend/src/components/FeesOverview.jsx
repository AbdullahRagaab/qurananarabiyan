import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import { arCount } from '../helpers';

// The four months the academy collects for, oldest first so the newest sits at the end of the strip.
export function monthOptions() {
  const out = [];
  const d = new Date();
  for (let i = 3; i >= 0; i--) {
    const x = new Date(d.getFullYear(), d.getMonth() - i, 1);
    out.push(`${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`);
  }
  return out;
}

// The month's money picture: who paid, whose transfer is waiting for review, who has not paid yet,
// plus the reminder action. المدفوعات owns the month, so it comes in as an argument and every
// block on that screen reads from one fetch.
export function useFeesOverview(month, onChanged) {
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(() => {
    api(`/api/subscriptions/overview?month=${month}`)
      .then(setData)
      .catch((e) => setError(e.message));
  }, [month]);
  useEffect(load, [load]);

  async function remind(studentId) {
    setBusy(studentId || 'all');
    setError('');
    setMsg('');
    try {
      const body = studentId ? { studentId, month } : { all: true, month };
      const d = await api('/api/subscriptions/remind', { method: 'POST', body });
      setMsg(
        d.sent
          ? `تم إرسال التذكير إلى ${arCount(d.sent, ['طالب واحد', 'طالبين', 'طلاب', 'طالبًا'])}.`
          : 'تم تسجيل التذكير، لكن لم يصل لأي جهاز (الطالب لم يفعّل الإشعارات).'
      );
      load();
      if (onChanged) onChanged();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy('');
    }
  }

  return { data, busy, msg, setMsg, error, setError, remind, reload: load };
}
