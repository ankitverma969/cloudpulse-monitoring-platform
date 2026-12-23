import dns from 'node:dns';
import net from 'node:net';
import { CHECK_ERROR_CATEGORIES } from '../../models/constants.js';
import { mapNetworkError, SsrfError } from './errors.js';
import { isBlockedIp, normalizeIpAddress } from './ipClassifier.js';

export const DEFAULT_DNS_TIMEOUT_MS = 3000;

async function lookupWithTimeout(lookupFn, hostname, dnsTimeoutMs) {
  let timerId;
  const timeoutPromise = new Promise((_, reject) => {
    timerId = setTimeout(() => {
      reject(
        new SsrfError('DNS resolution timed out', {
          code: 'DNS_TIMEOUT',
          category: CHECK_ERROR_CATEGORIES.TIMEOUT
        })
      );
    }, dnsTimeoutMs);
    timerId.unref?.();
  });

  try {
    return await Promise.race([lookupFn(hostname, { all: true, verbatim: true }), timeoutPromise]);
  } finally {
    clearTimeout(timerId);
  }
}

/**
 * Resolve all A and AAAA records for a hostname and verify that EVERY returned IP is public.
 * Rejects the entire hostname if any single record resolves to a prohibited IP range.
 *
 * @param {string} hostname
 * @param {{ lookup?: Function, dnsTimeoutMs?: number }} [options]
 */
export async function resolveAndValidateHost(hostname, options = {}) {
  const normalizedHost = normalizeIpAddress(hostname);
  const literalFamily = net.isIP(normalizedHost);

  if (literalFamily !== 0) {
    if (isBlockedIp(normalizedHost)) {
      throw new SsrfError('Target IP address is restricted', {
        code: 'SSRF_BLOCKED_IP',
        category: CHECK_ERROR_CATEGORIES.SSRF_BLOCKED
      });
    }

    const literalRecord = Object.freeze({
      address: normalizedHost,
      family: literalFamily
    });
    return {
      hostname: normalizedHost,
      selectedAddress: literalRecord,
      allAddresses: [literalRecord]
    };
  }

  const lookupFn = options.lookup || dns.promises.lookup;
  const dnsTimeoutMs = options.dnsTimeoutMs ?? DEFAULT_DNS_TIMEOUT_MS;

  let records;
  try {
    records = await lookupWithTimeout(lookupFn, normalizedHost, dnsTimeoutMs);
  } catch (err) {
    throw mapNetworkError(err);
  }

  const normalizedRecords = Array.isArray(records) ? records : [];
  if (normalizedRecords.length === 0) {
    throw new SsrfError('Target hostname resolved to no IP addresses', {
      code: 'DNS_RESOLUTION_EMPTY',
      category: CHECK_ERROR_CATEGORIES.DNS_ERROR
    });
  }

  const validated = [];
  for (const record of normalizedRecords) {
    const ip = normalizeIpAddress(record?.address);
    const family = net.isIP(ip);
    if (family === 0 || isBlockedIp(ip)) {
      throw new SsrfError('Target host resolves to a restricted or private network address', {
        code: 'SSRF_BLOCKED_IP',
        category: CHECK_ERROR_CATEGORIES.SSRF_BLOCKED
      });
    }
    validated.push(Object.freeze({ address: ip, family }));
  }

  // Prefer IPv4 when dual-stack records exist while preserving pure-IPv6 reachability
  const selectedAddress = validated.find((item) => item.family === 4) || validated[0];

  return {
    hostname: normalizedHost,
    selectedAddress,
    allAddresses: validated
  };
}

/**
 * Create a Node net/http lookup callback pinned strictly to a pre-validated IP address.
 * Handles both single-address callbacks and Node Happy Eyeballs `{ all: true }` lookups
 * without performing a second DNS query.
 *
 * @param {{ address: string, family: number }} pinnedRecord
 */
export function createPinnedLookup(pinnedRecord) {
  return (_requestedHost, lookupOptions, callback) => {
    let cb = callback;
    let opts = lookupOptions;
    if (typeof opts === 'function') {
      cb = opts;
      opts = {};
    }

    if (opts?.all) {
      cb(null, [{ address: pinnedRecord.address, family: pinnedRecord.family }]);
      return;
    }

    cb(null, pinnedRecord.address, pinnedRecord.family);
  };
}
