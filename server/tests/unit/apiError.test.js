import { describe, it, expect } from 'vitest';
import { ApiError } from '../../src/utils/apiError.js';

describe('ApiError', () => {
  it('constructs an operational error with statusCode, code, and details', () => {
    const err = new ApiError(422, 'Validation error', {
      code: 'VALIDATION_FAILED',
      details: [{ field: 'url' }]
    });

    expect(err).toBeInstanceOf(Error);
    expect(err).toBeInstanceOf(ApiError);
    expect(err.name).toBe('ApiError');
    expect(err.statusCode).toBe(422);
    expect(err.code).toBe('VALIDATION_FAILED');
    expect(err.details).toEqual([{ field: 'url' }]);
    expect(err.isOperational).toBe(true);
  });

  it('provides factory helpers for standard HTTP status codes', () => {
    expect(ApiError.badRequest('Bad input', ['missing']).statusCode).toBe(400);
    expect(ApiError.unauthorized().statusCode).toBe(401);
    expect(ApiError.forbidden().statusCode).toBe(403);
    expect(ApiError.notFound().statusCode).toBe(404);
    expect(ApiError.conflict().statusCode).toBe(409);
    expect(ApiError.tooManyRequests().statusCode).toBe(429);

    const internal = ApiError.internal();
    expect(internal.statusCode).toBe(500);
    expect(internal.isOperational).toBe(false);
  });
});
