import mongoose from 'mongoose';
import { env } from './env.js';

const READY_STATES = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

/**
 * Returns a human-readable Mongoose connection state for health reporting.
 */
export function getDatabaseState() {
  return READY_STATES[mongoose.connection.readyState] || 'unknown';
}

/**
 * Connects to MongoDB when MONGO_URI is configured.
 * Leaves the server running in non-DB mode if MONGO_URI is omitted during scaffold setup.
 */
export async function connectDB() {
  if (!env.mongoUri) {
    console.warn('[db] MONGO_URI is not set in .env; starting server without a database connection.');
    return false;
  }

  try {
    await mongoose.connect(env.mongoUri);
    console.log('[db] Connected to MongoDB');
    return true;
  } catch (error) {
    console.error('[db] MongoDB connection failed:', error.message);
    if (env.isProd) {
      process.exit(1);
    }
    return false;
  }
}
