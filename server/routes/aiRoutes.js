import { Router } from 'express';
import {
  authorizeCollaboratorMatch,
  coachProject,
  generateRevivalPlan,
  matchCollaborators,
  recommendProjects,
  serveMatchCacheOrRateLimit,
} from '../controllers/aiController.js';
import { protect } from '../middleware/authMiddleware.js';
import { aiRateLimiter } from '../middleware/aiMiddleware.js';
import { validate } from '../middleware/validate.js';
import {
  collaboratorMatchInputSchema,
  projectCoachInputSchema,
  revivalPlanInputSchema,
} from '../validators/aiValidator.js';

const router = Router();

router.use(protect);

router.post('/project-coach', aiRateLimiter, validate(projectCoachInputSchema), coachProject);

router.post(
  '/collaborator-match',
  validate(collaboratorMatchInputSchema),
  authorizeCollaboratorMatch,
  serveMatchCacheOrRateLimit('collaborator-match', aiRateLimiter),
  matchCollaborators
);

router.get(
  '/recommended-projects',
  serveMatchCacheOrRateLimit('recommended-projects', aiRateLimiter),
  recommendProjects
);

router.post(
  '/revival-plan',
  validate(revivalPlanInputSchema),
  authorizeCollaboratorMatch,
  aiRateLimiter,
  generateRevivalPlan
);

export default router;
