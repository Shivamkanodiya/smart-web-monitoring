'use strict';
const { query } = require('../config/db');
const { buildDailyBuckets } = require('../utils/phase6-helpers');

/**
 * Returns safe public data for a user's status page.
 * NEVER includes URLs, emails, usernames, incident details or error text.
 */
async function getPublicStatus(slug) {
  // Look up user by slug
  const userResult = await query(
    `SELECT id FROM users WHERE status_slug = $1`, [slug]
  );
  if (!userResult.rows[0]) {
    const e = new Error('Status page not found');
    e.status = 404; e.code = 'NOT_FOUND';
    throw e;
  }
  const userId = userResult.rows[0].id;

  // Get public websites (no URLs, no sensitive fields)
  const wsResult = await query(
    `SELECT id, name, status FROM websites
     WHERE user_id = $1 AND is_public = true
     ORDER BY name`,
    [userId]
  );
  const websites = wsResult.rows;

  if (websites.length === 0) {
    return { websites: [], overall: 'operational' };
  }

  // For each website build 30-day daily buckets from check_results
  const enriched = await Promise.all(websites.map(async (w) => {
    const checksResult = await query(
      `SELECT checked_at, status FROM check_results
       WHERE website_id = $1
         AND checked_at >= NOW() - INTERVAL '30 days'
       ORDER BY checked_at`,
      [w.id]
    );
    const buckets = buildDailyBuckets(checksResult.rows);

    // 30-day uptime % (excluding maintenance)
    const relevant = checksResult.rows.filter((r) => r.status !== 'MAINTENANCE');
    const total    = relevant.length;
    const good     = relevant.filter((r) => r.status === 'UP' || r.status === 'DEGRADED').length;
    const uptimePct = total > 0 ? parseFloat(((good / total) * 100).toFixed(2)) : null;

    return {
      name:       w.name,
      status:     w.status,
      uptime30d:  uptimePct,
      dailyBuckets: buckets,
    };
  }));

  const overall = enriched.some((w) => w.status === 'DOWN') ? 'down'
    : enriched.some((w) => w.status === 'DEGRADED')         ? 'degraded'
    : 'operational';

  return { websites: enriched, overall };
}

module.exports = { getPublicStatus };
