import mongoose from 'mongoose';
import User from '../models/User.js';
import MatchCache from '../models/MatchCache.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { AppError } from '../middleware/errorHandler.js';
import { sendSuccess } from '../services/response.js';
import {
  BUCKETS,
  deleteGridFSFile,
  uploadBufferToGridFS,
  validateRealFileType,
} from '../services/storageService.js';

/**
 * GET /api/users/:username
 * Public developer profile lookup. Never returns email, password, or isBanned.
 */
export const getPublicProfile = asyncHandler(async (req, res, next) => {
  const username = String(req.params.username || '').trim().toLowerCase();
  const user = await User.findOne({ username }).select('-email -password -isBanned -__v');

  if (!user) {
    return next(new AppError(`Developer "@${username}" was not found.`, 404));
  }

  // Re-check ban status cleanly without projecting isBanned into the response
  const bannedCheck = await User.exists({ _id: user._id, isBanned: true });
  if (bannedCheck) {
    return next(new AppError(`Developer "@${username}" was not found.`, 404));
  }

  return sendSuccess(res, {
    statusCode: 200,
    data: { profile: user.toPublicProfile() },
    message: 'Profile loaded.',
  });
});

/**
 * PATCH /api/users/me
 * Updates the authenticated user's profile fields (supports partial section saves).
 */
export const updateMyProfile = asyncHandler(async (req, res) => {
  const user = req.user;
  const { name, headline, bio, location, availability, avatarUrl, skills, links } = req.body;

  if (name !== undefined) user.name = name;
  if (headline !== undefined) user.headline = headline;
  if (bio !== undefined) user.bio = bio;
  if (location !== undefined) user.location = location;
  if (availability !== undefined) user.availability = availability;
  if (avatarUrl !== undefined) user.avatarUrl = avatarUrl;
  if (skills !== undefined) user.skills = skills;

  if (links !== undefined) {
    user.links = {
      github: links.github !== undefined ? links.github : user.links?.github || '',
      linkedin: links.linkedin !== undefined ? links.linkedin : user.links?.linkedin || '',
      portfolio: links.portfolio !== undefined ? links.portfolio : user.links?.portfolio || '',
    };
  }

  await user.save();

  if (skills !== undefined) {
    await MatchCache.deleteOne({ kind: 'recommended-projects', targetId: user._id });
  }

  return sendSuccess(res, {
    statusCode: 200,
    data: { user: user.toJSON() },
    message: 'Profile updated successfully.',
  });
});

/**
 * POST /api/users/me/experience
 * Appends a new experience entry to the authenticated user's profile.
 */
export const addExperience = asyncHandler(async (req, res) => {
  const user = req.user;
  user.experience.push(req.body);
  await user.save();

  const created = user.experience[user.experience.length - 1];

  return sendSuccess(res, {
    statusCode: 201,
    data: {
      experience: created,
      user: user.toJSON(),
    },
    message: 'Experience entry added.',
  });
});

/**
 * PATCH /api/users/me/experience/:experienceId
 * Updates a specific experience entry owned by the authenticated user.
 */
export const updateExperience = asyncHandler(async (req, res, next) => {
  const { experienceId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(experienceId)) {
    return next(new AppError('Invalid experience ID format.', 400));
  }

  const entry = req.user.experience.id(experienceId);
  if (!entry) {
    return next(new AppError('Experience entry not found.', 404));
  }

  const { title, company, from, to, description } = req.body;
  if (title !== undefined) entry.title = title;
  if (company !== undefined) entry.company = company;
  if (from !== undefined) entry.from = from;
  if (to !== undefined) entry.to = to;
  if (description !== undefined) entry.description = description;

  await req.user.save();

  return sendSuccess(res, {
    statusCode: 200,
    data: {
      experience: entry,
      user: req.user.toJSON(),
    },
    message: 'Experience entry updated.',
  });
});

/**
 * DELETE /api/users/me/experience/:experienceId
 * Deletes a specific experience entry owned by the authenticated user.
 */
export const deleteExperience = asyncHandler(async (req, res, next) => {
  const { experienceId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(experienceId)) {
    return next(new AppError('Invalid experience ID format.', 400));
  }

  const entry = req.user.experience.id(experienceId);
  if (!entry) {
    return next(new AppError('Experience entry not found.', 404));
  }

  entry.deleteOne();
  await req.user.save();

  return sendSuccess(res, {
    statusCode: 200,
    data: { user: req.user.toJSON() },
    message: 'Experience entry deleted.',
  });
});

/**
 * POST /api/users/me/avatar
 * Uploads an avatar image to GridFS avatars bucket, deletes the old GridFS avatar, and saves avatarUrl.
 */
export const uploadMyAvatar = asyncHandler(async (req, res, next) => {
  if (!req.file) {
    return next(new AppError('Please select an image file (JPG, PNG, or WebP, max 1 MB).', 400));
  }

  const { contentType } = validateRealFileType(req.file, BUCKETS.AVATARS);

  const uploaded = await uploadBufferToGridFS({
    bucketName: BUCKETS.AVATARS,
    buffer: req.file.buffer,
    filename: req.file.originalname,
    contentType,
    metadata: { ownerId: req.user._id.toString() },
  });

  const previousUrl = req.user.avatarUrl || '';
  const match = /^\/api\/files\/avatars\/([a-f0-9]{24})$/i.exec(previousUrl);
  if (match) {
    await deleteGridFSFile(BUCKETS.AVATARS, match[1]);
  }

  req.user.avatarUrl = `/api/files/avatars/${uploaded.fileId}`;
  await req.user.save();

  return sendSuccess(res, {
    statusCode: 200,
    data: {
      avatarUrl: req.user.avatarUrl,
      user: req.user.toJSON(),
    },
    message: 'Avatar updated successfully.',
  });
});
