import { Router } from 'express';
import {
  createProject,
  deleteProject,
  deleteProjectFile,
  deleteProjectImage,
  deleteRevivalPlan,
  discoverProjects,
  downloadProjectFile,
  getFilterMeta,
  getMyCollabStatus,
  getProjectById,
  getTrendingProjects,
  leaveProject,
  listMyProjects,
  removeCollaborator,
  requireProjectOwnerOrAdmin,
  restoreProject,
  updateProject,
  updateRevivalPlan,
  uploadProjectFile,
  uploadProjectImage,
} from '../controllers/projectController.js';
import { optionalAuth, protect } from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validate.js';
import { BUCKETS, createUploadMiddleware } from '../services/storageService.js';
import {
  createProjectSchema,
  listMyProjectsQuerySchema,
  listProjectsQuerySchema,
  updateProjectSchema,
  updateRevivalPlanSchema,
} from '../validators/projectValidator.js';

const router = Router();
const uploadImageMiddleware = createUploadMiddleware(BUCKETS.PROJECT_IMAGES, 'image');
const uploadFileMiddleware = createUploadMiddleware(BUCKETS.PROJECT_FILES, 'file');

// Specific static routes must be declared before :id
router.get('/', validate(listProjectsQuerySchema, 'query'), discoverProjects);
router.post('/', protect, validate(createProjectSchema), createProject);
router.get('/mine', protect, validate(listMyProjectsQuerySchema, 'query'), listMyProjects);
router.get('/trending', getTrendingProjects);
router.get('/meta/filters', getFilterMeta);

router.delete('/:projectId/collaborators/:userId', protect, removeCollaborator);
router.post('/:projectId/leave', protect, leaveProject);
router.get('/:projectId/my-collab-status', protect, getMyCollabStatus);

router.get('/:id', optionalAuth, getProjectById);
router.patch('/:id', protect, requireProjectOwnerOrAdmin(), validate(updateProjectSchema), updateProject);
router.delete('/:id', protect, requireProjectOwnerOrAdmin(), deleteProject);
router.post('/:id/restore', protect, requireProjectOwnerOrAdmin({ includeDeleted: true }), restoreProject);

router.patch(
  '/:id/revival-plan',
  protect,
  requireProjectOwnerOrAdmin(),
  validate(updateRevivalPlanSchema),
  updateRevivalPlan
);
router.delete('/:id/revival-plan', protect, requireProjectOwnerOrAdmin(), deleteRevivalPlan);

router.post(
  '/:id/images',
  protect,
  requireProjectOwnerOrAdmin(),
  uploadImageMiddleware,
  uploadProjectImage
);
router.delete('/:id/images/:imageId', protect, requireProjectOwnerOrAdmin(), deleteProjectImage);

router.post(
  '/:id/files',
  protect,
  requireProjectOwnerOrAdmin(),
  uploadFileMiddleware,
  uploadProjectFile
);
router.delete('/:id/files/:fileId', protect, requireProjectOwnerOrAdmin(), deleteProjectFile);
router.get('/:id/files/:fileId/download', protect, requireProjectOwnerOrAdmin(), downloadProjectFile);

export default router;
