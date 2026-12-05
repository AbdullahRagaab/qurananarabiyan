// Web push helpers: service worker registration + VAPID subscription.
import { api, getToken } from './api';

export function isIOS() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

export function isStandalone() {
  return window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
}

export function pushSupported() {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = window.atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export async function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return null;
  try {
    return await navigator.serviceWorker.register('/sw.js');
  } catch (e) {
    console.warn('SW register failed', e);
    return null;
  }
}

export async function getSubscription() {
  if (!('serviceWorker' in navigator)) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  if (!reg) return null;
  return reg.pushManager.getSubscription();
}

export async function enablePush(publicKey) {
  if (!pushSupported()) throw new Error('هذا المتصفح لا يدعم الإشعارات');
  if (!publicKey) throw new Error('الإشعارات غير مفعّلة على الخادم بعد');
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error('يجب السماح بالإشعارات من إعدادات المتصفح');
  const reg = (await navigator.serviceWorker.getRegistration()) || (await registerServiceWorker());
  await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    });
  }
  return sub;
}

function sameKey(a, b) {
  if (!a || !b) return false;
  const x = new Uint8Array(a);
  const y = urlBase64ToUint8Array(b);
  if (x.length !== y.length) return false;
  for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return false;
  return true;
}

async function serverPublicKey() {
  try {
    const res = await fetch((import.meta.env.VITE_API_URL || 'http://localhost:5000') + '/api/notifications/public-key');
    const data = await res.json();
    return data.publicKey || '';
  } catch (e) {
    return '';
  }
}

// Keeps this device on the current push key. After the keys are changed on the server an
// old subscription stops working, so this drops it and subscribes again with the new key.
// Only runs when the phone already allows notifications, so nobody is asked twice.
export async function syncPush() {
  try {
    if (!pushSupported() || Notification.permission !== 'granted') return { changed: false };
    const publicKey = await serverPublicKey();
    if (!publicKey) return { changed: false };
    const reg = (await navigator.serviceWorker.getRegistration()) || (await registerServiceWorker());
    if (!reg) return { changed: false };
    await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    let changed = false;
    if (sub) {
      const used = sub.options && sub.options.applicationServerKey;
      if (used && !sameKey(used, publicKey)) {
        try { await sub.unsubscribe(); } catch {}
        sub = null;
        changed = true;
      }
    }
    if (!sub) {
      try {
        sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(publicKey) });
        changed = true;
      } catch (e) {
        return { changed: false, error: e.message };
      }
    }
    if (changed && getToken()) {
      try {
        await api('/api/notifications/subscribe', { method: 'POST', body: { subscription: sub.toJSON() } });
      } catch (e) {
        /* the notifications card on the account page registers it again */
      }
    }
    return { changed, subscription: sub };
  } catch (e) {
    return { changed: false, error: e.message };
  }
}

export async function disablePush() {
  const sub = await getSubscription();
  if (sub) {
    try {
      await sub.unsubscribe();
    } catch {}
  }
  return true;
}
