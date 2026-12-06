import { useState } from 'react';
import logo from '../assets/logoData';

// The logo is bundled inside the JS (data URI), so it never depends on a separate network
// request or a stale service-worker cache. If it still fails, a clean green mark is shown.
export default function Logo({ size = 84 }) {
  const [bad, setBad] = useState(false);
  if (bad) {
    return (
      <span className="welcome-logo logo-fallback" aria-hidden="true" style={{ width: size, height: size }}>ق</span>
    );
  }
  return <img className="welcome-logo" src={logo} alt="" width={size} height={size} onError={() => setBad(true)} />;
}
