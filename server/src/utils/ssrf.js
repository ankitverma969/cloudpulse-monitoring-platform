import { resolveAndValidateHost } from './ssrf/dnsResolver.js';
import { validateTargetUrl } from './ssrf/urlValidator.js';

export { SsrfError, mapNetworkError, redactUrl } from './ssrf/errors.js';
export {
  assertPublicIp,
  extractEmbeddedIpv4,
  isBlockedIp,
  isBlockedIpv4,
  isBlockedIpv6,
  normalizeIpAddress
} from './ssrf/ipClassifier.js';
export {
  createPinnedLookup,
  DEFAULT_DNS_TIMEOUT_MS,
  resolveAndValidateHost
} from './ssrf/dnsResolver.js';
export {
  BLOCKED_HOSTNAMES,
  BLOCKED_HOSTNAME_SUFFIXES,
  BLOCKED_OUTBOUND_HEADERS,
  BLOCKED_PORTS,
  isBlockedHostname,
  MAX_TARGET_URL_LENGTH,
  normalizeHostname,
  sanitizeRequestHeaders,
  validateTargetUrl
} from './ssrf/urlValidator.js';
export {
  DEFAULT_HTTP_TIMEOUT_MS,
  DEFAULT_MAX_REDIRECTS,
  DEFAULT_MAX_RESPONSE_BYTES,
  executeSafeHttpRequest
} from './ssrf/safeHttpClient.js';

/**
 * Validate a target URL syntactically and verify all resolved DNS records are public.
 * Intended for monitor creation/update checks prior to scheduling or health-check execution.
 *
 * @param {string} rawUrl
 * @param {{ allowedPorts?: Set<number> | number[], lookup?: Function, dnsTimeoutMs?: number }} [options]
 */
export async function validateResolvedTarget(rawUrl, options = {}) {
  const target = validateTargetUrl(rawUrl, { allowedPorts: options.allowedPorts });
  const dnsResult = await resolveAndValidateHost(target.hostname, {
    lookup: options.lookup,
    dnsTimeoutMs: options.dnsTimeoutMs
  });

  return {
    target,
    dnsResult
  };
}
