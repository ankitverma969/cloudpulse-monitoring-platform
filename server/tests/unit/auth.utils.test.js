import jwt from 'jsonwebtoken';
import { describe, it, expect, vi } from 'vitest';
import { parseEnv } from '../../src/config/env.js';
import {
  assertResourceOwnership,
  authenticateToken,
  getAuthenticatedUserId,
  isOwner,
  optionalAuth
} from '../../src/middleware/auth.js';
import { verifyCsrfProtection } from '../../src/middleware/csrf.js';
import { getCsrfCookieOptions, getRefreshCookieOptions } from '../../src/utils/cookies.js';
import {
  generateAccessToken,
  generateRefreshToken,
  hashToken,
  parseDurationToMs,
  verifyAccessToken,
  verifyRefreshToken
} from '../../src/utils/jwt.js';
import { hashPassword, verifyPassword } from '../../src/utils/password.js';

const TEST_CONFIG = parseEnv({
  NODE_ENV: 'test',
  PORT: '3000',
  MONGODB_URI: 'mongodb://127.0.0.1:27017/cloudpulse_test',
  JWT_ACCESS_SECRET: 'unit-access-secret-minimum-32-chars!!',
  JWT_REFRESH_SECRET: 'unit-refresh-secret-minimum-32-chars!',
  JWT_ACCESS_EXPIRES_IN: '15m',
  JWT_REFRESH_EXPIRES_IN: '7d',
  BCRYPT_ROUNDS: '4',
  CORS_ORIGIN: 'http://localhost:5173'
});

describe('Password utilities', () => {
  it('hashes passwords with bcrypt and verifies matching/non-matching values', async () => {
    const hash = await hashPassword('StrongPass1!', 4);

    expect(hash).toMatch(/^\$2[aby]\$04\$/);
    expect(hash).not.toContain('StrongPass1!');
    expect(await verifyPassword('StrongPass1!', hash)).toBe(true);
    expect(await verifyPassword('WrongPass1!', hash)).toBe(false);
    expect(await verifyPassword('', hash)).toBe(false);
    expect(await verifyPassword('StrongPass1!', '')).toBe(false);
  });
});

describe('JWT utilities', () => {
  it('generates minimal 15m access tokens and 7d refresh tokens with separate secrets', () => {
    const userId = '507f1f77bcf86cd799439011';
    const accessToken = generateAccessToken(userId, TEST_CONFIG);
    const refreshToken = generateRefreshToken(userId, TEST_CONFIG);

    const decodedAccess = verifyAccessToken(accessToken, TEST_CONFIG);
    expect(decodedAccess.sub).toBe(userId);
    expect(decodedAccess.tokenType).toBe('access');
    expect(decodedAccess.iss).toBe(TEST_CONFIG.jwt.issuer);
    expect(decodedAccess.aud).toBe(TEST_CONFIG.jwt.audience);
    expect(decodedAccess.exp - decodedAccess.iat).toBe(15 * 60);
    expect(decodedAccess.email).toBeUndefined();
    expect(decodedAccess.passwordHash).toBeUndefined();

    const decodedRefresh = verifyRefreshToken(refreshToken, TEST_CONFIG);
    expect(decodedRefresh.sub).toBe(userId);
    expect(decodedRefresh.tokenType).toBe('refresh');
    expect(typeof decodedRefresh.jti).toBe('string');
    expect(decodedRefresh.exp - decodedRefresh.iat).toBe(7 * 24 * 60 * 60);
  });

  it('rejects cross-purpose token usage, wrong issuer/audience, and expired tokens', () => {
    const userId = '507f1f77bcf86cd799439011';
    const accessToken = generateAccessToken(userId, TEST_CONFIG);
    const refreshToken = generateRefreshToken(userId, TEST_CONFIG);

    expect(() => verifyRefreshToken(accessToken, TEST_CONFIG)).toThrow(/Invalid refresh token/);
    expect(() => verifyAccessToken(refreshToken, TEST_CONFIG)).toThrow(/Invalid access token/);

    const forgedAccess = jwt.sign({ tokenType: 'refresh' }, TEST_CONFIG.jwt.accessSecret, {
      subject: userId,
      expiresIn: '15m',
      issuer: TEST_CONFIG.jwt.issuer,
      audience: TEST_CONFIG.jwt.audience
    });
    expect(() => verifyAccessToken(forgedAccess, TEST_CONFIG)).toThrow(/Invalid access token/);

    const expiredAccess = jwt.sign({ tokenType: 'access' }, TEST_CONFIG.jwt.accessSecret, {
      subject: userId,
      expiresIn: '-1s',
      issuer: TEST_CONFIG.jwt.issuer,
      audience: TEST_CONFIG.jwt.audience
    });
    expect(() => verifyAccessToken(expiredAccess, TEST_CONFIG)).toThrow(/expired/);
  });

  it('produces unique SHA-256 hashes for refresh tokens generated in the same millisecond', () => {
    const t1 = generateRefreshToken('507f1f77bcf86cd799439011', TEST_CONFIG);
    const t2 = generateRefreshToken('507f1f77bcf86cd799439011', TEST_CONFIG);

    expect(t1).not.toBe(t2);
    expect(hashToken(t1)).toHaveLength(64);
    expect(hashToken(t1)).not.toBe(hashToken(t2));
    expect(parseDurationToMs('15m')).toBe(15 * 60 * 1000);
  });
});

