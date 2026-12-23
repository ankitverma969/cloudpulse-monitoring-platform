import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import { performance } from 'node:perf_hooks';
import { CHECK_ERROR_CATEGORIES } from '../../models/constants.js';
import {
  createPinnedLookup,
  DEFAULT_DNS_TIMEOUT_MS,
  resolveAndValidateHost
} from './dnsResolver.js';
import { mapNetworkError, SsrfError } from './errors.js';
import { isBlockedIp } from './ipClassifier.js';
import { sanitizeRequestHeaders, validateTargetUrl } from './urlValidator.js';

export const DEFAULT_HTTP_TIMEOUT_MS = 10000;
export const DEFAULT_MAX_REDIRECTS = 2;
export const DEFAULT_MAX_RESPONSE_BYTES = 1024 * 1024; // 1 MiB

const REDIRECT_STATUS_CODES = new Set([301, 302, 303, 307, 308]);

function sendSingleHopRequest({
  target,
  method,
  headers,
  body,
  pinnedAddress,
  timeoutMs,
  maxResponseBytes,
  httpTransport,
  httpsTransport
}) {
  return new Promise((resolve, reject) => {
    let settled = false;
    let timerId = null;

    const finish = (err, value) => {
      if (settled) {
        return;
      }
      settled = true;
      if (timerId) {
        clearTimeout(timerId);
      }
      if (err) {
        reject(err);
      } else {
        resolve(value);
      }
    };

    const transport = target.protocol === 'https:' ? httpsTransport : httpTransport;
    const pinnedLookup = createPinnedLookup(pinnedAddress);

    const lowerKeys = new Set(Object.keys(headers).map((k) => k.toLowerCase()));
    const requestHeaders = {
      ...(lowerKeys.has('user-agent') ? {} : { 'User-Agent': 'CloudPulse-Monitor/1.0' }),
      ...(lowerKeys.has('accept') ? {} : { Accept: '*/*' }),
      Connection: 'close',
      ...headers,
      Host: target.hostHeader
    };

    const bodyBuffer =
      body !== undefined && body !== null && method !== 'GET' && method !== 'HEAD'
        ? Buffer.from(String(body), 'utf8')
        : null;

    if (bodyBuffer) {
      requestHeaders['Content-Length'] = String(bodyBuffer.length);
    }

    const requestOptions = {
      protocol: target.protocol,
      hostname: target.hostname,
      port: target.port,
      path: target.path,
      method,
      agent: false,
      lookup: pinnedLookup,
      headers: requestHeaders
    };

    if (target.protocol === 'https:') {
      requestOptions.rejectUnauthorized = true;
      if (net.isIP(target.hostname) === 0) {
        requestOptions.servername = target.hostname;
      }
    }

    const req = transport(requestOptions, (res) => {
      const statusCode = res.statusCode || 0;

      if (REDIRECT_STATUS_CODES.has(statusCode) && res.headers?.location) {
        res.resume();
        finish(null, {
          isRedirect: true,
          statusCode,
          location: String(res.headers.location)
        });
        return;
      }

      const contentLengthHeader = res.headers?.['content-length'];
      if (contentLengthHeader !== undefined) {
        const declaredLength = Number(contentLengthHeader);
        if (Number.isFinite(declaredLength) && declaredLength > maxResponseBytes) {
          res.destroy();
          req.destroy();
          finish(
            new SsrfError('Response exceeded maximum allowed byte size', {
              code: 'RESPONSE_TOO_LARGE',
              category: CHECK_ERROR_CATEGORIES.RESPONSE_TOO_LARGE
            })
          );
          return;
        }
      }

      const chunks = [];
      let receivedBytes = 0;

      res.on('data', (chunk) => {
        const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        receivedBytes += buf.length;
        if (receivedBytes > maxResponseBytes) {
          res.destroy();
          req.destroy();
          finish(
            new SsrfError('Response exceeded maximum allowed byte size', {
              code: 'RESPONSE_TOO_LARGE',
              category: CHECK_ERROR_CATEGORIES.RESPONSE_TOO_LARGE
            })
          );
          return;
        }
        chunks.push(buf);
      });

      res.on('end', () => {
        finish(null, {
          isRedirect: false,
          statusCode,
          headers: res.headers || {},
          body: Buffer.concat(chunks).toString('utf8')
        });
      });

      res.on('aborted', () => {
        finish(
          new SsrfError('Target endpoint aborted the HTTP response', {
            code: 'RESPONSE_ABORTED',
            category: CHECK_ERROR_CATEGORIES.CONNECTION_ERROR
          })
        );
      });

      res.on('error', (err) => {
        finish(mapNetworkError(err));
      });
    });

    timerId = setTimeout(() => {
      const timeoutError = new SsrfError('Request to target endpoint timed out', {
        code: 'REQUEST_TIMEOUT',
        category: CHECK_ERROR_CATEGORIES.TIMEOUT
      });
      req.destroy(timeoutError);
      finish(timeoutError);
    }, timeoutMs);
    timerId.unref?.();

    req.on('socket', (socket) => {
      socket.on?.('connect', () => {
        if (socket.remoteAddress && isBlockedIp(socket.remoteAddress)) {
          const blockedError = new SsrfError(
            'Target connection attempted to reach a restricted address',
            {
              code: 'SSRF_BLOCKED_IP',
              category: CHECK_ERROR_CATEGORIES.SSRF_BLOCKED
            }
          );
          req.destroy(blockedError);
          finish(blockedError);
        }
      });
    });

    req.on('error', (err) => {
      finish(mapNetworkError(err));
    });

    if (bodyBuffer) {
      req.write(bodyBuffer);
    }
    req.end();
  });
}

