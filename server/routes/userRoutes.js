import { Router } from 'express';
import {
  addExperience,
  deleteExperience,
  getPublicProfile,
  updateExperience,
  updateMyProfile,
  uploadMyAvatar,
} from '../controllers/userController.js';
import { protect } from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validate.js';
import { BUCKETS, createUploadMiddleware } from '../services/storageService.js';
import {
  createExperienceSchema,
  updateExperienceSchema,
  updateProfileSchema,
} from '../validators/userValidator.js';

const router = Router();
const uploadAvatarMiddleware = createUploadMiddleware(BUCKETS.AVATARS, 'avatar');

// Authenticated /me routes must be defined before :username
router.patch('/me', protect, validate(updateProfileSchema), updateMyProfile);
router.post('/me/avatar', protect, uploadAvatarMiddleware, uploadMyAvatar);
router.post('/me/experience', protect, validate(createExperienceSchema), addExperience);
router.patch(
  '/me/experience/:experienceId',
  protect,
  validate(updateExperienceSchema),
  updateExperience
);
router.delete('/me/experience/:experienceId', protect, deleteExperience);

// Public profile lookup
router.get('/:username', getPublicProfile);

export default router;
