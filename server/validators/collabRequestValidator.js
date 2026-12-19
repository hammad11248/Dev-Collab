import { z } from 'zod';
import rateLimit from 'express-rate-limit';

export const createCollabRequestSchema = z.object({
  projectId: z.string().trim().min(1, 'Project ID is required.'),
  message: z
    .string({ required_error: 'Message is required.' })
    .trim()
    .min(10, 'Message must be at least 10 characters.')
    .max(500, 'Message must be 500 characters or fewer.'),
  roleWanted: z
    .string()
    .trim()
    .max(60, 'Role wanted must be 60 characters or fewer.')
    .optional()
    .default(''),
});

export const respondCollabRequestSchema = z.object({
  status: z.enum(['accepted', 'rejected'], {
    required_error: 'Status is required.',
    invalid_type_error: 'Status must be either accepted or rejected.',
  }),
});

export const listCollabRequestsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  status: z.enum(['pending', 'accepted', 'rejected', 'cancelled']).optional(),
});

export function createCollabRequestLimiter({ max = 20, windowMs = 15 * 60 * 1000 } = {}) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => req.user?._id?.toString() || req.ip,
    message: {
      success: false,
      data: null,
      message: 'Collaboration request rate limit reached (20 requests per 15 minutes). Please try again later.',
    },
  });
}

export const collabRequestLimiter = createCollabRequestLimiter();
