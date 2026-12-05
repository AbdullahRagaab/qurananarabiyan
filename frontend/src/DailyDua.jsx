import { useEffect, useState } from 'react';

const KEY = 'qa-dua-day';
const URL_DUAS = '/dua/duas-v1.json';

// Local calendar date of this device, e.g. 2026-12-05, and a day number that changes at local midnight.
function today() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return {
    label: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    num: Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000),
  };
}

export default function DailyDua() {
  const [dua, setDua] = useState(null);

  useEffect(() => {
    const t = today();
    let seen = null;
    try { seen = localStorage.getItem(KEY); } catch (e) { /* ignore */ }
    if (seen === t.label) return undefined;
    let alive = true;
    fetch(URL_DUAS)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('dua'))))
      .then((data) => {
        if (!alive || !data.items || !data.items.length) return;
        // Mark the day only once the dua is really shown, so an offline start does not use up the day.
        try { localStorage.setItem(KEY, t.label); } catch (e) { /* ignore */ }
        // 'qa-dua-force' (an item number) lets us check a specific dua on a test device; normal users never have it.
        let force = null;
        try { force = localStorage.getItem('qa-dua-force'); } catch (e) { /* ignore */ }
        const idx = force !== null && force !== '' ? Number(force) % data.items.length : t.num % data.items.length;
        setDua({ ...data.items[idx], credit: data.credit });
      })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  if (!dua) return null;
  const close = () => setDua(null);
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="dua-title" onClick={close}>
      <div className="modal dua-modal" onClick={(e) => e.stopPropagation()}>
        <h3 id="dua-title" className="dua-title">دعاء اليوم</h3>
        <p className={dua.kind === 'quran' ? 'dua-text dua-quran' : 'dua-text'}>{dua.text}</p>
        <p className="muted dua-source">{dua.source}</p>
        <button className="btn primary" onClick={close} autoFocus>آمين، جزاكم الله خيرًا</button>
        <p className="muted dua-credit">{dua.credit}</p>
      </div>
    </div>
  );
}
