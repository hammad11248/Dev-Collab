import path from 'node:path';
import mongoose from 'mongoose';
import Project from '../models/Project.js';
import CollabRequest from '../models/CollabRequest.js';
import MatchCache from '../models/MatchCache.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { AppError } from '../middleware/errorHandler.js';
import { notifyCollabEvent } from '../services/notificationHooks.js';
import { sendSuccess } from '../services/response.js';
import {
  MINIMAL_OWNER_FIELDS,
  escapeRegex,
  queryPublicProjects,
} from '../services/projectQueryService.js';
import {
  BUCKETS,
  deleteGridFSFile,
  findGridFSFile,
  openGridFSDownloadStream,
  uploadBufferToGridFS,
  validateRealFileType,
} from '../services/storageService.js';

const RESTORE_WINDOW_MS = 10 * 1000;
const MAX_IMAGES_PER_PROJECT = 10;
const MAX_FILES_PER_PROJECT = 10;

function isOwner(project, user) {
  if (!user) return false;
  const ownerId = project.owner?._id || project.owner;
  return ownerId.toString() === user._id.toString();
}

function isOwnerOrAdmin(project, user) {
  return Boolean(user && (isOwner(project, user) || user.role === 'admin'));
}

async function findProjectByIdOrSlug(idOrSlug, { includeDeleted = false } = {}) {
  const query = mongoose.Types.ObjectId.isValid(idOrSlug)
    ? { _id: idOrSlug }
    : { slug: String(idOrSlug || '').toLowerCase() };

  if (!includeDeleted) {
    query.deletedAt = null;
  }

  return Project.findOne(query)
    .populate('owner', 'name username avatarUrl headline availability')
    .populate('collaborators', 'name username avatarUrl');
}

/**
 * Middleware: loads project by :id (non-deleted) and ensures requester is owner or admin.
 */
export function requireProjectOwnerOrAdmin({ includeDeleted = false } = {}) {
  return asyncHandler(async (req, _res, next) => {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return next(new AppError('Invalid project ID.', 400));
    }

    const project = await Project.findOne(
      includeDeleted ? { _id: id } : { _id: id, deletedAt: null }
    ).populate('owner', 'name username avatarUrl headline availability');

    if (!project) {
      return next(new AppError('Project not found.', 404));
    }

    if (!isOwnerOrAdmin(project, req.user)) {
      return next(new AppError('You do not have permission to modify this project.', 403));
    }

    req.project = project;
    return next();
  });
}

/**
 * GET /api/projects
 * Public discovery listing with search, multi-facet filters, sorting, and pagination.
 * Never returns drafts, soft-deleted projects, or private file IDs.
 */
export const discoverProjects = asyncHandler(async (req, res) => {
  const result = await queryPublicProjects(req.query);

  return sendSuccess(res, {
    statusCode: 200,
    data: result,
    message: 'Projects loaded.',
  });
});

/**
 * GET /api/projects/trending
 * Top 6 public projects by views created in the last 30 days.
 */
export const getTrendingProjects = asyncHandler(async (_req, res) => {
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  const projects = await Project.find({
    isDraft: false,
    deletedAt: null,
    createdAt: { $gte: thirtyDaysAgo },
  })
    .sort({ views: -1, createdAt: -1 })
    .limit(6)
    .populate('owner', MINIMAL_OWNER_FIELDS);

  return sendSuccess(res, {
    statusCode: 200,
    data: {
      items: projects.map((doc) => doc.toPublicJSON()),
    },
    message: 'Trending projects loaded.',
  });
});

/**
 * GET /api/projects/meta/filters
 * Distinct categories and techStack values with counts for published projects.
 */
