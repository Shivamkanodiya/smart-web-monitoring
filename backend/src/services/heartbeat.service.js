'use strict';
const crypto = require('crypto');
const { query } = require('../config/db');
const { isHeartbeatOverdue } = require('../utils/phase7-helpers');
const { getOpenIncident, createIncident, resolveIncident } = require('./incidents.service');
const { determineIncidentAction } = require('../utils/incident-transitions');
const { sendAlerts } = require('./alerts.service');

/**
 * Records a heartbeat ping for the given token.
 * Returns the website id if found, null if unknown token.
 */
async function recordHeartbeat(token) {
  const result = await query(
    `UPDATE websites
     SET last_heartbeat_at = NOW(),
         status = 'UP',
         last_checked_at = NOW()
     WHERE heartbeat_token = $1
       AND type = 'heartbeat'
       AND is_paused = false
     RETURNING id, user_id, name, status AS prev_status`,
    [token]
  );
  if (!result.rows[0]) return null;

  const website = result.rows[0];

  // Insert a check result
  await query(
    `INSERT INTO check_results (website_id, checked_at, status, http_code, response_ms, error_type)
     VALUES ($1, NOW(), 'UP', NULL, NULL, NULL)`,
    [website.id]
  ).catch(() => {});

  // If there was an open incident, resolve it
  try {
    const existing = await getOpenIncident(website.id);
    if (existing) {
      const resolved = await resolveIncident(existing.id);
      const fullWebsite = { ...website, url: null };
      sendAlerts(fullWebsite, resolved, 'recovery', website.user_id).catch(() => {});
    }
  } catch { /* non-fatal */ }

  return website.id;
}

/**
 * Checks all heartbeat monitors for overdue status.
 * Called by the scheduler every minute.
 */
async function checkOverdueHeartbeats() {
  const result = await query(
    `SELECT id, user_id, name, url, status,
            interval_minutes, heartbeat_grace_minutes, last_heartbeat_at, created_at
     FROM websites
     WHERE type = 'heartbeat' AND is_paused = false`
  );

  const now = new Date();
  for (const w of result.rows) {
    try {
      // Grace from creation if never pinged
      const referenceTime = w.last_heartbeat_at || w.created_at;
      const overdue = isHeartbeatOverdue(
        referenceTime,
        w.interval_minutes,
        w.heartbeat_grace_minutes ?? 5,
        now
      );

      if (overdue && w.status !== 'DOWN') {
        // Mark DOWN
        await query(`UPDATE websites SET status = 'DOWN', last_checked_at = NOW() WHERE id = $1`, [w.id]);
        await query(
          `INSERT INTO check_results (website_id, checked_at, status, http_code, response_ms, error_type)
           VALUES ($1, NOW(), 'DOWN', NULL, NULL, 'heartbeat_missed')`,
          [w.id]
        );

        const existing = await getOpenIncident(w.id);
        if (!existing) {
          const incident = await createIncident(w.id, { failure_type: 'heartbeat_missed', http_code: null });
          sendAlerts({ ...w, url: `heartbeat://${w.name}` }, incident, 'failure', w.user_id).catch(() => {});
        }
      } else if (!overdue && w.status === 'DOWN') {
        // Auto-recover if a ping arrived recently (recordHeartbeat handles this mostly)
        // This covers edge cases where the status is stale
        await query(`UPDATE websites SET status = 'UP', last_checked_at = NOW() WHERE id = $1`, [w.id]);
      }
    } catch (err) {
      console.error(`[heartbeat] Error checking website id=${w.id}:`, err.message);
    }
  }
}

/** Generates a heartbeat ping URL for a website. */
function heartbeatPingUrl(baseUrl, token) {
  return `${baseUrl}/api/heartbeat/${token}`;
}

module.exports = { recordHeartbeat, checkOverdueHeartbeats, heartbeatPingUrl };
