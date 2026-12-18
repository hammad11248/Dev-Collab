import rateLimit from 'express-rate-limit';
import User from '../models/User.js';
import { AUTH_COOKIE_NAME, verifyAuthToken } from '../services/tokenService.js';
import { asyncHandler } from './asyncHandler.js';
import { AppError } from './errorHandler.js';

/**
 * Rate limiter specifically protecting POST /api/auth/login against brute-force attempts.
 */
export function createLoginLimiter({ max = 10, windowMs = 15 * 60 * 1000 } = {}) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      data: null,
      message: 'Too many login attempts. Please wait 15 minutes and try again.',
    },
  });
}

export const loginLimiter = createLoginLimiter();

/**
 * Verifies the httpOnly JWT cookie and attaches the active user to req.user.
 */
export const protect = asyncHandler(async (req, _res, next) => {
  const token = req.cookies?.[AUTH_COOKIE_NAME];
  if (!token) {
    return next(new AppError('Authentication required. Please sign in.', 401));
  }

  const decoded = verifyAuthToken(token);
  const user = await User.findById(decoded.sub);

  if (!user) {
    return next(new AppError('Your account no longer exists. Please sign in again.', 401));
  }

  if (user.isBanned) {
    return next(new AppError('Your account has been suspended. Contact support for help.', 403));
  }

  req.user = user;
  return next();
});

/**
 * Attaches req.user when a valid cookie is present, or leaves req.user = null for guests.
 */
export const optionalAuth = asyncHandler(async (req, _res, next) => {
  const token = req.cookies?.[AUTH_COOKIE_NAME];
  if (!token) {
    req.user = null;
    return next();
  }

  try {
    const decoded = verifyAuthToken(token);
    const user = await User.findById(decoded.sub);
    req.user = user && !user.isBanned ? user : null;
  } catch {
    req.user = null;
  }

  return next();
});

/**
 * Restricts route access to users with role === 'admin'.
 */
export function adminOnly(req, _res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return next(new AppError('Admin permission is required for this action.', 403));
  }
  return next();
}
