'use strict';
const cron = require('node-cron');
const { query } = require('../config/db');
const { checkWebsite, persistResult } = require('./checker.service');
const { checkOverdueHeartbeats } = require('./heartbeat.service');
const { checkSsl, getSslDueWebsites } = require('./ssl.service');
const env = require('../config/env');

/** Website IDs currently being checked. Prevents overlapping runs for the same site. */
const checkingLock = new Set();

/** Max parallel checks in one run. */
const CONCURRENCY = 5;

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
    const label = website.url || `${website.host}:${website.port}` || website.name;
    console.log(`[scheduler] ${label} → ${result.status} (${result.response_ms ?? '?'}ms)`);
  } catch (err) {
    console.error(`[scheduler] Error checking website id=${website.id}:`, err.message);
  } finally {
    checkingLock.delete(website.id);
  }
}

/**
 * Fetches due websites and runs up to CONCURRENCY checks at a time.
 * Also checks overdue heartbeats.
 */
async function runDueChecks() {
  let websites;
  try {
    websites = await getDueWebsites();
  } catch (err) {
    console.error('[scheduler] Failed to fetch due websites:', err.message);
    return;
  }

  // Heartbeat overdue check (runs every minute, lightweight)
  checkOverdueHeartbeats().catch((err) =>
    console.error('[scheduler] Heartbeat overdue check error:', err.message)
  );

  const toCheck = websites.filter((w) => !checkingLock.has(w.id));
  if (toCheck.length === 0) return;

  console.log(`[scheduler] Running ${toCheck.length} due check(s) …`);

  for (let i = 0; i < toCheck.length; i += CONCURRENCY) {
    const batch = toCheck.slice(i, i + CONCURRENCY);
    await Promise.allSettled(batch.map((w) => runSingleCheck(w)));
  }
}

// ── SSL daily check ───────────────────────────────────────────────────────────

async function runSslChecks() {
  let sites;
  try {
    sites = await getSslDueWebsites();
  } catch (err) {
    console.error('[scheduler] SSL: could not get due sites:', err.message);
    return;
  }
  if (sites.length === 0) return;
  console.log(`[scheduler] SSL: checking ${sites.length} site(s)…`);
  for (let i = 0; i < sites.length; i += CONCURRENCY) {
    const batch = sites.slice(i, i + CONCURRENCY);
    await Promise.allSettled(batch.map((w) => checkSsl(w).catch((e) =>
      console.error(`[scheduler] SSL check error for ${w.url}:`, e.message)
    )));
  }
}

// ── Cleanup job ───────────────────────────────────────────────────────────────

async function runCleanup() {
  try {
    const result = await query(
      `DELETE FROM check_results WHERE checked_at < NOW() - INTERVAL '30 days'`
    );
    console.log(`[scheduler] Cleanup: deleted ${result.rowCount} old check_results`);
    // Also clean old ssl_checks (keep 90 days)
    await query(`DELETE FROM ssl_checks WHERE checked_at < NOW() - INTERVAL '90 days'`);
  } catch (err) {
    console.error('[scheduler] Cleanup error:', err.message);
  }
}

// ── Scheduler startup ─────────────────────────────────────────────────────────

function startScheduler() {
  // Every minute — regular checks + heartbeat overdue
  cron.schedule('* * * * *', () => {
    runDueChecks().catch((err) =>
      console.error('[scheduler] Unexpected error in runDueChecks:', err.message)
    );
  });

  // Every hour — SSL certificate checks
  cron.schedule('0 * * * *', () => {
    runSslChecks().catch((err) =>
      console.error('[scheduler] Unexpected error in runSslChecks:', err.message)
    );
  });

  // 2:00 AM every day — delete old check results
  cron.schedule('0 2 * * *', () => {
    runCleanup().catch((err) =>
      console.error('[scheduler] Unexpected error in runCleanup:', err.message)
    );
  });

  console.log('[scheduler] Started (every-minute checks + hourly SSL + daily cleanup)');
}

module.exports = { startScheduler, runDueChecks };
