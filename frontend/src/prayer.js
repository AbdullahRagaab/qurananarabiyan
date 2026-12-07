// Prayer times and qibla direction, calculated inside the app: no API, no account,
// works with no internet. Standard solar equations (the same ones PrayTimes uses).
const DEG = Math.PI / 180;
const dsin = (d) => Math.sin(d * DEG);
const dcos = (d) => Math.cos(d * DEG);
const dtan = (d) => Math.tan(d * DEG);
const darcsin = (x) => Math.asin(x) / DEG;
const darccos = (x) => Math.acos(x) / DEG;
const darctan2 = (y, x) => Math.atan2(y, x) / DEG;
const darccot = (x) => Math.atan(1 / x) / DEG;
const fix = (a, b) => { const r = a - b * Math.floor(a / b); return r < 0 ? r + b : r; };
const fixAngle = (a) => fix(a, 360);
const fixHour = (a) => fix(a, 24);

// Egypt: Egyptian General Authority of Survey. The other two are here for travel.
export const METHODS = {
  egypt: { label: 'الهيئة المصرية العامة للمساحة', fajr: 19.5, isha: 17.5 },
  mwl: { label: 'رابطة العالم الإسلامي', fajr: 18, isha: 17 },
  umm: { label: 'أم القرى (مكة)', fajr: 18.5, isha: null, ishaMinutes: 90 },
};

export const CITIES = [
  { id: 'cairo', name: 'القاهرة', lat: 30.0444, lng: 31.2357 },
  { id: 'giza', name: 'الجيزة', lat: 30.0131, lng: 31.2089 },
  { id: 'alex', name: 'الإسكندرية', lat: 31.2001, lng: 29.9187 },
  { id: 'mansoura', name: 'المنصورة', lat: 31.0409, lng: 31.3785 },
  { id: 'tanta', name: 'طنطا', lat: 30.7865, lng: 31.0004 },
  { id: 'zagazig', name: 'الزقازيق', lat: 30.5877, lng: 31.502 },
  { id: 'damanhour', name: 'دمنهور', lat: 31.0341, lng: 30.4682 },
  { id: 'ismailia', name: 'الإسماعيلية', lat: 30.5965, lng: 32.2715 },
  { id: 'portsaid', name: 'بورسعيد', lat: 31.2653, lng: 32.3019 },
  { id: 'suez', name: 'السويس', lat: 29.9668, lng: 32.5498 },
  { id: 'banisuef', name: 'بني سويف', lat: 29.0661, lng: 31.0994 },
  { id: 'minya', name: 'المنيا', lat: 28.1099, lng: 30.7503 },
  { id: 'asyut', name: 'أسيوط', lat: 27.1809, lng: 31.1837 },
  { id: 'sohag', name: 'سوهاج', lat: 26.5591, lng: 31.6957 },
  { id: 'qena', name: 'قنا', lat: 26.1551, lng: 32.716 },
  { id: 'luxor', name: 'الأقصر', lat: 25.6872, lng: 32.6396 },
  { id: 'aswan', name: 'أسوان', lat: 24.0889, lng: 32.8998 },
  { id: 'hurghada', name: 'الغردقة', lat: 27.2579, lng: 33.8116 },
  { id: 'sharm', name: 'شرم الشيخ', lat: 27.9158, lng: 34.33 },
  { id: 'matrouh', name: 'مرسى مطروح', lat: 31.3543, lng: 27.2373 },
];

function julian(y, m, d) {
  if (m <= 2) { y -= 1; m += 12; }
  const a = Math.floor(y / 100);
  const b = 2 - a + Math.floor(a / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + b - 1524.5;
}

function sunPosition(jd) {
  const d = jd - 2451545.0;
  const g = fixAngle(357.529 + 0.98560028 * d);
  const q = fixAngle(280.459 + 0.98564736 * d);
  const l = fixAngle(q + 1.915 * dsin(g) + 0.02 * dsin(2 * g));
  const e = 23.439 - 0.00000036 * d;
  const ra = fixHour(darctan2(dcos(e) * dsin(l), dcos(l)) / 15);
  return { decl: darcsin(dsin(e) * dsin(l)), eqt: q / 15 - ra };
}

// The offset the app should use: Egypt's own wall clock for the date being calculated, not the
// device's timezone. A phone set to another zone used to shift every time on the page.
export function egyptOffsetHours(date) {
  try {
    const dtf = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Africa/Cairo', hour12: false,
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
    });
    const parts = dtf.formatToParts(date);
    const get = (t) => Number((parts.find((p) => p.type === t) || {}).value);
    const asUTC = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour') % 24, get('minute'), get('second'));
    return Math.round((asUTC - date.getTime() / 1000 * 1000) / 3600000 * 2) / 2;
  } catch {
    return -new Date().getTimezoneOffset() / 60;
  }
}

