import jwt from 'jsonwebtoken';
import User from '../models/User.js';

export async function authRequired(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ message: 'مطلوب تسجيل الدخول' });
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    // Tokens minted before token versions existed are refused: everyone signs in once more.
    if (typeof payload.tv !== 'number') return res.status(401).json({ message: 'جلسة غير صالحة، سجّل الدخول من جديد' });
    const user = await User.findById(payload.id).select('-passwordHash');
    if (!user || !user.active || (user.approval && user.approval !== 'approved')) return res.status(401).json({ message: 'الحساب غير متاح' });
    // Logout and password changes bump the stored version, which kills older tokens.
    if ((user.tokenVersion || 0) !== payload.tv) return res.status(401).json({ message: 'جلسة غير صالحة، سجّل الدخول من جديد' });
    // After a temporary password, only changing it (or signing out) is allowed.
    if (user.mustChangePassword) {
      const url = req.originalUrl || req.url || '';
      const allowed = url.startsWith('/api/auth/password') || url.startsWith('/api/auth/me') || url.startsWith('/api/auth/logout');
      if (!allowed) return res.status(403).json({ code: 'password_change_required', message: 'لازم تغيّر كلمة المرور الأول' });
    }
    req.user = user;
    next();
  } catch {
    return res.status(401).json({ message: 'جلسة غير صالحة، سجّل الدخول من جديد' });
  }
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ message: 'ليس لديك صلاحية' });
    }
    next();
  };
}

// Some writes come from a page that may or may not be signed in: a site open, an install. A
// missing or stale token must never stop the count, so this reads the session when there is a
// valid one and lets the request through either way. It never refuses and never redirects.
export async function optionalAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return next();
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    if (typeof payload.tv !== 'number') return next();
    const user = await User.findById(payload.id).select('_id role active approval tokenVersion');
    if (user && user.active && (!user.approval || user.approval === 'approved') && (user.tokenVersion || 0) === payload.tv) {
      req.user = user;
    }
  } catch (e) {
    /* an expired or broken token is simply nobody */
  }
  return next();
}

export function signToken(user) {
  return jwt.sign({ id: user._id, role: user.role, tv: user.tokenVersion || 0 }, process.env.JWT_SECRET, { expiresIn: '7d' });
}
