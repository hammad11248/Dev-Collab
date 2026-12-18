import dotenv from 'dotenv';

dotenv.config();

const nodeEnv = process.env.NODE_ENV || 'development';
const isTest = nodeEnv === 'test';

export const env = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv,
  isProd: nodeEnv === 'production',
  isTest,
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  mongoUri: process.env.MONGO_URI || '',
  jwtSecret:
    process.env.JWT_SECRET ||
    (isTest ? 'dev-collab-test-jwt-secret-only' : ''),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || '',
};
