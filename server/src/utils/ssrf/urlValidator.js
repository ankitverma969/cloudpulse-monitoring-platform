import net from 'node:net';
import { CHECK_ERROR_CATEGORIES } from '../../models/constants.js';
import { SsrfError } from './errors.js';
import { isBlockedIp, normalizeIpAddress } from './ipClassifier.js';

export const MAX_TARGET_URL_LENGTH = 2048;

export const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
  'metadata',
  'metadata.google.internal',
  'metadata.goog',
  'metadata.azure.internal',
  'instance-data'
]);

export const BLOCKED_HOSTNAME_SUFFIXES = [
  '.localhost',
  '.local',
  '.internal',
  '.localdomain',
  '.arpa'
];

// Non-HTTP internal infrastructure/admin ports blocked by default to mitigate port scanning via SSRF
export const BLOCKED_PORTS = new Set([
  21, // FTP
  22, // SSH
  23, // Telnet
  25, // SMTP
  53, // DNS
  110, // POP3
  111, // rpcbind
  135, // MSRPC
  137, // NetBIOS
  138, // NetBIOS
  139, // NetBIOS
  143, // IMAP
  389, // LDAP
  445, // SMB
  465, // SMTPS
  587, // SMTP submission
  636, // LDAPS
  1433, // MSSQL
  1521, // Oracle DB
  2049, // NFS
  2375, // Docker unencrypted
  2376, // Docker TLS
  3306, // MySQL
  3389, // RDP
  5432, // PostgreSQL
  5900, // VNC
  6379, // Redis
  9200, // Elasticsearch HTTP
  9300, // Elasticsearch transport
  11211, // Memcached
  27017, // MongoDB
  27018 // MongoDB shard
]);

export const BLOCKED_OUTBOUND_HEADERS = new Set([
  'authorization',
  'proxy-authorization',
  'cookie',
  'set-cookie',
  'host',
  'connection',
  'keep-alive',
  'transfer-encoding',
  'te',
  'trailer',
  'upgrade',
  'content-length',
  'forwarded',
  'via',
  'x-forwarded-for',
  'x-forwarded-host',
  'x-forwarded-proto',
  'x-forwarded-port',
  'x-real-ip',
  'true-client-ip',
  'cf-connecting-ip'
]);

const VALID_HEADER_NAME_REGEX = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/;

function hasControlCharsOrBackslash(value) {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f || code === 0x5c) {
      return true;
    }
  }
  return false;
}

function hasCrlfOrNull(value) {
  return value.includes('\r') || value.includes('\n') || value.includes('\0');
}

export function normalizeHostname(rawHostname) {
  return normalizeIpAddress(rawHostname).toLowerCase().replace(/\.+$/, '');
}

export function isBlockedHostname(hostname) {
  if (!hostname) {
    return true;
  }

  if (BLOCKED_HOSTNAMES.has(hostname)) {
    return true;
  }

  return BLOCKED_HOSTNAME_SUFFIXES.some((suffix) => hostname.endsWith(suffix));
}

function resolveEffectivePort(parsedUrl) {
  if (parsedUrl.port) {
    return Number(parsedUrl.port);
  }
  return parsedUrl.protocol === 'https:' ? 443 : 80;
}

/**
 * Parse and validate an outbound HTTP/HTTPS target URL before DNS resolution.
 * @param {string} rawUrl
 * @param {{ allowedPorts?: Set<number> | number[] }} [options]
 */