/**
 * Validate and execute an HTTP/HTTPS request with SSRF protections:
 * - Full URL/port/hostname/header validation
 * - Multi-record DNS resolution checking every A/AAAA record
 * - IP-pinned outbound connection preserving Host header and TLS SNI
 * - Manual redirect handling with fresh DNS/IP revalidation per hop and loop prevention
 * - Configurable timeout and response byte cap
 *
 * @param {{
 *   url: string,
 *   method?: string,
 *   headers?: Map<string, string> | Record<string, string>,
 *   body?: string | null,
 *   timeoutMs?: number,
 *   dnsTimeoutMs?: number,
 *   maxRedirects?: number,
 *   maxResponseBytes?: number,
 *   allowedPorts?: Set<number> | number[],
 *   lookup?: Function,
 *   httpTransport?: Function,
 *   httpsTransport?: Function
 * }} options
 */
export async function executeSafeHttpRequest(options) {
  const timeoutMs = options?.timeoutMs ?? DEFAULT_HTTP_TIMEOUT_MS;
  const dnsTimeoutMs = options?.dnsTimeoutMs ?? DEFAULT_DNS_TIMEOUT_MS;
  const maxRedirects = options?.maxRedirects ?? DEFAULT_MAX_REDIRECTS;
  const maxResponseBytes = options?.maxResponseBytes ?? DEFAULT_MAX_RESPONSE_BYTES;
  const httpTransport = options?.httpTransport || http.request;
  const httpsTransport = options?.httpsTransport || https.request;

  const initialTarget = validateTargetUrl(options?.url, {
    allowedPorts: options?.allowedPorts
  });
  let currentHeaders = sanitizeRequestHeaders(options?.headers);
  let currentMethod = String(options?.method || 'GET').toUpperCase();
  let currentBody = options?.body ?? undefined;
  let currentTarget = initialTarget;
  const initialOrigin = new URL(initialTarget.href).origin;

  const visitedUrls = new Set([initialTarget.href]);
  const startedAt = performance.now();
  const deadline = Date.now() + timeoutMs;
  let redirectCount = 0;

  while (true) {
    const remainingForDns = deadline - Date.now();
    if (remainingForDns <= 0) {
      throw new SsrfError('Request to target endpoint timed out', {
        code: 'REQUEST_TIMEOUT',
        category: CHECK_ERROR_CATEGORIES.TIMEOUT
      });
    }

    const dnsResult = await resolveAndValidateHost(currentTarget.hostname, {
      lookup: options?.lookup,
      dnsTimeoutMs: Math.min(dnsTimeoutMs, remainingForDns)
    });

    const remainingForRequest = deadline - Date.now();
    if (remainingForRequest <= 0) {
      throw new SsrfError('Request to target endpoint timed out', {
        code: 'REQUEST_TIMEOUT',
        category: CHECK_ERROR_CATEGORIES.TIMEOUT
      });
    }

    const hopResult = await sendSingleHopRequest({
      target: currentTarget,
      method: currentMethod,
      headers: currentHeaders,
      body: currentBody,
      pinnedAddress: dnsResult.selectedAddress,
      timeoutMs: remainingForRequest,
      maxResponseBytes,
      httpTransport,
      httpsTransport
    });

    if (!hopResult.isRedirect) {
      return {
        statusCode: hopResult.statusCode,
        headers: hopResult.headers,
        body: hopResult.body,
        responseTimeMs: Math.max(0, Math.round(performance.now() - startedAt)),
        finalUrl: currentTarget.href,
        resolvedIp: dnsResult.selectedAddress.address,
        redirectCount
      };
    }

    if (redirectCount >= maxRedirects) {
      throw new SsrfError(`Exceeded maximum redirect limit of ${maxRedirects}`, {
        code: 'REDIRECT_LIMIT_EXCEEDED',
        category: CHECK_ERROR_CATEGORIES.REDIRECT_LIMIT
      });
    }

    let nextRawUrl;
    try {
      nextRawUrl = new URL(hopResult.location, currentTarget.href).toString();
    } catch {
      throw new SsrfError('Redirect location URL is malformed', {
        code: 'INVALID_REDIRECT_URL',
        category: CHECK_ERROR_CATEGORIES.SSRF_BLOCKED
      });
    }

    const nextTarget = validateTargetUrl(nextRawUrl, {
      allowedPorts: options?.allowedPorts
    });

    if (visitedUrls.has(nextTarget.href)) {
      throw new SsrfError('Redirect loop detected while following target endpoint', {
        code: 'REDIRECT_LOOP_DETECTED',
        category: CHECK_ERROR_CATEGORIES.REDIRECT_LIMIT
      });
    }
    visitedUrls.add(nextTarget.href);

    if (
      (hopResult.statusCode === 301 ||
        hopResult.statusCode === 302 ||
        hopResult.statusCode === 303) &&
      currentMethod === 'POST'
    ) {
      currentMethod = 'GET';
      currentBody = undefined;
    }

    // Do not forward custom headers across cross-origin redirects
    if (new URL(nextTarget.href).origin !== initialOrigin) {
      currentHeaders = {};
    }

    currentTarget = nextTarget;
    redirectCount += 1;
  }
}
