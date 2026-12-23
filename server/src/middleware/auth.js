import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/apiError.js';
import { verifyAccessToken } from '../utils/jwt.js';

function extractBearerToken(req) {
  const authHeader = req.get('authorization');
  if (typeof authHeader !== 'string') {
    return null;
  }

  const parts = authHeader.trim().split(/\s+/);
  if (parts.length !== 2 || parts[0].toLowerCase() !== 'bearer' || !parts[1]) {
    return null;
  }

  return parts[1];
}

async function resolveUserContext(token, config, findUserById) {
  const decoded = verifyAccessToken(token, config);
  const user = await findUserById(decoded.sub);
  if (!user) {
    throw ApiError.unauthorized('User account no longer exists', 'AUTH_USER_NOT_FOUND');
  }

  return Object.freeze({
    id: String(user._id),
    userId: user._id,
    name: user.name,
    email: user.email
  });
}

export function authenticateToken(config = env, options = {}) {
  const findUserById = options.findUserById || ((id) => User.findById(id));

  return async (req, _res, next) => {
    try {
      const token = extractBearerToken(req);
      if (!token) {
        next(ApiError.unauthorized('Authentication token is required', 'AUTH_TOKEN_MISSING'));
        return;
      }

      req.user = await resolveUserContext(token, config, findUserById);
      next();
    } catch (err) {
      next(err);
    }
  };
}

export function optionalAuth(config = env, options = {}) {
  const findUserById = options.findUserById || ((id) => User.findById(id));

  return async (req, _res, next) => {
    const rawHeader = req.get('authorization');
    if (rawHeader === undefined) {
      req.user = null;
      next();
      return;
    }

    try {
      const token = extractBearerToken(req);
      if (!token) {
        next(ApiError.unauthorized('Malformed authorization header', 'INVALID_ACCESS_TOKEN'));
        return;
      }

      req.user = await resolveUserContext(token, config, findUserById);
      next();
    } catch (err) {
      next(err);
    }
  };
}

export function getAuthenticatedUserId(req) {
  if (!req?.user?.id) {
    throw ApiError.unauthorized('Authentication required', 'AUTH_REQUIRED');
  }
  return req.user.id;
}

export function isOwner(resourceOwnerId, authenticatedUserId) {
  if (!resourceOwnerId || !authenticatedUserId) {
    return false;
  }
  return String(resourceOwnerId) === String(authenticatedUserId);
}

export function assertResourceOwnership(
  resource,
  authenticatedUserId,
  { statusCode = 403, message = 'You do not have permission to access this resource' } = {}
) {
  if (!resource) {
    throw ApiError.notFound('Resource not found');
  }
  if (!isOwner(resource.userId, authenticatedUserId)) {
    throw statusCode === 404
      ? ApiError.notFound('Resource not found')
      : ApiError.forbidden(message, 'FORBIDDEN');
  }
}
