import rateLimit from 'express-rate-limit';

/**
 * Per-user rate limiter for Coach, Collaborator Match, and Revival Plan routes (15 requests per 10 minutes).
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

/**
 * Dedicated per-user rate limiter for /api/ai/assistant (30 requests per 10 minutes)
 * so chatting never consumes quota for Coach, Match, or Revival Plan.
 */
export function createAssistantRateLimiter({ max = 30, windowMs = 10 * 60 * 1000 } = {}) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => req.user?._id?.toString() || req.ip,
    message: {
      success: false,
      data: null,
      message: 'Assistant rate limit reached (30 messages per 10 minutes). Please wait and try again.',
    },
  });
}

export const aiRateLimiter = createAiRateLimiter();
export const assistantRateLimiter = createAssistantRateLimiter();
