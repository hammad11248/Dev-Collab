import { Router } from 'express';
import {
  cancelCollabRequest,
  createCollabRequest,
  deleteCollabRequest,
  getPendingReceivedCount,
  listReceivedRequests,
  listSentRequests,
  respondCollabRequest,
} from '../controllers/collabRequestController.js';
import { protect } from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validate.js';
import {
  collabRequestLimiter,
  createCollabRequestSchema,
  listCollabRequestsQuerySchema,
  respondCollabRequestSchema,
} from '../validators/collabRequestValidator.js';

const router = Router();

router.use(protect);

// Specific static routes must be declared before :id routes
router.get('/sent', validate(listCollabRequestsQuerySchema, 'query'), listSentRequests);
router.get('/received', validate(listCollabRequestsQuerySchema, 'query'), listReceivedRequests);
router.get('/received/pending-count', getPendingReceivedCount);

router.post('/', collabRequestLimiter, validate(createCollabRequestSchema), createCollabRequest);
router.patch('/:id/respond', validate(respondCollabRequestSchema), respondCollabRequest);
router.patch('/:id/cancel', cancelCollabRequest);
router.delete('/:id', deleteCollabRequest);

export default router;
