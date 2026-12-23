export const MONITOR_METHODS = Object.freeze(['GET', 'POST', 'HEAD']);

export const MONITOR_STATUSES = Object.freeze({
  UP: 'UP',
  DOWN: 'DOWN'
});

export const INCIDENT_STATUSES = Object.freeze({
  OPEN: 'OPEN',
  RESOLVED: 'RESOLVED'
});

export const CHECK_ERROR_CATEGORIES = Object.freeze({
  TIMEOUT: 'TIMEOUT',
  DNS_ERROR: 'DNS_ERROR',
  CONNECTION_ERROR: 'CONNECTION_ERROR',
  HTTP_STATUS_MISMATCH: 'HTTP_STATUS_MISMATCH',
  SSRF_BLOCKED: 'SSRF_BLOCKED',
  REDIRECT_LIMIT: 'REDIRECT_LIMIT',
  RESPONSE_TOO_LARGE: 'RESPONSE_TOO_LARGE',
  UNKNOWN_ERROR: 'UNKNOWN_ERROR'
});

export const DEFAULT_MONITOR_INTERVAL_MINUTES = 5;
export const MIN_MONITOR_INTERVAL_MINUTES = 1;
export const MAX_MONITOR_INTERVAL_MINUTES = 1440;

export const DEFAULT_MONITOR_TIMEOUT_MS = 10000;
export const MIN_MONITOR_TIMEOUT_MS = 1000;
export const MAX_MONITOR_TIMEOUT_MS = 60000;

export const DEFAULT_EXPECTED_STATUS_CODES = Object.freeze([200]);
export const BLOCKED_MONITOR_HEADERS = Object.freeze(['authorization', 'cookie']);

// Approved V1 retention policy: 30 days (2,592,000 seconds) for time-series check history
export const CHECK_RESULT_RETENTION_SECONDS = 30 * 24 * 60 * 60;
