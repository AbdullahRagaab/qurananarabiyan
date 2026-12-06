import crypto from 'node:crypto';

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
    return `/api/users/${user._id}/photo?v=${v}`;
  }
  return '';
}
