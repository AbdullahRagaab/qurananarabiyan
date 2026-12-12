import { useEffect, useRef, useState } from 'react';

// One question at a time, asked inside the app instead of the browser's own box: the
// browser box shows the domain and cannot be styled. askConfirm resolves true on تأكيد and
// false on إلغاء, so a caller keeps the same shape it had with window.confirm.
let ask = null;

export function askConfirm(opts) {
  const o = typeof opts === 'string' ? { message: opts } : opts;
  if (!ask) return Promise.resolve(window.confirm(o.message));
  return new Promise((resolve) => ask(o, resolve));
}

// One button, no question: what the browser's alert() was used for.
export function askAlert(message) {
  if (!ask) { window.alert(message); return Promise.resolve(true); }
  return new Promise((resolve) => ask({ message, notice: true }, resolve));
}

export default function ConfirmHost() {
  const [dialog, setDialog] = useState(null);
  const okRef = useRef(null);

  useEffect(() => {
    ask = (opts, resolve) => setDialog({ ...opts, resolve });
    return () => { ask = null; };
  }, []);

  useEffect(() => {
    if (!dialog) return undefined;
    okRef.current?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') { dialog.resolve(false); setDialog(null); }
      else if (e.key === 'Enter') { e.preventDefault(); dialog.resolve(true); setDialog(null); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [dialog]);

  if (!dialog) return null;
  const close = (ok) => { dialog.resolve(ok); setDialog(null); };

  return (
    <div
      className="modal-backdrop confirm-backdrop"
      onMouseDown={(e) => { if (e.target === e.currentTarget) close(false); }}
    >
      <div className="modal confirm-modal" role="alertdialog" aria-modal="true" aria-describedby="confirm-text">
        <p id="confirm-text" className="confirm-text">{dialog.message}</p>
        <div className="confirm-actions">
          <button
            type="button"
            ref={okRef}
            className={`btn ${dialog.danger ? 'danger-solid' : 'primary'}`}
            onClick={() => close(true)}
          >
            {dialog.confirmLabel || (dialog.notice ? 'حسناً' : 'تأكيد')}
          </button>
          {!dialog.notice && (
            <button type="button" className="btn" onClick={() => close(false)}>
              {dialog.cancelLabel || 'إلغاء'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
