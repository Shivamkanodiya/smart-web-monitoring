'use strict';
const { query } = require('../config/db');
const { validateUrl, validateTcpHost } = require('../utils/ssrf');
const { encryptHeaders, maskHeaders } = require('../utils/phase7-helpers');
const crypto = require('crypto');
const env = require('../config/env');

// ── Helpers ───────────────────────────────────────────────────────────────────

function notFound(id) {
  const e = new Error(`Website ${id} not found`);
  e.status = 404; e.code = 'NOT_FOUND';
  return e;
}

/** Shared RETURNING columns (includes Phase 6 + Phase 7 fields) */
const WEBSITE_COLS = `
  w.id, w.name, w.url, w.interval_minutes, w.timeout_seconds,
  w.degraded_threshold_ms, w.status, w.is_paused, w.last_checked_at, w.created_at,
  w.expected_keyword, w.is_public,
  w.type, w.method, w.headers_encrypted, w.body, w.expected_status,
  w.port, w.heartbeat_token, w.heartbeat_grace_minutes, w.last_heartbeat_at,
  cr.http_code AS last_http_code, cr.response_ms AS last_response_ms,
  cr.dns_ms AS last_dns_ms, cr.connect_ms AS last_connect_ms,
  cr.tls_ms AS last_tls_ms, cr.ttfb_ms AS last_ttfb_ms
`;

const LATERAL_JOIN = `
  LEFT JOIN LATERAL (
    SELECT http_code, response_ms, dns_ms, connect_ms, tls_ms, ttfb_ms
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

async function createWebsite(userId, fields) {
  const {
    name, url, interval_minutes, timeout_seconds, degraded_threshold_ms,
    expected_keyword, is_public, type = 'http',
    method, headers, body, expected_status, port,
    heartbeat_grace_minutes = 5,
  } = fields;

  const countResult = await query(
    `SELECT COUNT(*) AS cnt FROM websites WHERE user_id = $1`, [userId]
  );
  if (parseInt(countResult.rows[0].cnt, 10) >= env.MAX_WEBSITES_PER_USER) {
    const e = new Error(`Free plan limit: you can monitor at most ${env.MAX_WEBSITES_PER_USER} websites`);
    e.status = 403; e.code = 'PLAN_LIMIT_REACHED';
    throw e;
  }

  // URL / TCP host validation
  let safeUrl = url || null;
  if ((type === 'http' || type === 'api') && url) {
    safeUrl = await validateUrl(url);
  } else if (type === 'tcp') {
    safeUrl = await validateTcpHost(url);
  }

  // Encrypt headers if provided
  let headers_encrypted = null;
  if (headers && Object.keys(headers).length > 0) {
    const encKey = env.ENCRYPTION_KEY && env.ENCRYPTION_KEY.length === 64
      ? Buffer.from(env.ENCRYPTION_KEY, 'hex') : null;
    if (!encKey) {
      const e = new Error('ENCRYPTION_KEY (64 hex chars) must be set to save custom API headers');
      e.status = 503; e.code = 'ENCRYPTION_NOT_CONFIGURED';
      throw e;
    }
    headers_encrypted = encryptHeaders(headers, encKey);
  }

  // Heartbeat token
  const heartbeat_token = type === 'heartbeat'
    ? crypto.randomBytes(32).toString('hex')
    : null;

  const result = await query(
    `INSERT INTO websites
       (user_id, name, url, interval_minutes, timeout_seconds, degraded_threshold_ms,
        expected_keyword, is_public, type, method, headers_encrypted, body, expected_status,
        port, heartbeat_token, heartbeat_grace_minutes)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
     RETURNING id, name, url, interval_minutes, timeout_seconds,
               degraded_threshold_ms, status, is_paused, last_checked_at, created_at,
               expected_keyword, is_public, type, method, headers_encrypted, body,
               expected_status, port, heartbeat_token, heartbeat_grace_minutes, last_heartbeat_at`,
    [userId, name, safeUrl, interval_minutes, timeout_seconds, degraded_threshold_ms,
     expected_keyword || null, !!is_public, type,
     method || 'GET', headers_encrypted, body || null,
     expected_status || null, port || null, heartbeat_token, heartbeat_grace_minutes]
  );
  const row = result.rows[0];
  // Mask headers before returning
  return { ...row, headers: maskHeaders(row.headers_encrypted), headers_encrypted: undefined };
}

async function getWebsite(websiteId, userId) {
  const result = await query(
    `SELECT ${WEBSITE_COLS} FROM websites w ${LATERAL_JOIN}
     WHERE w.id = $1 AND w.user_id = $2`,
    [websiteId, userId]
  );
  if (!result.rows[0]) throw notFound(websiteId);
  const row = result.rows[0];
  return { ...row, headers: maskHeaders(row.headers_encrypted), headers_encrypted: undefined };
}

async function updateWebsite(websiteId, userId, fields) {
  if (fields.host !== undefined) {
    fields.url = await validateTcpHost(fields.host);
    delete fields.host;
  } else if (fields.url) {
    fields.url = await validateUrl(fields.url);
  }

  // Encrypt updated headers
  if (fields.headers !== undefined) {
    if (fields.headers && Object.keys(fields.headers).length > 0) {
      const encKey = env.ENCRYPTION_KEY && env.ENCRYPTION_KEY.length === 64
        ? Buffer.from(env.ENCRYPTION_KEY, 'hex') : null;
      if (!encKey) {
        const e = new Error('ENCRYPTION_KEY (64 hex chars) must be set to save custom API headers');
        e.status = 503; e.code = 'ENCRYPTION_NOT_CONFIGURED';
        throw e;
      }
      fields.headers_encrypted = encryptHeaders(fields.headers, encKey);
    } else {
      fields.headers_encrypted = null;
    }
    delete fields.headers;
  }

  const allowed = ['name', 'url', 'interval_minutes', 'timeout_seconds',
                   'degraded_threshold_ms', 'is_paused', 'expected_keyword', 'is_public',
                   'method', 'headers_encrypted', 'body', 'expected_status', 'port',
                   'heartbeat_grace_minutes'];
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
               expected_keyword, is_public, type, method, headers_encrypted, body,
               expected_status, port, heartbeat_token, heartbeat_grace_minutes, last_heartbeat_at`,
    values
  );
  if (!result.rows[0]) throw notFound(websiteId);
  const row = result.rows[0];
  return { ...row, headers: maskHeaders(row.headers_encrypted), headers_encrypted: undefined };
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
  const row = result.rows[0];
  return { ...row, headers: maskHeaders(row.headers_encrypted), headers_encrypted: undefined };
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
    `SELECT id, checked_at, status, http_code, response_ms, error_type,
            dns_ms, connect_ms, tls_ms, ttfb_ms
     FROM check_results
     WHERE website_id = $1
       AND checked_at >= NOW() - ($2 || ' hours')::interval
     ORDER BY checked_at DESC`,
    [websiteId, rangeHours]
  );
  return result.rows;
}

/** Returns a public website by id — only if is_public = true (for badge). */
async function getPublicWebsite(websiteId) {
  const result = await query(
    `SELECT id, name, is_public FROM websites WHERE id = $1 AND is_public = true`,
    [websiteId]
  );
  return result.rows[0] || null;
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
  getPublicWebsite,
  listMaintenanceWindows,
  createMaintenanceWindow,
  deleteMaintenanceWindow,
  getActiveMaintenanceWindows,
};
