// Counts two things and nothing else: a site open, and an install of the app. Both are sent
// while the page is opening, in the background, and the app never waits for the answer.
import { BASE, getToken } from './api';
import { isStandalone } from './push';

const VISITOR_KEY = 'qa_visitor_id';
const DEVICE_KEY = 'qa_device_id';
const INSTALL_SENT = 'qa_install_sent';

// A random id the browser keeps for itself. It says "the same browser again", never who the
// person is: no address, no fingerprint, nothing that identifies a phone.
function newId() {
  try {
    if (window.crypto && window.crypto.randomUUID) return window.crypto.randomUUID();
  } catch (e) {
    /* older browser */
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

function stored(key) {
  try {
    let v = localStorage.getItem(key);
    if (!v) {
      v = newId();
      localStorage.setItem(key, v);
    }
    return v;
  } catch (e) {
    return '';
  }
}

function detectPlatform() {
  const ua = navigator.userAgent || '';
  if (/android/i.test(ua)) return 'android';
  if (/iphone|ipad|ipod/i.test(ua)) return 'ios';
  // An iPad reports itself as a Mac; the touch points give it away.
  if (/macintosh/i.test(ua) && (navigator.maxTouchPoints || 0) > 1) return 'ios';
  if (/macintosh|windows|linux|cros/i.test(ua)) return 'desktop';
  return 'other';
}

// The signed-in account rides along when there is one, so a visit can be tied to a person the
// academy already knows. A guest's visit stays anonymous.
function post(path, payload) {
  try {
    const headers = { 'Content-Type': 'application/json' };
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    fetch(BASE + path, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      keepalive: true,
    }).catch(() => {});
  } catch (e) {
    /* nothing in the app depends on this */
  }
}

export function recordVisit() {
  post('/api/stats/visit', {
    visitorId: stored(VISITOR_KEY),
    path: `${location.pathname}${location.search}`.slice(0, 200),
    referrer: (document.referrer || '').slice(0, 300),
    standalone: isStandalone(),
    platform: detectPlatform(),
  });
}

export function recordInstall(source) {
  const deviceId = stored(DEVICE_KEY);
  if (!deviceId) return;
  try {
    localStorage.setItem(INSTALL_SENT, '1');
  } catch (e) {
    /* private mode: the device id is still sent, the server keeps it once */
  }
  post('/api/stats/install', { deviceId, source, platform: detectPlatform() });
}

export function initAnalytics() {
  recordVisit();
  // iPhone never sends the install event, so an app that opens on its own screen is taken as
  // the install. The device id keeps that to once per device instead of once per launch.
  let sent = false;
  try {
    sent = localStorage.getItem(INSTALL_SENT) === '1';
  } catch (e) {
    sent = false;
  }
  if (isStandalone() && !sent) recordInstall('standalone');
  window.addEventListener('appinstalled', () => recordInstall('event'));
}
