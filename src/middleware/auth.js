const { AppError } = require('../utils/errors');

function parseCookie(cookieHeader, name) {
  if (!cookieHeader || typeof cookieHeader !== 'string') return null;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    if (k === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

function createAuthMiddleware(authService) {
  return async function requireAuth(req, res, next) {
    try {
      const authHeader = req.headers.authorization || '';
      const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
      const cookieToken = parseCookie(req.headers.cookie, 'seatlock_token');
      const token = bearerToken || cookieToken;
      if (!token) {
        throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const payload = authService.verifyToken(token);
      const user = await authService.getUserById(payload.sub);
      if (!user) {
        throw new AppError(401, 'UNAUTHORIZED', 'User account not found');
      }
      if (user.status !== 'ACTIVE') {
        throw new AppError(403, 'ACCOUNT_SUSPENDED', 'Your account has been suspended');
      }
      req.user = user;
      next();
    } catch (err) {
      next(err);
    }
  };
}

function requireRole(...roles) {
  return function roleGuard(req, res, next) {
    if (!req.user || !roles.includes(req.user.role)) {
      return next(new AppError(403, 'FORBIDDEN', `Requires role: ${roles.join(' or ')}`));
    }
    next();
  };
}

module.exports = { createAuthMiddleware, requireRole };
