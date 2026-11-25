'use strict';
/**
 * Pure incident-transition logic.
 * No database, no imports — safe to unit-test without credentials.
 */

/**
 * Decides what incident action to take based on the latest check result.
 *
 * @param {string}  prevStatus      Previous website status (UP|DOWN|DEGRADED|PENDING)
 * @param {string}  newStatus       Status from latest check   (UP|DOWN|DEGRADED)
 * @param {boolean} hasOpenIncident Whether an OPEN incident already exists for this site
 * @returns {'open'|'resolve'|'none'}
 *
 * Rules:
 *   open    — newStatus is DOWN and no open incident exists (avoids duplicates)
 *   resolve — newStatus is UP or DEGRADED and an open incident exists
 *   none    — anything else (continuing DOWN, continuing UP, etc.)
 */
function determineIncidentAction(prevStatus, newStatus, hasOpenIncident) {
  if (newStatus === 'DOWN' && !hasOpenIncident) return 'open';
  if ((newStatus === 'UP' || newStatus === 'DEGRADED') && hasOpenIncident) return 'resolve';
  return 'none';
}

module.exports = { determineIncidentAction };

