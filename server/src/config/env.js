import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';
import { DEFAULT_PORT, ENVIRONMENTS } from './constants.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const SERVER_ROOT = resolve(__dirname, '../..');
const REPO_ROOT = resolve(SERVER_ROOT, '..');

const DURATION_REGEX = /^\d+(ms|s|m|h|d)$/;
const WEAK_PLACEHOLDER_PATTERNS = ['replace-with-', 'changeme', 'your-secret', 'example-secret'];

function loadEnvFiles() {
  if (process.env.NODE_ENV === ENVIRONMENTS.TEST) {
    return;
  }

  for (const candidate of [resolve(SERVER_ROOT, '.env'), resolve(REPO_ROOT, '.env')]) {
    if (existsSync(candidate)) {
      dotenv.config({ path: candidate, quiet: true });
    }
  }
}

function isValidHttpUrl(value) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function parseCorsOrigins(rawValue) {
  return rawValue
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

function isWeakProductionSecret(secret) {
  const lowered = secret.toLowerCase();
  if (WEAK_PLACEHOLDER_PATTERNS.some((pattern) => lowered.includes(pattern))) {
    return true;
  }
  return new Set(secret).size < 8;
}

const rawEnvSchema = z
  .object({
    NODE_ENV: z
      .enum([ENVIRONMENTS.DEVELOPMENT, ENVIRONMENTS.TEST, ENVIRONMENTS.PRODUCTION])
      .default(ENVIRONMENTS.DEVELOPMENT),
    PORT: z.coerce.number().int().min(1).max(65535).default(DEFAULT_PORT),
    MONGODB_URI: z
      .string({ error: 'MONGODB_URI is required' })
      .trim()
      .min(1, 'MONGODB_URI is required')
      .refine(
        (value) => value.startsWith('mongodb://') || value.startsWith('mongodb+srv://'),
        'MONGODB_URI must start with mongodb:// or mongodb+srv://'
      ),
    JWT_ACCESS_SECRET: z
      .string({ error: 'JWT_ACCESS_SECRET is required' })
      .trim()
      .min(8, 'JWT_ACCESS_SECRET must be at least 8 characters long'),
    JWT_REFRESH_SECRET: z
      .string({ error: 'JWT_REFRESH_SECRET is required' })
      .trim()
      .min(8, 'JWT_REFRESH_SECRET must be at least 8 characters long'),
    JWT_ACCESS_EXPIRES_IN: z
      .string()
      .trim()
      .regex(DURATION_REGEX, 'JWT_ACCESS_EXPIRES_IN must be a valid duration such as 15m')
      .default('15m'),
    JWT_REFRESH_EXPIRES_IN: z
      .string()
      .trim()
      .regex(DURATION_REGEX, 'JWT_REFRESH_EXPIRES_IN must be a valid duration such as 7d')
      .default('7d'),
    JWT_ISSUER: z.string().trim().min(1).default('cloudpulse-api'),
    JWT_AUDIENCE: z.string().trim().min(1).default('cloudpulse-client'),
    BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(14).default(12),
    COOKIE_SAME_SITE: z
      .string()
      .trim()
      .toLowerCase()
      .pipe(z.enum(['lax', 'strict', 'none']))
      .default('lax'),
    COOKIE_SECURE: z
      .string()
      .trim()
      .toLowerCase()
      .pipe(z.enum(['true', 'false']))
      .optional(),
    COOKIE_DOMAIN: z.string().trim().optional(),
    COOKIE_PATH: z
      .string()
      .trim()
      .refine((value) => value.startsWith('/'), 'COOKIE_PATH must start with "/"')
      .default('/api/auth'),
    AUTH_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).default(900000),
    AUTH_RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(10),
    AUTH_RATE_LIMIT_REFRESH_MAX: z.coerce.number().int().min(1).default(30),
    CORS_ORIGIN: z.string().trim().optional(),
    CLIENT_URL: z.string().trim().optional()
  })
  .superRefine((data, ctx) => {
    const isProduction = data.NODE_ENV === ENVIRONMENTS.PRODUCTION;

    if (isProduction) {
      if (data.JWT_ACCESS_SECRET.length < 32) {
        ctx.addIssue({
          code: 'custom',
          path: ['JWT_ACCESS_SECRET'],
          message: 'JWT_ACCESS_SECRET must be at least 32 characters in production'
        });
      }
      if (data.JWT_REFRESH_SECRET.length < 32) {
        ctx.addIssue({
          code: 'custom',
          path: ['JWT_REFRESH_SECRET'],
          message: 'JWT_REFRESH_SECRET must be at least 32 characters in production'
        });
      }
      if (data.JWT_ACCESS_SECRET === data.JWT_REFRESH_SECRET) {
        ctx.addIssue({
          code: 'custom',
          path: ['JWT_REFRESH_SECRET'],
          message: 'JWT_REFRESH_SECRET must differ from JWT_ACCESS_SECRET in production'
        });
      }
      if (isWeakProductionSecret(data.JWT_ACCESS_SECRET)) {
        ctx.addIssue({
          code: 'custom',
          path: ['JWT_ACCESS_SECRET'],
          message: 'JWT_ACCESS_SECRET is too weak or uses an example placeholder in production'
        });
      }
      if (isWeakProductionSecret(data.JWT_REFRESH_SECRET)) {
        ctx.addIssue({
          code: 'custom',
          path: ['JWT_REFRESH_SECRET'],
          message: 'JWT_REFRESH_SECRET is too weak or uses an example placeholder in production'
        });
      }
      if (data.BCRYPT_ROUNDS < 10) {
        ctx.addIssue({
          code: 'custom',
          path: ['BCRYPT_ROUNDS'],
          message: 'BCRYPT_ROUNDS must be at least 10 in production'
        });
      }
      if (!data.CORS_ORIGIN) {
        ctx.addIssue({
          code: 'custom',
          path: ['CORS_ORIGIN'],
          message: 'CORS_ORIGIN is required in production'
        });
      }
    }

    const resolvedCookieSecure =
      data.COOKIE_SECURE !== undefined ? data.COOKIE_SECURE === 'true' : isProduction;

    if (data.COOKIE_SAME_SITE === 'none' && !resolvedCookieSecure) {
      ctx.addIssue({
        code: 'custom',
        path: ['COOKIE_SECURE'],
        message: 'COOKIE_SECURE must be true when COOKIE_SAME_SITE is "none"'
      });
    }

    const rawCors = data.CORS_ORIGIN || 'http://localhost:5173';
    const origins = parseCorsOrigins(rawCors);
    if (origins.length === 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['CORS_ORIGIN'],
        message: 'CORS_ORIGIN must include at least one valid origin'
      });
    }

    for (const origin of origins) {
      if (origin === '*') {
        ctx.addIssue({
          code: 'custom',
          path: ['CORS_ORIGIN'],
          message: 'CORS_ORIGIN cannot be "*" when credentialed CORS is enabled'
        });
      } else if (!isValidHttpUrl(origin) || new URL(origin).origin !== origin) {
        ctx.addIssue({
          code: 'custom',
          path: ['CORS_ORIGIN'],
          message: `Invalid CORS origin "${origin}"; expected scheme + host (+ optional port)`
        });
      }
    }

    if (data.CLIENT_URL && !isValidHttpUrl(data.CLIENT_URL)) {
      ctx.addIssue({
        code: 'custom',
        path: ['CLIENT_URL'],
        message: 'CLIENT_URL must be a valid http:// or https:// URL'
      });
    }
  });

