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

/** Shared RETURNING columns (includes Phase 6 fields) */
const WEBSITE_COLS = `
  w.id, w.name, w.url, w.interval_minutes, w.timeout_seconds,
  w.degraded_threshold_ms, w.status, w.is_paused, w.last_checked_at, w.created_at,
  w.expected_keyword, w.is_public,
  cr.http_code AS last_http_code, cr.response_ms AS last_response_ms
`;

const LATERAL_JOIN = `
  LEFT JOIN LATERAL (
    SELECT http_code, response_ms
    FROM check_results
    WHERE website_id = w.id
    ORDER BY checked_at DESC
    LIMIT 1
  ) cr ON true
`;

// ── CRUD ──────────────────────────────────────────────────────────────────────

async function listWebsites(userId) {
  const result = await query(
    `SELECT ${WEBSITE_COLS} FROM websites w ${LATERAL_JOIN}
     WHERE w.user_id = $1 ORDER BY w.created_at DESC`,
    [userId]
  );
  return result.rows;
}

async function createWebsite(userId, { name, url, interval_minutes, timeout_seconds, degraded_threshold_ms, expected_keyword, is_public }) {
  const countResult = await query(
    `SELECT COUNT(*) AS cnt FROM websites WHERE user_id = $1`, [userId]
  );
  if (parseInt(countResult.rows[0].cnt, 10) >= env.MAX_WEBSITES_PER_USER) {
    const e = new Error(`Free plan limit: you can monitor at most ${env.MAX_WEBSITES_PER_USER} websites`);
    e.status = 403; e.code = 'PLAN_LIMIT_REACHED';
    throw e;
  }
  const safeUrl = await validateUrl(url);
  const result = await query(
    `INSERT INTO websites
       (user_id, name, url, interval_minutes, timeout_seconds, degraded_threshold_ms, expected_keyword, is_public)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
     RETURNING id, name, url, interval_minutes, timeout_seconds,
               degraded_threshold_ms, status, is_paused, last_checked_at, created_at,
               expected_keyword, is_public`,
    [userId, name, safeUrl, interval_minutes, timeout_seconds, degraded_threshold_ms,
     expected_keyword || null, !!is_public]
  );
  return result.rows[0];
}

async function getWebsite(websiteId, userId) {
  const result = await query(
    `SELECT ${WEBSITE_COLS} FROM websites w ${LATERAL_JOIN}
     WHERE w.id = $1 AND w.user_id = $2`,
    [websiteId, userId]
  );
  if (!result.rows[0]) throw notFound(websiteId);
  return result.rows[0];
}

async function updateWebsite(websiteId, userId, fields) {
  if (fields.url) fields.url = await validateUrl(fields.url);

  const allowed = ['name', 'url', 'interval_minutes', 'timeout_seconds',
                   'degraded_threshold_ms', 'is_paused', 'expected_keyword', 'is_public'];
  const setClauses = [];
  const values = [];
  let idx = 1;

  for (const key of allowed) {
    if (fields[key] !== undefined) {
      setClauses.push(`${key} = $${idx++}`);
      values.push(fields[key]);
    }
  }
  if (setClauses.length === 0) return getWebsite(websiteId, userId);

  values.push(websiteId, userId);
  const result = await query(
    `UPDATE websites SET ${setClauses.join(', ')}
     WHERE id = $${idx++} AND user_id = $${idx}
     RETURNING id, name, url, interval_minutes, timeout_seconds,
               degraded_threshold_ms, status, is_paused, last_checked_at, created_at,
               expected_keyword, is_public`,
    values
  );
  if (!result.rows[0]) throw notFound(websiteId);
  return result.rows[0];
}

/** PATCH /api/websites/:id/pause — dedicated pause/resume */
async function setPaused(websiteId, userId, paused) {
  const result = await query(
    `UPDATE websites SET is_paused = $1
     WHERE id = $2 AND user_id = $3
     RETURNING id, is_paused`,
    [!!paused, websiteId, userId]
  );
  if (!result.rows[0]) throw notFound(websiteId);
  return result.rows[0];
}

async function deleteWebsite(websiteId, userId) {
  const result = await query(
    `DELETE FROM websites WHERE id = $1 AND user_id = $2 RETURNING id`, [websiteId, userId]
  );
  if (!result.rows[0]) throw notFound(websiteId);
}

async function getWebsiteResults(websiteId, userId, rangeHours) {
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

// ── Maintenance windows ───────────────────────────────────────────────────────

function mwNotFound(id) {
  const e = new Error(`Maintenance window ${id} not found`);
  e.status = 404; e.code = 'NOT_FOUND';
  return e;
}

async function listMaintenanceWindows(websiteId, userId) {
  await getWebsite(websiteId, userId); // ownership check
  const r = await query(
    `SELECT id, website_id, starts_at, ends_at, created_at
     FROM maintenance_windows WHERE website_id = $1 ORDER BY starts_at`,
    [websiteId]
  );
  return r.rows;
}

async function createMaintenanceWindow(websiteId, userId, { starts_at, ends_at }) {
  await getWebsite(websiteId, userId);
  if (new Date(ends_at) <= new Date(starts_at)) {
    const e = new Error('ends_at must be after starts_at');
    e.status = 400; e.code = 'VALIDATION_ERROR';
    throw e;
  }
  const r = await query(
    `INSERT INTO maintenance_windows (website_id, starts_at, ends_at)
     VALUES ($1, $2, $3) RETURNING *`,
    [websiteId, starts_at, ends_at]
  );
  return r.rows[0];
}

async function deleteMaintenanceWindow(websiteId, userId, windowId) {
  await getWebsite(websiteId, userId);
  const r = await query(
    `DELETE FROM maintenance_windows WHERE id = $1 AND website_id = $2 RETURNING id`,
    [windowId, websiteId]
  );
  if (!r.rows[0]) throw mwNotFound(windowId);
}

/** Returns current active windows for a website (used by checker). */
async function getActiveMaintenanceWindows(websiteId) {
  const r = await query(
    `SELECT starts_at, ends_at FROM maintenance_windows
     WHERE website_id = $1 AND starts_at <= NOW() AND ends_at > NOW()`,
    [websiteId]
  );
  return r.rows;
}

module.exports = {
  listWebsites,
  createWebsite,
  getWebsite,
  updateWebsite,
  setPaused,
  deleteWebsite,
  getWebsiteResults,
  listMaintenanceWindows,
  createMaintenanceWindow,
  deleteMaintenanceWindow,
  getActiveMaintenanceWindows,
};