describe('Cookie configuration and ownership helpers', () => {
  it('builds HttpOnly refresh cookie options and separate CSRF cookie options', () => {
    const prodConfig = parseEnv({
      NODE_ENV: 'production',
      MONGODB_URI: 'mongodb+srv://user:pass@cluster0.mongodb.net/cloudpulse',
      JWT_ACCESS_SECRET: 'prod-access-secret-with-more-than-32-chars',
      JWT_REFRESH_SECRET: 'prod-refresh-secret-with-more-than-32-chars',
      COOKIE_SAME_SITE: 'none',
      COOKIE_DOMAIN: '.cloudpulse.example',
      CORS_ORIGIN: 'https://app.cloudpulse.example'
    });

    const refreshOpts = getRefreshCookieOptions(prodConfig);
    expect(refreshOpts).toEqual({
      httpOnly: true,
      secure: true,
      sameSite: 'none',
      path: '/api/auth',
      domain: '.cloudpulse.example',
      maxAge: 7 * 24 * 60 * 60 * 1000
    });

    const csrfOpts = getCsrfCookieOptions(prodConfig);
    expect(csrfOpts.httpOnly).toBe(false);
    expect(csrfOpts.secure).toBe(true);
    expect(csrfOpts.sameSite).toBe('none');
  });

  it('supports optionalAuth and ownership authorization guards', async () => {
    const userId = '507f1f77bcf86cd799439011';
    const token = generateAccessToken(userId, TEST_CONFIG);
    const findUserById = vi.fn(async (id) => ({
      _id: id,
      name: 'Owner',
      email: 'owner@example.com'
    }));

    const middleware = authenticateToken(TEST_CONFIG, { findUserById });
    const req = { get: () => `Bearer ${token}` };
    const next = vi.fn();

    await middleware(req, {}, next);
    expect(next).toHaveBeenCalledWith();
    expect(getAuthenticatedUserId(req)).toBe(userId);
    expect(isOwner(userId, userId)).toBe(true);
    expect(isOwner('other-id', userId)).toBe(false);
    expect(() => assertResourceOwnership({ userId: 'other-id' }, userId)).toThrow(/permission/);

    const optMw = optionalAuth(TEST_CONFIG, { findUserById });
    const anonReq = { get: () => undefined };
    const anonNext = vi.fn();
    await optMw(anonReq, {}, anonNext);
    expect(anonReq.user).toBeNull();
    expect(anonNext).toHaveBeenCalledWith();
  });

  it('rejects disallowed Origin and Origin: null directly in CSRF middleware', () => {
    const csrfMw = verifyCsrfProtection(TEST_CONFIG);

    const badOriginNext = vi.fn();
    csrfMw(
      {
        get: (header) => (header === 'origin' ? 'https://attacker.example.com' : undefined),
        cookies: {}
      },
      {},
      badOriginNext
    );
    expect(badOriginNext.mock.calls[0][0].code).toBe('CSRF_ORIGIN_MISMATCH');

    const nullOriginNext = vi.fn();
    csrfMw(
      {
        get: (header) => (header === 'origin' ? 'null' : undefined),
        cookies: {}
      },
      {},
      nullOriginNext
    );
    expect(nullOriginNext.mock.calls[0][0].code).toBe('CSRF_ORIGIN_MISMATCH');
  });
});
