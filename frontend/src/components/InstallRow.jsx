import { useEffect, useRef, useState } from 'react';
import { useInstall } from '../install';

// "Install the app" on a phone. The row is always there: the browser's own install prompt is
// used when it exists, and when it does not (always on iPhone, and often on Android) the row
// opens the few manual steps. An app that is already installed says so instead of hiding.
export default function InstallRow() {
  const inst = useInstall();
  const [sheet, setSheet] = useState(false);
  const [busy, setBusy] = useState(false);
  const pushed = useRef(false);

  function shut() {
    setSheet(false);
    if (pushed.current) { pushed.current = false; window.history.back(); }
  }

  useEffect(() => {
    if (!sheet) return;
    const onKey = (e) => { if (e.key === 'Escape') shut(); };
    const onPop = () => { pushed.current = false; setSheet(false); };
    window.addEventListener('keydown', onKey);
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('popstate', onPop);
    };
  }, [sheet]);

  function open() {
    setSheet(true);
    window.history.pushState({ installSheet: true }, '');
    pushed.current = true;
  }

  // The browser's own prompt is used when it exists, but it can be refused or never appear,
  // so the steps open whenever it does not end in an install.
  async function start() {
    if (!inst.canPrompt) { open(); return; }
    setBusy(true);
    const outcome = await Promise.race([
      inst.install(),
      new Promise((r) => setTimeout(() => r('timeout'), 1500)),
    ]);
    setBusy(false);
    if (outcome !== 'accepted') open();
  }

  return (
    <div className="install-row-wrap">
      <style>{`
        .install-row-wrap { display: none; }
        @media (max-width: 767px) {
          .install-row-wrap { display: flex; justify-content: center; margin-top: 14px; }
          .install-row-wrap .install-row { width: 100%; display: flex; justify-content: center; }
          .install-row-wrap .btn { width: 100%; max-width: 320px; }
          .install-row-wrap .install-row.done { font-size: 13px; color: var(--muted); align-items: center; }
        }
        .install-sheet-backdrop { position: fixed; inset: 0; z-index: 70; background: rgba(0, 0, 0, 0.35); }
        .install-sheet {
          position: fixed; inset-inline: 0; bottom: 0; z-index: 71;
          background: var(--card); color: var(--text);
          border-radius: 18px 18px 0 0;
          padding: 14px 18px calc(18px + env(safe-area-inset-bottom, 0px));
          box-shadow: 0 -10px 30px rgba(0, 0, 0, 0.22);
          animation: install-up 0.22s ease-out;
        }
        @keyframes install-up { from { transform: translateY(100%); } to { transform: none; } }
        .install-sheet-head { display: flex; align-items: center; justify-content: space-between; font-weight: 700; color: var(--heading); margin-bottom: 6px; }
        .install-sheet-head button { border: 0; background: transparent; color: var(--muted); font-size: 18px; line-height: 1; cursor: pointer; }
        .install-sheet ol { margin: 0; padding-inline-start: 18px; font-size: 14px; line-height: 2; }
        .install-sheet-note { margin: 8px 0 0; font-size: 12px; color: var(--muted); }
      `}</style>
      {inst.installed ? (
        <div className="install-row done">التطبيق مثبَّت على جهازك ✓</div>
      ) : (
        <div className="install-row">
          <button
            type="button"
            className="btn small primary"
            onClick={start}
          >
            {busy ? 'جارٍ الفتح...' : 'تثبيت التطبيق على الهاتف'}
          </button>
        </div>
      )}
      {sheet && !inst.installed && (
        <>
          <div className="install-sheet-backdrop" onClick={shut} />
          <div className="install-sheet" role="dialog" aria-label="تثبيت التطبيق">
            <div className="install-sheet-head">
              <span>تثبيت التطبيق</span>
              <button type="button" onClick={shut} aria-label="إغلاق">✕</button>
            </div>
            {inst.ios ? (
              <ol>
                <li>افتح الموقع من متصفح سفاري.</li>
                <li>اضغط زر المشاركة (المربع الذي يعلوه سهم) في شريط سفاري بالأسفل.</li>
                <li>اختر «إضافة إلى الشاشة الرئيسية»، وبعدها «إضافة».</li>
              </ol>
            ) : (
              <ol>
                <li>اضغط ⋮ (النقاط الثلاث) في أعلى متصفح كروم.</li>
                <li>اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».</li>
                <li>اضغط «تثبيت».</li>
              </ol>
            )}
            <p className="install-sheet-note">إذا كان الموقع مفتوحاً من داخل فيسبوك أو انستجرام، افتح الرابط في كروم أو سفاري أولاً.</p>
          </div>
        </>
      )}
    </div>
  );
}
