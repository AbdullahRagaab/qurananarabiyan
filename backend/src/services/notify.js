import PushSubscription from '../models/PushSubscription.js';
import Notification from '../models/Notification.js';
import { sendPush } from '../config/push.js';

export function siteUrl(path = '/') {
  const base = (process.env.PUBLIC_SITE_URL || 'https://qurananarabiyan.vercel.app').replace(/\/$/, '');
  return base + path;
}

// Sends a push notification to every device the user registered. Never throws.
// Email is not used: the academy notifies by mobile push only.
export async function notifyUser(user, { title, body, url, tag, audience, audienceTotal }) {
  const result = { push: 0, pushFailed: 0, pushSkipped: 0 };
  if (!user) return result;
  const link = url ? siteUrl(url) : siteUrl('/');
  try {
    const subs = await PushSubscription.find({ user: user._id });
    for (const s of subs) {
      const r = await sendPush(
        { endpoint: s.endpoint, keys: { p256dh: s.keys.p256dh, auth: s.keys.auth } },
        { title, body, url: link, tag: tag || undefined }
      );
      if (r.ok) result.push += 1;
      else if (r.skipped) result.pushSkipped += 1;
      else {
        result.pushFailed += 1;
        // 404/410: the device is gone. 403: the subscription was made with an old VAPID
        // key, so drop it and let the app subscribe again with the current key.
        if ([403, 404, 410].includes(r.statusCode)) await PushSubscription.deleteOne({ _id: s._id });
      }
    }
  } catch (e) {
    console.error('[notify] push error:', e.message);
  }
  // The admin's notification history. A failure here never affects the send.
  try {
    await Notification.create({
      user: user._id,
      userName: user.name || '',
      role: user.role || '',
      title: title || '',
      body: body || '',
      url: link,
      tag: tag || '',
      delivered: result.push,
      failed: result.pushFailed,
      skipped: result.pushSkipped,
      audience: audience || '',
      audienceTotal: Number(audienceTotal) || 0,
    });
  } catch (e) {
    console.error('[notify] log failed:', e.message);
  }
  return result;
}
