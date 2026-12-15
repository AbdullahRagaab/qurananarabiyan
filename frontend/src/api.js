// Same origin by default: nginx forwards /api to the API container, and the Vite dev server
// proxies it locally, so the browser never needs the API's own address. A build can still
// point somewhere else with VITE_API_URL.
export const BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
const TIMEOUT_MS = 25000;

export function getToken() {
  return localStorage.getItem('qa_token');
}

export function setToken(token) {
  if (token) localStorage.setItem('qa_token', token);
  else localStorage.removeItem('qa_token');
}

// The last user we saw, kept so a slow or missing network does not look like a logout.
export function getCachedUser() {
  try {
    const raw = localStorage.getItem('qa_user');
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
}

export function setCachedUser(user) {
  try {
    if (user) localStorage.setItem('qa_user', JSON.stringify(user));
    else localStorage.removeItem('qa_user');
  } catch (e) {
    /* ignore */
  }
}

async function request(path, { method, body, timeout }) {
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeout) : null;
  let res;
  try {
    res = await fetch(BASE + path, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
      signal: ctrl ? ctrl.signal : undefined,
    });
  } catch (e) {
    const err = new Error(
      ctrl && ctrl.signal.aborted
        ? 'الخادم تأخر في الرد. حاول مرة أخرى.'
        : 'تعذّر الاتصال بالخادم. تأكد من الإنترنت ثم حاول مرة أخرى.'
    );
    err.offline = true;
    throw err;
  } finally {
    if (timer) clearTimeout(timer);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    // The session can die under the user (token expired, account closed, another tab signed
    // out and took the stored token with it). Mark it so the login screen can say so in Arabic
    // instead of leaving a dead screen open. A 401 from the login call itself is just a wrong
    // password, and a visitor who never signed in has nothing to expire.
    if (res.status === 401 && !path.startsWith('/api/auth/login') && (getToken() || getCachedUser())) {
      markSessionExpired();
      if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('qa:session-expired'));
    }
    const err = new Error(data.message || 'حدث خطأ، حاول مرة أخرى');
    err.code = data.code;
    err.status = res.status;
    throw err;
  }
  return data;
}

export function markSessionExpired() {
  try { sessionStorage.setItem('qa_session_expired', '1'); } catch (e) { /* ignore */ }
}

export function sessionExpired() {
  try { return sessionStorage.getItem('qa_session_expired') === '1'; } catch (e) { return false; }
}

export function clearSessionExpired() {
  try { sessionStorage.removeItem('qa_session_expired'); } catch (e) { /* ignore */ }
}

// The free server sleeps after a quiet spell and the first call can time out before it
// wakes. Reads are safe to repeat, so one slow retry for the first request.
// Anything that is not a read changes data somewhere, so the screens are told to reload:
// the open one refetches, the hidden ones are dropped so their next visit is fresh.
function announceChange(path, method) {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent('qa:data-changed', { detail: { path, method } }));
  } catch (e) {
    /* ignore */
  }
}

export async function api(path, { method = 'GET', body, timeout = TIMEOUT_MS, retry } = {}) {
  try {
    const data = await request(path, { method, body, timeout });
    if (method !== 'GET') announceChange(path, method);
    return data;
  } catch (e) {
    const repeat = retry === undefined ? method === 'GET' : retry;
    if (!e.offline || !repeat) throw e;
    return request(path, { method, body, timeout: timeout + 20000 });
  }
}

// Transfer screenshots are private: the API checks the login, then hands back the image bytes.
export async function fetchReceiptUrl(subId) {
  const token = getToken();
  const res = await fetch(`${BASE}/api/subscriptions/${subId}/receipt`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) throw new Error('تعذّر تحميل صورة التحويل');
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}
