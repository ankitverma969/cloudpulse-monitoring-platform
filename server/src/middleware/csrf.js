import { timingSafeEqual } from 'node:crypto';
import { env } from '../config/env.js';
import { ApiError } from '../utils/apiError.js';
import { CSRF_COOKIE_NAME } from '../utils/cookies.js';

function extractOrigin(headerValue) {
  if (!headerValue) {
    return null;
  }
  try {
    const parsed = new URL(headerValue);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

function tokensMatch(headerToken, cookieToken) {
  if (typeof headerToken !== 'string' || typeof cookieToken !== 'string') {
    return false;
  }
  if (!headerToken || headerToken.length !== cookieToken.length) {
    return false;
  }
  return timingSafeEqual(Buffer.from(headerToken, 'utf8'), Buffer.from(cookieToken, 'utf8'));
}

/**
 * Protect cookie-authenticated auth endpoints (/refresh, /logout) against CSRF.
 *
 * Strategy:
 * 1. Validate Origin (or Referer origin fallback) against the explicit CORS allowlist whenever present.
 * 2. Require either a double-submit X-CSRF-Token matching the CSRF cookie OR a non-simple
 *    X-Requested-With header (combined with a verified allowlisted Origin) so cross-site HTML forms
 *    and simple requests cannot invoke cookie endpoints even when SameSite=None is configured.
 */
export function verifyCsrfProtection(config = env) {
  return (req, _res, next) => {
    const rawOrigin = req.get('origin');
    const rawReferer = req.get('referer');

    let validatedOrigin = null;
    if (rawOrigin !== undefined) {
      validatedOrigin = extractOrigin(rawOrigin);
      if (!validatedOrigin || !config.corsOrigins.includes(validatedOrigin)) {
        next(ApiError.forbidden('Request origin is not allowed', 'CSRF_ORIGIN_MISMATCH'));
        return;
      }
    } else if (rawReferer !== undefined) {
      validatedOrigin = extractOrigin(rawReferer);
      if (!validatedOrigin || !config.corsOrigins.includes(validatedOrigin)) {
        next(ApiError.forbidden('Request referer is not allowed', 'CSRF_ORIGIN_MISMATCH'));
        return;
      }
    }

    const csrfHeader = req.get('x-csrf-token');
    const csrfCookie = req.cookies?.[CSRF_COOKIE_NAME];
    const hasDoubleSubmit = tokensMatch(csrfHeader, csrfCookie);

    const requestedWith = req.get('x-requested-with');
    const hasCustomAjaxHeader =
      typeof requestedWith === 'string' && requestedWith.trim().length > 0;

    if (!validatedOrigin && !hasDoubleSubmit) {
      next(
        ApiError.forbidden(
          'CSRF protection failed: trusted Origin/Referer or valid X-CSRF-Token required',
          'CSRF_VALIDATION_FAILED'
        )
      );
      return;
    }

    if (!hasDoubleSubmit && !hasCustomAjaxHeader) {
      next(
        ApiError.forbidden(
          'CSRF protection failed: X-CSRF-Token or X-Requested-With header required',
          'CSRF_TOKEN_REQUIRED'
        )
      );
      return;
    }

    next();
  };
}
