import { env } from '../config/env.js';
import { parseDurationToMs } from './jwt.js';

export const REFRESH_COOKIE_NAME = 'cloudpulse_refresh_token';
export const CSRF_COOKIE_NAME = 'cloudpulse_csrf_token';

function buildBaseCookieOptions(config, path = config.cookies.path) {
  const options = {
    secure: config.cookies.secure,
    sameSite: config.cookies.sameSite,
    path
  };

  if (config.cookies.domain) {
    options.domain = config.cookies.domain;
  }

  return options;
}

export function getRefreshCookieOptions(config = env) {
  return {
    ...buildBaseCookieOptions(config, config.cookies.path),
    httpOnly: true,
    maxAge: parseDurationToMs(config.jwt.refreshExpiresIn)
  };
}

export function getCsrfCookieOptions(config = env) {
  return {
    ...buildBaseCookieOptions(config, '/'),
    httpOnly: false,
    maxAge: parseDurationToMs(config.jwt.refreshExpiresIn)
  };
}

export function setAuthCookies(res, refreshToken, csrfToken, config = env) {
  res.cookie(REFRESH_COOKIE_NAME, refreshToken, getRefreshCookieOptions(config));
  res.cookie(CSRF_COOKIE_NAME, csrfToken, getCsrfCookieOptions(config));
}

export function clearAuthCookies(res, config = env) {
  res.clearCookie(REFRESH_COOKIE_NAME, {
    ...buildBaseCookieOptions(config, config.cookies.path),
    httpOnly: true
  });
  res.clearCookie(CSRF_COOKIE_NAME, {
    ...buildBaseCookieOptions(config, '/'),
    httpOnly: false
  });
}
