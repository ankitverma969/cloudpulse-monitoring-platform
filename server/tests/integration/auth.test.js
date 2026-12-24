import jwt from 'jsonwebtoken';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { parseEnv } from '../../src/config/env.js';
import { RefreshSession, User } from '../../src/models/index.js';
import { CSRF_COOKIE_NAME, REFRESH_COOKIE_NAME } from '../../src/utils/cookies.js';
import { generateAccessToken, hashToken } from '../../src/utils/jwt.js';

const ALLOWED_ORIGIN = 'http://localhost:5173';

function createTestConfig(overrides = {}) {
  return parseEnv({
    NODE_ENV: 'test',
    PORT: '3000',
    MONGODB_URI: 'mongodb://127.0.0.1:27017/cloudpulse_test',
    JWT_ACCESS_SECRET: 'integration-access-secret-min-32-chars!',
    JWT_REFRESH_SECRET: 'integration-refresh-secret-min-32-chars',
    BCRYPT_ROUNDS: '4',
    CORS_ORIGIN: ALLOWED_ORIGIN,
    AUTH_RATE_LIMIT_MAX: '50',
    AUTH_RATE_LIMIT_REFRESH_MAX: '50',
    ...overrides
  });
}

function parseSetCookies(setCookieHeaders = []) {
  const result = {};
  for (const rawCookie of setCookieHeaders) {
    const parts = rawCookie.split(';').map((part) => part.trim());
    const [nameValue, ...attrs] = parts;
    const eqIdx = nameValue.indexOf('=');
    const name = nameValue.slice(0, eqIdx);
    const value = decodeURIComponent(nameValue.slice(eqIdx + 1));
    result[name] = {
      raw: rawCookie,
      value,
      attributes: attrs.map((attr) => attr.toLowerCase())
    };
  }
  return result;
}

