import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';

export const AUTH_COOKIE_NAME = 'token';

function parseExpiresInMs(value) {
  const match = /^(\d+)([smhd])$/i.exec(String(value).trim());
  if (!match) return 7 * 24 * 60 * 60 * 1000;

  const amount = Number(match[1]);
  const unit = match[2].toLowerCase();
  const multipliers = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  };
  return amount * multipliers[unit];
}

function getSecret() {
  if (!env.jwtSecret) {
    throw new AppError('Server authentication is misconfigured (JWT_SECRET missing).', 500);
  }
  return env.jwtSecret;
}

export function signAuthToken(user) {
  return jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role,
    },
    getSecret(),
    { expiresIn: env.jwtExpiresIn }
  );
}

export function verifyAuthToken(token) {
  return jwt.verify(token, getSecret());
}

function getBaseCookieOptions() {
  return {
    httpOnly: true,
    sameSite: env.isProd ? 'none' : 'lax',
    secure: env.isProd,
    path: '/',
  };
}

/**
 * Sets the httpOnly auth cookie. When rememberMe is false, omits maxAge so
 * the browser stores it as a session cookie.
 */
export function setAuthCookie(res, token, { rememberMe = true } = {}) {
  const options = getBaseCookieOptions();
  if (rememberMe) {
    options.maxAge = parseExpiresInMs(env.jwtExpiresIn);
  }
  res.cookie(AUTH_COOKIE_NAME, token, options);
}

export function clearAuthCookie(res) {
  res.clearCookie(AUTH_COOKIE_NAME, getBaseCookieOptions());
}
