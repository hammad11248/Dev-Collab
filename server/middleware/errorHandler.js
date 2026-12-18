import multer from 'multer';
import { env } from '../config/env.js';

/**
 * Operational application error with an HTTP status code.
 */
export class AppError extends Error {
  constructor(message, statusCode = 500, errors = null) {
    super(message);
    this.statusCode = statusCode;
    this.errors = errors;
    this.isOperational = true;
  }
}

/**
 * Catches unmatched routes and forwards a 404 AppError.
 */
export function notFoundHandler(req, _res, next) {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404));
}

/**
 * Central Express error handler. Never leaks stack traces in API responses.
 */
export function errorHandler(err, _req, res, _next) {
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Something went wrong';
  let errors = err.errors || null;

  // Normalize Mongoose duplicate key errors (11000)
  if (err.code === 11000 && err.keyValue) {
    statusCode = 409;
    const field = Object.keys(err.keyValue)[0];
    message =
      field === 'email'
        ? 'An account with this email already exists.'
        : field === 'username'
          ? 'This username is already taken. Choose another one.'
          : `${field} is already in use.`;
  } else if (err.name === 'ValidationError') {
    statusCode = 400;
    errors = Object.entries(err.errors || {}).map(([field, detail]) => ({
      field,
      message: detail.message,
    }));
    message = errors[0]?.message || 'Validation failed';
  } else if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
    statusCode = 401;
    message = 'Your session has expired or is invalid. Please sign in again.';
  } else if (err instanceof multer.MulterError) {
    statusCode = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    message =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'File exceeds the maximum allowed size limit.'
        : err.message || 'File upload failed.';
  }

  if (statusCode >= 500 && env.isProd) {
    message = 'An unexpected server error occurred. Please try again later.';
  }

  if (!env.isProd && !env.isTest && statusCode >= 500) {
    console.error('[error]', err);
  }

  const payload = {
    success: false,
    data: null,
    message,
  };

  if (errors) {
    payload.errors = errors;
  }

  return res.status(statusCode).json(payload);
}
