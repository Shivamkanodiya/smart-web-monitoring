'use strict';
const dns = require('dns').promises;
const env = require('../config/env');

/**
 * Private/reserved IP ranges (IPv4 and IPv6).
 * Any URL resolving to these is blocked unless ALLOW_PRIVATE_URLS=true.
 */
const PRIVATE_IPV4 = [
  /^127\./,            // 127.0.0.0/8  loopback
  /^10\./,             // 10.0.0.0/8   private
  /^192\.168\./,       // 192.168.0.0/16 private
  /^172\.(1[6-9]|2\d|3[01])\./, // 172.16.0.0/12 private
  /^169\.254\./,       // 169.254.0.0/16 link-local
  /^0\./,              // 0.0.0.0/8    "this" network
  /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./, // 100.64.0.0/10 shared address space
  /^192\.0\.2\./,      // 192.0.2.0/24 documentation
  /^198\.51\.100\./,   // 198.51.100.0/24 documentation
  /^203\.0\.113\./,    // 203.0.113.0/24 documentation
  /^255\.255\.255\.255$/, // broadcast
];

const PRIVATE_IPV6 = [
  /^::1$/,             // loopback
  /^fc/i,              // fc00::/7 unique-local
  /^fd/i,              // fd00::/8 unique-local
  /^fe80/i,            // fe80::/10 link-local
  /^::$/,              // unspecified
  /^2001:db8/i,        // 2001:db8::/32 documentation
];

const BLOCKED_HOSTNAMES = new Set([
  'localhost', '0.0.0.0', 'broadcasthost',
  'ip6-localhost', 'ip6-loopback',
]);

/**
 * Returns true if the given IP address (v4 or v6) is private/reserved.
 * @param {string} ip
 */
function isPrivateIP(ip) {
  if (!ip) return false;
  const lower = ip.toLowerCase();
  return (
    PRIVATE_IPV4.some((r) => r.test(ip)) ||
    PRIVATE_IPV6.some((r) => r.test(lower))
  );
}

/**
 * Builds a standard application error.
 */
function appError(status, code, message) {
  const e = new Error(message);
  e.status = status;
  e.code = code;
  return e;
}

/**
 * Validates and normalises a URL for monitoring.
 * Throws an application error (status 400) if:
 *  - The URL is not valid
 *  - The protocol is not http or https
 *  - The host is a known private/localhost name (when ALLOW_PRIVATE_URLS=false)
 *  - The host resolves to a private IP address (SSRF protection)
 *
 * When ALLOW_PRIVATE_URLS=true (local testing only), DNS checks are skipped.
 *
 * @param {string} rawUrl
 * @returns {Promise<string>} normalised URL string
 */
async function validateUrl(rawUrl) {
  // 1. Parse
  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw appError(400, 'INVALID_URL', 'URL must be a valid URL starting with http:// or https://');
  }

  // 2. Protocol
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw appError(400, 'INVALID_URL', 'URL must use the http or https protocol');
  }

  // 3. SSRF checks (skip only when explicitly enabled for local testing)
  if (!env.ALLOW_PRIVATE_URLS) {
    const hostname = parsed.hostname.toLowerCase();

    // 3a. Known private hostnames
    if (BLOCKED_HOSTNAMES.has(hostname)) {
      throw appError(400, 'SSRF_BLOCKED', `URLs pointing to "${hostname}" are not allowed`);
    }

    // 3b. Direct IP supplied by user
    if (isPrivateIP(hostname)) {
      throw appError(400, 'SSRF_BLOCKED', 'URLs pointing to private or reserved IP addresses are not allowed');
    }

    // 3c. DNS resolution — catch DNS-rebinding and cloud-metadata tricks
    try {
      const { address } = await dns.lookup(hostname, { family: 0 });
      if (isPrivateIP(address)) {
        throw appError(400, 'SSRF_BLOCKED', `The URL resolves to a private IP address (${address}), which is not allowed`);
      }
    } catch (err) {
      // Re-throw our own SSRF errors; ignore DNS resolution failures
      // (the checker will handle genuinely unreachable hosts itself)
      if (err.code === 'SSRF_BLOCKED') throw err;
    }
  }

  return parsed.href;
}

module.exports = { validateUrl, isPrivateIP };

