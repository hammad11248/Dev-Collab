import rateLimit from 'express-rate-limit';

/**
 * Per-user rate limiter for all /api/ai routes (default: 15 requests per 10 minutes).
 * Must run after protect so req.user is populated.
 */
export function createAiRateLimiter({ max = 15, windowMs = 10 * 60 * 1000 } = {}) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => req.user?._id?.toString() || req.ip,
    message: {
      success: false,
      data: null,
      message: 'AI rate limit reached (15 requests per 10 minutes). Please wait and try again.',
    },
  });
}

export const aiRateLimiter = createAiRateLimiter();
