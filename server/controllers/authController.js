import User from '../models/User.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { AppError } from '../middleware/errorHandler.js';
import { sendSuccess } from '../services/response.js';
import {
  clearAuthCookie,
  setAuthCookie,
  signAuthToken,
} from '../services/tokenService.js';

/**
 * POST /api/auth/register
 * Registers a new developer account, hashes password, and issues an httpOnly JWT cookie.
 */
export const register = asyncHandler(async (req, res, next) => {
  const { name, username, email, password } = req.body;

  const existing = await User.findOne({
    $or: [{ email }, { username }],
  }).lean();

  if (existing) {
    const message =
      existing.email === email
        ? 'An account with this email already exists.'
        : 'This username is already taken. Choose another one.';
    return next(new AppError(message, 409));
  }

  const user = await User.create({
    name,
    username,
    email,
    password,
    role: 'user',
  });

  const token = signAuthToken(user);
  setAuthCookie(res, token, { rememberMe: true });

  return sendSuccess(res, {
    statusCode: 201,
    data: { user: user.toJSON() },
    message: 'Account created successfully.',
  });
});

/**
 * POST /api/auth/login
 * Authenticates credentials and sets an httpOnly JWT cookie.
 */
export const login = asyncHandler(async (req, res, next) => {
  const { email, password, rememberMe } = req.body;

  const user = await User.findOne({ email }).select('+password');
  if (!user) {
    return next(new AppError('Invalid email or password.', 401));
  }

  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    return next(new AppError('Invalid email or password.', 401));
  }

  if (user.isBanned) {
    return next(new AppError('Your account has been suspended. Contact support for help.', 403));
  }

  const token = signAuthToken(user);
  setAuthCookie(res, token, { rememberMe });

  return sendSuccess(res, {
    statusCode: 200,
    data: { user: user.toJSON() },
    message: 'Signed in successfully.',
  });
});

/**
 * POST /api/auth/logout
 * Clears the authentication cookie.
 */
export const logout = asyncHandler(async (_req, res) => {
  clearAuthCookie(res);
  return sendSuccess(res, {
    statusCode: 200,
    data: null,
    message: 'Signed out successfully.',
  });
});

/**
 * GET /api/auth/me
 * Returns the currently authenticated user.
 */
export const getMe = asyncHandler(async (req, res) => {
  return sendSuccess(res, {
    statusCode: 200,
    data: { user: req.user.toJSON() },
    message: 'Session active.',
  });
});

/**
 * PATCH /api/auth/change-password
 * Verifies current password and updates to a new hashed password.
 */
export const changePassword = asyncHandler(async (req, res, next) => {
  const { currentPassword, newPassword } = req.body;

  const user = await User.findById(req.user._id).select('+password');
  if (!user) {
    return next(new AppError('Account not found.', 404));
  }

  const isCurrentValid = await user.comparePassword(currentPassword);
  if (!isCurrentValid) {
    return next(new AppError('Current password is incorrect.', 401));
  }

  user.password = newPassword;
  await user.save();

  const token = signAuthToken(user);
  setAuthCookie(res, token, { rememberMe: true });

  return sendSuccess(res, {
    statusCode: 200,
    data: { user: user.toJSON() },
    message: 'Password updated successfully.',
  });
});

/**
 * DELETE /api/auth/account
 * Permanently deletes the authenticated user's account after username confirmation.
 */
export const deleteAccount = asyncHandler(async (req, res, next) => {
  const { username } = req.body;

  if (username !== req.user.username) {
    return next(
      new AppError('Username confirmation does not match your account username.', 400)
    );
  }

  await User.findByIdAndDelete(req.user._id);
  clearAuthCookie(res);

  return sendSuccess(res, {
    statusCode: 200,
    data: null,
    message: 'Your account has been permanently deleted.',
  });
});
