import net from 'node:net';
import { CHECK_ERROR_CATEGORIES } from '../../models/constants.js';
import { SsrfError } from './errors.js';

const BLOCKED_IPV4_CIDRS = [
  ['0.0.0.0', 8], // "This network" / unspecified
  ['10.0.0.0', 8], // RFC 1918 private
  ['100.64.0.0', 10], // RFC 6598 CGNAT / shared space (includes 100.100.100.200 metadata)
  ['127.0.0.0', 8], // Loopback
  ['169.254.0.0', 16], // Link-local & cloud metadata (169.254.169.254, 169.254.170.2)
  ['172.16.0.0', 12], // RFC 1918 private
  ['192.0.0.0', 24], // IETF protocol assignments
  ['192.0.2.0', 24], // TEST-NET-1
  ['192.88.99.0', 24], // 6to4 relay anycast (deprecated)
  ['192.168.0.0', 16], // RFC 1918 private
  ['198.18.0.0', 15], // Benchmarking
  ['198.51.100.0', 24], // TEST-NET-2
  ['203.0.113.0', 24], // TEST-NET-3
  ['224.0.0.0', 4], // Multicast
  ['240.0.0.0', 4] // Reserved / broadcast (includes 255.255.255.255)
];

const BLOCKED_IPV6_CIDRS = [
  ['::', 96], // Unspecified (::), loopback (::1), and deprecated IPv4-compatible IPv6
  ['64:ff9b:1::', 48], // Local-use NAT64
  ['100::', 64], // Discard-only
  ['2001::', 32], // Teredo tunneling (can encapsulate arbitrary IPv4 destinations)
  ['2001:2::', 48], // Benchmarking
  ['2001:db8::', 32], // Documentation
  ['2002::', 16], // 6to4 tunneling (can encapsulate private IPv4 destinations)
  ['fc00::', 7], // Unique Local Addresses (private IPv6, incl. fd00:ec2::254 AWS metadata)
  ['fe80::', 10], // Link-local
  ['fec0::', 10], // Deprecated site-local
  ['ff00::', 8] // Multicast
];

const ipBlockList = new net.BlockList();
for (const [address, prefix] of BLOCKED_IPV4_CIDRS) {
  ipBlockList.addSubnet(address, prefix, 'ipv4');
}
for (const [address, prefix] of BLOCKED_IPV6_CIDRS) {
  ipBlockList.addSubnet(address, prefix, 'ipv6');
}

export function normalizeIpAddress(rawIp) {
  if (typeof rawIp !== 'string') {
    return '';
  }
  const trimmed = rawIp.trim();
  if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

/**
 * Expand a valid IPv6 address into 8 16-bit integer groups for exact prefix/embedded-IPv4 checks.
 * @param {string} ipv6
 * @returns {number[] | null}
 */
function parseIpv6Groups(ipv6) {
  if (ipv6.includes('%')) {
    return null;
  }

  let normalized = ipv6.toLowerCase();
  const lastColon = normalized.lastIndexOf(':');
  const maybeIpv4 = lastColon !== -1 ? normalized.slice(lastColon + 1) : '';

  if (maybeIpv4.includes('.')) {
    if (!net.isIPv4(maybeIpv4)) {
      return null;
    }
    const octets = maybeIpv4.split('.').map(Number);
    const high = ((octets[0] << 8) | octets[1]).toString(16);
    const low = ((octets[2] << 8) | octets[3]).toString(16);
    normalized = `${normalized.slice(0, lastColon + 1)}${high}:${low}`;
  }

  const halves = normalized.split('::');
  if (halves.length > 2) {
    return null;
  }

  const left = halves[0] ? halves[0].split(':').filter(Boolean) : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(':').filter(Boolean) : [];

  if (halves.length === 1 && left.length !== 8) {
    return null;
  }

  const missingCount = 8 - (left.length + right.length);
  if (halves.length === 2 && missingCount < 1) {
    return null;
  }

  const rawGroups =
    halves.length === 2
      ? [...left, ...Array.from({ length: missingCount }, () => '0'), ...right]
      : left;

  if (rawGroups.length !== 8) {
    return null;
  }

  const groups = rawGroups.map((part) => (/^[0-9a-f]{1,4}$/.test(part) ? parseInt(part, 16) : NaN));
  if (groups.some((num) => Number.isNaN(num))) {
    return null;
  }

  return groups;
}

function groupsToIpv4(highGroup, lowGroup) {
  return `${(highGroup >> 8) & 0xff}.${highGroup & 0xff}.${(lowGroup >> 8) & 0xff}.${lowGroup & 0xff}`;
}

/**
 * Extract an embedded IPv4 address from IPv4-mapped, IPv4-translated, or NAT64 IPv6 addresses.
 * @param {string} ipv6
 * @returns {string | null}
 */
export function extractEmbeddedIpv4(ipv6) {
  const groups = parseIpv6Groups(ipv6);
  if (!groups) {
    return null;
  }

  const isAllZero = (slice) => slice.every((group) => group === 0);

  // ::ffff:0:0/96 (IPv4-mapped IPv6)
  if (isAllZero(groups.slice(0, 5)) && groups[5] === 0xffff) {
    return groupsToIpv4(groups[6], groups[7]);
  }

  // ::ffff:0:0:0/96 (IPv4-translated IPv6)
  if (isAllZero(groups.slice(0, 4)) && groups[4] === 0xffff && groups[5] === 0) {
    return groupsToIpv4(groups[6], groups[7]);
  }

  // 64:ff9b::/96 (well-known NAT64 prefix)
  if (groups[0] === 0x0064 && groups[1] === 0xff9b && isAllZero(groups.slice(2, 6))) {
    return groupsToIpv4(groups[6], groups[7]);
  }

  return null;
}

export function isBlockedIpv4(ip) {
  if (!net.isIPv4(ip)) {
    return true;
  }
  return ipBlockList.check(ip, 'ipv4');
}

export function isBlockedIpv6(ip) {
  if (ip.includes('%')) {
    return true;
  }
  if (!net.isIPv6(ip)) {
    return true;
  }

  if (ipBlockList.check(ip, 'ipv6')) {
    return true;
  }

  const embeddedIpv4 = extractEmbeddedIpv4(ip);
  if (embeddedIpv4) {
    return isBlockedIpv4(embeddedIpv4);
  }

  return false;
}

/**
 * Determine whether an IPv4 or IPv6 address belongs to any prohibited internal/reserved range.
 * @param {string} rawIp
 */
export function isBlockedIp(rawIp) {
  const normalized = normalizeIpAddress(rawIp);
  if (!normalized || normalized.includes('%')) {
    return true;
  }

  const family = net.isIP(normalized);
  if (family === 4) {
    return isBlockedIpv4(normalized);
  }
  if (family === 6) {
    return isBlockedIpv6(normalized);
  }

  return true;
}

export function assertPublicIp(rawIp) {
  const normalized = normalizeIpAddress(rawIp);
  if (isBlockedIp(normalized)) {
    throw new SsrfError('Target host resolves to a restricted or private network address', {
      code: 'SSRF_BLOCKED_IP',
      category: CHECK_ERROR_CATEGORIES.SSRF_BLOCKED
    });
  }
  return normalized;
}
