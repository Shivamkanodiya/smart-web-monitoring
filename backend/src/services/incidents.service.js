'use strict';
const { query, pool } = require('../config/db');

// ── Transaction-aware helpers ─────────────────────────────────────────────────
// Pass a pg `client` for use inside a BEGIN/COMMIT block, or omit to run standalone.

function run(client) {
  return client
    ? (sql, params) => client.query(sql, params)
    : (sql, params) => query(sql, params);
}

// ── Core incident operations ──────────────────────────────────────────────────

/**
 * Returns the OPEN incident for a website, or null.
 */
async function getOpenIncident(websiteId, client = null) {
  const r = await run(client)(
    `SELECT * FROM incidents WHERE website_id = $1 AND status = 'OPEN' LIMIT 1`,
    [websiteId]
  );
  return r.rows[0] || null;
}

/**
 * Opens a new incident. Must be called inside a transaction.
 */
async function createIncident(websiteId, { failure_type, http_code }, client = null) {
  const r = await run(client)(
    `INSERT INTO incidents (website_id, failure_type, http_code, status, started_at)
     VALUES ($1, $2, $3, 'OPEN', NOW())
     RETURNING *`,
    [websiteId, failure_type || null, http_code || null]
  );
  return r.rows[0];
}

/**
 * Resolves an open incident. Must be called inside a transaction.
 */
async function resolveIncident(incidentId, client = null) {
  const r = await run(client)(
    `UPDATE incidents
     SET status = 'RESOLVED', resolved_at = NOW()
     WHERE id = $1
     RETURNING *`,
    [incidentId]
  );
  return r.rows[0] || null;
}

// ── API list / detail ─────────────────────────────────────────────────────────

/**
 * Lists incidents for the authenticated user, with pagination and optional filters.
 */
async function listIncidents(userId, { status, websiteId, page = 1, limit = 20 } = {}) {
  const offset = (Math.max(1, page) - 1) * Math.min(limit, 100);
  const lim = Math.min(limit, 100);

  const params = [userId];
  let cond = 'w.user_id = $1';
  if (status) {
    params.push(status.toUpperCase());
    cond += ` AND i.status = $${params.length}`;
  }
  if (websiteId) {
    params.push(parseInt(websiteId, 10));
    cond += ` AND i.website_id = $${params.length}`;
  }

  const countResult = await query(
    `SELECT COUNT(*) AS total
     FROM incidents i JOIN websites w ON i.website_id = w.id
     WHERE ${cond}`,
    params
  );
  const total = parseInt(countResult.rows[0].total, 10);

  params.push(lim, offset);
  const rows = await query(
    `SELECT
       i.*,
       w.name  AS website_name,
       w.url   AS website_url,
       EXTRACT(EPOCH FROM (COALESCE(i.resolved_at, NOW()) - i.started_at))::int * 1000 AS duration_ms
     FROM incidents i
     JOIN websites w ON i.website_id = w.id
     WHERE ${cond}
     ORDER BY i.started_at DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  return {
    incidents: rows.rows,
    pagination: {
      page: Math.max(1, page),
      limit: lim,
      total,
      totalPages: Math.ceil(total / lim),
    },
  };
}

/**
 * Returns one incident (with ownership check) and its related checks.
 */
async function getIncidentById(incidentId, userId) {
  const r = await query(
    `SELECT
       i.*,
       w.name  AS website_name,
       w.url   AS website_url,
       w.user_id,
       EXTRACT(EPOCH FROM (COALESCE(i.resolved_at, NOW()) - i.started_at))::int * 1000 AS duration_ms
     FROM incidents i
     JOIN websites w ON i.website_id = w.id
     WHERE i.id = $1 AND w.user_id = $2`,
    [incidentId, userId]
  );

  if (!r.rows[0]) {
    const e = new Error('Incident not found');
    e.status = 404; e.code = 'NOT_FOUND';
    throw e;
  }

  const incident = r.rows[0];

  // Related checks: from started_at to resolved_at (or now), capped at 200 rows
  const checksResult = await query(
    `SELECT id, checked_at, status, http_code, response_ms, error_type
     FROM check_results
     WHERE website_id = $1
       AND checked_at >= $2
       AND checked_at <= COALESCE($3, NOW())
     ORDER BY checked_at DESC
     LIMIT 200`,
    [incident.website_id, incident.started_at, incident.resolved_at]
  );

  return { incident, checks: checksResult.rows };
}

module.exports = {
  getOpenIncident,
  createIncident,
  resolveIncident,
  listIncidents,
  getIncidentById,
};

