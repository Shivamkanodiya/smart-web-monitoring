'use strict';
/**
 * Pure alert message formatters.
 * No network, no imports — safe to unit-test without credentials.
 */

/**
 * Formats a human-readable duration from milliseconds.
 * e.g. 65000 → "1m 5s",  3700000 → "1h 1m"
 */
function formatDuration(ms) {
  if (!ms || ms < 0) return '0s';
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

/**
 * Formats a UTC timestamp for display.
 */
function formatTime(date) {
  return new Date(date).toUTCString();
}

/**
 * Failure (DOWN) alert text.
 */
function formatFailureMessage(website, incident) {
  const lines = [
    `🔴 DOWN: ${website.name}`,
    `URL: ${website.url}`,
    `Error: ${incident.failure_type || 'unknown'}`,
    `HTTP code: ${incident.http_code ?? 'N/A'}`,
    `Started at: ${formatTime(incident.started_at)} (UTC)`,
    ``,
    `You will receive a recovery alert when the site comes back up.`,
  ];
  return lines.join('\n');
}

/**
 * Recovery alert text.
 */
function formatRecoveryMessage(website, incident) {
  const durationMs =
    new Date(incident.resolved_at).getTime() - new Date(incident.started_at).getTime();
  const lines = [
    `✅ RECOVERED: ${website.name}`,
    `URL: ${website.url}`,
    `Outage duration: ${formatDuration(durationMs)}`,
    `Error was: ${incident.failure_type || 'unknown'}`,
    `HTTP code: ${incident.http_code ?? 'N/A'}`,
    `Resolved at: ${formatTime(incident.resolved_at)} (UTC)`,
  ];
  return lines.join('\n');
}

/**
 * Test alert text.
 */
function formatTestMessage(channelType) {
  return [
    `🔔 Test alert from Web Monitor`,
    `Your ${channelType} notification channel is working correctly.`,
    `Sent at: ${formatTime(new Date())} (UTC)`,
  ].join('\n');
}

/**
 * Subject line for email alerts.
 */
function formatSubject(alertType, websiteName) {
  if (alertType === 'failure') return `🔴 DOWN: ${websiteName}`;
  if (alertType === 'recovery') return `✅ RECOVERED: ${websiteName}`;
  return `🔔 Web Monitor Test Alert`;
}

module.exports = {
  formatFailureMessage,
  formatRecoveryMessage,
  formatTestMessage,
  formatSubject,
  formatDuration,
};

