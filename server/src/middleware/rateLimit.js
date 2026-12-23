import { rateLimit } from 'express-rate-limit';
import { env } from '../config/env.js';
import { ApiError } from '../utils/apiError.js';

function createRateLimiter({ windowMs, max, message }) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler(_req, _res, next) {
      next(ApiError.tooManyRequests(message, 'RATE_LIMIT_EXCEEDED'));
    }
  });
}

/**
 * Create process-local in-memory rate limiters for sensitive auth endpoints.
 * Limitation: stores counters in process memory (single-instance V1 scope).
 * @param {typeof env} [config]
 */
export function createAuthRateLimiters(config = env) {
  return {
    registerLimiter: createRateLimiter({
      windowMs: config.rateLimit.windowMs,
      max: config.rateLimit.max,
      message: 'Too many registration attempts, please try again later'
    }),
    loginLimiter: createRateLimiter({
      windowMs: config.rateLimit.windowMs,
      max: config.rateLimit.max,
      message: 'Too many login attempts, please try again later'
    }),
    refreshLimiter: createRateLimiter({
      windowMs: config.rateLimit.windowMs,
      max: config.rateLimit.refreshMax,
      message: 'Too many token refresh attempts, please try again later'
    })
  };
}
