import crypto from 'node:crypto';

// A photo URL is not open any more: the API serves the image only to a signed-in caller
// or to a URL it signed itself, which is what <img src> on the academy page can send.
// The signature covers the user and the photo's version, so it dies with the photo and
// authorizes nothing else.
function photoSecret() {
  return process.env.PHOTO_SECRET || process.env.JWT_SECRET || '';
}

export function photoSignature(id, version) {
  const secret = photoSecret();
  if (!secret) return '';
  return crypto.createHmac('sha256', secret).update(`${id}:${version || ''}`).digest('base64url').slice(0, 24);
}

export function photoSignatureValid(id, version, token) {
  const expected = photoSignature(id, version);
  if (!expected || !token || String(token).length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(String(token)), Buffer.from(expected));
}

// One place that turns a stored photo into something a list can send cheaply.
// A photo that already lives on Cloudinary is used as-is; an older inline data URL
// becomes a small cached URL with a content hash, so lists stop carrying the bytes.
// The API answers on its own host, so a photo URL has to be absolute for <img src>
// on the app's domain.
export function absolutePhotoUrl(req, user) {
  const url = photoUrlOf(user);
  if (!url) return '';
  if (url.startsWith('http')) return url;
  return `${req.protocol}://${req.get('host')}${url}`;
}

export function photoUrlOf(user) {
  const photo = String((user && user.photo) || '');
  if (!photo) return '';
  if (photo.startsWith('http')) return photo;
  if (photo.startsWith('data:')) {
    const v = crypto.createHash('sha1').update(photo).digest('hex').slice(0, 10);
    return `/api/users/${user._id}/photo?v=${v}&s=${photoSignature(user._id, v)}`;
  }
  return '';
}