// Minutes past midnight on Egypt's clock, so the table and "now" are read on the same clock
// even when the device itself is set to another timezone.
export function cairoMinutes(date) {
  const shifted = new Date(date.getTime() + egyptOffsetHours(date) * 3600000);
  return shifted.getUTCHours() * 60 + shifted.getUTCMinutes();
}

// Returns local clock minutes from midnight for each prayer.
export function prayerTimes({ lat, lng, date = new Date(), method = 'egypt', tzOffsetHours = null }) {
  const m = METHODS[method] || METHODS.egypt;
  const jDate = julian(date.getFullYear(), date.getMonth() + 1, date.getDate()) - lng / (15 * 24);

  const midDay = (t) => fixHour(12 - sunPosition(jDate + t).eqt);
  const angleTime = (angle, t, ccw) => {
    const { decl } = sunPosition(jDate + t);
    const x = (-dsin(angle) - dsin(decl) * dsin(lat)) / (dcos(decl) * dcos(lat));
    if (x > 1 || x < -1) return NaN;
    const dt = darccos(x) / 15;
    return midDay(t) + (ccw ? -dt : dt);
  };
  const asrTime = (factor, t) => {
    const { decl } = sunPosition(jDate + t);
    const angle = -darccot(factor + dtan(Math.abs(lat - decl)));
    return angleTime(angle, t, false);
  };

  const HORIZON = 0.833;
  let t = { fajr: 5 / 24, sunrise: 6 / 24, dhuhr: 12 / 24, asr: 13 / 24, sunset: 18 / 24, isha: 18 / 24 };
  let out = null;
  for (let i = 0; i < 4; i++) {
    const sunrise = angleTime(HORIZON, t.sunrise, true);
    const sunset = angleTime(HORIZON, t.sunset, false);
    out = {
      fajr: angleTime(m.fajr, t.fajr, true),
      sunrise,
      dhuhr: midDay(t.dhuhr),
      asr: asrTime(1, t.asr),
      maghrib: sunset + (m.maghribMinutes || 0) / 60,
      isha: m.isha ? angleTime(m.isha, t.isha, false) : sunset + (m.ishaMinutes || 90) / 60,
    };
    const ok = (v, fallback) => (Number.isFinite(v) ? v / 24 : fallback);
    t = {
      fajr: ok(out.fajr, t.fajr),
      sunrise: ok(sunrise, t.sunrise),
      dhuhr: ok(out.dhuhr, t.dhuhr),
      asr: ok(out.asr, t.asr),
      sunset: ok(sunset, t.sunset),
      isha: ok(out.isha, t.isha),
    };
  }

  // The solar times above are relative to local solar noon; shift them onto the clock.
  const offset = tzOffsetHours === null ? egyptOffsetHours(date) : tzOffsetHours;
  const res = {};
  for (const [k, v] of Object.entries(out)) {
    res[k] = Number.isFinite(v) ? Math.round(fixHour(v + offset - lng / 15) * 60) : null;
  }
  return res;
}

// Bearing from the given point to the Kaaba, degrees clockwise from true north.
export function qiblaBearing(lat, lng) {
  const kLat = 21.4225;
  const kLng = 39.8262;
  const dL = (kLng - lng) * DEG;
  const y = Math.sin(dL);
  const x = dcos(lat) * dtan(kLat) - dsin(lat) * Math.cos(dL);
  return (Math.atan2(y, x) / DEG + 360) % 360;
}

export const PRAYER_LABELS = {
  fajr: 'الفجر',
  sunrise: 'الشروق',
  dhuhr: 'الظهر',
  asr: 'العصر',
  maghrib: 'المغرب',
  isha: 'العشاء',
};

export const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
export const arNum = (n) => String(n).replace(/\d/g, (d) => AR_DIGITS[d]);

// 24h minutes -> "٥:١٢ ص"
export function clock(minutes) {
  if (minutes === null || minutes === undefined) return '-';
  const h24 = Math.floor(minutes / 60) % 24;
  const mm = minutes % 60;
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  const suffix = h24 < 12 ? 'ص' : 'م';
  return `${arNum(h12)}:${arNum(String(mm).padStart(2, '0'))} ${suffix}`;
}
