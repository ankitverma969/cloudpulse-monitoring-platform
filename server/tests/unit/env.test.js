import { describe, it, expect } from 'vitest';
import { parseEnv } from '../../src/config/env.js';

const BASE_DEV_ENV = {
  NODE_ENV: 'development',
  PORT: '4000',
  MONGODB_URI: 'mongodb://127.0.0.1:27017/cloudpulse',
  JWT_ACCESS_SECRET: 'dev-access-secret-1234',
  JWT_REFRESH_SECRET: 'dev-refresh-secret-5678'
};

describe('parseEnv', () => {
  it('parses valid development environment with auth and cookie defaults', () => {
    const config = parseEnv(BASE_DEV_ENV);

    expect(config.nodeEnv).toBe('development');
    expect(config.isDevelopment).toBe(true);
    expect(config.isProduction).toBe(false);
    expect(config.port).toBe(4000);
    expect(config.mongodbUri).toBe(BASE_DEV_ENV.MONGODB_URI);
    expect(config.jwt.accessExpiresIn).toBe('15m');
    expect(config.jwt.refreshExpiresIn).toBe('7d');
    expect(config.auth.bcryptRounds).toBe(12);
    expect(config.cookies).toEqual({
      sameSite: 'lax',
      secure: false,
      domain: undefined,
      path: '/api/auth'
    });
    expect(config.rateLimit).toEqual({
      windowMs: 900000,
      max: 10,
      refreshMax: 30
    });
    expect(config.corsOrigins).toEqual(['http://localhost:5173']);
    expect(config.clientUrl).toBe('http://localhost:5173');
    expect(Object.isFrozen(config)).toBe(true);
  });

  it('parses valid production configuration with Atlas URI, cross-origin cookies, and multiple CORS origins', () => {
    const config = parseEnv({
      NODE_ENV: 'production',
      PORT: '8080',
      MONGODB_URI: 'mongodb+srv://user:pass@cluster0.mongodb.net/cloudpulse',
      JWT_ACCESS_SECRET: 'prod-access-secret-with-more-than-32-chars',
      JWT_REFRESH_SECRET: 'prod-refresh-secret-with-more-than-32-chars',
      COOKIE_SAME_SITE: 'none',
      COOKIE_DOMAIN: '.example.com',
      CORS_ORIGIN: 'https://app.example.com, https://admin.example.com',
      CLIENT_URL: 'https://app.example.com'
    });

    expect(config.isProduction).toBe(true);
    expect(config.port).toBe(8080);
    expect(config.cookies).toEqual({
      sameSite: 'none',
      secure: true,
      domain: '.example.com',
      path: '/api/auth'
    });
    expect(config.corsOrigins).toEqual(['https://app.example.com', 'https://admin.example.com']);
    expect(config.clientUrl).toBe('https://app.example.com');
  });

  it('rejects missing or invalid MONGODB_URI', () => {
    expect(() =>
      parseEnv({
        ...BASE_DEV_ENV,
        MONGODB_URI: undefined
      })
    ).toThrow(/MONGODB_URI/);

    expect(() =>
      parseEnv({
        ...BASE_DEV_ENV,
        MONGODB_URI: 'http://127.0.0.1:27017/cloudpulse'
      })
    ).toThrow(/MONGODB_URI/);
  });

  it('rejects invalid PORT values', () => {
    expect(() => parseEnv({ ...BASE_DEV_ENV, PORT: '0' })).toThrow(/PORT/);
    expect(() => parseEnv({ ...BASE_DEV_ENV, PORT: '70000' })).toThrow(/PORT/);
    expect(() => parseEnv({ ...BASE_DEV_ENV, PORT: 'not-a-port' })).toThrow(/PORT/);
  });

  it('rejects wildcard and invalid CORS_ORIGIN values and unsafe SameSite=none cookies', () => {
    expect(() => parseEnv({ ...BASE_DEV_ENV, CORS_ORIGIN: '*' })).toThrow(/CORS_ORIGIN/);
    expect(() =>
      parseEnv({ ...BASE_DEV_ENV, CORS_ORIGIN: 'https://app.example.com/path' })
    ).toThrow(/CORS_ORIGIN/);
    expect(() =>
      parseEnv({
        ...BASE_DEV_ENV,
        COOKIE_SAME_SITE: 'none',
        COOKIE_SECURE: 'false'
      })
    ).toThrow(/COOKIE_SECURE/);
  });

  it('enforces strict JWT, bcrypt, and CORS rules in production', () => {
    const baseProd = {
      NODE_ENV: 'production',
      MONGODB_URI: 'mongodb+srv://user:pass@cluster0.mongodb.net/cloudpulse',
      JWT_ACCESS_SECRET: 'prod-access-secret-with-more-than-32-chars',
      JWT_REFRESH_SECRET: 'prod-refresh-secret-with-more-than-32-chars',
      CORS_ORIGIN: 'https://app.example.com'
    };

    expect(() => parseEnv({ ...baseProd, CORS_ORIGIN: undefined })).toThrow(/CORS_ORIGIN/);
    expect(() => parseEnv({ ...baseProd, JWT_ACCESS_SECRET: 'short-secret' })).toThrow(
      /JWT_ACCESS_SECRET/
    );
    expect(() => parseEnv({ ...baseProd, JWT_REFRESH_SECRET: baseProd.JWT_ACCESS_SECRET })).toThrow(
      /JWT_REFRESH_SECRET/
    );
    expect(() =>
      parseEnv({
        ...baseProd,
        JWT_ACCESS_SECRET: 'replace-with-random-secret-long-enough-for-check'
      })
    ).toThrow(/JWT_ACCESS_SECRET/);
    expect(() =>
      parseEnv({
        ...baseProd,
        JWT_ACCESS_SECRET: 'a'.repeat(40)
      })
    ).toThrow(/JWT_ACCESS_SECRET/);
    expect(() =>
      parseEnv({
        ...baseProd,
        BCRYPT_ROUNDS: '4'
      })
    ).toThrow(/BCRYPT_ROUNDS/);
  });
});
