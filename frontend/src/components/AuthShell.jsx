// The frame for the sign-in screens: one card, centred on a plain page.
export default function AuthShell({ children }) {
  return (
    <div className="auth-page">
      <div className="auth-main">{children}</div>
    </div>
  );
}
