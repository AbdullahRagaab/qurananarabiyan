import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { v2: cloudinary } = require('cloudinary');

export function cloudinaryConfigured() {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET
  );
}

// Uploads a data URL (already compressed in the browser) to Cloudinary and returns the https URL.
export async function uploadReceipt(dataUrl, { studentId, month } = {}) {
  if (!cloudinaryConfigured()) return { ok: false, skipped: true, reason: 'cloudinary-not-configured' };
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    secure: true,
  });
  try {
    const res = await cloudinary.uploader.upload(dataUrl, {
      folder: 'quran-academy/receipts',
      public_id: [studentId, month, Date.now()].filter(Boolean).join('-'),
      resource_type: 'image',
      // Receipts are private: authenticated delivery means no URL works without a signature.
      type: 'authenticated',
      overwrite: false,
      transformation: [{ width: 1400, crop: 'limit', quality: 'auto:good' }],
      timeout: 45000,
    });
    return { ok: true, publicId: res.public_id, bytes: res.bytes };
  } catch (e) {
    console.error('[cloudinary] upload failed:', e.message);
    return { ok: false, error: e.message };
  }
}

// Deleting a payment row must not leave its receipt behind: private authenticated assets are
// removed by public id, and an asset that is already gone is not an error.
export async function deleteReceipt(publicId) {
  if (!publicId || !cloudinaryConfigured()) return { ok: false, skipped: true };
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    secure: true,
  });
  try {
    await cloudinary.uploader.destroy(publicId, { type: 'authenticated', invalidate: true });
    return { ok: true };
  } catch (e) {
    console.error('[cloudinary] destroy failed:', e.message);
    return { ok: false, error: e.message };
  }
}

// A teacher photo becomes a normal cached image URL: the list endpoints stop carrying
// the bytes, and Cloudinary re-encodes the image on the way in.
export async function uploadPhoto(dataUrl, { userId } = {}) {
  if (!cloudinaryConfigured()) return { ok: false, skipped: true, reason: 'cloudinary-not-configured' };
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    secure: true,
  });
  try {
    const res = await cloudinary.uploader.upload(dataUrl, {
      folder: 'quran-academy/photos',
      public_id: userId ? `photo-${userId}` : undefined,
      overwrite: true,
      resource_type: 'image',
      transformation: [{ width: 480, height: 480, crop: 'fill', gravity: 'face', quality: 'auto:good' }],
      timeout: 45000,
    });
    return { ok: true, url: res.secure_url, bytes: res.bytes };
  } catch (e) {
    console.error('[cloudinary] photo upload failed:', e.message);
    return { ok: false, error: e.message };
  }
}

// A short-lived signed URL for a private (authenticated) receipt.
// Only the API mints these, and only after it has checked who is asking.
export function receiptSignedUrl(publicId, ttlSeconds = 300) {
  if (!cloudinaryConfigured() || !publicId) return '';
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    secure: true,
  });
  try {
    return cloudinary.url(publicId, {
      type: 'authenticated',
      secure: true,
      sign_url: true,
      expires_at: Math.floor(Date.now() / 1000) + ttlSeconds,
    });
  } catch (e) {
    console.error('[cloudinary] sign failed:', e.message);
    return '';
  }
}
