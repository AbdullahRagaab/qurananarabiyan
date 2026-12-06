// A temporary password is good for one login and only for a short window.
// Returns 'used', 'expired' or null. Accounts that predate the fields (null) keep working.
export function tempPasswordProblem(user, now = Date.now()) {
  if (!user || !user.mustChangePassword) return null;
  if (user.tempPasswordUsedAt) return 'used';
  if (user.tempPasswordExpiresAt && new Date(user.tempPasswordExpiresAt).getTime() < now) return 'expired';
  return null;
}