export const getFilterMeta = asyncHandler(async (_req, res) => {
  const [facetResult] = await Project.aggregate([
    { $match: { isDraft: false, deletedAt: null } },
    {
      $facet: {
        categories: [
          { $match: { category: { $exists: true, $ne: '' } } },
          { $group: { _id: '$category', count: { $sum: 1 } } },
          { $sort: { count: -1, _id: 1 } },
          { $project: { _id: 0, value: '$_id', count: 1 } },
        ],
        techStack: [
          { $unwind: '$techStack' },
          { $match: { techStack: { $ne: '' } } },
          { $group: { _id: '$techStack', count: { $sum: 1 } } },
          { $sort: { count: -1, _id: 1 } },
          { $project: { _id: 0, value: '$_id', count: 1 } },
        ],
      },
    },
  ]);

  return sendSuccess(res, {
    statusCode: 200,
    data: {
      categories: facetResult?.categories || [],
      techStack: facetResult?.techStack || [],
    },
    message: 'Filter metadata loaded.',
  });
});

/**
 * GET /api/search/suggestions?q=
 * Returns up to 8 autocomplete suggestions from project titles, tags, and techStack.
 * Queries under 2 characters return an empty list.
 */
export const getSearchSuggestions = asyncHandler(async (req, res) => {
  const q = String(req.query.q || '').trim();
  if (q.length < 2) {
    return sendSuccess(res, {
      statusCode: 200,
      data: { items: [] },
      message: 'Suggestions loaded.',
    });
  }

  const regex = new RegExp(escapeRegex(q), 'i');
  const matchingProjects = await Project.find({
    isDraft: false,
    deletedAt: null,
    $or: [{ title: regex }, { tags: regex }, { techStack: regex }],
  })
    .select('title slug tags techStack views')
    .sort({ views: -1, createdAt: -1 })
    .limit(25)
    .lean();

  const suggestions = [];
  const seen = new Set();

  const pushSuggestion = (item) => {
    const key = `${item.type}:${item.label.toLowerCase()}`;
    if (seen.has(key) || suggestions.length >= 8) return;
    seen.add(key);
    suggestions.push(item);
  };

  for (const project of matchingProjects) {
    if (regex.test(project.title)) {
      pushSuggestion({
        label: project.title,
        type: 'project',
        slug: project.slug,
      });
    }
    if (suggestions.length >= 8) break;
  }

  for (const project of matchingProjects) {
    for (const tech of project.techStack || []) {
      if (regex.test(tech)) {
        pushSuggestion({ label: tech, type: 'tech' });
      }
      if (suggestions.length >= 8) break;
    }
    if (suggestions.length >= 8) break;
  }

  for (const project of matchingProjects) {
    for (const tag of project.tags || []) {
      if (regex.test(tag)) {
        pushSuggestion({ label: tag, type: 'tag' });
      }
      if (suggestions.length >= 8) break;
    }
    if (suggestions.length >= 8) break;
  }

  return sendSuccess(res, {
    statusCode: 200,
    data: { items: suggestions },
    message: 'Suggestions loaded.',
  });
});

/**
 * POST /api/projects
 */
export const createProject = asyncHandler(async (req, res) => {
  const project = await Project.create({
    ...req.body,
    owner: req.user._id,
  });
  await project.populate('owner', 'name username avatarUrl headline availability');

  return sendSuccess(res, {
    statusCode: 201,
    data: { project: project.toOwnerJSON() },
    message: project.isDraft ? 'Project draft saved.' : 'Project created successfully.',
  });
});

/**
 * GET /api/projects/mine
 * Paginated list of authenticated user's non-deleted projects (including drafts).
 */
