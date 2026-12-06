import crypto from 'node:crypto';

// One place that turns a stored photo into something a list can send cheaply.
// A photo that already lives on Cloudinary is used as-is; an older inline data URL
// becomes a small cached URL with a content hash, so lists stop carrying the bytes.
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
