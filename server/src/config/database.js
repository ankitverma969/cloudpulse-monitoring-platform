import mongoose from 'mongoose';
import { env } from './env.js';
import { logger } from '../utils/logger.js';

const READY_STATES = Object.freeze({
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting'
});

function sanitizeMongoTarget(uri) {
  try {
    const parsed = new URL(uri);
    const dbName = parsed.pathname.replace(/^\//, '') || '(default)';
    return `${parsed.host}/${dbName}`;
  } catch {
    return 'mongodb';
  }
}

export function getDatabaseStatus() {
  return READY_STATES[mongoose.connection.readyState] || 'unknown';
}

export async function connectDatabase(uri = env.mongodbUri) {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  const target = sanitizeMongoTarget(uri);
  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 5000
    });
    logger.info('Connected to MongoDB', { target });
    return mongoose.connection;
  } catch (err) {
    logger.error('Failed to connect to MongoDB', {
      target,
      message: err?.message || 'Unknown database connection error'
    });
    throw err;
  }
}

export async function disconnectDatabase() {
  if (mongoose.connection.readyState === 0) {
    return;
  }

  await mongoose.disconnect();
  logger.info('Disconnected from MongoDB');
}
