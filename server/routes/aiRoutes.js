import { Router } from 'express';
import {
  authorizeCollaboratorMatch,
  coachProject,
  generateRevivalPlan,
  matchCollaborators,
  recommendProjects,
  serveMatchCacheOrRateLimit,
} from '../controllers/aiController.js';
import {
  chatWithAssistant,
  clearAssistantSessions,
  deleteAssistantSession,
  getAssistantSession,
  listAssistantSessions,
  renameAssistantSession,
} from '../controllers/assistantController.js';
import { protect } from '../middleware/authMiddleware.js';
import { aiRateLimiter, assistantRateLimiter } from '../middleware/aiMiddleware.js';
import { validate } from '../middleware/validate.js';
import {
  assistantChatSchema,
  collaboratorMatchInputSchema,
  projectCoachInputSchema,
  renameSessionSchema,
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

// "Ask Dev-Collab" Assistant (separate 30/10m limiter + owner-only history CRUD)
router.post('/assistant', assistantRateLimiter, validate(assistantChatSchema), chatWithAssistant);
router.get('/assistant/sessions', listAssistantSessions);
router.get('/assistant/sessions/:id', getAssistantSession);
router.patch('/assistant/sessions/:id', validate(renameSessionSchema), renameAssistantSession);
router.delete('/assistant/sessions/:id', deleteAssistantSession);
router.delete('/assistant/sessions', clearAssistantSessions);

export default router;
