import mongoose from 'mongoose';

export const MAX_MESSAGES_PER_SESSION = 40;
export const MAX_SESSIONS_PER_USER = 30;

const chatMessageSchema = new mongoose.Schema(
  {
    role: {
      type: String,
      enum: ['user', 'assistant'],
      required: true,
    },
    content: {
      type: String,
      required: true,
      maxlength: 8000,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: true }
);

const chatSessionSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: {
      type: String,
      default: 'New chat',
      trim: true,
      maxlength: 100,
    },
    messages: {
      type: [chatMessageSchema],
      default: [],
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

chatSessionSchema.index({ user: 1, updatedAt: -1 });

/**
 * Enforces the 40-message cap per session by keeping the most recent messages.
 */
chatSessionSchema.pre('save', function enforceMessageCap(next) {
  if (Array.isArray(this.messages) && this.messages.length > MAX_MESSAGES_PER_SESSION) {
    this.messages = this.messages.slice(-MAX_MESSAGES_PER_SESSION);
  }
  return next();
});

/**
 * Deletes the user's oldest sessions when count exceeds 30.
 */
chatSessionSchema.statics.pruneExcessSessions = async function pruneExcessSessions(userId) {
  const excess = await this.find({ user: userId })
    .sort({ updatedAt: -1, createdAt: -1 })
    .skip(MAX_SESSIONS_PER_USER)
    .select('_id')
    .lean();

  if (excess.length > 0) {
    await this.deleteMany({ _id: { $in: excess.map((doc) => doc._id) } });
  }
};

const ChatSession = mongoose.model('ChatSession', chatSessionSchema);

export default ChatSession;
