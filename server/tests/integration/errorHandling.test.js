import express from 'express';
import request from 'supertest';
import { describe, it, expect } from 'vitest';
import { createApp } from '../../src/app.js';
import { parseEnv } from '../../src/config/env.js';
import { errorHandler } from '../../src/middleware/errorHandler.js';
import { notFoundHandler } from '../../src/middleware/notFoundHandler.js';
import { ApiError } from '../../src/utils/apiError.js';

const testConfig = parseEnv({
  NODE_ENV: 'test',
  PORT: '3000',
  MONGODB_URI: 'mongodb://127.0.0.1:27017/cloudpulse_test',
  JWT_ACCESS_SECRET: 'test-access-secret-minimum-32-chars!!',
  JWT_REFRESH_SECRET: 'test-refresh-secret-minimum-32-chars!',
  CORS_ORIGIN: 'http://localhost:5173'
});

describe('Error and Not-Found Handling', () => {
  const app = createApp(testConfig);

  it('returns structured 404 for unknown routes', async () => {
    const response = await request(app).get('/api/non-existent');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      success: false,
      error: {
        code: 'NOT_FOUND',
        message: 'Route GET /api/non-existent not found'
      }
    });
  });

  it('returns 400 INVALID_JSON for malformed JSON bodies', async () => {
    const response = await request(app)
      .post('/api/health')
      .set('Content-Type', 'application/json')
      .send('{"broken":');

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      success: false,
      error: {
        code: 'INVALID_JSON',
        message: 'Invalid JSON payload'
      }
    });
  });

  it('formats ApiError and unexpected errors without exposing stack traces', async () => {
    const testApp = express();
    testApp.get('/boom-api', () => {
      throw ApiError.badRequest('Bad monitor payload', ['url is required']);
    });
    testApp.get('/boom-unexpected', () => {
      throw new Error('Sensitive database internals');
    });
    testApp.use(notFoundHandler);
    testApp.use(errorHandler);

    const apiRes = await request(testApp).get('/boom-api');
    expect(apiRes.status).toBe(400);
    expect(apiRes.body).toEqual({
      success: false,
      error: {
        code: 'BAD_REQUEST',
        message: 'Bad monitor payload',
        details: ['url is required']
      }
    });

    const unexpectedRes = await request(testApp).get('/boom-unexpected');
    expect(unexpectedRes.status).toBe(500);
    expect(unexpectedRes.body.success).toBe(false);
    expect(unexpectedRes.body.error.code).toBe('INTERNAL_ERROR');
    expect(unexpectedRes.body.error.stack).toBeUndefined();
  });
});
