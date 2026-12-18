import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import { env } from '../config/env.js';

const experienceSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Job or project title is required'],
      trim: true,
      maxlength: 80,
    },
    company: {
      type: String,
      required: [true, 'Company or team name is required'],
      trim: true,
      maxlength: 80,
    },
    from: {
      type: String,
      required: [true, 'Start date is required'],
      trim: true,
      maxlength: 30,
    },
    to: {
      type: String,
      default: '',
      trim: true,
      maxlength: 30,
    },
    description: {
      type: String,
      default: '',
      trim: true,
      maxlength: 500,
    },
  },
  { _id: true }
);

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: 2,
      maxlength: 60,
    },
    username: {
      type: String,
      required: [true, 'Username is required'],
      unique: true,
      lowercase: true,
      trim: true,
      minlength: 3,
      maxlength: 30,
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: 8,
      select: false,
    },
    role: {
      type: String,
      enum: ['user', 'admin'],
      default: 'user',
    },
    avatarUrl: {
      type: String,
      default: '',
      trim: true,
    },
    headline: {
      type: String,
      default: '',
      trim: true,
      maxlength: 120,
    },
    bio: {
      type: String,
      default: '',
      trim: true,
      maxlength: 1000,
    },
    skills: {
      type: [String],
      default: [],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length <= 15,
        message: 'You can add up to 15 skills.',
      },
    },
    experience: {
      type: [experienceSchema],
      default: [],
    },
    links: {
      github: { type: String, default: '', trim: true },
      linkedin: { type: String, default: '', trim: true },
      portfolio: { type: String, default: '', trim: true },
    },
    location: {
      type: String,
      default: '',
      trim: true,
      maxlength: 80,
    },
    availability: {
      type: String,
      enum: ['open-to-collab', 'busy'],
      default: 'open-to-collab',
    },
    isBanned: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: true },
    toJSON: {
      transform(_doc, ret) {
        delete ret.password;
        delete ret.__v;
        return ret;
      },
    },
  }
);

userSchema.pre('save', async function hashPassword(next) {
  if (!this.isModified('password')) {
    return next();
  }

  const saltRounds = env.isTest ? 4 : 12;
  this.password = await bcrypt.hash(this.password, saltRounds);
  return next();
});

userSchema.methods.comparePassword = function comparePassword(candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

/**
 * Returns safe public profile fields, omitting email, password, and isBanned.
 */
userSchema.methods.toPublicProfile = function toPublicProfile() {
  return {
    _id: this._id,
    name: this.name,
    username: this.username,
    role: this.role,
    avatarUrl: this.avatarUrl || '',
    headline: this.headline || '',
    bio: this.bio || '',
    skills: this.skills || [],
    experience: this.experience || [],
    links: {
      github: this.links?.github || '',
      linkedin: this.links?.linkedin || '',
      portfolio: this.links?.portfolio || '',
    },
    location: this.location || '',
    availability: this.availability || 'open-to-collab',
    createdAt: this.createdAt,
  };
};

const User = mongoose.model('User', userSchema);

export default User;
