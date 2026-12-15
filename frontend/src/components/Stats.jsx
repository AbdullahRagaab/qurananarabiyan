import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import { Skeleton } from './Loading';

// How many phones installed the app, how many people opened the site, and what they did after
// that. Everything comes from the academy's own database, so this screen costs nothing to run
// and needs no service.
const PLATFORM_AR = { android: 'أندرويد', ios: 'آيفون', desktop: 'كمبيوتر', other: 'أخرى' };

// The periods the chart, the funnel and the period figures are read over. The all-time figures
// at the top never move with this choice.
const PERIODS = [
  { days: 7, label: '٧ أيام', phrase: 'خلال آخر ٧ أيام' },
  { days: 30, label: '٣٠ يومًا', phrase: 'خلال آخر ٣٠ يومًا' },
  { days: 90, label: '٩٠ يومًا', phrase: 'خلال آخر ٩٠ يومًا' },
];

const fmt = (n) => Number(n || 0).toLocaleString('ar-EG');
const pct = (part, whole) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

function longDay(ymd) {
  try {
    return new Date(`${ymd}T00:00:00`).toLocaleDateString('ar-EG', { day: 'numeric', month: 'long' });
  } catch (e) {
    return ymd;
  }
}

function shortDay(ymd) {
  const [, m, d] = ymd.split('-').map(Number);
  return `${d}/${m}`;
}

// One figure that is an all-time total, with the figure for the chosen period written plainly
// underneath. The label says «إجمالي» above the number, so the total can never be read as a
// period number.
function StatTile({ label, value, sub, hint }) {
  return (
    <div className="stats-tile">
      <span className="stats-tile-label">{label}</span>
      <b className={Number(value) ? 'stats-tile-num' : 'stats-tile-num zero'}>{fmt(value)}</b>
      {hint && <span className="muted stats-note">{hint}</span>}
      {sub && <span className="stats-tile-sub">{sub}</span>}
    </div>
  );
}

