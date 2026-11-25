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

  // ── Open incidents count ───────────────────────────────────────────────────
  const incResult = await query(
    `SELECT COUNT(*) AS open_incidents
     FROM incidents i
     JOIN websites w ON i.website_id = w.id
     WHERE w.user_id = $1 AND i.status = 'OPEN'`,
    [userId]
  );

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
    openIncidents: parseInt(incResult.rows[0].open_incidents, 10),
  };
}

/**
 * Returns time-bucketed average response time for the chart.
 * Buckets: 24h → by hour, 7d/30d → by day.
 * Only counts UP/DEGRADED checks (DOWN has no meaningful response time).
 *
 * @param {number} userId
 * @param {string} range  '24h' | '7d' | '30d'
 * @returns {Array<{ time: string, avgMs: number }>}
 */
async function getResponseTimeData(userId, range) {
  const rangeHours = parseRangeToHours(range);
  const bucket = rangeHours <= 24 ? 'hour' : 'day';

  const result = await query(
    `SELECT
       date_trunc($1, cr.checked_at)                                AS bucket,
       ROUND(AVG(cr.response_ms))::int                             AS avg_ms
     FROM check_results cr
     JOIN websites w ON cr.website_id = w.id
     WHERE w.user_id = $2
       AND cr.checked_at >= NOW() - ($3 || ' hours')::interval
       AND cr.status IN ('UP', 'DEGRADED')
       AND cr.response_ms IS NOT NULL
     GROUP BY 1
     ORDER BY 1 ASC`,
    [bucket, userId, rangeHours]
  );

  return result.rows.map((r) => ({
    time: r.bucket,
    avgMs: r.avg_ms,
  }));
}

/**
 * Returns performance aggregates for the Performance page.
 *
 * @param {number}      userId
 * @param {string}      range       '24h' | '7d' | '30d'
 * @param {number|null} websiteId   optional website filter
 */
async function getPerformanceData(userId, range, websiteId = null) {
  const rangeHours = parseRangeToHours(range);
  const prevHours  = rangeHours * 2; // previous period for comparison
  const bucket     = rangeHours <= 24 ? 'hour' : 'day';

  const baseParams  = [userId, rangeHours];
  const prevParams  = [userId, prevHours, rangeHours]; // between -2x and -1x
  let   websiteCond = '';

  if (websiteId) {
    baseParams.push(websiteId);
    websiteCond = `AND w.id = $${baseParams.length}`;
  }

  // ── Current-period average ────────────────────────────────────────────────
  const avgResult = await query(
    `SELECT
       ROUND(AVG(cr.response_ms))::int           AS avg_ms,
       MAX(cr.response_ms)                        AS max_ms,
       w.name                                     AS slowest_website,
       MAX(cr.checked_at)                         AS slowest_at
     FROM check_results cr
     JOIN websites w ON cr.website_id = w.id
     WHERE w.user_id = $1
       AND cr.checked_at >= NOW() - ($2 || ' hours')::interval
       AND cr.status IN ('UP','DEGRADED')
       AND cr.response_ms IS NOT NULL
       ${websiteCond}`,
    baseParams
  );

  // ── Slowest single check in period ───────────────────────────────────────
  const slowestParams = [userId, rangeHours];
  if (websiteId) slowestParams.push(websiteId);
  const slowestResult = await query(
    `SELECT cr.response_ms, cr.checked_at, w.name AS website_name
     FROM check_results cr
     JOIN websites w ON cr.website_id = w.id
     WHERE w.user_id = $1
       AND cr.checked_at >= NOW() - ($2 || ' hours')::interval
       AND cr.status IN ('UP','DEGRADED')
       AND cr.response_ms IS NOT NULL
       ${websiteId ? `AND w.id = $${slowestParams.length}` : ''}
     ORDER BY cr.response_ms DESC
     LIMIT 1`,
    slowestParams
  );

  // ── Previous-period average (for % change) ────────────────────────────────
  const prevParamsFull = [userId, prevHours, rangeHours];
  if (websiteId) prevParamsFull.push(websiteId);
  const prevResult = await query(
    `SELECT ROUND(AVG(cr.response_ms))::int AS avg_ms
     FROM check_results cr
     JOIN websites w ON cr.website_id = w.id
     WHERE w.user_id = $1
       AND cr.checked_at >= NOW() - ($2 || ' hours')::interval
       AND cr.checked_at <  NOW() - ($3 || ' hours')::interval
       AND cr.status IN ('UP','DEGRADED')
       AND cr.response_ms IS NOT NULL
       ${websiteId ? `AND w.id = $${prevParamsFull.length}` : ''}`,
    prevParamsFull
  );

  // ── Time-series for chart ─────────────────────────────────────────────────
  const seriesParams = [bucket, userId, rangeHours];
  if (websiteId) seriesParams.push(websiteId);
  const seriesResult = await query(
    `SELECT
       date_trunc($1, cr.checked_at)   AS bucket,
       ROUND(AVG(cr.response_ms))::int AS avg_ms
     FROM check_results cr
     JOIN websites w ON cr.website_id = w.id
     WHERE w.user_id = $2
       AND cr.checked_at >= NOW() - ($3 || ' hours')::interval
       AND cr.status IN ('UP','DEGRADED')
       AND cr.response_ms IS NOT NULL
       ${websiteId ? `AND w.id = $${seriesParams.length}` : ''}
     GROUP BY 1
     ORDER BY 1 ASC`,
    seriesParams
  );

  // ── Per-website averages (bar chart) ─────────────────────────────────────
  const perSiteParams = [userId, rangeHours];
  if (websiteId) perSiteParams.push(websiteId);
  const perSiteResult = await query(
    `SELECT
       w.id, w.name,
       ROUND(AVG(cr.response_ms))::int AS avg_ms,
       COUNT(*)::int                   AS check_count
     FROM check_results cr
     JOIN websites w ON cr.website_id = w.id
     WHERE w.user_id = $1
       AND cr.checked_at >= NOW() - ($2 || ' hours')::interval
       AND cr.status IN ('UP','DEGRADED')
       AND cr.response_ms IS NOT NULL
       ${websiteId ? `AND w.id = $${perSiteParams.length}` : ''}
     GROUP BY w.id, w.name
     ORDER BY avg_ms DESC`,
    perSiteParams
  );

  const agg      = avgResult.rows[0];
  const slowest  = slowestResult.rows[0] || null;
  const prevAvg  = prevResult.rows[0]?.avg_ms || null;
  const curAvg   = agg?.avg_ms || null;

  let changePercent = null;
  if (curAvg && prevAvg) {
    changePercent = parseFloat((((curAvg - prevAvg) / prevAvg) * 100).toFixed(1));
  }

  return {
    range,
    avgResponseMs:  curAvg,
    prevAvgMs:      prevAvg,
    changePercent,
    slowest: slowest ? {
      responseMs:  slowest.response_ms,
      websiteName: slowest.website_name,
      checkedAt:   slowest.checked_at,
    } : null,
    series:    seriesResult.rows.map((r) => ({ time: r.bucket, avgMs: r.avg_ms })),
    perWebsite: perSiteResult.rows,
  };
}

module.exports = { getDashboardSummary, getResponseTimeData, getPerformanceData };
