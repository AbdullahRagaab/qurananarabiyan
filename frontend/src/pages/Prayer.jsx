import PageHeader from '../components/PageHeader';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import ThemeToggle from '../ThemeToggle';
import NavMenu from '../NavMenu';
import { CITIES, METHODS, PRAYER_LABELS, arNum, cairoMinutes, clock, prayerTimes } from '../prayer';
import { arCount } from '../helpers';

const PLACE_KEY = 'qa_place';
const METHOD_KEY = 'qa_prayer_method';

export function loadPlace() {
  try {
    const raw = localStorage.getItem(PLACE_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      if (p && Number.isFinite(p.lat) && Number.isFinite(p.lng)) return p;
    }
  } catch (e) {
    /* ignore */
  }
  return CITIES[0];
}

export function savePlace(place) {
  try {
    localStorage.setItem(PLACE_KEY, JSON.stringify(place));
  } catch (e) {
    /* ignore */
  }
}

const ORDER = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];
const PRAYERS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];

function gapText(mins) {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  const parts = [];
  if (h > 0) parts.push(arCount(h, ['ساعة', 'ساعتين', 'ساعات', 'ساعة']));
  if (m > 0) parts.push(arCount(m, ['دقيقة', 'دقيقتين', 'دقائق', 'دقيقة']));
  return `بعد ${parts.join(' و')}`;
}

export default function Prayer() {
  const [place, setPlace] = useState(loadPlace);
  const [method, setMethod] = useState(() => {
    try { return localStorage.getItem(METHOD_KEY) || 'egypt'; } catch (e) { return 'egypt'; }
  });
  const [now, setNow] = useState(new Date());
  const [geo, setGeo] = useState('idle'); // idle | busy | fail

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(t);
  }, []);

  const times = useMemo(
    () => prayerTimes({ lat: place.lat, lng: place.lng, date: now, method }),
    [place.lat, place.lng, now.getDate(), now.getMonth(), method] // eslint-disable-line react-hooks/exhaustive-deps
  );
  const tomorrow = useMemo(() => {
    const d = new Date(now);
    d.setDate(d.getDate() + 1);
    return prayerTimes({ lat: place.lat, lng: place.lng, date: d, method });
  }, [place.lat, place.lng, now.getDate(), now.getMonth(), method]); // eslint-disable-line react-hooks/exhaustive-deps

  const mins = cairoMinutes(now);
  // One value for the headline, the row and the countdown: today's table first, and only when
  // the day is over does it read tomorrow's fajr, carried past midnight once, in one place.
  let nextKey = PRAYERS.find((k) => times[k] !== null && times[k] > mins);
  let nextAt = nextKey ? times[nextKey] : null;
  let nextTomorrow = false;
  if (!nextKey) {
    nextKey = 'fajr';
    nextAt = tomorrow.fajr === null ? null : tomorrow.fajr + 24 * 60;
    nextTomorrow = nextAt !== null;
  }

  function pickCity(id) {
    const c = CITIES.find((x) => x.id === id);
    if (!c) return;
    const p = { id: c.id, name: c.name, lat: c.lat, lng: c.lng };
    setPlace(p);
    savePlace(p);
    setGeo('idle');
  }

  function useMyLocation() {
    if (!navigator.geolocation) { setGeo('fail'); return; }
    setGeo('busy');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const p = { id: 'gps', name: 'موقعي الحالي', lat: pos.coords.latitude, lng: pos.coords.longitude };
        setPlace(p);
        savePlace(p);
        setGeo('idle');
      },
      () => setGeo('fail'),
      { enableHighAccuracy: false, timeout: 12000, maximumAge: 600000 }
    );
  }

  function changeMethod(e) {
    const m = e.target.value;
    setMethod(m);
    try { localStorage.setItem(METHOD_KEY, m); } catch (err) { /* ignore */ }
  }

  return (
    <div className="layout">
      <PageHeader title={'مواقيت الصلاة'} extra={[]} />
      <main className="content">
        <div className="card">
          <div className="city-row">
            <select value={place.id || 'cairo'} onChange={(e) => pickCity(e.target.value)}>
              {CITIES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              {place.id === 'gps' && <option value="gps">موقعي الحالي</option>}
            </select>
            <button className="btn small" onClick={useMyLocation} disabled={geo === 'busy'}>
              {geo === 'busy' ? 'جارٍ تحديد الموقع...' : 'استخدم موقعي'}
            </button>
          </div>
          {geo === 'fail' && <p className="error">لم نتمكن من قراءة موقعك. اختر المدينة من القائمة، والمواقيت تُحسب بنفس الدقة.</p>}
          {place.id === 'gps' && <p className="muted small-note">المواقيت محسوبة على {place.lat.toFixed(3)}، {place.lng.toFixed(3)}.</p>}

          <div className="prayer-next">
            <span className="muted">الصلاة القادمة</span>
            <span className="big">{PRAYER_LABELS[nextKey]} {nextAt !== null ? clock(nextAt) : ''}</span>
            {nextAt !== null && <span className="muted">{gapText(Math.max(0, nextAt - mins))}</span>}
          </div>

          <div className="prayer-list">
            {ORDER.map((k) => {
              // The row marked "next" reads the same value as the headline, so the two can
              // never show different times; after العشاء that value is tomorrow's فجر.
              const isNext = k === nextKey;
              const shown = isNext && nextAt !== null ? nextAt : times[k];
              return (
                <div key={k} className={`prayer-row ${isNext ? 'next' : ''}`}>
                  <span>
                    {PRAYER_LABELS[k]}
                    {isNext && nextTomorrow && <span className="day-tag">غداً</span>}
                  </span>
                  <span className="prayer-time">{clock(shown)}</span>
                </div>
              );
            })}
          </div>

          <div className="city-row" style={{ marginTop: 12 }}>
            <label className="muted small-note" htmlFor="method">طريقة الحساب</label>
            <select id="method" value={method} onChange={changeMethod}>
              {Object.entries(METHODS).map(([k, m]) => <option key={k} value={k}>{m.label}</option>)}
            </select>
          </div>
          <p className="muted small-note">
            الحساب داخل التطبيق بدون أي خدمة خارجية، ويعمل بدون إنترنت. المواقيت تقديرية بحسب طريقة الحساب المختارة،
            ويُفضّل مطابقتها مرة مع مواقيت المسجد في أول يوم.
          </p>
        </div>
      </main>
    </div>
  );
}
