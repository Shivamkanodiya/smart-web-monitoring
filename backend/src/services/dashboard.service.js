'use strict';
const { query } = require('../config/db');
const { parseRangeToHours } = require('../utils/uptime');

/**
 * Returns a summary of the user's monitoring for the overview dashboard.
 *
 * @param {number} userId
 * @param {string} range  '24h' | '7d' | '30d'
 */
async function getDashboardSummary(userId, range) {
  const rangeHours = parseRangeToHours(range);

  // ── Website status counts ─────────────────────────────────────────────────
  const statusResult = await query(
    `SELECT
       COUNT(*) FILTER (WHERE TRUE)                 AS total,
       COUNT(*) FILTER (WHERE status = 'UP')        AS up,
       COUNT(*) FILTER (WHERE status = 'DOWN')      AS down,
       COUNT(*) FILTER (WHERE status = 'DEGRADED')  AS degraded,
       COUNT(*) FILTER (WHERE status = 'PENDING')   AS pending
     FROM websites
     WHERE user_id = $1`,
    [userId]
  );
  const counts = statusResult.rows[0];

  // ── Aggregate check_results across all user websites ──────────────────────
  const aggResult = await query(
    `SELECT
       COUNT(*)                                                    AS total_checks,
       COUNT(*) FILTER (WHERE cr.status IN ('UP', 'DEGRADED'))    AS good_checks,
       ROUND(AVG(cr.response_ms) FILTER (WHERE cr.response_ms IS NOT NULL))::int AS avg_response_ms
     FROM check_results cr
     JOIN websites w ON cr.website_id = w.id
     WHERE w.user_id = $1
       AND cr.checked_at >= NOW() - ($2 || ' hours')::interval`,
    [userId, rangeHours]
  );
  const agg = aggResult.rows[0];

  const totalChecks = parseInt(agg.total_checks, 10) || 0;
  const goodChecks  = parseInt(agg.good_checks,  10) || 0;
  const uptimePercent = totalChecks > 0
    ? parseFloat(((goodChecks / totalChecks) * 100).toFixed(2))
    : null;

  return {
    websites: {
      total:    parseInt(counts.total,    10),
      up:       parseInt(counts.up,       10),
      down:     parseInt(counts.down,     10),
      degraded: parseInt(counts.degraded, 10),
      pending:  parseInt(counts.pending,  10),
    },
    range,
    uptimePercent,
    avgResponseMs: agg.avg_response_ms ? parseInt(agg.avg_response_ms, 10) : null,
    totalChecks,
  };
}

module.exports = { getDashboardSummary };

