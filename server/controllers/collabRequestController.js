import mongoose from 'mongoose';
import CollabRequest from '../models/CollabRequest.js';
import MatchCache from '../models/MatchCache.js';
import Project from '../models/Project.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { AppError } from '../middleware/errorHandler.js';
import { notifyCollabEvent } from '../services/notificationHooks.js';
import { sendSuccess } from '../services/response.js';

const MAX_PENDING_REQUESTS_PER_USER = 10;
const PUBLIC_USER_FIELDS = 'name username avatarUrl headline availability';
const PUBLIC_PROJECT_FIELDS = 'title slug status category isOpenToCollab images';

function populateRequest(queryOrDoc) {
  return queryOrDoc
    .populate('project', PUBLIC_PROJECT_FIELDS)
    .populate('requester', PUBLIC_USER_FIELDS)
    .populate('owner', PUBLIC_USER_FIELDS);
}

/**
 * POST /api/collab-requests
 */
export const createCollabRequest = asyncHandler(async (req, res, next) => {
  const { projectId, message, roleWanted } = req.body;

  if (!mongoose.Types.ObjectId.isValid(projectId)) {
    return next(new AppError('Invalid project ID.', 400));
  }

  const project = await Project.findOne({ _id: projectId, deletedAt: null });
  if (!project || project.isDraft) {
    return next(new AppError('Project not found.', 404));
  }

  if (!project.isOpenToCollab) {
    return next(new AppError('This project is not currently open to collaboration.', 400));
  }

  const userId = req.user._id.toString();
  if (project.owner.toString() === userId) {
    return next(new AppError('You cannot send a collaboration request to your own project.', 400));
  }

  const isAlreadyCollaborator = (project.collaborators || []).some(
    (collabId) => collabId.toString() === userId
  );
  if (isAlreadyCollaborator) {
    return next(new AppError('You are already a collaborator on this project.', 409));
  }

  const existingPending = await CollabRequest.exists({
    project: project._id,
    requester: req.user._id,
    status: 'pending',
  });
  if (existingPending) {
    return next(
      new AppError('You already have a pending collaboration request for this project.', 409)
    );
  }

  const pendingCount = await CollabRequest.countDocuments({
    requester: req.user._id,
    status: 'pending',
  });
  if (pendingCount >= MAX_PENDING_REQUESTS_PER_USER) {
    return next(
      new AppError(
        `You can have at most ${MAX_PENDING_REQUESTS_PER_USER} pending collaboration requests at a time.`,
        400
      )
    );
  }

  let collabRequest;
  try {
    collabRequest = await CollabRequest.create({
      project: project._id,
      requester: req.user._id,
      owner: project.owner,
      message,
      roleWanted: roleWanted || '',
    });
  } catch (err) {
    if (err.code === 11000) {
      return next(
        new AppError('You already have a pending collaboration request for this project.', 409)
      );
    }
    throw err;
  }

  await collabRequest.populate('project', PUBLIC_PROJECT_FIELDS);
  await collabRequest.populate('requester', PUBLIC_USER_FIELDS);
  await collabRequest.populate('owner', PUBLIC_USER_FIELDS);

  await notifyCollabEvent('created', {
    requestId: collabRequest._id,
    projectId: project._id,
    requesterId: req.user._id,
    ownerId: project.owner,
  });

  return sendSuccess(res, {
    statusCode: 201,
    data: { collabRequest: collabRequest.toPublicJSON() },
    message: 'Collaboration request sent.',
  });
});

/**
 * GET /api/collab-requests/sent
 */
export const listSentRequests = asyncHandler(async (req, res) => {
  const { page, limit, status } = req.query;
  const filter = { requester: req.user._id };
  if (status) filter.status = status;

  const skip = (page - 1) * limit;

  const [requests, total] = await Promise.all([
    populateRequest(
      CollabRequest.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit)
    ),
    CollabRequest.countDocuments(filter),
  ]);

  return sendSuccess(res, {
    statusCode: 200,
    data: {
      items: requests.map((doc) => doc.toPublicJSON()),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    },
    message: 'Sent collaboration requests loaded.',
  });
});

/**
 * GET /api/collab-requests/received
 */
export const listReceivedRequests = asyncHandler(async (req, res) => {
  const { page, limit, status } = req.query;
  const filter = { owner: req.user._id };
  if (status) filter.status = status;

  const skip = (page - 1) * limit;

  const [requests, total] = await Promise.all([
    populateRequest(
      CollabRequest.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit)
    ),
    CollabRequest.countDocuments(filter),
  ]);

  return sendSuccess(res, {
    statusCode: 200,
    data: {
      items: requests.map((doc) => doc.toPublicJSON()),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    },
    message: 'Received collaboration requests loaded.',
  });
});

