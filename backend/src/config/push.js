import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';

const require = createRequire(import.meta.url);
const webpush = require('web-push');

let ready = false;

export function pushConfigured() {
  return Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
}

export function initPush() {
  if (!pushConfigured()) {
    console.warn('[push] VAPID keys are not set - push notifications will be skipped');
    return false;
  }
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || 'mailto:admin@example.com',
    process.env.VAPID_PUBLIC_KEY,
    process.env.VAPID_PRIVATE_KEY
  );
  ready = true;
  return true;
}

export function publicKey() {
  return process.env.VAPID_PUBLIC_KEY || '';
}

// Short fingerprint of the current public key, so a subscription made with an older
// key pair can be told apart from one made with the current pair.
export function keyId() {
  const key = publicKey();
  if (!key) return '';
  return createHash('sha256').update(key).digest('hex').slice(0, 16);
}

export async function sendPush(subscription, payload) {
  if (!ready) return { ok: false, skipped: true };
  try {
    await webpush.sendNotification(subscription, JSON.stringify(payload), { TTL: 3600 });
    return { ok: true };
  } catch (e) {
    return { ok: false, statusCode: e.statusCode, error: e.message };
  }
}