// The line for the chosen period: a bar per day for opens, a gold line and a point per day for
// installs, on one scale so the two can be read against each other. The oldest day sits on the
// right, where the eye starts. Pointing at a day, or tapping it, reads out that day.
function Chart({ days }) {
  const [picked, setPicked] = useState(null);
  const top = Math.max(1, ...days.map((d) => Math.max(d.visits, d.installs)));
  // A round top for the scale, so the gridline numbers are readable.
  const step = Math.max(1, Math.ceil(top / 4));
  const scaleTop = step * 4;
  const lines = [scaleTop, scaleTop - step, scaleTop - step * 2, scaleTop - step * 3, 0];
  const n = days.length || 1;
  // Every fifth day on a 30-day line, every fifteenth on a 90-day line, and every day on a week.
  const labelEvery = n <= 7 ? 1 : n <= 30 ? 5 : 15;
  const shown = picked === null ? null : days[picked];
  const points = days
    .map((d, i) => `${100 - ((i + 0.5) / n) * 100},${100 - (d.installs / scaleTop) * 100}`)
    .join(' ');

  return (
    <div className="stats-chart-wrap">
      <div className="stats-readout" aria-live="polite">
        {shown
          ? `${longDay(shown.date)}: ${fmt(shown.visits)} زيارة، ${fmt(shown.installs)} تثبيت`
          : 'مرّر على أي يوم، أو اضغط عليه، لعرض أرقامه'}
      </div>
      <div className="stats-plot">
        <div className="stats-scale" aria-hidden="true">
          {lines.map((v) => <span key={v}>{fmt(v)}</span>)}
        </div>
        <div className="stats-chart-body">
          <div className="stats-grid" aria-hidden="true">
            {lines.map((v) => <span key={v} />)}
          </div>
          <div className="stats-chart" role="img" aria-label={`الزيارات والتثبيت في ${days.length} يومًا`}>
            <svg className="stats-line" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              <polyline points={points} vectorEffect="non-scaling-stroke" />
            </svg>
            {days.map((d, i) => (
              <button
                type="button"
                key={d.date}
                className={picked === i ? 'stats-col on' : 'stats-col'}
                aria-label={`${longDay(d.date)}: ${fmt(d.visits)} زيارة، ${fmt(d.installs)} تثبيت`}
                onMouseEnter={() => setPicked(i)}
                onMouseLeave={() => setPicked(null)}
                onFocus={() => setPicked(i)}
                onBlur={() => setPicked(null)}
                onClick={() => setPicked(i)}
              >
                <span className="stats-bar" style={{ height: `${(d.visits / scaleTop) * 100}%` }} />
                {d.installs > 0 && (
                  <span className="stats-dot" style={{ bottom: `${(d.installs / scaleTop) * 100}%` }} />
                )}
              </button>
            ))}
          </div>
          <div className="stats-days" aria-hidden="true">
            {days.map((d, i) => (
              <span key={d.date}>{i % labelEvery === 0 ? shortDay(d.date) : ''}</span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// One step of the funnel: the figure, its share of the people who opened the site, and a bar
// that makes the drop visible.
function FunnelRow({ label, value, of, note }) {
  const share = Math.min(100, pct(value, of));
  // Accounts and payments that predate the counting can outnumber the opens in the same window.
  // Saying that plainly is better than printing a share above 100%.
  const beyond = of > 0 && value > of;
  return (
    <div className="stats-funnel-row">
      <div className="stats-funnel-top">
        <span>{label}</span>
        <b>{fmt(value)}</b>
      </div>
      <div className="stats-funnel-bar" aria-hidden="true"><i style={{ width: `${share}%` }} /></div>
      <div className="stats-funnel-note">
        {of === 0
          ? 'لا زيارات في هذه المدة'
          : beyond
            ? 'أكثر من عدد من فتحوا الموقع، لأن هذه السجلات سابقة لبدء العدّ'
            : `٪${fmt(share)} ممن فتحوا الموقع`}
        {note && !beyond ? ` · ${note}` : ''}
      </div>
    </div>
  );
}

export default function Stats() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [period, setPeriod] = useState(30);

  const load = useCallback(() => {
    api('/api/stats/overview')
      .then((d) => {
        setData(d);
        setError('');
      })
      .catch((e) => setError(e.message));
  }, []);

  useEffect(load, [load]);

  // A number that changes while the screen is open should not need a reload.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') load();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [load]);

  if (!data && error) {
    return (
      <div className="card">
        <p className="muted">{error}</p>
        <button className="btn" onClick={load}>إعادة المحاولة</button>
      </div>
    );
  }
  if (!data) {
    return (
      <div className="dash stats-screen">
        <div className="dash-head"><h1 className="dash-h1">الإحصائيات</h1></div>
        <Skeleton variant="cards" rows={4} />
      </div>
    );
  }

  const { totals, periods, days, platforms, lastInstallAt } = data;
  const chosen = PERIODS.find((p) => p.days === period) || PERIODS[1];
  const window = periods[period] || {};
  const shown = days.slice(-period);
  const empty = !totals.visits && !totals.installs;
  const deviceRows = platforms.filter((p) => p.installs > 0);
  const deviceTop = Math.max(1, ...platforms.map((p) => p.installs));

  return (
    <div className="dash stats-screen">
      <div className="dash-head">
        <h1 className="dash-h1">الإحصائيات</h1>
      </div>

      {empty ? (
        <div className="dash-card stats-empty">
          <b>لا توجد أرقام بعد</b>
          <p className="muted">
            يبدأ العدّ من أول فتح للموقع أو تثبيت للتطبيق. الأرقام تظهر هنا تلقائيًا، ولا حاجة إلى أي إعداد.
          </p>
        </div>
      ) : (
        <>
          <div className="stats-tiles">
            <StatTile
              label="إجمالي التثبيت"
              value={totals.installs}
              sub={`${chosen.phrase}: ${fmt(window.installs)}`}
            />
            <StatTile
              label="إجمالي الزيارات"
              value={totals.visits}
              hint="كل فتح للموقع، مع التكرار"
              sub={`${chosen.phrase}: ${fmt(window.visits)}`}
            />
            <StatTile
              label="إجمالي الزوار المختلفين"
              value={totals.visitors}
              hint="كل جهاز يُحسب مرة واحدة"
              sub={`${chosen.phrase}: ${fmt(window.visitors)}`}
            />
          </div>

          {/* The period changes the line, the funnel and the period figures. The totals above
              stay as they are. */}
          <div className="stats-chips" role="group" aria-label="مدة الأرقام">
            {PERIODS.map((p) => (
              <button
                key={p.days}
                type="button"
                className={p.days === period ? 'dash-chip on' : 'dash-chip'}
                aria-pressed={p.days === period}
                onClick={() => setPeriod(p.days)}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="dash-grid">
            <div className="dash-main">
              <div className="dash-card">
                <div className="dash-card-head">الزيارات والتثبيت</div>
                <div className="stats-legend">
                  <span><i className="stats-key bar" aria-hidden="true" />زيارات</span>
                  <span><i className="stats-key line" aria-hidden="true" />تثبيت</span>
                </div>
                <Chart days={shown} />
              </div>

              <div className="dash-card">
                <div className="dash-card-head">من الزيارة إلى الاشتراك</div>
                <div className="stats-funnel">
                  <FunnelRow label="فتحوا الموقع" value={window.visitors} of={window.visitors} />
                  <FunnelRow label="أنشأوا حسابًا" value={window.accounts} of={window.visitors} />
                  <FunnelRow
                    label="اشتركوا ودفعوا"
                    value={window.subscribers}
                    of={window.visitors}
                    note={window.accounts ? `٪${fmt(pct(window.subscribers, window.accounts))} ممن أنشأوا حسابًا` : ''}
                  />
                </div>
                <p className="muted stats-note">
                  الأرقام من سجلات الأكاديمية نفسها: الحسابات التي أُنشئت في المدة، والاشتراكات التي تأكّد دفعها فيها.
                </p>
              </div>
            </div>

            <aside className="dash-side">
              <div className="dash-card">
                <div className="dash-card-head">طلبات التسجيل والحصص</div>
                <div className="dash-stats">
                  <div><b>{fmt(window.registrations)}</b><span>طلب تسجيل</span></div>
                  <div><b>{fmt(window.pendingRegistrations)}</b><span>بانتظار الموافقة</span></div>
                  <div><b>{fmt(window.sessions)}</b><span>حصة</span></div>
                  <div><b>{fmt(window.installs)}</b><span>تثبيت</span></div>
                </div>
              </div>

              <div className="dash-card">
                <div className="dash-card-head">التثبيت حسب الجهاز</div>
                {deviceRows.length === 0 ? (
                  <p className="muted">لم يثبّت أحد التطبيق بعد.</p>
                ) : (
                  <div className="stats-devices">
                    {deviceRows.map((p) => (
                      <div className="stats-device" key={p.name}>
                        <span className="stats-device-name">{PLATFORM_AR[p.name] || p.name}</span>
                        <span className="stats-device-bar">
                          <i style={{ width: `${(p.installs / deviceTop) * 100}%` }} />
                        </span>
                        <b>{fmt(p.installs)}</b>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="dash-card">
                <div className="dash-card-head">اليوم</div>
                <div className="dash-stats">
                  <div><b>{fmt(totals.visitsToday)}</b><span>زيارة اليوم</span></div>
                  <div><b>{fmt(totals.installsToday)}</b><span>تثبيت اليوم</span></div>
                </div>
                <p className="muted stats-note">
                  الإجمالي في الأعلى من أول يوم ولا يتغير مع المدة المختارة، والمدة تؤثر في الرسم والأرقام التي تحته.
                  ويُحسب التثبيت مرة واحدة لكل جهاز، والزائر مرة واحدة مهما تكرّرت زياراته.
                </p>
                {lastInstallAt && (
                  <p className="muted stats-note">
                    آخر تثبيت: {new Date(lastInstallAt).toLocaleDateString('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' })}
                  </p>
                )}
              </div>
            </aside>
          </div>
        </>
      )}
    </div>
  );
}