export const listMyProjects = asyncHandler(async (req, res) => {
  const { page, limit, status, isDraft } = req.query;
  const filter = {
    owner: req.user._id,
    deletedAt: null,
  };

  if (status) filter.status = status;
  if (isDraft !== undefined) filter.isDraft = isDraft;

  const skip = (page - 1) * limit;

  const [projects, total] = await Promise.all([
    Project.find(filter)
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('owner', 'name username avatarUrl headline availability'),
    Project.countDocuments(filter),
  ]);

  return sendSuccess(res, {
    statusCode: 200,
    data: {
      items: projects.map((doc) => doc.toOwnerJSON({ includeRevivalPlan: false })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    },
    message: 'Projects loaded.',
  });
});

/**
 * GET /api/projects/:id
 * Supports ObjectId or slug. Drafts are visible only to the owner.
 * Never exposes private file IDs in public responses.
 */
export const getProjectById = asyncHandler(async (req, res, next) => {
  const project = await findProjectByIdOrSlug(req.params.id);
  if (!project) {
    return next(new AppError('Project not found.', 404));
  }

  const ownerAccess = isOwner(project, req.user);
  const ownerOrAdmin = isOwnerOrAdmin(project, req.user);

  if (project.isDraft && !ownerAccess) {
    return next(new AppError('Project not found.', 404));
  }

  if (!ownerAccess) {
    await Project.updateOne({ _id: project._id }, { $inc: { views: 1 } });
    project.views += 1;
  }

  return sendSuccess(res, {
    statusCode: 200,
    data: {
      project: ownerOrAdmin
        ? project.toOwnerJSON({ includeRevivalPlan: true })
        : project.toPublicJSON({ includeRevivalPlan: true }),
    },
    message: 'Project loaded.',
  });
});

/**
 * PATCH /api/projects/:id
 */
export const updateProject = asyncHandler(async (req, res, next) => {
  const project = req.project;
  const updatableFields = [
    'title',
    'summary',
    'description',
    'status',
    'category',
    'techStack',
    'tags',
    'repoUrl',
    'isForSale',
    'price',
    'isOpenToCollab',
    'isDraft',
  ];

  for (const field of updatableFields) {
    if (req.body[field] !== undefined) {
      project[field] = req.body[field];
    }
  }

  if (project.isForSale && project.price <= 0) {
    return next(new AppError('Set a price greater than 0 when listing a project for sale.', 400));
  }

  await project.save();

  if (req.body.techStack !== undefined || req.body.tags !== undefined) {
    await MatchCache.deleteOne({ kind: 'collaborator-match', targetId: project._id });
  }

  return sendSuccess(res, {
    statusCode: 200,
    data: { project: project.toOwnerJSON() },
    message: 'Project updated successfully.',
  });
});

/**
 * DELETE /api/projects/:id
 * Soft-deletes the project with a 10-second restore window.
 */
export const deleteProject = asyncHandler(async (req, res) => {
  const project = req.project;
  project.deletedAt = new Date();
  await project.save();

  return sendSuccess(res, {
    statusCode: 200,
    data: {
      project: project.toOwnerJSON(),
      restoreDeadline: new Date(project.deletedAt.getTime() + RESTORE_WINDOW_MS).toISOString(),
    },
    message: 'Project deleted. You can undo within 10 seconds.',
  });
});

/**
 * POST /api/projects/:id/restore
 * Restores a soft-deleted project within 10 seconds of deletion.
 */
export const restoreProject = asyncHandler(async (req, res, next) => {
  const project = req.project;

  if (!project.deletedAt) {
    return next(new AppError('This project is not deleted.', 400));
  }

  const elapsedMs = Date.now() - project.deletedAt.getTime();
  if (elapsedMs > RESTORE_WINDOW_MS) {
    return next(new AppError('The 10-second undo window has expired.', 410));
  }

  project.deletedAt = null;
  await project.save();

  return sendSuccess(res, {
    statusCode: 200,
    data: { project: project.toOwnerJSON() },
    message: 'Project restored successfully.',
  });
});

/**
 * POST /api/projects/:id/images
 */
export const uploadProjectImage = asyncHandler(async (req, res, next) => {
  const project = req.project;

  if (!req.file) {
    return next(new AppError('Please select an image file (JPG, PNG, or WebP, max 1 MB).', 400));
  }

  if (project.images.length >= MAX_IMAGES_PER_PROJECT) {
    return next(new AppError(`A project can have at most ${MAX_IMAGES_PER_PROJECT} images.`, 400));
  }

  const { contentType } = validateRealFileType(req.file, BUCKETS.PROJECT_IMAGES);

  const uploaded = await uploadBufferToGridFS({
    bucketName: BUCKETS.PROJECT_IMAGES,
    buffer: req.file.buffer,
    filename: req.file.originalname,
    contentType,
    metadata: {
      projectId: project._id.toString(),
      ownerId: req.user._id.toString(),
    },
  });

  const imageUrl = `/api/files/${BUCKETS.PROJECT_IMAGES}/${uploaded.fileId}`;
  project.images.push(imageUrl);
  await project.save();

  return sendSuccess(res, {
    statusCode: 201,
    data: {
      imageUrl,
      project: project.toOwnerJSON(),
    },
    message: 'Project image uploaded.',
  });
});

/**
 * DELETE /api/projects/:id/images/:imageId
 */
export const deleteProjectImage = asyncHandler(async (req, res, next) => {
  const project = req.project;
  const { imageId } = req.params;

  if (!mongoose.Types.ObjectId.isValid(imageId)) {
    return next(new AppError('Invalid image ID.', 400));
  }

  const targetUrl = `/api/files/${BUCKETS.PROJECT_IMAGES}/${imageId}`;
  const index = project.images.indexOf(targetUrl);
  if (index === -1) {
    return next(new AppError('Project image not found.', 404));
  }

  project.images.splice(index, 1);
  await project.save();
  await deleteGridFSFile(BUCKETS.PROJECT_IMAGES, imageId);

  return sendSuccess(res, {
    statusCode: 200,
    data: { project: project.toOwnerJSON() },
    message: 'Project image removed.',
  });
});

/**
 * POST /api/projects/:id/files
 */
export const uploadProjectFile = asyncHandler(async (req, res, next) => {
  const project = req.project;

  if (!req.file) {
    return next(
      new AppError('Please select a file (ZIP, PDF, Markdown, or Text, max 10 MB).', 400)
    );
  }

  if (project.files.length >= MAX_FILES_PER_PROJECT) {
    return next(new AppError(`A project can attach at most ${MAX_FILES_PER_PROJECT} files.`, 400));
  }

  const { contentType } = validateRealFileType(req.file, BUCKETS.PROJECT_FILES);

  const uploaded = await uploadBufferToGridFS({
    bucketName: BUCKETS.PROJECT_FILES,
    buffer: req.file.buffer,
    filename: req.file.originalname,
    contentType,
    metadata: {
      projectId: project._id.toString(),
      ownerId: req.user._id.toString(),
    },
  });

  const fileEntry = {
    name: uploaded.filename,
    fileId: uploaded.fileId,
    size: uploaded.size,
  };

  project.files.push(fileEntry);
  await project.save();

  return sendSuccess(res, {
    statusCode: 201,
    data: {
      file: fileEntry,
      project: project.toOwnerJSON(),
    },
    message: 'Project file uploaded.',
  });
});

/**
 * DELETE /api/projects/:id/files/:fileId
 */
export const deleteProjectFile = asyncHandler(async (req, res, next) => {
  const project = req.project;
  const { fileId } = req.params;

  if (!mongoose.Types.ObjectId.isValid(fileId)) {
    return next(new AppError('Invalid file ID.', 400));
  }

  const index = project.files.findIndex((f) => f.fileId.toString() === fileId);
  if (index === -1) {
    return next(new AppError('Project file not found.', 404));
  }

  project.files.splice(index, 1);
  await project.save();
  await deleteGridFSFile(BUCKETS.PROJECT_FILES, fileId);

  return sendSuccess(res, {
    statusCode: 200,
    data: { project: project.toOwnerJSON() },
    message: 'Project file removed.',
  });
});

/**
 * GET /api/projects/:id/files/:fileId/download
 * Owner or admin only (and buyers in a later milestone).
 */
export const downloadProjectFile = asyncHandler(async (req, res, next) => {
  const project = req.project;
  const { fileId } = req.params;

  if (!mongoose.Types.ObjectId.isValid(fileId)) {
    return next(new AppError('Invalid file ID.', 400));
  }

  const fileMeta = project.files.find((f) => f.fileId.toString() === fileId);
  if (!fileMeta) {
    return next(new AppError('Project file not found.', 404));
  }

  const gridFsDoc = await findGridFSFile(BUCKETS.PROJECT_FILES, fileId);
  if (!gridFsDoc) {
    return next(new AppError('Stored file data not found.', 404));
  }

  const contentType =
    gridFsDoc.contentType || gridFsDoc.metadata?.contentType || 'application/octet-stream';
  const safeName = path.basename(fileMeta.name || 'download').replace(/"/g, '');

  res.setHeader('Content-Type', contentType);
  res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');

  const stream = openGridFSDownloadStream(BUCKETS.PROJECT_FILES, fileId);
  stream.on('error', (err) => next(err));
  stream.pipe(res);
});

/**
 * PATCH /api/projects/:id/revival-plan
 * Applies exactly one operation (isPublic, stepPatch, deleteStepId, or reorderStepIds)
 * while preserving stable step IDs.
 */
export const updateRevivalPlan = asyncHandler(async (req, res, next) => {
  const project = req.project;
  if (!project.revivalPlan) {
    return next(new AppError('No revival plan exists for this project yet.', 404));
  }

  const { isPublic, stepPatch, deleteStepId, reorderStepIds } = req.body;

  if (isPublic !== undefined) {
    project.revivalPlan.isPublic = isPublic;
  } else if (stepPatch) {
    const step = project.revivalPlan.steps.find((s) => s.id === stepPatch.id);
    if (!step) {
      return next(new AppError('Revival plan step not found.', 404));
    }
    if (stepPatch.title !== undefined) step.title = stepPatch.title;
    if (stepPatch.description !== undefined) step.description = stepPatch.description;
    if (stepPatch.effortHours !== undefined) step.effortHours = stepPatch.effortHours;
    if (stepPatch.isDone !== undefined) step.isDone = stepPatch.isDone;
  } else if (deleteStepId) {
    const index = project.revivalPlan.steps.findIndex((s) => s.id === deleteStepId);
    if (index === -1) {
      return next(new AppError('Revival plan step not found.', 404));
    }
    if (project.revivalPlan.steps.length <= 1) {
      return next(
        new AppError(
          'Cannot delete the last remaining step. Delete the revival plan instead.',
          400
        )
      );
    }
    project.revivalPlan.steps.splice(index, 1);
  } else if (reorderStepIds) {
    const currentSteps = project.revivalPlan.steps;
    const stepById = new Map(currentSteps.map((s) => [s.id, s]));
    const uniqueNewIds = new Set(reorderStepIds);

    const isExactPermutation =
      reorderStepIds.length === currentSteps.length &&
      uniqueNewIds.size === currentSteps.length &&
      reorderStepIds.every((id) => stepById.has(id));

    if (!isExactPermutation) {
      return next(
        new AppError('reorderStepIds must contain every existing step ID exactly once.', 400)
      );
    }

    project.revivalPlan.steps = reorderStepIds.map((id) => stepById.get(id));
  }

  project.markModified('revivalPlan');
  await project.save();

  const ownerJson = project.toOwnerJSON({ includeRevivalPlan: true });
  return sendSuccess(res, {
    statusCode: 200,
    data: {
      project: ownerJson,
      revivalPlan: ownerJson.revivalPlan,
    },
    message: 'Revival plan updated.',
  });
});

/**
 * DELETE /api/projects/:id/revival-plan
 * Removes the revival plan from the project.
 */
export const deleteRevivalPlan = asyncHandler(async (req, res, next) => {
  const project = req.project;
  if (!project.revivalPlan) {
    return next(new AppError('No revival plan exists for this project.', 404));
  }

  project.revivalPlan = null;
  await project.save();

  return sendSuccess(res, {
    statusCode: 200,
    data: {
      project: project.toOwnerJSON({ includeRevivalPlan: true }),
    },
    message: 'Revival plan deleted.',
  });
});

/**
 * DELETE /api/projects/:projectId/collaborators/:userId
 * Project owner only. Removes a collaborator and invalidates collaborator match cache.
 */
export const removeCollaborator = asyncHandler(async (req, res, next) => {
  const { projectId, userId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(projectId)) {
    return next(new AppError('Invalid project ID.', 400));
  }
  if (!mongoose.Types.ObjectId.isValid(userId)) {
    return next(new AppError('Invalid user ID.', 400));
  }

  const project = await Project.findOne({ _id: projectId, deletedAt: null });
  if (!project) {
    return next(new AppError('Project not found.', 404));
  }

  if (!isOwner(project, req.user)) {
    return next(new AppError('Only the project owner can remove collaborators.', 403));
  }

  const isCollaborator = (project.collaborators || []).some(
    (collabId) => collabId.toString() === userId
  );
  if (!isCollaborator) {
    return next(new AppError('User is not a collaborator on this project.', 404));
  }

  await Project.updateOne({ _id: project._id }, { $pull: { collaborators: userId } });
  await MatchCache.deleteOne({ kind: 'collaborator-match', targetId: project._id });

  await notifyCollabEvent('removed', {
    projectId: project._id,
    ownerId: project.owner,
    removedUserId: userId,
  });

  return sendSuccess(res, {
    statusCode: 200,
    data: { projectId: project._id, removedUserId: userId },
    message: 'Collaborator removed.',
  });
});

/**
 * POST /api/projects/:projectId/leave
 * Collaborator removes themselves from the project and invalidates collaborator match cache.
 */
export const leaveProject = asyncHandler(async (req, res, next) => {
  const { projectId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(projectId)) {
    return next(new AppError('Invalid project ID.', 400));
  }

  const project = await Project.findOne({ _id: projectId, deletedAt: null });
  if (!project) {
    return next(new AppError('Project not found.', 404));
  }

  const userId = req.user._id.toString();
  const isCollaborator = (project.collaborators || []).some(
    (collabId) => collabId.toString() === userId
  );
  if (!isCollaborator) {
    return next(new AppError('You are not a collaborator on this project.', 403));
  }

  await Project.updateOne({ _id: project._id }, { $pull: { collaborators: req.user._id } });
  await MatchCache.deleteOne({ kind: 'collaborator-match', targetId: project._id });

  return sendSuccess(res, {
    statusCode: 200,
    data: { projectId: project._id },
    message: 'You have left the project.',
  });
});

/**
 * GET /api/projects/:projectId/my-collab-status
 * Returns whether the current user is a collaborator and their pending request ID (if any).
 */
export const getMyCollabStatus = asyncHandler(async (req, res, next) => {
  const { projectId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(projectId)) {
    return next(new AppError('Invalid project ID.', 400));
  }

  const project = await Project.findOne({ _id: projectId, deletedAt: null });
  if (!project || (project.isDraft && !isOwner(project, req.user))) {
    return next(new AppError('Project not found.', 404));
  }

  const userId = req.user._id.toString();
  const isCollaborator = (project.collaborators || []).some(
    (collabId) => collabId.toString() === userId
  );

  const pendingRequest = await CollabRequest.findOne({
    project: project._id,
    requester: req.user._id,
    status: 'pending',
  })
    .select('_id')
    .lean();

  return sendSuccess(res, {
    statusCode: 200,
    data: {
      isCollaborator,
      pendingRequestId: pendingRequest ? pendingRequest._id : null,
    },
    message: 'Collaboration status loaded.',
  });
});
