import { env } from '../config/env.js';
import { RefreshSession, User } from '../models/index.js';
import { ApiError } from '../utils/apiError.js';
import {
  generateAccessToken,
  generateCsrfToken,
  generateRefreshToken,
  hashToken,
  parseDurationToMs,
  verifyRefreshToken
} from '../utils/jwt.js';
import { hashPassword, verifyPassword } from '../utils/password.js';

// Precomputed valid bcrypt hash used to equalize password verification work when user is absent
const DUMMY_PASSWORD_HASH = '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy';
const MAX_CHAIN_REVOCATION_HOPS = 50;

async function createSessionAndTokens(user, config) {
  const accessToken = generateAccessToken(user._id, config);
  const refreshToken = generateRefreshToken(user._id, config);
  const tokenHash = hashToken(refreshToken);
  const csrfToken = generateCsrfToken();
  const expiresAt = new Date(Date.now() + parseDurationToMs(config.jwt.refreshExpiresIn));

  await RefreshSession.create({
    userId: user._id,
    tokenHash,
    expiresAt
  });

  return {
    user: user.toJSON(),
    accessToken,
    refreshToken,
    csrfToken
  };
}

async function revokeSessionChain(startTokenHash, now, userId, fallbackExpiresAt) {
  const visited = new Set();
  let currentHash = startTokenHash;
  let hops = 0;

  while (currentHash && !visited.has(currentHash) && hops < MAX_CHAIN_REVOCATION_HOPS) {
    visited.add(currentHash);
    hops += 1;

    const existing = await RefreshSession.findOneAndUpdate(
      { tokenHash: currentHash, revokedAt: null },
      { $set: { revokedAt: now } },
      { returnDocument: 'after' }
    );

    if (existing) {
      currentHash = existing.replacedByTokenHash;
      continue;
    }

    const alreadyProcessed = await RefreshSession.findOne({ tokenHash: currentHash });
    if (alreadyProcessed) {
      currentHash = alreadyProcessed.replacedByTokenHash;
      continue;
    }

    if (hops === 1) {
      // Tombstone an in-flight replacement hash so concurrent refresh races cannot leave an active successor
      await RefreshSession.findOneAndUpdate(
        { tokenHash: currentHash },
        {
          $set: { revokedAt: now },
          $setOnInsert: {
            userId,
            tokenHash: currentHash,
            expiresAt: fallbackExpiresAt
          }
        },
        { upsert: true }
      );
    }

    break;
  }
}

export async function registerUser({ name, email, password }, config = env) {
  const normalizedEmail = email.trim().toLowerCase();
  const existingUser = await User.findOne({ email: normalizedEmail });
  if (existingUser) {
    throw ApiError.conflict('An account with this email already exists', 'EMAIL_ALREADY_EXISTS');
  }

  const passwordHash = await hashPassword(password, config.auth.bcryptRounds);

  let user;
  try {
    user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      passwordHash
    });
  } catch (err) {
    if (err?.code === 11000) {
      throw ApiError.conflict('An account with this email already exists', 'EMAIL_ALREADY_EXISTS');
    }
    throw err;
  }

  return createSessionAndTokens(user, config);
}

export async function loginUser({ email, password }, config = env) {
  const normalizedEmail = email.trim().toLowerCase();
  const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash');

  const passwordMatches = await verifyPassword(password, user?.passwordHash || DUMMY_PASSWORD_HASH);

  if (!user || !passwordMatches) {
    throw ApiError.unauthorized('Invalid email or password', 'INVALID_CREDENTIALS');
  }

  return createSessionAndTokens(user, config);
}

export async function refreshAuthSession(rawRefreshToken, config = env) {
  if (!rawRefreshToken) {
    throw ApiError.unauthorized('Refresh token is required', 'REFRESH_TOKEN_MISSING');
  }

  const decoded = verifyRefreshToken(rawRefreshToken, config);
  const userId = decoded.sub;
  const tokenHash = hashToken(rawRefreshToken);

  const nextRefreshToken = generateRefreshToken(userId, config);
  const nextTokenHash = hashToken(nextRefreshToken);
  const nextExpiresAt = new Date(Date.now() + parseDurationToMs(config.jwt.refreshExpiresIn));
  const now = new Date();

  const claimedSession = await RefreshSession.findOneAndUpdate(
    {
      tokenHash,
      userId,
      revokedAt: null,
      expiresAt: { $gt: now }
    },
    {
      $set: {
        revokedAt: now,
        replacedByTokenHash: nextTokenHash
      }
    },
    { returnDocument: 'before' }
  );

  if (!claimedSession) {
    const existing = await RefreshSession.findOne({ tokenHash });
    if (!existing) {
      throw ApiError.unauthorized('Refresh session not found', 'REFRESH_SESSION_NOT_FOUND');
    }

    if (existing.revokedAt !== null) {
      if (existing.replacedByTokenHash) {
        await revokeSessionChain(
          existing.replacedByTokenHash,
          now,
          existing.userId,
          existing.expiresAt
        );
      }
      throw ApiError.unauthorized(
        'Refresh token reuse detected; session revoked',
        'REFRESH_TOKEN_REUSED'
      );
    }

    throw ApiError.unauthorized('Refresh session has expired', 'REFRESH_TOKEN_EXPIRED');
  }

  const user = await User.findById(userId);
  if (!user) {
    throw ApiError.unauthorized('User account no longer exists', 'AUTH_USER_NOT_FOUND');
  }

  try {
    await RefreshSession.create({
      userId: user._id,
      tokenHash: nextTokenHash,
      expiresAt: nextExpiresAt
    });
  } catch (err) {
    if (err?.code === 11000) {
      throw ApiError.unauthorized(
        'Refresh token reuse detected; session revoked',
        'REFRESH_TOKEN_REUSED'
      );
    }
    throw err;
  }

  const accessToken = generateAccessToken(user._id, config);
  const csrfToken = generateCsrfToken();

  return {
    user: user.toJSON(),
    accessToken,
    refreshToken: nextRefreshToken,
    csrfToken
  };
}

export async function logoutSession(rawRefreshToken) {
  if (!rawRefreshToken) {
    return;
  }

  const tokenHash = hashToken(rawRefreshToken);
  await RefreshSession.updateOne(
    { tokenHash, revokedAt: null },
    { $set: { revokedAt: new Date() } }
  );
}

export async function getCurrentUser(userId) {
  const user = await User.findById(userId);
  if (!user) {
    throw ApiError.unauthorized('User account not found', 'AUTH_USER_NOT_FOUND');
  }
  return user.toJSON();
}
