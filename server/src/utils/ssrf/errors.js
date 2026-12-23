import { HTTP_STATUS } from '../../config/constants.js';
import { CHECK_ERROR_CATEGORIES } from '../../models/constants.js';
import { ApiError } from '../apiError.js';

export class SsrfError extends ApiError {
  /**
   * @param {string} message - Sanitized message safe for user display and CheckResult storage
   * @param {{ statusCode?: number, code?: string, category?: string }} [options]
   */
  constructor(message, options = {}) {
    super(options.statusCode || HTTP_STATUS.BAD_REQUEST, message, {
      code: options.code || 'SSRF_VALIDATION_ERROR'
    });
    this.name = 'SsrfError';
    this.category = options.category || CHECK_ERROR_CATEGORIES.SSRF_BLOCKED;
  }
}

/**
 * Strip credentials, query strings, and fragments from a URL string before logging or error formatting.
 * @param {string} rawUrl
 */
export function redactUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return `${parsed.protocol}//${parsed.host}${parsed.pathname}`;
  } catch {
    return '[invalid-url]';
  }
}

/**
 * Map low-level Node network/TLS/DNS errors to sanitized SsrfError instances without leaking
 * internal IP addresses, socket endpoints, or query parameters.
 * @param {unknown} err
 */
export function mapNetworkError(err) {
  if (err instanceof SsrfError) {
    return err;
  }

  const code = err?.code;
  if (code === 'ETIMEDOUT' || code === 'ESOCKETTIMEDOUT' || code === 'ABORT_ERR') {
    return new SsrfError('Request to target endpoint timed out', {
      statusCode: HTTP_STATUS.BAD_REQUEST,
      code: 'REQUEST_TIMEOUT',
      category: CHECK_ERROR_CATEGORIES.TIMEOUT
    });
  }

  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN' || code === 'EAI_FAIL') {
    return new SsrfError('Target hostname could not be resolved', {
      statusCode: HTTP_STATUS.BAD_REQUEST,
      code: 'DNS_RESOLUTION_FAILED',
      category: CHECK_ERROR_CATEGORIES.DNS_ERROR
    });
  }

  if (typeof code === 'string' && (code.startsWith('ERR_TLS') || code.includes('CERT'))) {
    return new SsrfError('TLS certificate verification failed for target endpoint', {
      statusCode: HTTP_STATUS.BAD_REQUEST,
      code: 'TLS_VERIFICATION_FAILED',
      category: CHECK_ERROR_CATEGORIES.CONNECTION_ERROR
    });
  }

  if (
    code === 'ECONNREFUSED' ||
    code === 'ECONNRESET' ||
    code === 'EHOSTUNREACH' ||
    code === 'ENETUNREACH' ||
    code === 'EPIPE'
  ) {
    return new SsrfError('Failed to establish network connection to target endpoint', {
      statusCode: HTTP_STATUS.BAD_REQUEST,
      code: 'CONNECTION_FAILED',
      category: CHECK_ERROR_CATEGORIES.CONNECTION_ERROR
    });
  }

  return new SsrfError('Request to target endpoint failed', {
    statusCode: HTTP_STATUS.BAD_REQUEST,
    code: 'NETWORK_REQUEST_FAILED',
    category: CHECK_ERROR_CATEGORIES.UNKNOWN_ERROR
  });
}
