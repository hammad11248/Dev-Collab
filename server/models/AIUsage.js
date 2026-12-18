import mongoose from 'mongoose';

const aiUsageSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    feature: {
      type: String,
      required: true,
      trim: true,
      maxlength: 60,
    },
    success: {
      type: Boolean,
      required: true,
    },
    latencyMs: {
      type: Number,
      required: true,
      min: 0,
    },
    timestamp: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  {
    versionKey: false,
  }
);

const AIUsage = mongoose.model('AIUsage', aiUsageSchema);

export default AIUsage;
