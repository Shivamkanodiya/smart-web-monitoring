'use strict';
const axios  = require('axios');
const { pool } = require('../config/db');
const { determineAttemptStatus, classifyError } = require('../utils/check-status');
const { determineIncidentAction } = require('../utils/incident-transitions');
const { bodyContainsKeyword, isInMaintenanceWindow } = require('../utils/phase6-helpers');
const { getOpenIncident, createIncident, resolveIncident } = require('./incidents.service');
const { getActiveMaintenanceWindows } = require('./websites.service');
const { sendAlerts } = require('./alerts.service');

// Re-export pure helpers so existing imports still work
module.exports.determineAttemptStatus = determineAttemptStatus;
module.exports.classifyError           = classifyError;

// ── Single HTTP attempt ───────────────────────────────────────────────────────

const MAX_BODY_BYTES = 1_048_576; // 1 MB

async function singleAttempt(website) {
  const start = Date.now();
  try {
    const response = await axios.get(website.url, {
      timeout: website.timeout_seconds * 1000,
      maxRedirects: 5,
      validateStatus: () => true,
      headers: { 'User-Agent': 'WebMonitor/1.0' },
      // Stream response so we can cap at 1 MB for keyword check
      responseType: website.expected_keyword ? 'text' : 'stream',
      maxContentLength: website.expected_keyword ? MAX_BODY_BYTES : Infinity,
    });
    const response_ms = Date.now() - start;
    const http_code   = response.status;

    // Keyword check (only if status is otherwise OK)
    if (website.expected_keyword && http_code >= 200 && http_code < 400) {
      const body = typeof response.data === 'string'
        ? response.data
        : (response.data?.toString?.() ?? '');
      if (!bodyContainsKeyword(body, website.expected_keyword)) {
        return {
          status:     'DOWN',
          http_code,
          response_ms,
          error_type: 'keyword_missing',
        };
      }
    }

    const error_type = http_code >= 400 && http_code < 500 ? 'http_4xx'
                     : http_code >= 500                    ? 'http_5xx'
                     : null;
    const status = determineAttemptStatus(http_code, response_ms, website.degraded_threshold_ms);
    return { status, http_code, response_ms, error_type };
  } catch (err) {
    return { status: 'FAIL', http_code: null, response_ms: Date.now() - start, error_type: classifyError(err) };
  }
}

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

// ── Main check (up to 3 attempts) ────────────────────────────────────────────

const RETRY_DELAY_MS = 10_000;
const MAX_ATTEMPTS   = 3;

async function checkWebsite(website) {
  let lastResult;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    lastResult = await singleAttempt(website);
    if (lastResult.status !== 'FAIL') return lastResult;
    if (attempt < MAX_ATTEMPTS) await sleep(RETRY_DELAY_MS);
  }
  return { ...lastResult, status: 'DOWN' };
}

// ── Persist result + incident management (single transaction) ─────────────────

async function persistResult(website, result) {
  // ── Maintenance window check (before transaction) ──────────────────────────
  const activeWindows = await getActiveMaintenanceWindows(website.id);
  const inMaintenance = isInMaintenanceWindow(activeWindows);

  if (inMaintenance) {
    // Store result as MAINTENANCE — no incident, no alert
    await pool.query(
      `INSERT INTO check_results (website_id, checked_at, status, http_code, response_ms, error_type)
       VALUES ($1, NOW(), 'MAINTENANCE', $2, $3, $4)`,
      [website.id, result.http_code, result.response_ms, result.error_type]
    );
    await pool.query(
      `UPDATE websites SET status = 'MAINTENANCE', last_checked_at = NOW() WHERE id = $1`,
      [website.id]
    );
    return; // no incident action, no alerts
  }

  const client = await pool.connect();
  let incidentAction = 'none';
  let incident = null;

  try {
    await client.query('BEGIN');

    await client.query(
      `INSERT INTO check_results (website_id, checked_at, status, http_code, response_ms, error_type)
       VALUES ($1, NOW(), $2, $3, $4, $5)`,
      [website.id, result.status, result.http_code, result.response_ms, result.error_type]
    );

    const prevStatus = website.status;
    await client.query(
      `UPDATE websites SET status = $1, last_checked_at = NOW() WHERE id = $2`,
      [result.status, website.id]
    );

    const existingIncident = await getOpenIncident(website.id, client);
    incidentAction = determineIncidentAction(prevStatus, result.status, !!existingIncident);

    if (incidentAction === 'open') {
      incident = await createIncident(
        website.id,
        { failure_type: result.error_type, http_code: result.http_code },
        client
      );
    } else if (incidentAction === 'resolve') {
      incident = await resolveIncident(existingIncident.id, client);
    }

    await client.query('COMMIT');
  } catch (err) {
    try { await client.query('ROLLBACK'); } catch (_) { /* ignore */ }
    throw err;
  } finally {
    client.release();
  }

  if (incident && incidentAction !== 'none') {
    const alertType = incidentAction === 'open' ? 'failure' : 'recovery';
    sendAlerts(website, incident, alertType, website.user_id).catch((err) =>
      console.error('[checker] Alert dispatch error:', err.message)
    );
  }
}

module.exports.checkWebsite  = checkWebsite;
module.exports.persistResult = persistResult;
