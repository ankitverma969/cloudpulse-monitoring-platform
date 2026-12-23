import request from 'supertest';
import { describe, it, expect } from 'vitest';
import { createApp } from '../../src/app.js';
import { parseEnv } from '../../src/config/env.js';

const testConfig = parseEnv({
  NODE_ENV: 'test',
  PORT: '3000',
  MONGODB_URI: 'mongodb://127.0.0.1:27017/cloudpulse_test',
  JWT_ACCESS_SECRET: 'test-access-secret-minimum-32-chars!!',
  JWT_REFRESH_SECRET: 'test-refresh-secret-minimum-32-chars!',
  CORS_ORIGIN: 'http://localhost:5173'
});

describe('GET /api/health', () => {
  const app = createApp(testConfig);

  it('returns 200 with health metadata and security headers', async () => {
    const response = await request(app).get('/api/health');

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      success: true,
      status: 'ok',
      service: 'cloudpulse-api',
      environment: 'test',
      database: 'disconnected'
    });
    expect(typeof response.body.uptimeSeconds).toBe('number');
    expect(Date.parse(response.body.timestamp)).not.toBeNaN();
    expect(response.headers['x-powered-by']).toBeUndefined();
    expect(response.headers['x-content-type-options']).toBe('nosniff');
  });

  it('allows configured CORS origin with credentials', async () => {
    const response = await request(app).get('/api/health').set('Origin', 'http://localhost:5173');

    expect(response.status).toBe(200);
    expect(response.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(response.headers['access-control-allow-credentials']).toBe('true');
  });

  it('rejects disallowed CORS origins', async () => {
    const response = await request(app)
      .get('/api/health')
      .set('Origin', 'https://evil.example.com');

    expect(response.status).toBe(403);
    expect(response.body).toEqual({
      success: false,
      error: {
        code: 'CORS_ORIGIN_DENIED',
        message: 'Origin not allowed by CORS policy'
      }
    });
  });
});