/**
 * GET /api/collab-requests/received/pending-count
 */
export const getPendingReceivedCount = asyncHandler(async (req, res) => {
  const count = await CollabRequest.countDocuments({
    owner: req.user._id,
    status: 'pending',
  });

  return sendSuccess(res, {
    statusCode: 200,
    data: { count },
    message: 'Pending collaboration request count loaded.',
  });
});

/**
 * PATCH /api/collab-requests/:id/respond
 * Project owner only, only while pending.
 */
export const respondCollabRequest = asyncHandler(async (req, res, next) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return next(new AppError('Invalid collaboration request ID.', 400));
  }

  const collabRequest = await CollabRequest.findById(id);
  if (!collabRequest) {
    return next(new AppError('Collaboration request not found.', 404));
  }

  if (collabRequest.owner.toString() !== req.user._id.toString()) {
    return next(new AppError('Only the project owner can respond to this request.', 403));
  }

  if (collabRequest.status !== 'pending') {
    return next(new AppError('Only pending collaboration requests can be responded to.', 409));
  }

  const { status } = req.body;

  if (status === 'accepted') {
    const project = await Project.findOne({ _id: collabRequest.project, deletedAt: null });
    if (!project) {
      return next(new AppError('Project not found.', 404));
    }

    await Project.updateOne(
      { _id: project._id },
      { $addToSet: { collaborators: collabRequest.requester } }
    );
    await MatchCache.deleteOne({ kind: 'collaborator-match', targetId: project._id });
  }

  collabRequest.status = status;
  collabRequest.respondedAt = new Date();
  await collabRequest.save();

  await notifyCollabEvent(status, {
    requestId: collabRequest._id,
    projectId: collabRequest.project,
    requesterId: collabRequest.requester,
    ownerId: collabRequest.owner,
  });

  await collabRequest.populate('project', PUBLIC_PROJECT_FIELDS);
  await collabRequest.populate('requester', PUBLIC_USER_FIELDS);
  await collabRequest.populate('owner', PUBLIC_USER_FIELDS);

  return sendSuccess(res, {
    statusCode: 200,
    data: { collabRequest: collabRequest.toPublicJSON() },
    message:
      status === 'accepted'
        ? 'Collaboration request accepted.'
        : 'Collaboration request rejected.',
  });
});

/**
 * PATCH /api/collab-requests/:id/cancel
 * Requester only, only while pending.
 */
export const cancelCollabRequest = asyncHandler(async (req, res, next) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return next(new AppError('Invalid collaboration request ID.', 400));
  }

  const collabRequest = await CollabRequest.findById(id);
  if (!collabRequest) {
    return next(new AppError('Collaboration request not found.', 404));
  }

  if (collabRequest.requester.toString() !== req.user._id.toString()) {
    return next(new AppError('Only the requester can cancel this request.', 403));
  }

  if (collabRequest.status !== 'pending') {
    return next(new AppError('Only pending collaboration requests can be cancelled.', 409));
  }

  collabRequest.status = 'cancelled';
  collabRequest.respondedAt = new Date();
  await collabRequest.save();

  await notifyCollabEvent('cancelled', {
    requestId: collabRequest._id,
    projectId: collabRequest.project,
    requesterId: collabRequest.requester,
    ownerId: collabRequest.owner,
  });

  await collabRequest.populate('project', PUBLIC_PROJECT_FIELDS);
  await collabRequest.populate('requester', PUBLIC_USER_FIELDS);
  await collabRequest.populate('owner', PUBLIC_USER_FIELDS);

  return sendSuccess(res, {
    statusCode: 200,
    data: { collabRequest: collabRequest.toPublicJSON() },
    message: 'Collaboration request cancelled.',
  });
});

/**
 * DELETE /api/collab-requests/:id
 * Requester or owner only, only for non-pending requests.
 */
export const deleteCollabRequest = asyncHandler(async (req, res, next) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return next(new AppError('Invalid collaboration request ID.', 400));
  }

  const collabRequest = await CollabRequest.findById(id);
  if (!collabRequest) {
    return next(new AppError('Collaboration request not found.', 404));
  }

  const userId = req.user._id.toString();
  const isRequester = collabRequest.requester.toString() === userId;
  const isOwner = collabRequest.owner.toString() === userId;
  if (!isRequester && !isOwner) {
    return next(new AppError('You do not have permission to delete this request.', 403));
  }

  if (collabRequest.status === 'pending') {
    return next(
      new AppError(
        'Pending collaboration requests cannot be deleted. Cancel or respond to the request first.',
        400
      )
    );
  }

  await CollabRequest.deleteOne({ _id: collabRequest._id });

  return sendSuccess(res, {
    statusCode: 200,
    data: { deletedId: collabRequest._id },
    message: 'Collaboration request deleted.',
  });
});
