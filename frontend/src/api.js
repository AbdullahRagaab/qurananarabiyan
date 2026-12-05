const BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000';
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

export async function api(path, { method = 'GET', body, timeout = TIMEOUT_MS } = {}) {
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
        ? 'الخادم تأخر في الرد. جرّب مرة أخرى.'
        : 'تعذّر الاتصال بالخادم. تأكد من الإنترنت ثم حاول مرة أخرى.'
    );
    err.offline = true;
    throw err;
  } finally {
    if (timer) clearTimeout(timer);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.message || 'حدث خطأ، حاول مرة أخرى');
    err.code = data.code;
    err.status = res.status;
    throw err;
  }
  return data;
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
