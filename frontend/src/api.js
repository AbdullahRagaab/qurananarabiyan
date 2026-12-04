const BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000';

export function getToken() {
  return localStorage.getItem('qa_token');
}

export function setToken(token) {
  if (token) localStorage.setItem('qa_token', token);
  else localStorage.removeItem('qa_token');
}

export async function api(path, { method = 'GET', body } = {}) {
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(BASE + path, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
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
