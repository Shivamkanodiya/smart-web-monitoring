'use strict';
const tls   = require('tls');
const { query } = require('../config/db');
const { getSslAlertThreshold } = require('../utils/phase7-helpers');
const { sendAlerts } = require('./alerts.service');

/**
 * Check SSL certificate for one HTTPS website.
 * Stores result in ssl_checks; sends alert if threshold crossed.
 * Never throws — called from scheduler fire-and-forget.
 */
async function checkSsl(website) {
  if (!website.url || !website.url.startsWith('https://')) return;

  let parsed;
  try { parsed = new URL(website.url); } catch { return; }

  const hostname = parsed.hostname;
  const port     = parseInt(parsed.port || '443', 10);

  let certInfo;
  try {
    certInfo = await getCertInfo(hostname, port, website.timeout_seconds || 10);
  } catch (err) {
    // Store failed check — certificate unreachable
    await query(
      `INSERT INTO ssl_checks (website_id, checked_at, valid_to, days_left, issuer, last_alert_threshold)
       VALUES ($1, NOW(), NULL, NULL, NULL, NULL)`,
      [website.id]
    ).catch(() => {});
    return;
  }

  const { validTo, daysLeft, issuer } = certInfo;

  // Get previous check to read last_alert_threshold
  const prev = await query(
    `SELECT last_alert_threshold FROM ssl_checks
     WHERE website_id = $1
     ORDER BY checked_at DESC LIMIT 1`,
    [website.id]
  ).catch(() => ({ rows: [] }));

  const lastAlertThreshold = prev.rows[0]?.last_alert_threshold ?? null;
  const alertThreshold     = getSslAlertThreshold(daysLeft, lastAlertThreshold);

  // Store new ssl_check row
  await query(
    `INSERT INTO ssl_checks (website_id, checked_at, valid_to, days_left, issuer, last_alert_threshold)
     VALUES ($1, NOW(), $2, $3, $4, $5)`,
    [website.id, validTo, daysLeft, issuer,
     alertThreshold !== null ? alertThreshold : lastAlertThreshold]
  ).catch(() => {});

  // Send SSL expiry alert if threshold crossed
  if (alertThreshold !== null) {
    const fakeIncident = {
      id: null,
      failure_type: 'ssl_expiring',
      http_code: null,
    };
    // Build a custom message via sendAlerts with an ssl_warning type
    // We use the existing alert infrastructure with a custom message
    sendSslAlert(website, daysLeft, alertThreshold).catch((err) =>
      console.error('[ssl] Alert error:', err.message)
    );
  }
}

async function getCertInfo(hostname, port, timeoutSec) {
  return new Promise((resolve, reject) => {
    const socket = tls.connect(
      { host: hostname, port, servername: hostname, rejectUnauthorized: false },
      () => {
        const cert = socket.getPeerCertificate();
        socket.destroy();
        if (!cert || !cert.valid_to) {
          return reject(new Error('No certificate returned'));
        }
        const validTo  = new Date(cert.valid_to);
        const daysLeft = Math.floor((validTo.getTime() - Date.now()) / 86_400_000);
        const issuer   = cert.issuer?.O || cert.issuer?.CN || 'Unknown';
        resolve({ validTo: validTo.toISOString(), daysLeft, issuer });
      }
    );
    socket.setTimeout(timeoutSec * 1000, () => { socket.destroy(); reject(new Error('TLS timeout')); });
    socket.on('error', reject);
  });
}

async function sendSslAlert(website, daysLeft, threshold) {
  const { getEnabledRawChannels } = require('./notification-channels.service');
  const channels = await getEnabledRawChannels(website.user_id).catch(() => []);
  if (!channels.length) return;

  const { deliverEmail, deliverTelegram, deliverDiscord, sanitiseError } = require('./alerts.service');

  const message = daysLeft < 0
    ? `🔴 SSL EXPIRED: The certificate for ${website.name} has expired.`
    : `⚠️ SSL EXPIRING: The certificate for ${website.name} expires in ${daysLeft} day${daysLeft === 1 ? '' : 's'} (threshold: ${threshold}d warning).`;
  const subject = `SSL Certificate ${daysLeft < 0 ? 'Expired' : 'Expiring Soon'}: ${website.name}`;

  await Promise.allSettled(
    channels.map(async (ch) => {
      try {
        if (ch.type === 'email')         await deliverEmail(ch.target, subject, message);
        else if (ch.type === 'telegram') await deliverTelegram(ch.target, message);
        else if (ch.type === 'discord')  await deliverDiscord(ch.target, message);
      } catch (err) {
        console.error(`[ssl] ${ch.type} deliver error:`, sanitiseError(err, ch.type));
      }
    })
  );
}

/** Returns the latest SSL check for a website. */
async function getLatestSslCheck(websiteId) {
  const result = await query(
    `SELECT * FROM ssl_checks WHERE website_id = $1 ORDER BY checked_at DESC LIMIT 1`,
    [websiteId]
  );
  return result.rows[0] || null;
}

/** Returns all https websites due for an SSL check (not checked in the last 23 hours). */
async function getSslDueWebsites() {
  const result = await query(
    `SELECT w.id, w.user_id, w.name, w.url, w.timeout_seconds
     FROM websites w
     WHERE w.url LIKE 'https://%'
       AND w.is_paused = false
       AND w.type IN ('http', 'api')
       AND (
         NOT EXISTS (SELECT 1 FROM ssl_checks s WHERE s.website_id = w.id)
         OR (SELECT MAX(checked_at) FROM ssl_checks s WHERE s.website_id = w.id) < NOW() - INTERVAL '23 hours'
       )`
  );
  return result.rows;
}

/** Returns websites with SSL expiring within 30 days (for Overview panel). */
async function getSslExpiringSoon(userId) {
  const result = await query(
    `SELECT DISTINCT ON (w.id)
       w.id, w.name, w.url, s.days_left, s.valid_to, s.issuer
     FROM websites w
     JOIN ssl_checks s ON s.website_id = w.id
     WHERE w.user_id = $1
       AND w.is_paused = false
       AND s.days_left IS NOT NULL
       AND s.days_left <= 30
     ORDER BY w.id, s.checked_at DESC`,
    [userId]
  );
  // Sort by days_left ascending (soonest first)
  return result.rows.sort((a, b) => a.days_left - b.days_left);
}

module.exports = { checkSsl, getLatestSslCheck, getSslDueWebsites, getSslExpiringSoon };
