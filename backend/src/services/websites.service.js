'use strict';
const { query } = require('../config/db');
const { validateUrl } = require('../utils/ssrf');
const env = require('../config/env');

// ── Helpers ───────────────────────────────────────────────────────────────────

function notFound(id) {
  const e = new Error(`Website ${id} not found`);
  e.status = 404; e.code = 'NOT_FOUND';
  return e;
}

// ── CRUD ──────────────────────────────────────────────────────────────────────

/**
 * Returns all websites owned by the user, ordered newest-first.
 */
async function listWebsites(userId) {
  const result = await query(
    `SELECT w.id, w.name, w.url, w.interval_minutes, w.timeout_seconds,
            w.degraded_threshold_ms, w.status, w.is_paused, w.last_checked_at, w.created_at,
            cr.http_code AS last_http_code, cr.response_ms AS last_response_ms
     FROM websites w
     LEFT JOIN LATERAL (
       SELECT http_code, response_ms
       FROM check_results
       WHERE website_id = w.id
       ORDER BY checked_at DESC
       LIMIT 1
     ) cr ON true
     WHERE w.user_id = $1
     ORDER BY w.created_at DESC`,
    [userId]
  );
  return result.rows;
}

/**
 * Creates a website. Validates the URL and enforces the per-user limit.
 */
async function createWebsite(userId, { name, url, interval_minutes, timeout_seconds, degraded_threshold_ms }) {
  // Enforce free-tier limit
  const countResult = await query(
    `SELECT COUNT(*) AS cnt FROM websites WHERE user_id = $1`,
    [userId]
  );
  if (parseInt(countResult.rows[0].cnt, 10) >= env.MAX_WEBSITES_PER_USER) {
    const e = new Error(`Free plan limit: you can monitor at most ${env.MAX_WEBSITES_PER_USER} websites`);
    e.status = 403; e.code = 'PLAN_LIMIT_REACHED';
    throw e;
  }

  // SSRF / URL validation (async — includes DNS lookup)
  const safeUrl = await validateUrl(url);

  const result = await query(
    `INSERT INTO websites
       (user_id, name, url, interval_minutes, timeout_seconds, degraded_threshold_ms)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id, name, url, interval_minutes, timeout_seconds,
               degraded_threshold_ms, status, is_paused, last_checked_at, created_at`,
    [userId, name, safeUrl, interval_minutes, timeout_seconds, degraded_threshold_ms]
  );
  return result.rows[0];
}

/**
 * Returns one website, verifying ownership.
 */
async function getWebsite(websiteId, userId) {
  const result = await query(
    `SELECT w.id, w.name, w.url, w.interval_minutes, w.timeout_seconds,
            w.degraded_threshold_ms, w.status, w.is_paused, w.last_checked_at, w.created_at,
            cr.http_code AS last_http_code, cr.response_ms AS last_response_ms
     FROM websites w
     LEFT JOIN LATERAL (
       SELECT http_code, response_ms
       FROM check_results
       WHERE website_id = w.id
       ORDER BY checked_at DESC
       LIMIT 1
     ) cr ON true
     WHERE w.id = $1 AND w.user_id = $2`,
    [websiteId, userId]
  );
  if (!result.rows[0]) throw notFound(websiteId);
  return result.rows[0];
}

/**
 * Updates a website (partial update — only provided fields change).
 */
async function updateWebsite(websiteId, userId, fields) {
  // If a new URL is supplied, validate it
  if (fields.url) {
    fields.url = await validateUrl(fields.url);
  }

  // Build SET clause dynamically from the fields provided
  const allowed = ['name', 'url', 'interval_minutes', 'timeout_seconds', 'degraded_threshold_ms', 'is_paused'];
  const setClauses = [];
  const values = [];
  let idx = 1;

  for (const key of allowed) {
    if (fields[key] !== undefined) {
      setClauses.push(`${key} = $${idx++}`);
      values.push(fields[key]);
    }
  }

  if (setClauses.length === 0) {
    // Nothing to update — just return the existing record
    return getWebsite(websiteId, userId);
  }

  values.push(websiteId, userId);

  const result = await query(
    `UPDATE websites
     SET ${setClauses.join(', ')}
     WHERE id = $${idx++} AND user_id = $${idx}
     RETURNING id, name, url, interval_minutes, timeout_seconds,
               degraded_threshold_ms, status, is_paused, last_checked_at, created_at`,
    values
  );

  if (!result.rows[0]) throw notFound(websiteId);
  return result.rows[0];
}

/**
 * Deletes a website and all its data (cascades via FK).
 */
async function deleteWebsite(websiteId, userId) {
  const result = await query(
    `DELETE FROM websites WHERE id = $1 AND user_id = $2 RETURNING id`,
    [websiteId, userId]
  );
  if (!result.rows[0]) throw notFound(websiteId);
}

// ── History ───────────────────────────────────────────────────────────────────

/**
 * Returns check_results for a website within the given range.
 * Verifies ownership before querying.
 */
async function getWebsiteResults(websiteId, userId, rangeHours) {
  // Ownership check
  await getWebsite(websiteId, userId);

  const result = await query(
    `SELECT id, checked_at, status, http_code, response_ms, error_type
     FROM check_results
     WHERE website_id = $1
       AND checked_at >= NOW() - ($2 || ' hours')::interval
     ORDER BY checked_at DESC`,
    [websiteId, rangeHours]
  );
  return result.rows;
}

module.exports = {
  listWebsites,
  createWebsite,
  getWebsite,
  updateWebsite,
  deleteWebsite,
  getWebsiteResults,
};

