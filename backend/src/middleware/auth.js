import User from '../models/User.js';
import { verifyToken } from '../utils/auth.js';
import { HttpError, asyncHandler } from '../utils/errors.js';
export const authenticate = asyncHandler(async (req, res, next) => {
  const match = /^Bearer (\S+)$/i.exec(req.get('Authorization') || '');
  if (!match) throw new HttpError(401, 'Authentication required');
  let claims;
  try { claims = verifyToken(match[1], req.app.locals.jwtSecret); }
  catch { throw new HttpError(401, 'Invalid or expired token'); }
  const user = await User.findById(claims.sub);
  if (!user || user.role !== claims.role) throw new HttpError(401, 'Invalid account');
  req.user = user;
  next();
});
export const requireRole = (...roles) => (req, res, next) => {
  if (!req.user) return next(new HttpError(401, 'Authentication required'));
  if (!roles.includes(req.user.role)) return next(new HttpError(403, 'Access denied for this role'));
  next();
};
