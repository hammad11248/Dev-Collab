import mongoose from 'mongoose';

export const CACHE_TTL_MS = 6 * 60 * 60 * 1000;

const matchCacheSchema = new mongoose.Schema(
  {
    kind: {
      type: String,
      enum: ['collaborator-match', 'recommended-projects'],
      required: true,
    },
    targetId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    source: {
      type: String,
      enum: ['ai', 'basic'],
      required: true,
    },
    payload: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },
    cachedAt: {
      type: Date,
      default: Date.now,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  { versionKey: false }
);

matchCacheSchema.index({ kind: 1, targetId: 1 }, { unique: true });
matchCacheSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const MatchCache = mongoose.model('MatchCache', matchCacheSchema);

export default MatchCache;