/**
 * Validate and normalize server environment variables.
 * @param {Record<string, string | undefined>} [sourceEnv]
 */
export function parseEnv(sourceEnv = process.env) {
  const result = rawEnvSchema.safeParse(sourceEnv);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }

  const data = result.data;
  const isProduction = data.NODE_ENV === ENVIRONMENTS.PRODUCTION;
  const corsOrigins = parseCorsOrigins(data.CORS_ORIGIN || 'http://localhost:5173');
  const cookieSecure =
    data.COOKIE_SECURE !== undefined ? data.COOKIE_SECURE === 'true' : isProduction;

  return Object.freeze({
    nodeEnv: data.NODE_ENV,
    isProduction,
    isDevelopment: data.NODE_ENV === ENVIRONMENTS.DEVELOPMENT,
    isTest: data.NODE_ENV === ENVIRONMENTS.TEST,
    port: data.PORT,
    mongodbUri: data.MONGODB_URI,
    jwt: Object.freeze({
      accessSecret: data.JWT_ACCESS_SECRET,
      refreshSecret: data.JWT_REFRESH_SECRET,
      accessExpiresIn: data.JWT_ACCESS_EXPIRES_IN,
      refreshExpiresIn: data.JWT_REFRESH_EXPIRES_IN,
      issuer: data.JWT_ISSUER,
      audience: data.JWT_AUDIENCE
    }),
    auth: Object.freeze({
      bcryptRounds: data.BCRYPT_ROUNDS
    }),
    cookies: Object.freeze({
      sameSite: data.COOKIE_SAME_SITE,
      secure: cookieSecure,
      domain: data.COOKIE_DOMAIN || undefined,
      path: data.COOKIE_PATH
    }),
    rateLimit: Object.freeze({
      windowMs: data.AUTH_RATE_LIMIT_WINDOW_MS,
      max: data.AUTH_RATE_LIMIT_MAX,
      refreshMax: data.AUTH_RATE_LIMIT_REFRESH_MAX
    }),
    corsOrigins: Object.freeze(corsOrigins),
    clientUrl: data.CLIENT_URL || corsOrigins[0]
  });
}

loadEnvFiles();

export const env = parseEnv(process.env);