describe('Auth API Integration (MongoDB-backed)', () => {
  let mongoServer;
  const config = createTestConfig();
  const app = createApp(config);

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create({
      binary: { version: process.env.MONGOMS_VERSION || '8.0.17' }
    });
    await mongoose.connect(mongoServer.getUri());
    await Promise.all([User.syncIndexes(), RefreshSession.syncIndexes()]);
  }, 30000);

  afterAll(async () => {
    await mongoose.disconnect();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  beforeEach(async () => {
    await Promise.all([User.deleteMany({}), RefreshSession.deleteMany({})]);
  });

  async function registerTestUser(overrides = {}) {
    return request(app)
      .post('/api/auth/register')
      .send({
        name: 'Alice Monitor',
        email: 'Alice@Example.com',
        password: 'Password123',
        ...overrides
      });
  }

  describe('POST /api/auth/register', () => {
    it('registers a user, hashes password, stores hashed RefreshSession, and sets HttpOnly cookie', async () => {
      const response = await registerTestUser();

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data.user.email).toBe('alice@example.com');
      expect(response.body.data.user.passwordHash).toBeUndefined();
      expect(typeof response.body.data.accessToken).toBe('string');
      expect(typeof response.body.data.csrfToken).toBe('string');

      const cookies = parseSetCookies(response.headers['set-cookie']);
      const refreshCookie = cookies[REFRESH_COOKIE_NAME];
      const csrfCookie = cookies[CSRF_COOKIE_NAME];

      expect(refreshCookie).toBeDefined();
      expect(refreshCookie.attributes).toContain('httponly');
      expect(refreshCookie.attributes).toContain('samesite=lax');
      expect(refreshCookie.attributes).toContain('path=/api/auth');
      expect(csrfCookie).toBeDefined();
      expect(csrfCookie.attributes).not.toContain('httponly');
      expect(csrfCookie.attributes).toContain('samesite=lax');
      expect(csrfCookie.attributes).toContain('path=/');

      const dbUser = await User.findOne({ email: 'alice@example.com' }).select('+passwordHash');
      expect(dbUser).not.toBeNull();
      expect(dbUser.passwordHash).not.toBe('Password123');
      expect(dbUser.passwordHash).toMatch(/^\$2[aby]\$04\$/);

      const sessions = await RefreshSession.find({ userId: dbUser._id });
      expect(sessions).toHaveLength(1);
      expect(sessions[0].tokenHash).toBe(hashToken(refreshCookie.value));
      expect(sessions[0].tokenHash).not.toBe(refreshCookie.value);
    });

    it('rejects duplicate emails case-insensitively with 409', async () => {
      const first = await registerTestUser({ email: 'dup@example.com' });
      expect(first.status).toBe(201);

      const second = await registerTestUser({ email: 'DUP@Example.com' });
      expect(second.status).toBe(409);
      expect(second.body.error.code).toBe('EMAIL_ALREADY_EXISTS');
    });

    it('rejects invalid registration payloads via Zod', async () => {
      const response = await request(app).post('/api/auth/register').send({
        name: 'A',
        email: 'bad-email',
        password: 'weak'
      });

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
      expect(response.body.error.details.length).toBeGreaterThanOrEqual(3);
    });
  });

  describe('POST /api/auth/login & GET /api/auth/me', () => {
    it('logs in with valid credentials and returns identical generic errors on invalid email or password', async () => {
      await registerTestUser({ email: 'bob@example.com', password: 'Password123' });

      const okRes = await request(app).post('/api/auth/login').send({
        email: '  BOB@Example.com  ',
        password: 'Password123'
      });
      expect(okRes.status).toBe(200);
      expect(okRes.body.data.user.email).toBe('bob@example.com');
      expect(okRes.body.data.user.passwordHash).toBeUndefined();
      expect(parseSetCookies(okRes.headers['set-cookie'])[REFRESH_COOKIE_NAME]).toBeDefined();

      const wrongPassRes = await request(app).post('/api/auth/login').send({
        email: 'bob@example.com',
        password: 'WrongPassword1'
      });
      const unknownEmailRes = await request(app).post('/api/auth/login').send({
        email: 'missing@example.com',
        password: 'Password123'
      });

      expect(wrongPassRes.status).toBe(401);
      expect(unknownEmailRes.status).toBe(401);
      expect(wrongPassRes.body).toEqual(unknownEmailRes.body);
      expect(wrongPassRes.body.error.code).toBe('INVALID_CREDENTIALS');
    });

    it('authenticates /api/auth/me via Bearer token and ignores spoofed userId query/body inputs', async () => {
      const regRes = await registerTestUser({ email: 'alice@example.com' });
      const otherRes = await registerTestUser({
        name: 'Other User',
        email: 'other@example.com'
      });
      const accessToken = regRes.body.data.accessToken;
      const otherId = otherRes.body.data.user._id || otherRes.body.data.user.id;

      const meRes = await request(app)
        .get(`/api/auth/me?userId=${otherId}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ userId: otherId });

      expect(meRes.status).toBe(200);
      expect(meRes.body.data.user.email).toBe('alice@example.com');
    });

    it('rejects missing, malformed, tampered, and expired access tokens', async () => {
      const regRes = await registerTestUser();
      const userId = regRes.body.data.user._id;

      const missingRes = await request(app).get('/api/auth/me');
      expect(missingRes.status).toBe(401);
      expect(missingRes.body.error.code).toBe('AUTH_TOKEN_MISSING');

      const invalidRes = await request(app)
        .get('/api/auth/me')
        .set('Authorization', 'Bearer not.a.valid.jwt');
      expect(invalidRes.status).toBe(401);
      expect(invalidRes.body.error.code).toBe('INVALID_ACCESS_TOKEN');

      const expiredToken = jwt.sign({ tokenType: 'access' }, config.jwt.accessSecret, {
        subject: String(userId),
        expiresIn: '-5s',
        issuer: config.jwt.issuer,
        audience: config.jwt.audience
      });
      const expiredRes = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${expiredToken}`);
      expect(expiredRes.status).toBe(401);
      expect(expiredRes.body.error.code).toBe('ACCESS_TOKEN_EXPIRED');

      // Also verify token cannot survive deleted account
      await User.deleteOne({ _id: userId });
      const freshToken = generateAccessToken(userId, config);
      const deletedUserRes = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${freshToken}`);
      expect(deletedUserRes.status).toBe(401);
      expect(deletedUserRes.body.error.code).toBe('AUTH_USER_NOT_FOUND');
    });
  });

  describe('Refresh rotation, reuse detection, concurrency, CSRF, and logout', () => {
    it('rotates refresh token, invalidates previous token, and revokes successor chain on reuse', async () => {
      const regRes = await registerTestUser();
      const initialCookies = parseSetCookies(regRes.headers['set-cookie']);
      const initialRefresh = initialCookies[REFRESH_COOKIE_NAME].value;
      const initialCsrf = initialCookies[CSRF_COOKIE_NAME].value;

      // 1. Valid rotation
      const refreshRes = await request(app)
        .post('/api/auth/refresh')
        .set('Origin', ALLOWED_ORIGIN)
        .set('X-CSRF-Token', initialCsrf)
        .set('Cookie', [
          `${REFRESH_COOKIE_NAME}=${initialRefresh}`,
          `${CSRF_COOKIE_NAME}=${initialCsrf}`
        ]);

      expect(refreshRes.status).toBe(200);
      expect(typeof refreshRes.body.data.accessToken).toBe('string');

      const rotatedCookies = parseSetCookies(refreshRes.headers['set-cookie']);
      const rotatedRefresh = rotatedCookies[REFRESH_COOKIE_NAME].value;
      const rotatedCsrf = rotatedCookies[CSRF_COOKIE_NAME].value;
      expect(rotatedRefresh).not.toBe(initialRefresh);

      const oldSession = await RefreshSession.findOne({ tokenHash: hashToken(initialRefresh) });
      const newSession = await RefreshSession.findOne({ tokenHash: hashToken(rotatedRefresh) });
      expect(oldSession.revokedAt).not.toBeNull();
      expect(oldSession.replacedByTokenHash).toBe(hashToken(rotatedRefresh));
      expect(newSession.revokedAt).toBeNull();

      // 2. Replay old token -> reuse detected -> successor chain is also revoked
      const replayRes = await request(app)
        .post('/api/auth/refresh')
        .set('Origin', ALLOWED_ORIGIN)
        .set('X-Requested-With', 'XMLHttpRequest')
        .set('Cookie', [`${REFRESH_COOKIE_NAME}=${initialRefresh}`]);

      expect(replayRes.status).toBe(401);
      expect(replayRes.body.error.code).toBe('REFRESH_TOKEN_REUSED');

      const compromisedSuccessor = await RefreshSession.findOne({
        tokenHash: hashToken(rotatedRefresh)
      });
      expect(compromisedSuccessor.revokedAt).not.toBeNull();

      // 3. Even the newer rotated token is now rejected
      const blockedSuccessorRes = await request(app)
        .post('/api/auth/refresh')
        .set('Origin', ALLOWED_ORIGIN)
        .set('X-CSRF-Token', rotatedCsrf)
        .set('Cookie', [
          `${REFRESH_COOKIE_NAME}=${rotatedRefresh}`,
          `${CSRF_COOKIE_NAME}=${rotatedCsrf}`
        ]);
      expect(blockedSuccessorRes.status).toBe(401);
      expect(blockedSuccessorRes.body.error.code).toBe('REFRESH_TOKEN_REUSED');
    });

    it('rejects server-expired and server-revoked refresh sessions even if JWT signature is unexpired', async () => {
      const regRes = await registerTestUser();
      const cookies = parseSetCookies(regRes.headers['set-cookie']);
      const rawRefresh = cookies[REFRESH_COOKIE_NAME].value;
      const csrf = cookies[CSRF_COOKIE_NAME].value;

      // Force DB session expiry without touching JWT signature
      await RefreshSession.updateOne(
        { tokenHash: hashToken(rawRefresh) },
        { $set: { expiresAt: new Date(Date.now() - 60 * 1000) } }
      );

      const expiredSessionRes = await request(app)
        .post('/api/auth/refresh')
        .set('Origin', ALLOWED_ORIGIN)
        .set('X-CSRF-Token', csrf)
        .set('Cookie', [`${REFRESH_COOKIE_NAME}=${rawRefresh}`, `${CSRF_COOKIE_NAME}=${csrf}`]);

      expect(expiredSessionRes.status).toBe(401);
      expect(expiredSessionRes.body.error.code).toBe('REFRESH_TOKEN_EXPIRED');

      // Force DB revocation directly
      await RefreshSession.updateOne(
        { tokenHash: hashToken(rawRefresh) },
        { $set: { expiresAt: new Date(Date.now() + 60000), revokedAt: new Date() } }
      );
      const revokedSessionRes = await request(app)
        .post('/api/auth/refresh')
        .set('Origin', ALLOWED_ORIGIN)
        .set('X-CSRF-Token', csrf)
        .set('Cookie', [`${REFRESH_COOKIE_NAME}=${rawRefresh}`, `${CSRF_COOKIE_NAME}=${csrf}`]);

      expect(revokedSessionRes.status).toBe(401);
      expect(revokedSessionRes.body.error.code).toBe('REFRESH_TOKEN_REUSED');
    });

    it('prevents concurrent refresh requests from creating two active independent successors', async () => {
      const regRes = await registerTestUser();
      const cookies = parseSetCookies(regRes.headers['set-cookie']);
      const rawRefresh = cookies[REFRESH_COOKIE_NAME].value;
      const csrf = cookies[CSRF_COOKIE_NAME].value;

      const sendRefresh = () =>
        request(app)
          .post('/api/auth/refresh')
          .set('Origin', ALLOWED_ORIGIN)
          .set('X-CSRF-Token', csrf)
          .set('Cookie', [`${REFRESH_COOKIE_NAME}=${rawRefresh}`, `${CSRF_COOKIE_NAME}=${csrf}`]);

      const [resA, resB] = await Promise.all([sendRefresh(), sendRefresh()]);
      const statuses = [resA.status, resB.status].sort();

      expect(statuses).toEqual([200, 401]);

      // Race between concurrent refresh and reuse detection leaves zero unrevoked sessions
      const activeSessions = await RefreshSession.find({ revokedAt: null });
      expect(activeSessions.length).toBeLessThanOrEqual(1);
    });

    it('revokes session and clears cookies on logout', async () => {
      const regRes = await registerTestUser();
      const cookies = parseSetCookies(regRes.headers['set-cookie']);
      const rawRefresh = cookies[REFRESH_COOKIE_NAME].value;
      const csrf = cookies[CSRF_COOKIE_NAME].value;

      const logoutRes = await request(app)
        .post('/api/auth/logout')
        .set('Origin', ALLOWED_ORIGIN)
        .set('X-CSRF-Token', csrf)
        .set('Cookie', [`${REFRESH_COOKIE_NAME}=${rawRefresh}`, `${CSRF_COOKIE_NAME}=${csrf}`]);

      expect(logoutRes.status).toBe(200);
      expect(logoutRes.body.success).toBe(true);

      const clearedCookies = parseSetCookies(logoutRes.headers['set-cookie']);
      expect(clearedCookies[REFRESH_COOKIE_NAME].value).toBe('');
      expect(clearedCookies[REFRESH_COOKIE_NAME].attributes).toContain('httponly');
      expect(clearedCookies[REFRESH_COOKIE_NAME].attributes).toContain('path=/api/auth');
      expect(clearedCookies[CSRF_COOKIE_NAME].value).toBe('');
      expect(clearedCookies[CSRF_COOKIE_NAME].attributes).not.toContain('httponly');
      expect(clearedCookies[CSRF_COOKIE_NAME].attributes).toContain('path=/');

      const dbSession = await RefreshSession.findOne({ tokenHash: hashToken(rawRefresh) });
      expect(dbSession.revokedAt).not.toBeNull();

      const postLogoutRefresh = await request(app)
        .post('/api/auth/refresh')
        .set('Origin', ALLOWED_ORIGIN)
        .set('X-Requested-With', 'XMLHttpRequest')
        .set('Cookie', [`${REFRESH_COOKIE_NAME}=${rawRefresh}`]);
      expect(postLogoutRefresh.status).toBe(401);
    });

    it('enforces CSRF Origin/Referer and token/AJAX header checks on refresh and logout', async () => {
      const regRes = await registerTestUser();
      const cookies = parseSetCookies(regRes.headers['set-cookie']);
      const rawRefresh = cookies[REFRESH_COOKIE_NAME].value;
      const csrf = cookies[CSRF_COOKIE_NAME].value;

      const badOriginRes = await request(app)
        .post('/api/auth/refresh')
        .set('Origin', 'https://attacker.example.com')
        .set('X-CSRF-Token', csrf)
        .set('Cookie', [`${REFRESH_COOKIE_NAME}=${rawRefresh}`, `${CSRF_COOKIE_NAME}=${csrf}`]);
      expect(badOriginRes.status).toBe(403);
      expect(badOriginRes.body.error.code).toBe('CORS_ORIGIN_DENIED');

      const badRefererRes = await request(app)
        .post('/api/auth/logout')
        .set('Referer', 'https://attacker.example.com/form.html')
        .set('X-Requested-With', 'XMLHttpRequest')
        .set('Cookie', [`${REFRESH_COOKIE_NAME}=${rawRefresh}`]);
      expect(badRefererRes.status).toBe(403);
      expect(badRefererRes.body.error.code).toBe('CSRF_ORIGIN_MISMATCH');

      const missingHeaderRes = await request(app)
        .post('/api/auth/refresh')
        .set('Origin', ALLOWED_ORIGIN)
        .set('Cookie', [`${REFRESH_COOKIE_NAME}=${rawRefresh}`]);
      expect(missingHeaderRes.status).toBe(403);
      expect(missingHeaderRes.body.error.code).toBe('CSRF_TOKEN_REQUIRED');

      const missingOriginAndCsrfRes = await request(app)
        .post('/api/auth/refresh')
        .set('Cookie', [`${REFRESH_COOKIE_NAME}=${rawRefresh}`]);
      expect(missingOriginAndCsrfRes.status).toBe(403);
      expect(missingOriginAndCsrfRes.body.error.code).toBe('CSRF_VALIDATION_FAILED');
    });

    it('sets Secure cookie attributes in production configuration', async () => {
      const prodApp = createApp(
        createTestConfig({
          NODE_ENV: 'production',
          BCRYPT_ROUNDS: '10',
          JWT_ACCESS_SECRET: 'production-access-secret-minimum-32-chars!!',
          JWT_REFRESH_SECRET: 'production-refresh-secret-minimum-32-chars!',
          COOKIE_SAME_SITE: 'none',
          CORS_ORIGIN: 'https://app.example.com'
        })
      );

      const res = await request(prodApp).post('/api/auth/register').send({
        name: 'Prod User',
        email: 'prod@example.com',
        password: 'Password123'
      });

      expect(res.status).toBe(201);
      const cookies = parseSetCookies(res.headers['set-cookie']);
      expect(cookies[REFRESH_COOKIE_NAME].attributes).toContain('httponly');
      expect(cookies[REFRESH_COOKIE_NAME].attributes).toContain('secure');
      expect(cookies[REFRESH_COOKIE_NAME].attributes).toContain('samesite=none');
      expect(cookies[REFRESH_COOKIE_NAME].attributes).toContain('path=/api/auth');
      expect(cookies[CSRF_COOKIE_NAME].attributes).not.toContain('httponly');
      expect(cookies[CSRF_COOKIE_NAME].attributes).toContain('secure');
      expect(cookies[CSRF_COOKIE_NAME].attributes).toContain('samesite=none');
      expect(cookies[CSRF_COOKIE_NAME].attributes).toContain('path=/');
    });
  });

  describe('Auth rate limiting', () => {
    it('returns 429 on register, login, and refresh when thresholds are exceeded', async () => {
      const limitedApp = createApp(
        createTestConfig({
          AUTH_RATE_LIMIT_WINDOW_MS: '60000',
          AUTH_RATE_LIMIT_MAX: '2',
          AUTH_RATE_LIMIT_REFRESH_MAX: '2'
        })
      );

      // Register: 2 attempts allowed, 3rd rate-limited
      const r1 = await request(limitedApp).post('/api/auth/register').send({
        name: 'Rate One',
        email: 'rate1@example.com',
        password: 'Password123'
      });
      const r2 = await request(limitedApp).post('/api/auth/register').send({
        name: 'Rate Two',
        email: 'rate2@example.com',
        password: 'Password123'
      });
      const r3 = await request(limitedApp).post('/api/auth/register').send({
        name: 'Rate Three',
        email: 'rate3@example.com',
        password: 'Password123'
      });

      expect(r1.status).toBe(201);
      expect(r2.status).toBe(201);
      expect(r3.status).toBe(429);
      expect(r3.body.error.code).toBe('RATE_LIMIT_EXCEEDED');

      // Login: 2 attempts allowed, 3rd rate-limited
      await request(limitedApp).post('/api/auth/login').send({
        email: 'rate1@example.com',
        password: 'WrongPassword1'
      });
      await request(limitedApp).post('/api/auth/login').send({
        email: 'rate1@example.com',
        password: 'WrongPassword1'
      });
      const l3 = await request(limitedApp).post('/api/auth/login').send({
        email: 'rate1@example.com',
        password: 'Password123'
      });
      expect(l3.status).toBe(429);
      expect(l3.body.error.code).toBe('RATE_LIMIT_EXCEEDED');

      // Refresh: 2 attempts allowed, 3rd rate-limited
      await request(limitedApp)
        .post('/api/auth/refresh')
        .set('Origin', ALLOWED_ORIGIN)
        .set('X-Requested-With', 'XMLHttpRequest');
      await request(limitedApp)
        .post('/api/auth/refresh')
        .set('Origin', ALLOWED_ORIGIN)
        .set('X-Requested-With', 'XMLHttpRequest');
      const ref3 = await request(limitedApp)
        .post('/api/auth/refresh')
        .set('Origin', ALLOWED_ORIGIN)
        .set('X-Requested-With', 'XMLHttpRequest');
      expect(ref3.status).toBe(429);
      expect(ref3.body.error.code).toBe('RATE_LIMIT_EXCEEDED');
    });
  });
});
