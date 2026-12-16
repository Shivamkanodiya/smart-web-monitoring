'use strict';
const cron = require('node-cron');
const { query } = require('../config/db');
const { checkWebsite, persistResult } = require('./checker.service');
const { checkOverdueHeartbeats } = require('./heartbeat.service');
const { checkSsl, getSslDueWebsites } = require('./ssl.service');
const logger = require('../utils/logger');

/** Website IDs currently being checked. Prevents overlapping runs for the same site. */
const checkingLock = new Set();
let sslRunning = false;
let lastCleanupAt = 0;

/** Max parallel checks in one run. */
const CONCURRENCY = 5;
const CLEANUP_INTERVAL_MS = 24 * 60 * 60 * 1000;

// ── Database ──────────────────────────────────────────────────────────────────

/**
 * Returns all non-paused, non-heartbeat websites whose next check time has passed.
 * next_check = last_checked_at + interval_minutes; NULL last_checked_at = check immediately.
 */
async function getDueWebsites() {
  const result = await query(
    `SELECT id, user_id, name, url, interval_minutes, timeout_seconds, degraded_threshold_ms,
            status, expected_keyword, type, method, headers_encrypted, body, expected_status,
            port, heartbeat_token, heartbeat_grace_minutes, last_heartbeat_at
     FROM websites
     WHERE is_paused = false
       AND type != 'heartbeat'
       AND (
         last_checked_at IS NULL
         OR last_checked_at + (interval_minutes * interval '1 minute') <= NOW()
       )
     ORDER BY last_checked_at NULLS FIRST`
  );
  return result.rows;
}

// ── Core run ──────────────────────────────────────────────────────────────────

async function runSingleCheck(website) {
  if (checkingLock.has(website.id)) return;
  checkingLock.add(website.id);

  try {
    const result = await checkWebsite(website);
    await persistResult(website, result);
    const label = website.type === 'tcp'
      ? `${website.url}:${website.port}`
      : (website.url || website.name);
    logger.info('Check completed', { websiteId: website.id, target: label, status: result.status, responseMs: result.response_ms ?? null });
  } catch (err) {
    logger.error('Error checking website', { websiteId: website.id, message: err.message });
  } finally {
    checkingLock.delete(website.id);
  }
}

/**
 * Fetches due websites and runs up to CONCURRENCY checks at a time.
 * Also checks overdue heartbeats and triggers daily SSL / cleanup when due.
 */
async function runDueChecks() {
  // Heartbeat overdue check (lightweight, runs every cycle even if 0 HTTP sites due)
  checkOverdueHeartbeats().catch((err) =>
    logger.error('Heartbeat overdue check error', { message: err.message })
  );

  // SSL checks are internally filtered to >=23h since last check, so calling here
  // guarantees SSL expiry monitoring runs even on sleeping free-tier servers.
  runSslChecks().catch((err) =>
    logger.error('SSL check error', { message: err.message })
  );

  // Daily cleanup fallback when server was asleep at 02:00 UTC
  if (Date.now() - lastCleanupAt >= CLEANUP_INTERVAL_MS) {
    runCleanup().catch((err) =>
      logger.error('Cleanup error', { message: err.message })
    );
  }

  let websites;
  try {
    websites = await getDueWebsites();
  } catch (err) {
    logger.error('Failed to fetch due websites', { message: err.message });
    return;
  }

  const toCheck = websites.filter((w) => !checkingLock.has(w.id));
  if (toCheck.length === 0) return;

  logger.info('Running due checks', { count: toCheck.length });

  for (let i = 0; i < toCheck.length; i += CONCURRENCY) {
    const batch = toCheck.slice(i, i + CONCURRENCY);
    await Promise.allSettled(batch.map((w) => runSingleCheck(w)));
  }
}

// ── SSL daily check ───────────────────────────────────────────────────────────

async function runSslChecks() {
  if (sslRunning) return;
  sslRunning = true;
  try {
    const sites = await getSslDueWebsites();
    if (sites.length === 0) return;
    logger.info('Running SSL checks', { count: sites.length });
    for (let i = 0; i < sites.length; i += CONCURRENCY) {
      const batch = sites.slice(i, i + CONCURRENCY);
      await Promise.allSettled(batch.map((w) => checkSsl(w).catch((e) =>
        logger.error('SSL check error', { websiteId: w.id, message: e.message })
      )));
    }
  } catch (err) {
    logger.error('SSL could not fetch due sites', { message: err.message });
  } finally {
    sslRunning = false;
  }
}

// ── Cleanup job ───────────────────────────────────────────────────────────────

async function runCleanup() {
  lastCleanupAt = Date.now();
  try {
    const result = await query(
      `DELETE FROM check_results WHERE checked_at < NOW() - INTERVAL '30 days'`
    );
    await query(`DELETE FROM ssl_checks WHERE checked_at < NOW() - INTERVAL '90 days'`);
    logger.info('Cleanup complete', { deletedResults: result.rowCount });
  } catch (err) {
    logger.error('Cleanup error', { message: err.message });
  }
}

// ── Scheduler startup ─────────────────────────────────────────────────────────

function startScheduler() {
  // Every minute — regular checks + heartbeat overdue
  cron.schedule('* * * * *', () => {
    runDueChecks().catch((err) =>
      logger.error('Unexpected error in runDueChecks', { message: err.message })
    );
  });

  // Every hour — SSL certificate checks
  cron.schedule('0 * * * *', () => {
    runSslChecks().catch((err) =>
      logger.error('Unexpected error in runSslChecks', { message: err.message })
    );
  });

  // 2:00 AM every day — delete old check results
  cron.schedule('0 2 * * *', () => {
    runCleanup().catch((err) =>
      logger.error('Unexpected error in runCleanup', { message: err.message })
    );
  });

  logger.info('Scheduler loops registered');
}

module.exports = { startScheduler, runDueChecks, runSslChecks };
