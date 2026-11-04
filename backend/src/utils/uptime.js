'use strict';
const { query } = require('../config/db');

/**
 * Pure uptime computation — no database dependency.
 * Can be called in unit tests with mock rows.
 *
 * @param {Array<{status: string}>} rows  - check_results rows
 * @param {number} intervalMinutes        - website's check interval
 * @returns {{ uptimePercent: number|null, downtimeDurationMs: number,
 *             total: number, up: number, degraded: number, down: number }}
 */
function computeUptimeFromRows(rows, intervalMinutes) {
  const total = rows.length;

  if (total === 0) {
    return { uptimePercent: null, downtimeDurationMs: 0, total: 0, up: 0, degraded: 0, down: 0 };
  }

  const up       = rows.filter((r) => r.status === 'UP').length;
  const degraded = rows.filter((r) => r.status === 'DEGRADED').length;
  const down     = rows.filter((r) => r.status === 'DOWN').length;

  // Uptime % counts both UP and DEGRADED as "good" states
  const uptimePercent = parseFloat(((up + degraded) / total * 100).toFixed(2));

  // Downtime = number of DOWN checks × interval length
  const downtimeDurationMs = down * intervalMinutes * 60 * 1000;

  return { uptimePercent, downtimeDurationMs, total, up, degraded, down };
}

/**
 * Parses a range string into hours.
 * @param {string} range  '24h' | '7d' | '30d'
 * @returns {number} hours
 */
function parseRangeToHours(range) {
  const map = { '24h': 24, '7d': 168, '30d': 720 };
  return map[range] || 24;
}

/**
 * Fetches check_results for a website and computes uptime stats.
 *
 * @param {number} websiteId
 * @param {number} rangeHours
 * @param {number} intervalMinutes  - website's check interval (for downtime calc)
 */
async function calculateUptime(websiteId, rangeHours, intervalMinutes) {
  const result = await query(
    `SELECT status FROM check_results
     WHERE website_id = $1
       AND checked_at >= NOW() - ($2 || ' hours')::interval
     ORDER BY checked_at`,
    [websiteId, rangeHours]
  );
  return computeUptimeFromRows(result.rows, intervalMinutes);
}

module.exports = { computeUptimeFromRows, parseRangeToHours, calculateUptime };