export function validateTargetUrl(rawUrl, options = {}) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    throw new SsrfError('Target URL is required', {
      code: 'INVALID_TARGET_URL',
      category: CHECK_ERROR_CATEGORIES.SSRF_BLOCKED
    });
  }

  const trimmed = rawUrl.trim();
  if (trimmed.length > MAX_TARGET_URL_LENGTH || hasControlCharsOrBackslash(trimmed)) {
    throw new SsrfError('Target URL contains invalid characters or exceeds maximum length', {
      code: 'INVALID_TARGET_URL',
      category: CHECK_ERROR_CATEGORIES.SSRF_BLOCKED
    });
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new SsrfError('Target URL is malformed', {
      code: 'INVALID_TARGET_URL',
      category: CHECK_ERROR_CATEGORIES.SSRF_BLOCKED
    });
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new SsrfError('Only http:// and https:// protocols are allowed', {
      code: 'UNSUPPORTED_PROTOCOL',
      category: CHECK_ERROR_CATEGORIES.SSRF_BLOCKED
    });
  }

  if (parsed.username || parsed.password) {
    throw new SsrfError('Embedded URL credentials are not allowed', {
      code: 'URL_CREDENTIALS_FORBIDDEN',
      category: CHECK_ERROR_CATEGORIES.SSRF_BLOCKED
    });
  }

  const hostname = normalizeHostname(parsed.hostname);
  if (!hostname) {
    throw new SsrfError('Target URL must include a valid hostname', {
      code: 'INVALID_HOSTNAME',
      category: CHECK_ERROR_CATEGORIES.SSRF_BLOCKED
    });
  }

  if (isBlockedHostname(hostname)) {
    throw new SsrfError('Target hostname is restricted', {
      code: 'SSRF_BLOCKED_HOST',
      category: CHECK_ERROR_CATEGORIES.SSRF_BLOCKED
    });
  }

  if (net.isIP(hostname) !== 0 && isBlockedIp(hostname)) {
    throw new SsrfError('Target IP address is restricted', {
      code: 'SSRF_BLOCKED_IP',
      category: CHECK_ERROR_CATEGORIES.SSRF_BLOCKED
    });
  }

  const port = resolveEffectivePort(parsed);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new SsrfError('Target port is invalid', {
      code: 'INVALID_PORT',
      category: CHECK_ERROR_CATEGORIES.SSRF_BLOCKED
    });
  }

  if (options.allowedPorts) {
    const allowedSet =
      options.allowedPorts instanceof Set ? options.allowedPorts : new Set(options.allowedPorts);
    if (!allowedSet.has(port)) {
      throw new SsrfError('Target port is not allowed by policy', {
        code: 'DISALLOWED_PORT',
        category: CHECK_ERROR_CATEGORIES.SSRF_BLOCKED
      });
    }
  } else if (BLOCKED_PORTS.has(port)) {
    throw new SsrfError('Target port is restricted by security policy', {
      code: 'DISALLOWED_PORT',
      category: CHECK_ERROR_CATEGORIES.SSRF_BLOCKED
    });
  }

  return {
    href: parsed.toString(),
    protocol: parsed.protocol,
    hostname,
    hostHeader: parsed.host,
    port,
    path: `${parsed.pathname}${parsed.search}`
  };
}

/**
 * Validate and normalize user-supplied outbound HTTP headers, rejecting sensitive/proxy headers
 * and CRLF header injection attempts.
 * @param {Map<string, string> | Record<string, string>} [headersInput]
 */
export function sanitizeRequestHeaders(headersInput) {
  if (!headersInput) {
    return {};
  }

  const entries =
    headersInput instanceof Map ? headersInput.entries() : Object.entries(headersInput);
  const sanitized = {};

  for (const [rawKey, rawValue] of entries) {
    const key = String(rawKey).trim();
    const lowered = key.toLowerCase();

    if (!key || !VALID_HEADER_NAME_REGEX.test(key)) {
      throw new SsrfError('Outbound request contains an invalid header name', {
        code: 'INVALID_HEADER_NAME',
        category: CHECK_ERROR_CATEGORIES.SSRF_BLOCKED
      });
    }

    if (BLOCKED_OUTBOUND_HEADERS.has(lowered)) {
      throw new SsrfError(`Header "${key}" is restricted and cannot be supplied`, {
        code: 'FORBIDDEN_HEADER',
        category: CHECK_ERROR_CATEGORIES.SSRF_BLOCKED
      });
    }

    const value = String(rawValue ?? '').trim();
    if (hasCrlfOrNull(value)) {
      throw new SsrfError('Outbound request header value contains invalid control characters', {
        code: 'INVALID_HEADER_VALUE',
        category: CHECK_ERROR_CATEGORIES.SSRF_BLOCKED
      });
    }

    sanitized[key] = value;
  }

  return sanitized;
}
