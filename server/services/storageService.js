import path from 'node:path';
import mongoose from 'mongoose';
import multer from 'multer';
import { AppError } from '../middleware/errorHandler.js';

export const BUCKETS = {
  AVATARS: 'avatars',
  PROJECT_IMAGES: 'project-images',
  PROJECT_FILES: 'project-files',
};

export const PUBLIC_BUCKETS = new Set([BUCKETS.AVATARS, BUCKETS.PROJECT_IMAGES]);

const ONE_MB = 1024 * 1024;
const TEN_MB = 10 * 1024 * 1024;

export const BUCKET_POLICIES = {
  [BUCKETS.AVATARS]: {
    maxBytes: ONE_MB,
    allowedKinds: ['jpg', 'png', 'webp'],
    label: 'JPG, PNG, or WebP image up to 1 MB',
  },
  [BUCKETS.PROJECT_IMAGES]: {
    maxBytes: ONE_MB,
    allowedKinds: ['jpg', 'png', 'webp'],
    label: 'JPG, PNG, or WebP image up to 1 MB',
  },
  [BUCKETS.PROJECT_FILES]: {
    maxBytes: TEN_MB,
    allowedKinds: ['zip', 'pdf', 'md', 'txt'],
    label: 'ZIP, PDF, Markdown (.md), or Text (.txt) file up to 10 MB',
  },
};

function detectBinarySignature(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4) {
    return null;
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { kind: 'jpg', contentType: 'image/jpeg' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { kind: 'png', contentType: 'image/png' };
  }

  // WebP: RIFF....WEBP
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { kind: 'webp', contentType: 'image/webp' };
  }

  // PDF: %PDF-
  if (buffer.length >= 5 && buffer.subarray(0, 5).toString('ascii') === '%PDF-') {
    return { kind: 'pdf', contentType: 'application/pdf' };
  }

  // ZIP: PK\x03\x04, PK\x05\x06, or PK\x07\x08
  if (
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    ((buffer[2] === 0x03 && buffer[3] === 0x04) ||
      (buffer[2] === 0x05 && buffer[3] === 0x06) ||
      (buffer[2] === 0x07 && buffer[3] === 0x08))
  ) {
    return { kind: 'zip', contentType: 'application/zip' };
  }

  // Detect other known non-allowed binary headers (GIF, PE/EXE, ELF)
  if (
    buffer.subarray(0, 4).toString('ascii') === 'GIF8' ||
    (buffer[0] === 0x4d && buffer[1] === 0x5a) ||
    (buffer[0] === 0x7f && buffer.subarray(1, 4).toString('ascii') === 'ELF')
  ) {
    return { kind: 'disallowed-binary', contentType: 'application/octet-stream' };
  }

  return null;
}

function isValidUtf8Text(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    return false;
  }

  for (let i = 0; i < buffer.length; i += 1) {
    const byte = buffer[i];
    if (byte === 0x00) return false;
    if (byte < 0x09 || byte === 0x0b || byte === 0x0c || (byte >= 0x0e && byte < 0x20)) {
      return false;
    }
  }

  try {
    new TextDecoder('utf-8', { fatal: true }).decode(buffer);
    return true;
  } catch {
    return false;
  }
}

/**
 * Validates file buffer against real magic bytes / UTF-8 text content and bucket policy.
 */
export function validateRealFileType(file, bucketName) {
  const policy = BUCKET_POLICIES[bucketName];
  if (!policy) {
    throw new AppError('Unknown storage bucket.', 400);
  }

  if (!file || !Buffer.isBuffer(file.buffer) || file.buffer.length === 0) {
    throw new AppError('Uploaded file is empty.', 400);
  }

  if (file.buffer.length > policy.maxBytes) {
    throw new AppError(`File exceeds limit (${policy.label}).`, 413);
  }

  const detected = detectBinarySignature(file.buffer);
  if (detected) {
    if (!policy.allowedKinds.includes(detected.kind)) {
      throw new AppError(`Invalid file type. Allowed: ${policy.label}.`, 400);
    }
    return detected;
  }

  // Only md/txt are allowed without a binary magic header
  const ext = path.extname(file.originalname || '').toLowerCase().replace('.', '');
  if ((ext === 'md' || ext === 'txt') && policy.allowedKinds.includes(ext)) {
    if (!isValidUtf8Text(file.buffer)) {
      throw new AppError(`File content is not valid plain text. Allowed: ${policy.label}.`, 400);
    }
    return {
      kind: ext,
      contentType: ext === 'md' ? 'text/markdown; charset=utf-8' : 'text/plain; charset=utf-8',
    };
  }

  throw new AppError(`Invalid or unrecognized file type. Allowed: ${policy.label}.`, 400);
}

/**
 * Creates a multer memory-storage middleware enforcing size limit for the given bucket.
 */
export function createUploadMiddleware(bucketName, fieldName) {
  const policy = BUCKET_POLICIES[bucketName];
  if (!policy) {
    throw new Error(`Unknown GridFS bucket: ${bucketName}`);
  }

  return multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: policy.maxBytes,
      files: 1,
    },
  }).single(fieldName);
}

export function getGridFSBucket(bucketName) {
  if (!mongoose.connection?.db) {
    throw new AppError('Database connection is not ready for file storage.', 503);
  }
  return new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName });
}

export async function uploadBufferToGridFS({
  bucketName,
  buffer,
  filename,
  contentType,
  metadata = {},
}) {
  const bucket = getGridFSBucket(bucketName);
  const safeName = path.basename(filename || 'file').slice(0, 180);

  return new Promise((resolve, reject) => {
    const uploadStream = bucket.openUploadStream(safeName, {
      contentType,
      metadata: {
        ...metadata,
        contentType,
      },
    });

    uploadStream.on('error', reject);
    uploadStream.on('finish', () => {
      resolve({
        fileId: uploadStream.id,
        filename: safeName,
        contentType,
        size: buffer.length,
      });
    });

    uploadStream.end(buffer);
  });
}

export async function findGridFSFile(bucketName, fileId) {
  if (!mongoose.Types.ObjectId.isValid(fileId)) {
    return null;
  }
  const bucket = getGridFSBucket(bucketName);
  const objectId = new mongoose.Types.ObjectId(fileId);
  const docs = await bucket.find({ _id: objectId }).limit(1).toArray();
  return docs[0] || null;
}

export function openGridFSDownloadStream(bucketName, fileId) {
  const bucket = getGridFSBucket(bucketName);
  return bucket.openDownloadStream(new mongoose.Types.ObjectId(fileId));
}

export async function deleteGridFSFile(bucketName, fileId) {
  if (!fileId || !mongoose.Types.ObjectId.isValid(fileId)) {
    return false;
  }
  const existing = await findGridFSFile(bucketName, fileId);
  if (!existing) {
    return false;
  }
  const bucket = getGridFSBucket(bucketName);
  await bucket.delete(existing._id);
  return true;
}
