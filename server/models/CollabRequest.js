import mongoose from 'mongoose';

const collabRequestSchema = new mongoose.Schema(
  {
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: true,
      index: true,
    },
    requester: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    message: {
      type: String,
      required: [true, 'Collaboration request message is required'],
      trim: true,
      minlength: [10, 'Message must be at least 10 characters.'],
      maxlength: [500, 'Message must be 500 characters or fewer.'],
    },
    roleWanted: {
      type: String,
      default: '',
      trim: true,
      maxlength: [60, 'Role wanted must be 60 characters or fewer.'],
    },
    status: {
      type: String,
      enum: ['pending', 'accepted', 'rejected', 'cancelled'],
      default: 'pending',
      index: true,
    },
    respondedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

collabRequestSchema.index({ project: 1, requester: 1 }, { unique: true, partialFilterExpression: { status: 'pending' } });
collabRequestSchema.index({ requester: 1, status: 1, createdAt: -1 });
collabRequestSchema.index({ owner: 1, status: 1, createdAt: -1 });

function formatUserSummary(user) {
  if (!user) return null;
  if (typeof user === 'object' && user.username) {
    return {
      _id: user._id,
      name: user.name,
      username: user.username,
      avatarUrl: user.avatarUrl || '',
      ...(user.headline ? { headline: user.headline } : {}),
      availability: user.availability || 'open-to-collab',
    };
  }
  return user;
}

function formatProjectSummary(project) {
  if (!project) return null;
  if (typeof project === 'object' && project.title) {
    return {
      _id: project._id,
      title: project.title,
      slug: project.slug,
      status: project.status,
      category: project.category,
      isOpenToCollab: project.isOpenToCollab,
      images: project.images || [],
    };
  }
  return project;
}

collabRequestSchema.methods.toPublicJSON = function toPublicJSON() {
  return {
    _id: this._id,
    project: formatProjectSummary(this.project),
    requester: formatUserSummary(this.requester),
    owner: formatUserSummary(this.owner),
    message: this.message,
    roleWanted: this.roleWanted || '',
    status: this.status,
    respondedAt: this.respondedAt,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

const CollabRequest = mongoose.model('CollabRequest', collabRequestSchema);

export default CollabRequest;
