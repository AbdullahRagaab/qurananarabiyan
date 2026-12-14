import PageHeader from '../components/PageHeader';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import ThemeToggle from '../ThemeToggle';
import NavMenu from '../NavMenu';
import { CITIES, arNum, qiblaBearing } from '../prayer';
import { loadPlace, savePlace } from './Prayer';

// The degree ring: a tick every 5°, a longer one every 30°, and the number at every 30°.
// The dial itself does not turn (the needle does), so the numbers stay upright and readable.
const CX = 150;
const CY = 150;
const rad = (deg) => (deg * Math.PI) / 180;
const TICKS = Array.from({ length: 72 }, (_, i) => {
  const deg = i * 5;
  const major = deg % 30 === 0;
  const inner = major ? 122 : 130;
  return { deg, major, x1: CX + inner * Math.sin(rad(deg)), y1: CY - inner * Math.cos(rad(deg)), x2: CX + 138 * Math.sin(rad(deg)), y2: CY - 138 * Math.cos(rad(deg)) };
});
// The four cardinal points carry their word instead of a number, so the number ring skips them.
const NUMBERS = Array.from({ length: 12 }, (_, i) => i * 30)
  .filter((deg) => deg % 90 !== 0)
  .map((deg) => ({ deg, x: CX + 100 * Math.sin(rad(deg)), y: CY - 100 * Math.cos(rad(deg)) }));

// Within this many degrees of the qibla the compass counts as aligned. It lets go a little
// later than it catches, so a hand that wobbles on the edge does not flicker the colour.
const ALIGN_ON = 4;
const ALIGN_OFF = 7;
const angDiff = (a, b) => {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
};

export default function Qibla() {
  const [place, setPlace] = useState(loadPlace);
  const [heading, setHeading] = useState(null);
  const [sensor, setSensor] = useState('idle'); // idle | on | off | denied
  const [geo, setGeo] = useState('idle');

  const bearing = qiblaBearing(place.lat, place.lng);

  useEffect(() => {
    let got = false;
    function fromEvent(e) {
      if (typeof e.webkitCompassHeading === 'number') { got = true; setHeading(e.webkitCompassHeading); setSensor('on'); return; }
      if (e.absolute && typeof e.alpha === 'number') { got = true; setHeading((360 - e.alpha) % 360); setSensor('on'); }
    }
    window.addEventListener('deviceorientationabsolute', fromEvent, true);
    window.addEventListener('deviceorientation', fromEvent, true);
    const t = setTimeout(() => { if (!got) setSensor((s) => (s === 'on' ? s : 'off')); }, 1500);
    return () => {
      clearTimeout(t);
      window.removeEventListener('deviceorientationabsolute', fromEvent, true);
      window.removeEventListener('deviceorientation', fromEvent, true);
    };
  }, []);

  async function enable() {
    try {
      const ask = window.DeviceOrientationEvent && window.DeviceOrientationEvent.requestPermission;
      if (ask) {
        const res = await window.DeviceOrientationEvent.requestPermission();
        if (res !== 'granted') { setSensor('denied'); return; }
      }
      setSensor('idle');
    } catch (e) {
      setSensor('denied');
    }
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

  // The dial is fixed with north up. The gold marker sits at the qibla bearing; the needle is
  // the phone's own heading, so turning the phone walks the needle onto the marker. Without a
  // compass reading the needle rests on the marker and nothing counts as aligned.
  const rot = heading === null ? bearing : heading;
  const [aligned, setAligned] = useState(false);
  const wasAligned = useRef(false);
  useEffect(() => {
    if (heading === null) { wasAligned.current = false; setAligned(false); return; }
    const d = angDiff(heading, bearing);
    const next = wasAligned.current ? d <= ALIGN_OFF : d <= ALIGN_ON;
    if (next && !wasAligned.current) {
      try { if (navigator.vibrate) navigator.vibrate(60); } catch (e) { /* no haptics here */ }
    }
    wasAligned.current = next;
    setAligned(next);
  }, [heading, bearing]);
  const mx = CX + 128 * Math.sin(rad(bearing));
  const my = CY - 128 * Math.cos(rad(bearing));
  const needPermission = typeof window !== 'undefined'
    && window.DeviceOrientationEvent
    && typeof window.DeviceOrientationEvent.requestPermission === 'function';

  return (
    <div className="layout">
      <PageHeader title={'اتجاه القبلة'} extra={[]} />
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
          {geo === 'fail' && <p className="error">لم نتمكن من قراءة موقعك. اختر المدينة، والاتجاه يُحسب بنفس الدقة.</p>}

          <div className="qibla-wrap">
            <div className={aligned ? 'compass aligned' : 'compass'}>
              <svg className="compass-ring" viewBox="0 0 300 300" aria-hidden="true">
                {TICKS.map((t) => (
                  <line key={t.deg} x1={t.x1} y1={t.y1} x2={t.x2} y2={t.y2} className={t.major ? 'tick major' : 'tick'} />
                ))}
                <g className="qibla-marker" transform={`translate(${mx.toFixed(1)} ${my.toFixed(1)})`}>
                  <circle r="13" className="qm-disc" />
                  <rect x="-6" y="-6" width="12" height="12" rx="1.5" className="qm-kaaba" />
                  <rect x="-6" y="-2.6" width="12" height="2.2" className="qm-band" />
                </g>
                {NUMBERS.map((n) => (
                  <text key={n.deg} x={n.x} y={n.y} className="ring-num" textAnchor="middle" dominantBaseline="central">
                    {arNum(n.deg)}
                  </text>
                ))}
              </svg>
              <span className="compass-label n">الشمال</span>
              <span className="compass-label s">الجنوب</span>
              <span className="compass-label e">الشرق</span>
              <span className="compass-label w">الغرب</span>
              <div className="compass-needle" style={{ transform: `rotate(${rot}deg)` }} />
              <div className="compass-center">القبلة</div>
            </div>
            {sensor === 'on' && heading !== null && (
              <p className="compass-heading">اتجاه هاتفك الآن: <strong>{arNum(Math.round(heading))}°</strong></p>
            )}
            {aligned && <p className="qibla-aligned" role="status">أنت في اتجاه القبلة</p>}
            <p className="qibla-deg">
              اتجاه القبلة من {place.name}: <strong>{arNum(Math.round(bearing))}°</strong> من الشمال
            </p>

            {needPermission && sensor !== 'on' && (
              <button className="btn primary" onClick={enable}>تشغيل البوصلة</button>
            )}
            {sensor === 'on' && <p className="muted small-note">البوصلة تعمل: وجّه أعلى الهاتف للأمام وحرّكه على شكل رقم ٨ مرة لمعايرتها.</p>}
            {sensor === 'off' && (
              <p className="muted small-note">
                هذا المتصفح أو الجهاز لا يوفّر قراءة للبوصلة، لذلك يُعرض السهم بالنسبة إلى الشمال:
                اتجه بحيث يكون الشمال خلفك بمقدار {arNum(Math.round(bearing))}°.
              </p>
            )}
            {sensor === 'denied' && <p className="error">تم رفض إذن البوصلة. يمكنك السماح به من إعدادات المتصفح، أو استخدام الزاوية المكتوبة أعلاه مع بوصلة عادية.</p>}
          </div>

          <p className="muted small-note">
            الحساب داخل التطبيق بدون إنترنت. دقة البوصلة تعتمد على حساس الهاتف؛ إن كان الاتجاه غير ثابت فابتعد عن المعادن
            وأعد المعايرة.
          </p>
        </div>
      </main>
    </div>
  );
}
