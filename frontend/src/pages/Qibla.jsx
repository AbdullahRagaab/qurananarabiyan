import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import ThemeToggle from '../ThemeToggle';
import NavMenu from '../NavMenu';
import { CITIES, arNum, qiblaBearing } from '../prayer';
import { loadPlace, savePlace } from './Prayer';
import HomeTitle from '../components/HomeTitle';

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
const NUMBERS = Array.from({ length: 12 }, (_, i) => {
  const deg = i * 30;
  return { deg, x: CX + 100 * Math.sin(rad(deg)), y: CY - 100 * Math.cos(rad(deg)) };
});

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

  const rot = heading === null ? bearing : (bearing - heading + 360) % 360;
  const needPermission = typeof window !== 'undefined'
    && window.DeviceOrientationEvent
    && typeof window.DeviceOrientationEvent.requestPermission === 'function';

  return (
    <div className="layout">
      <header className="topbar">
        <div className="brand-wrap"><ThemeToggle inline /><HomeTitle>اتجاه القبلة</HomeTitle></div><NavMenu inline />
        <nav className="top-nav">
          <Link className="btn ghost" to="/">الرئيسية</Link>
        </nav>
      </header>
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
            <div className="compass">
              <svg className="compass-ring" viewBox="0 0 300 300" aria-hidden="true">
                {TICKS.map((t) => (
                  <line key={t.deg} x1={t.x1} y1={t.y1} x2={t.x2} y2={t.y2} className={t.major ? 'tick major' : 'tick'} />
                ))}
                {NUMBERS.map((n) => (
                  <text key={n.deg} x={n.x} y={n.y} className="ring-num" textAnchor="middle" dominantBaseline="central">
                    {arNum(n.deg)}
                  </text>
                ))}
              </svg>
              <span className="compass-label n">ش</span>
              <span className="compass-label s">ج</span>
              <span className="compass-label e">ق</span>
              <span className="compass-label w">غ</span>
              <div className="compass-needle" style={{ transform: `rotate(${rot}deg)` }} />
              <div className="compass-center">القبلة</div>
            </div>
            {sensor === 'on' && heading !== null && (
              <p className="compass-heading">اتجاه هاتفك الآن: <strong>{arNum(Math.round(heading))}°</strong></p>
            )}
            <p className="qibla-deg">
              اتجاه القبلة من {place.name}: <strong>{arNum(Math.round(bearing))}°</strong> من الشمال
            </p>

            {needPermission && sensor !== 'on' && (
              <button className="btn primary" onClick={enable}>تشغيل البوصلة</button>
            )}
            {sensor === 'on' && <p className="muted small-note">البوصلة تعمل: وجّه أعلى الهاتف للأمام وحرّكه على شكل رقم ٨ مرة لمعايرتها.</p>}
            {sensor === 'off' && (
              <p className="muted small-note">
                هذا المتصفح أو الجهاز لا يعطي قراءة بوصلة، لذلك السهم معروض بالنسبة للشمال:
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
