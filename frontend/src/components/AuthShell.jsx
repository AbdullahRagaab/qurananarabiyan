// The frame for the sign-in screens: one centred card, and on a wide screen a quiet panel
// with the academy name so the page reads as intentional instead of an empty page.
export default function AuthShell({ children }) {
  return (
    <div className="auth-page">
      <div className="auth-panel" aria-hidden="true">
        <div className="auth-panel-mark">ق</div>
        <h2>أكاديمية القرآن</h2>
        <p>قرآناً عربياً: حفظ وتلاوة ومتابعة يومية، ولوحة للمدرسين والإدارة.</p>
      </div>
      <div className="auth-main">{children}</div>
    </div>
  );
}
