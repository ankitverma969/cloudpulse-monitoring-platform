import { createHash, randomBytes } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { ApiError } from './apiError.js';

const TOKEN_TYPES = Object.freeze({
  ACCESS: 'access',
  REFRESH: 'refresh'
});

/**
 * Parse compact duration strings such as "15m" or "7d" into milliseconds.
 * @param {string} durationStr
 */
export function parseDurationToMs(durationStr) {
  const match = /^(\d+)(ms|s|m|h|d)$/.exec(String(durationStr).trim());
  if (!match) {
    throw new Error(`Unsupported duration format "${durationStr}"`);
  }

  const amount = Number(match[1]);
  const unit = match[2];
  const multipliers = {
    ms: 1,
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000
  };

  return amount * multipliers[unit];
}

export function hashToken(rawToken) {
  if (typeof rawToken !== 'string' || !rawToken) {
    throw new TypeError('Token must be a non-empty string');
  }
  return createHash('sha256').update(rawToken).digest('hex');
}

export function generateCsrfToken() {
  return randomBytes(32).toString('hex');
}

export function generateAccessToken(userId, config = env) {
  return jwt.sign({ tokenType: TOKEN_TYPES.ACCESS }, config.jwt.accessSecret, {
    subject: String(userId),
    expiresIn: config.jwt.accessExpiresIn,
    issuer: config.jwt.issuer,
    audience: config.jwt.audience,
    algorithm: 'HS256'
  });
}

export function generateRefreshToken(userId, config = env) {
  const jti = randomBytes(32).toString('hex');
  return jwt.sign({ tokenType: TOKEN_TYPES.REFRESH }, config.jwt.refreshSecret, {
    subject: String(userId),
    jwtid: jti,
    expiresIn: config.jwt.refreshExpiresIn,
    issuer: config.jwt.issuer,
    audience: config.jwt.audience,
    algorithm: 'HS256'
  });
}

function verifyToken(
  token,
  secret,
  expectedType,
  config,
  expiredCode,
  invalidCode,
  expiredMsg,
  invalidMsg
) {
  try {
    const decoded = jwt.verify(token, secret, {
      algorithms: ['HS256'],
      issuer: config.jwt.issuer,
      audience: config.jwt.audience
    });

    if (
      !decoded ||
      typeof decoded !== 'object' ||
      decoded.tokenType !== expectedType ||
      typeof decoded.sub !== 'string' ||
      !decoded.sub
    ) {
      throw ApiError.unauthorized(invalidMsg, invalidCode);
    }

    if (expectedType === TOKEN_TYPES.REFRESH && (typeof decoded.jti !== 'string' || !decoded.jti)) {
      throw ApiError.unauthorized(invalidMsg, invalidCode);
    }

    return decoded;
  } catch (err) {
    if (err instanceof ApiError) {
      throw err;
    }
    if (err?.name === 'TokenExpiredError') {
      throw ApiError.unauthorized(expiredMsg, expiredCode);
    }
    throw ApiError.unauthorized(invalidMsg, invalidCode);
  }
}

export function verifyAccessToken(token, config = env) {
  return verifyToken(
    token,
    config.jwt.accessSecret,
    TOKEN_TYPES.ACCESS,
    config,
    'ACCESS_TOKEN_EXPIRED',
    'INVALID_ACCESS_TOKEN',
    'Access token has expired',
    'Invalid access token'
  );
}

export function verifyRefreshToken(token, config = env) {
  return verifyToken(
    token,
    config.jwt.refreshSecret,
    TOKEN_TYPES.REFRESH,
    config,
    'REFRESH_TOKEN_EXPIRED',
    'INVALID_REFRESH_TOKEN',
    'Refresh token has expired',
    'Invalid refresh token'
  );
}
