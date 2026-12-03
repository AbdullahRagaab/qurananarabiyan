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
      overwrite: false,
      transformation: [{ width: 1400, crop: 'limit', quality: 'auto:good' }],
      timeout: 45000,
    });
    return { ok: true, url: res.secure_url, publicId: res.public_id, bytes: res.bytes };
  } catch (e) {
    console.error('[cloudinary] upload failed:', e.message);
    return { ok: false, error: e.message };
  }
}
