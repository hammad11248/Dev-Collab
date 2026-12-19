import crypto from 'node:crypto';
import mongoose from 'mongoose';

const projectFileSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    fileId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    size: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  { _id: false }
);

const revivalStepSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, required: true, trim: true, maxlength: 500 },
    effortHours: { type: Number, required: true, min: 0.5, max: 200 },
    skills: { type: [String], default: [] },
    isDone: { type: Boolean, default: false },
  },
  { _id: false }
);

const revivalPlanSchema = new mongoose.Schema(
  {
    generatedAt: { type: Date, default: Date.now },
    source: { type: String, enum: ['ai'], default: 'ai' },
    isPublic: { type: Boolean, default: true },
    summary: { type: String, required: true, trim: true, maxlength: 400 },
    assessment: {
      done: { type: [String], default: [] },
      missing: { type: [String], default: [] },
    },
    steps: { type: [revivalStepSchema], default: [] },
    risks: { type: [String], default: [] },
    quickWins: { type: [String], default: [] },
  },
  { _id: false }
);

const projectSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Project title is required'],
      trim: true,
      minlength: 3,
      maxlength: 120,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    summary: {
      type: String,
      required: [true, 'Project summary is required'],
      trim: true,
      maxlength: 300,
    },
    description: {
      type: String,
      default: '',
      maxlength: 10000,
    },
    status: {
      type: String,
      enum: ['idea', 'in-progress', 'abandoned', 'completed'],
      default: 'idea',
    },
    category: {
      type: String,
      required: [true, 'Category is required'],
      trim: true,
      maxlength: 60,
    },
    techStack: {
      type: [String],
      default: [],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length <= 20,
        message: 'Tech stack can have at most 20 items.',
      },
    },
    tags: {
      type: [String],
      default: [],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length <= 15,
        message: 'Tags can have at most 15 items.',
      },
    },
    images: {
      type: [String],
      default: [],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length <= 10,
        message: 'A project can have at most 10 images.',
      },
    },
    files: {
      type: [projectFileSchema],
      default: [],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length <= 10,
        message: 'A project can attach at most 10 files.',
      },
    },
    repoUrl: {
      type: String,
      default: '',
      trim: true,
    },
    isForSale: {
      type: Boolean,
      default: false,
    },
    price: {
      type: Number,
      default: 0,
      min: 0,
    },
    isOpenToCollab: {
      type: Boolean,
      default: true,
    },
    collaborators: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
      default: [],
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    views: {
      type: Number,
      default: 0,
      min: 0,
    },
    deletedAt: {
      type: Date,
      default: null,
      index: true,
    },
    isDraft: {
      type: Boolean,
      default: false,
    },
    revivalPlan: {
      type: revivalPlanSchema,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

projectSchema.index({ title: 'text', summary: 'text', tags: 'text' });

function slugifyTitle(title) {
  return (
    String(title || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80) || 'project'
  );
}

projectSchema.pre('validate', async function ensureUniqueSlug(next) {
  if (!this.isNew && this.slug) {
    return next();
  }

  const baseSlug = slugifyTitle(this.title);
  let candidate = baseSlug;

  const conflict = await mongoose.models.Project.exists({
    slug: candidate,
    _id: { $ne: this._id },
  });

  if (conflict) {
    candidate = `${baseSlug}-${crypto.randomBytes(3).toString('hex')}`;
  }

  this.slug = candidate;
  return next();
});

function formatOwner(owner) {
  if (!owner) return null;
  if (typeof owner === 'object' && owner.username) {
    return {
      _id: owner._id,
      name: owner.name,
      username: owner.username,
      avatarUrl: owner.avatarUrl || '',
      ...(owner.headline ? { headline: owner.headline } : {}),
      availability: owner.availability || 'open-to-collab',
    };
  }
  return owner;
}

function formatCollaborators(collaborators = []) {
  return collaborators.map((collab) => {
    if (collab && typeof collab === 'object' && collab.username) {
      return {
        _id: collab._id,
        name: collab.name,
        username: collab.username,
        avatarUrl: collab.avatarUrl || '',
      };
    }
    return collab;
  });
}

function formatRevivalPlan(plan) {
  if (!plan) return null;
  const plain = typeof plan.toObject === 'function' ? plan.toObject() : plan;
  return {
    generatedAt: plain.generatedAt,
    source: plain.source || 'ai',
    isPublic: Boolean(plain.isPublic),
    summary: plain.summary || '',
    assessment: {
      done: plain.assessment?.done || [],
      missing: plain.assessment?.missing || [],
    },
    steps: (plain.steps || []).map((s) => ({
      id: s.id,
      title: s.title,
      description: s.description,
      effortHours: s.effortHours,
      skills: s.skills || [],
      isDone: Boolean(s.isDone),
    })),
    risks: plain.risks || [],
    quickWins: plain.quickWins || [],
  };
}

/**
 * Public serializer: omits private GridFS fileId values from files[].
 * List endpoints omit the revivalPlan body and expose only hasRevivalPlan.
 */
projectSchema.methods.toPublicJSON = function toPublicJSON({ includeRevivalPlan = false } = {}) {
  const isPublicPlan = Boolean(this.revivalPlan && this.revivalPlan.isPublic);
  const payload = {
    _id: this._id,
    title: this.title,
    slug: this.slug,
    summary: this.summary,
    description: this.description,
    status: this.status,
    category: this.category,
    techStack: this.techStack || [],
    tags: this.tags || [],
    images: this.images || [],
    files: (this.files || []).map(({ name, size }) => ({ name, size })),
    repoUrl: this.repoUrl || '',
    isForSale: this.isForSale,
    price: this.price,
    isOpenToCollab: this.isOpenToCollab,
    collaborators: formatCollaborators(this.collaborators || []),
    owner: formatOwner(this.owner),
    views: this.views,
    isDraft: this.isDraft,
    hasRevivalPlan: isPublicPlan,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };

  if (includeRevivalPlan) {
    payload.revivalPlan = isPublicPlan ? formatRevivalPlan(this.revivalPlan) : null;
  }

  return payload;
};

/**
 * Owner/Admin serializer: includes fileId for private file download/deletion.
 */
projectSchema.methods.toOwnerJSON = function toOwnerJSON({ includeRevivalPlan = true } = {}) {
  const payload = {
    ...this.toPublicJSON({ includeRevivalPlan: false }),
    files: (this.files || []).map(({ name, fileId, size }) => ({ name, fileId, size })),
    hasRevivalPlan: Boolean(this.revivalPlan),
    deletedAt: this.deletedAt,
  };

  if (includeRevivalPlan) {
    payload.revivalPlan = this.revivalPlan ? formatRevivalPlan(this.revivalPlan) : null;
  }

  return payload;
};

const Project = mongoose.model('Project', projectSchema);

export default Project;
