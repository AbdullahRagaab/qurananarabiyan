import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';

// A readable temporary password: no 0/O, 1/l/i, so it can be typed from a message.
// A temporary password dies after a week.
export const TEMP_PASSWORD_DAYS = 7;

const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
export function makeTempPassword() {
  const pick = () => ALPHABET[crypto.randomInt(0, ALPHABET.length)];
  const block = (n) => Array.from({ length: n }, pick).join('');
  return `${block(5)}-${block(5)}`;
}

// Puts a fresh temporary password on the account: stored only as a hash, good for one
// sign-in, must be changed at once, and every existing session dies with the old one.
// Returns the plain password for the single display the admin gets.
export async function applyTempPassword(user) {
  const tempPassword = makeTempPassword();
  user.passwordHash = await bcrypt.hash(tempPassword, 10);
  user.mustChangePassword = true;
  user.tempPasswordUsedAt = null;
  user.tempPasswordExpiresAt = new Date(Date.now() + TEMP_PASSWORD_DAYS * 24 * 60 * 60 * 1000);
  user.failedLogins = 0;
  user.lockUntil = null;
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  return tempPassword;
}
