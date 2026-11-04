'use strict';
const axios  = require('axios');
const { pool } = require('../config/db');
const { determineAttemptStatus, classifyError } = require('../utils/check-status');
const { determineIncidentAction } = require('../utils/incident-transitions');
const { getOpenIncident, createIncident, resolveIncident } = require('./incidents.service');
const { sendAlerts } = require('./alerts.service');

// Re-export pure helpers so existing imports still work
module.exports.determineAttemptStatus = determineAttemptStatus;
module.exports.classifyError           = classifyError;

// ── Single HTTP attempt ───────────────────────────────────────────────────────

async function singleAttempt(website) {
  const start = Date.now();
  try {
    const response = await axios.get(website.url, {
      timeout: website.timeout_seconds * 1000,
      maxRedirects: 5,
      validateStatus: () => true,
      headers: { 'User-Agent': 'WebMonitor/1.0' },
    });
    const response_ms = Date.now() - start;
    const http_code   = response.status;
    const error_type  = http_code >= 400 && http_code < 500 ? 'http_4xx'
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

/**
 * 1. Inserts the check result.
 * 2. Updates website.status and last_checked_at.
 * 3. Opens or resolves an incident as needed — all in one transaction.
 * 4. AFTER commit: fires alerts asynchronously (never blocks the scheduler).
 */
async function persistResult(website, result) {
  const client = await pool.connect();
  let incidentAction = 'none';
  let incident = null;

  try {
    await client.query('BEGIN');

    // 1. Store check result
    await client.query(
      `INSERT INTO check_results (website_id, checked_at, status, http_code, response_ms, error_type)
       VALUES ($1, NOW(), $2, $3, $4, $5)`,
      [website.id, result.status, result.http_code, result.response_ms, result.error_type]
    );

    // 2. Update website (use previous status for transition before overwriting)
    const prevStatus = website.status;
    await client.query(
      `UPDATE websites SET status = $1, last_checked_at = NOW() WHERE id = $2`,
      [result.status, website.id]
    );

    // 3. Incident management (within same transaction)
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
    try { await client.query('ROLLBACK'); } catch (_) { /* ignore rollback error */ }
    throw err;
  } finally {
    client.release();
  }

  // 4. Send alerts AFTER the transaction commits — async, non-blocking
  if (incident && incidentAction !== 'none') {
    const alertType = incidentAction === 'open' ? 'failure' : 'recovery';
    sendAlerts(website, incident, alertType, website.user_id).catch((err) =>
      console.error('[checker] Alert dispatch error:', err.message)
    );
  }
}

module.exports.checkWebsite  = checkWebsite;
module.exports.persistResult = persistResult;
