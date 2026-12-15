import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { AuthProvider } from './store';
import './styles.css';
import { registerServiceWorker, syncPush } from './push';
import { getToken } from './api';
import { initAnalytics } from './analytics';

registerServiceWorker().then(() => {
  // If the phone already allows notifications, keep it subscribed with the current push key.
  if (getToken()) syncPush();
});

// A phone that keeps the app open can run an old build for days. Compare the bundle the
// page is running with the one the server serves now, and reload when they differ.
function runningBundle() {
  const el = document.querySelector('script[type="module"][src*="/assets/"]');
  return el ? el.getAttribute('src') : '';
}

async function checkForUpdate() {
  const current = runningBundle();
  if (!current) return; // dev server, nothing to compare
  try {
    const res = await fetch('/index.html?_=' + Date.now(), { cache: 'no-store' });
    if (!res.ok) return;
    const html = await res.text();
    const m = html.match(/src="(\/assets\/index-[^"]+\.js)"/);
    if (m && m[1] !== current) window.location.reload();
  } catch (e) {
    /* offline: keep running the cached build */
  }
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') checkForUpdate();
});
setInterval(checkForUpdate, 10 * 60 * 1000);

// One open, one install: counted in the background, never in the way of the first screen.
initAnalytics();

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
);
