import { env } from '../config/env.js';
import { HTTP_STATUS } from '../config/constants.js';
import { ApiError } from '../utils/apiError.js';
import { logger } from '../utils/logger.js';

function normalizeError(err) {
  if (err instanceof ApiError) {
    return err;
  }

  if (err instanceof SyntaxError && err.status === HTTP_STATUS.BAD_REQUEST && 'body' in err) {
    return ApiError.badRequest('Invalid JSON payload', undefined, 'INVALID_JSON');
  }

  if (err?.name === 'ValidationError') {
    const details = Object.values(err.errors || {}).map((item) => item.message);
    return ApiError.badRequest('Validation failed', details, 'VALIDATION_ERROR');
  }

  if (err?.name === 'CastError') {
    return ApiError.badRequest(
      `Invalid value for ${err.path || 'parameter'}`,
      undefined,
      'CAST_ERROR'
    );
  }

  if (err?.code === 11000) {
    return ApiError.conflict('Duplicate resource already exists', 'DUPLICATE_KEY');
  }

  const message = env.isProduction
    ? 'Internal server error'
    : err?.message || 'Internal server error';
  return new ApiError(HTTP_STATUS.INTERNAL_SERVER_ERROR, message, {
    code: 'INTERNAL_ERROR',
    isOperational: false
  });
}

export function errorHandler(err, req, res, _next) {
  const normalized = normalizeError(err);

  if (normalized.statusCode >= HTTP_STATUS.INTERNAL_SERVER_ERROR) {
    logger.error('Unhandled request error', {
      method: req.method,
      path: req.originalUrl,
      statusCode: normalized.statusCode,
      message: err?.message || normalized.message
    });
  }

  const payload = {
    success: false,
    error: {
      code: normalized.code,
      message: normalized.message
    }
  };

  if (normalized.details !== undefined) {
    payload.error.details = normalized.details;
  }

  res.status(normalized.statusCode).json(payload);
}
