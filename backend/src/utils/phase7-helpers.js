'use strict';
/**
 * phase7-helpers.js  –  Pure helper functions for Phase 7 features.
 * No database or network access — fully testable without credentials.
 */
const crypto = require('crypto');

// ── Encryption (AES-256-GCM) ─────────────────────────────────────────────────

const ALGO = 'aes-256-gcm';
const IV_BYTES  = 12;   // recommended for GCM
const TAG_BYTES = 16;

/**
 * Encrypts plaintext with AES-256-GCM.
 * Returns a base64 string: iv(12) + tag(16) + ciphertext.
 * @param {string} plaintext
 * @param {Buffer} keyBuf  32-byte key
 * @returns {string}
 */
function encryptValue(plaintext, keyBuf) {
  const iv     = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv(ALGO, keyBuf, iv);
  const enc    = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag    = cipher.getAuthTag();
  return Buffer.concat([iv, tag, enc]).toString('base64');
}

/**
 * Decrypts a base64 blob produced by encryptValue.
 * @param {string} b64
 * @param {Buffer} keyBuf
 * @returns {string}
 */
function decryptValue(b64, keyBuf) {
  const buf        = Buffer.from(b64, 'base64');
  const iv         = buf.slice(0, IV_BYTES);
  const tag        = buf.slice(IV_BYTES, IV_BYTES + TAG_BYTES);
  const ciphertext = buf.slice(IV_BYTES + TAG_BYTES);
  const decipher   = crypto.createDecipheriv(ALGO, keyBuf, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
}

/**
 * Encrypts a headers object { name: value, ... } into a JSON blob.
 * Values are individually encrypted; names are stored plain.
 * Returns a JSON string safe to store in headers_encrypted column.
 * @param {Object}  headers  plain key-value pairs
 * @param {Buffer}  keyBuf   32-byte AES key
 * @returns {string|null}
 */
function encryptHeaders(headers, keyBuf) {
  if (!headers || Object.keys(headers).length === 0) return null;
  const encrypted = {};
  for (const [name, value] of Object.entries(headers)) {
    encrypted[name] = encryptValue(String(value), keyBuf);
  }
  return JSON.stringify(encrypted);
}

/**
 * Decrypts headers stored by encryptHeaders.
 * @param {string|null} blob
 * @param {Buffer}      keyBuf
 * @returns {Object}
 */
function decryptHeaders(blob, keyBuf) {
  if (!blob) return {};
  const encrypted = JSON.parse(blob);
  const plain = {};
  for (const [name, encValue] of Object.entries(encrypted)) {
    plain[name] = decryptValue(encValue, keyBuf);
  }
  return plain;
}

/**
 * Returns header names only (values replaced with "hidden").
 * Safe to include in any API response.
 * @param {string|null} blob
 * @returns {Object}
 */
function maskHeaders(blob) {
  if (!blob) return {};
  const encrypted = JSON.parse(blob);
  const masked = {};
  for (const name of Object.keys(encrypted)) {
    masked[name] = 'hidden';
  }
  return masked;
}

// ── Expected-status check ─────────────────────────────────────────────────────

/**
 * Returns true if the HTTP status satisfies the expected_status rule.
 * expected_status null/0 means "any 2xx/3xx".
 * @param {number} actual
 * @param {number|null} expected
 * @returns {boolean}
 */
function statusMatches(actual, expected) {
  if (!expected) return actual >= 200 && actual < 400;
  return actual === expected;
}

// ── Timing breakdown ──────────────────────────────────────────────────────────

/**
 * Computes timing breakdown from raw event timestamps (ms).
 * Returns { dns_ms, connect_ms, tls_ms, ttfb_ms, total_ms }.
 * Any member may be null if the corresponding event was not fired.
 *
 * @param {Object} ts – timestamps from http/https request events:
 *   { start, dnsStart, dnsEnd, connectStart, connectEnd,
 *     tlsStart, tlsEnd, firstByte, end }
 */
function computeTimingBreakdown(ts) {
  const safe = (a, b) => (a != null && b != null && b >= a) ? Math.round(b - a) : null;
  return {
    dns_ms:     safe(ts.dnsStart,     ts.dnsEnd),
    connect_ms: safe(ts.connectStart, ts.connectEnd),
    tls_ms:     safe(ts.tlsStart,     ts.tlsEnd),
    ttfb_ms:    safe(ts.connectEnd ?? ts.start, ts.firstByte),
    total_ms:   safe(ts.start,        ts.end),
  };
}

// ── SSL threshold helpers ─────────────────────────────────────────────────────

const SSL_THRESHOLDS = [30, 14, 7];

/**
 * Returns the threshold that should be alerted, or null if none.
 * Rules:
 *  - If daysLeft < 0: certificate expired — treat as threshold 7 (most urgent)
 *  - Find the highest threshold ≥ daysLeft
 *  - If that threshold was already alerted (lastAlertedThreshold), skip it
 *  - After renewal (daysLeft > 30), reset by returning null
 * @param {number}      daysLeft
 * @param {number|null} lastAlertedThreshold
 * @returns {number|null}
 */
function getSslAlertThreshold(daysLeft, lastAlertedThreshold) {
  // Renewal — reset
  if (daysLeft > 30) return null;

  // Find the highest threshold that applies (e.g. daysLeft=12 → 14)
  let applicable = null;
  for (const t of SSL_THRESHOLDS) {
    if (daysLeft <= t) applicable = t;
    else break;
  }
  if (applicable === null) return null;

  // Don't re-alert at the same or higher threshold
  if (lastAlertedThreshold !== null && lastAlertedThreshold !== undefined &&
      applicable >= lastAlertedThreshold) return null;

  return applicable;
}

// ── TCP SSRF validation ───────────────────────────────────────────────────────

/**
 * Returns true if the port is in valid range.
 * @param {number} port
 */
function isValidPort(port) {
  return Number.isInteger(port) && port >= 1 && port <= 65535;
}

// ── Heartbeat overdue check ───────────────────────────────────────────────────

/**
 * Returns true if the heartbeat monitor is overdue.
 * @param {Date|string|null} lastHeartbeatAt
 * @param {number}           intervalMinutes
 * @param {number}           gracePeriodMinutes
 * @param {Date}             [now]
 */
function isHeartbeatOverdue(lastHeartbeatAt, intervalMinutes, gracePeriodMinutes, now = new Date()) {
  if (!lastHeartbeatAt) {
    // Never pinged — overdue after interval + grace from creation... handled by caller
    return false; // Don't mark overdue until first interval has passed at minimum
  }
  const deadline = new Date(lastHeartbeatAt).getTime() + (intervalMinutes + gracePeriodMinutes) * 60_000;
  return now.getTime() > deadline;
}

// ── Badge SVG ────────────────────────────────────────────────────────────────

const BADGE_COLOR_MAP = [
  { min: 96,  color: '#16A34A', label: 'green'  },
  { min: 95,  color: '#F59E0B', label: 'yellow' },
  { min: 0,   color: '#DC2626', label: 'red'    },
];

/**
 * Returns the badge colour for a given uptime percentage.
 * @param {number|null} uptime  0–100
 */
function badgeColor(uptime) {
  if (uptime == null) return '#64748B';
  for (const { min, color } of BADGE_COLOR_MAP) {
    if (uptime >= min) return color;
  }
  return '#DC2626';
}

/**
 * Generates a flat SVG badge string.
 * @param {string}      name      website name (truncated)
 * @param {number|null} uptime    0–100 or null
 * @returns {string}  valid SVG
 */
function generateBadgeSvg(name, uptime) {
  const displayName = (name || 'uptime').slice(0, 20);
  const uptimeLabel = uptime != null ? `${uptime.toFixed(1)}%` : 'unknown';
  const color       = badgeColor(uptime);

  // Approximate text widths (px)
  const leftW  = Math.min(displayName.length * 7 + 10, 180);
  const rightW = uptimeLabel.length * 7 + 10;
  const totalW = leftW + rightW;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="20">
  <linearGradient id="s" x2="0" y2="100%">
    <stop offset="0" stop-color="#bbb" stop-opacity=".1"/>
    <stop offset="1" stop-opacity=".1"/>
  </linearGradient>
  <clipPath id="r">
    <rect width="${totalW}" height="20" rx="3"/>
  </clipPath>
  <g clip-path="url(#r)">
    <rect width="${leftW}" height="20" fill="#555"/>
    <rect x="${leftW}" width="${rightW}" height="20" fill="${color}"/>
    <rect width="${totalW}" height="20" fill="url(#s)"/>
  </g>
  <g fill="#fff" text-anchor="middle" font-family="DejaVu Sans,Verdana,Geneva,sans-serif" font-size="11">
    <text x="${leftW / 2}" y="15" fill="#010101" fill-opacity=".3">${displayName}</text>
    <text x="${leftW / 2}" y="14">${displayName}</text>
    <text x="${leftW + rightW / 2}" y="15" fill="#010101" fill-opacity=".3">${uptimeLabel}</text>
    <text x="${leftW + rightW / 2}" y="14">${uptimeLabel}</text>
  </g>
</svg>`;
}

// ── API key generation ────────────────────────────────────────────────────────

/**
 * Generates a new API key string (wm_ prefix + 32 random bytes hex).
 * @returns {string}
 */
function generateApiKey() {
  return 'wm_' + crypto.randomBytes(24).toString('hex');
}

/**
 * Returns the SHA-256 hex hash of an API key.
 * @param {string} key
 * @returns {string}
 */
function hashApiKey(key) {
  return crypto.createHash('sha256').update(key).digest('hex');
}

/**
 * Returns the first 8 characters of the key (prefix hint for display).
 * @param {string} key
 * @returns {string}
 */
function apiKeyPrefix(key) {
  return key.slice(0, 8);
}

module.exports = {
  encryptValue, decryptValue,
  encryptHeaders, decryptHeaders, maskHeaders,
  statusMatches,
  computeTimingBreakdown,
  getSslAlertThreshold, SSL_THRESHOLDS,
  isValidPort,
  isHeartbeatOverdue,
  badgeColor, generateBadgeSvg,
  generateApiKey, hashApiKey, apiKeyPrefix,
};
