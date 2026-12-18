import { env } from '../config/env.js';
import { getDatabaseState } from '../config/db.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { sendSuccess } from '../services/response.js';

/**
 * GET /api/health
 * Reports API readiness, uptime, and database state.
 */
export const getHealth = asyncHandler(async (_req, res) => {
  return sendSuccess(res, {
    statusCode: 200,
    data: {
      status: 'ok',
      environment: env.nodeEnv,
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
      database: getDatabaseState(),
    },
    message: 'Dev-Collab API is healthy',
  });
});
