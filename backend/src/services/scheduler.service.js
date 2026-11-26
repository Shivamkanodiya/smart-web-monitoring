'use strict';
const cron = require('node-cron');
const { query } = require('../config/db');
const { checkWebsite, persistResult } = require('./checker.service');
const env = require('../config/env');

/** Website IDs currently being checked. Prevents overlapping runs for the same site. */
const checkingLock = new Set();

/** Max parallel checks in one run. */
const CONCURRENCY = 5;

// ── Database ──────────────────────────────────────────────────────────────────

/**
 * Returns all non-paused websites whose next check time has passed.
 * next_check = last_checked_at + interval_minutes; NULL last_checked_at = check immediately.
 */
async function getDueWebsites() {
  const result = await query(
    `SELECT id, user_id, name, url, interval_minutes, timeout_seconds, degraded_threshold_ms,
            status, expected_keyword
     FROM websites
     WHERE is_paused = false
       AND (
         last_checked_at IS NULL
         OR last_checked_at + (interval_minutes * interval '1 minute') <= NOW()
       )
     ORDER BY last_checked_at NULLS FIRST`
  );
  return result.rows;
}

// ── Core run ──────────────────────────────────────────────────────────────────

/**
 * Runs one check for the given website, respecting the concurrency lock.
 */
async function runSingleCheck(website) {
  if (checkingLock.has(website.id)) return;   // already in progress
  checkingLock.add(website.id);

  try {
    const result = await checkWebsite(website);
    await persistResult(website, result);
    console.log(`[scheduler] ${website.url} → ${result.status} (${result.response_ms ?? '?'}ms)`);
  } catch (err) {
    console.error(`[scheduler] Error checking website id=${website.id}:`, err.message);
  } finally {
    checkingLock.delete(website.id);
  }
}

/**
 * Fetches due websites and runs up to CONCURRENCY checks at a time.
 * This is the main entry point for both node-cron and the external endpoint.
 */
async function runDueChecks() {
  let websites;
  try {
    websites = await getDueWebsites();
  } catch (err) {
    console.error('[scheduler] Failed to fetch due websites:', err.message);
    return;
  }

  const toCheck = websites.filter((w) => !checkingLock.has(w.id));
  if (toCheck.length === 0) return;

  console.log(`[scheduler] Running ${toCheck.length} due check(s) …`);

  // Process in batches of CONCURRENCY
  for (let i = 0; i < toCheck.length; i += CONCURRENCY) {
    const batch = toCheck.slice(i, i + CONCURRENCY);
    await Promise.allSettled(batch.map((w) => runSingleCheck(w)));
  }
}

// ── Cleanup job ───────────────────────────────────────────────────────────────

/**
 * Deletes check_results older than 30 days.
 * Runs once daily. Incidents are never deleted here.
 */
async function runCleanup() {
  try {
    const result = await query(
      `DELETE FROM check_results WHERE checked_at < NOW() - INTERVAL '30 days'`
    );
    console.log(`[scheduler] Cleanup: deleted ${result.rowCount} old check_results`);
  } catch (err) {
    console.error('[scheduler] Cleanup error:', err.message);
  }
}

// ── Scheduler startup ─────────────────────────────────────────────────────────

/**
 * Starts the node-cron scheduler.
 * - Checks every minute in development.
 * - In production, checks are triggered by the external POST /api/internal/run-checks.
 *   We still start the cron so the server works without the external service.
 */
function startScheduler() {
  // Every minute — pick up new websites immediately after they're added
  cron.schedule('* * * * *', () => {
    runDueChecks().catch((err) =>
      console.error('[scheduler] Unexpected error in runDueChecks:', err.message)
    );
  });

  // 2:00 AM every day — delete old check results
  cron.schedule('0 2 * * *', () => {
    runCleanup().catch((err) =>
      console.error('[scheduler] Unexpected error in runCleanup:', err.message)
    );
  });

  console.log('[scheduler] Started (every-minute check + daily cleanup)');
}

module.exports = { startScheduler, runDueChecks };

