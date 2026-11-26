'use strict';
/**
 * Pure helpers for Phase 6 features.
 * No imports, no DB — safe to unit-test without credentials.
 */

// ── Maintenance window ────────────────────────────────────────────────────────

/**
 * Returns true if the given moment is inside any of the maintenance windows.
 * @param {Array<{starts_at: string|Date, ends_at: string|Date}>} windows
 * @param {Date} [now]
 */
function isInMaintenanceWindow(windows, now = new Date()) {
  const t = now.getTime();
  return windows.some((w) => {
    const s = new Date(w.starts_at).getTime();
    const e = new Date(w.ends_at).getTime();
    return t >= s && t < e;
  });
}

// ── Keyword check ─────────────────────────────────────────────────────────────

/**
 * Returns true if the keyword is found in the body (case-sensitive).
 * @param {string} body
 * @param {string} keyword
 */
function bodyContainsKeyword(body, keyword) {
  if (!keyword) return true;   // no keyword configured → always passes
  if (!body)    return false;
  return body.includes(keyword);
}

// ── 30-day daily bucket builder ───────────────────────────────────────────────

/**
 * Builds an array of 30 day-buckets (newest last).
 * Each entry: { date: 'YYYY-MM-DD', status: 'up'|'degraded'|'down'|'maintenance'|'no_data' }
 *
 * Rules:
 *   - 'down'        if any DOWN check that day
 *   - 'degraded'    else if any DEGRADED check
 *   - 'maintenance' else if all checks are MAINTENANCE
 *   - 'up'          else if any UP check
 *   - 'no_data'     if no checks at all
 *
 * @param {Array<{checked_at: string|Date, status: string}>} checks
 * @param {Date} [today]  reference date for the window (default: UTC now)
 */
function buildDailyBuckets(checks, today = new Date()) {
  // Build a map keyed by YYYY-MM-DD (UTC)
  const map = {};
  for (const c of checks) {
    const d = new Date(c.checked_at);
    const key = d.toISOString().slice(0, 10);
    if (!map[key]) map[key] = [];
    map[key].push(c.status.toUpperCase());
  }

  const buckets = [];
  for (let i = 29; i >= 0; i--) {
    const d = new Date(today);
    d.setUTCHours(0, 0, 0, 0);
    d.setUTCDate(d.getUTCDate() - i);
    const key = d.toISOString().slice(0, 10);
    const statuses = map[key] || [];

    let status = 'no_data';
    if (statuses.length > 0) {
      if (statuses.includes('DOWN'))        status = 'down';
      else if (statuses.includes('DEGRADED')) status = 'degraded';
      else if (statuses.every((s) => s === 'MAINTENANCE')) status = 'maintenance';
      else                                  status = 'up';
    }
    buckets.push({ date: key, status });
  }
  return buckets;
}

// ── CSV escaping ──────────────────────────────────────────────────────────────

/**
 * Escapes a single CSV cell value:
 *   - Wraps in quotes if it contains comma, newline, or double-quote.
 *   - Doubles any internal double-quotes.
 *   - Prefixes cells starting with =, +, -, @ with a single quote (formula injection guard).
 * @param {any} value
 */
function escapeCsvCell(value) {
  if (value == null) return '';
  const str = String(value);

  // Formula injection guard
  const INJECTION = /^[=+\-@]/;
  const safe = INJECTION.test(str) ? `'${str}` : str;

  // Quote if needed
  if (safe.includes(',') || safe.includes('\n') || safe.includes('"')) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

/**
 * Builds a CSV string from an array-of-objects.
 * @param {string[]}   headers   Column headers
 * @param {Object[]}   rows      Data rows
 * @param {Function[]} getters   One getter per header: (row) => value
 */
function buildCsv(headers, rows, getters) {
  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const row of rows) {
    lines.push(getters.map((g) => escapeCsvCell(g(row))).join(','));
  }
  return lines.join('\r\n');
}

// ── Slug generation ───────────────────────────────────────────────────────────

/**
 * Generates a random URL-safe slug of `length` characters.
 * Uses crypto.randomBytes for unpredictability.
 * @param {number} [length]
 */
function generateSlug(length = 20) {
  const { randomBytes } = require('crypto');
  return randomBytes(Math.ceil(length * 3 / 4))
    .toString('base64url')
    .slice(0, length);
}

// ── Uptime excluding paused and maintenance ───────────────────────────────────

/**
 * Like computeUptimeFromRows but also excludes 'MAINTENANCE' status.
 * @param {Array<{status: string}>} rows
 * @param {number} intervalMinutes
 */
function computeUptimeExcludingMaintenance(rows, intervalMinutes) {
  const relevant = rows.filter((r) => r.status !== 'MAINTENANCE' && r.status !== 'PAUSED');
  const total    = relevant.length;
  if (total === 0) {
    return { uptimePercent: null, downtimeDurationMs: 0, total: 0, up: 0, degraded: 0, down: 0 };
  }
  const up       = relevant.filter((r) => r.status === 'UP').length;
  const degraded = relevant.filter((r) => r.status === 'DEGRADED').length;
  const down     = relevant.filter((r) => r.status === 'DOWN').length;
  const uptimePercent = parseFloat(((up + degraded) / total * 100).toFixed(2));
  const downtimeDurationMs = down * intervalMinutes * 60 * 1000;
  return { uptimePercent, downtimeDurationMs, total, up, degraded, down };
}

module.exports = {
  isInMaintenanceWindow,
  bodyContainsKeyword,
  buildDailyBuckets,
  escapeCsvCell,
  buildCsv,
  generateSlug,
  computeUptimeExcludingMaintenance,
};
