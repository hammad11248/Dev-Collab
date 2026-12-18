import mongoose from 'mongoose';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  BUCKETS,
  PUBLIC_BUCKETS,
  findGridFSFile,
  openGridFSDownloadStream,
} from '../services/storageService.js';

/**
 * GET /api/files/:bucket/:id
 * Publicly serves images from avatars and project-images buckets with cache headers.
 * Rejects private project-files bucket access.
 */
export const streamPublicFile = asyncHandler(async (req, res, next) => {
  const { bucket, id } = req.params;

  if (bucket === BUCKETS.PROJECT_FILES) {
    return next(
      new AppError('Private project files cannot be accessed through the public file endpoint.', 403)
    );
  }

  if (!PUBLIC_BUCKETS.has(bucket)) {
    return next(new AppError('Storage bucket not found.', 404));
  }

  if (!mongoose.Types.ObjectId.isValid(id)) {
    return next(new AppError('Invalid file ID.', 400));
  }

  const fileDoc = await findGridFSFile(bucket, id);
  if (!fileDoc) {
    return next(new AppError('File not found.', 404));
  }

  const contentType =
    fileDoc.contentType || fileDoc.metadata?.contentType || 'application/octet-stream';

  res.setHeader('Content-Type', contentType);
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  const stream = openGridFSDownloadStream(bucket, id);
  stream.on('error', (err) => next(err));
  stream.pipe(res);
});
