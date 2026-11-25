'use strict';
const nodemailer = require('nodemailer');
const axios      = require('axios');
const env        = require('../config/env');
const { query }  = require('../config/db');
const {
  formatFailureMessage,
  formatRecoveryMessage,
  formatTestMessage,
  formatSubject,
} = require('../utils/alert-messages');
const { getEnabledRawChannels } = require('./notification-channels.service');

// ── Transport helpers ─────────────────────────────────────────────────────────

function isSmtpConfigured() {
  return !!(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS &&
            env.SMTP_HOST !== 'your-smtp-host-here' &&
            env.SMTP_USER !== 'your-smtp-user-here' &&
            env.SMTP_PASS !== 'your-gmail-app-password-here');
}

function isTelegramConfigured() {
  return !!(env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_BOT_TOKEN !== 'your-telegram-bot-token-here');
}

/** Sends via Gmail SMTP using Nodemailer. Never logs the SMTP password. */
async function deliverEmail(to, subject, text) {
  if (!isSmtpConfigured()) {
    throw Object.assign(new Error('SMTP is not configured — set SMTP_HOST, SMTP_USER, SMTP_PASS in .env'), { code: 'SMTP_NOT_CONFIGURED' });
  }
  const transporter = nodemailer.createTransport({
    host:   env.SMTP_HOST,
    port:   env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
  });
  await transporter.sendMail({ from: env.SMTP_FROM || env.SMTP_USER, to, subject, text });
}

/** Sends via Telegram Bot API. Never logs the bot token. */
async function deliverTelegram(chatId, text) {
  if (!isTelegramConfigured()) {
    throw Object.assign(new Error('Telegram is not configured — set TELEGRAM_BOT_TOKEN in .env'), { code: 'TELEGRAM_NOT_CONFIGURED' });
  }
  // Token is read from env — never logged or returned to callers
  const url = `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`;
  await axios.post(url, { chat_id: chatId, text }, { timeout: 10000 });
}

/** Sends via Discord webhook. The URL is the channel's target. */
async function deliverDiscord(webhookUrl, content) {
  await axios.post(webhookUrl, { content }, { timeout: 10000 });
}

// ── Notification logging ──────────────────────────────────────────────────────

async function logNotification({ userId, incidentId, type, channel, deliveryStatus, errorMessage }) {
  const r = await query(
    `INSERT INTO notifications
       (user_id, incident_id, type, channel, channel_id, sent_at, delivery_status, error_message)
     VALUES ($1, $2, $3, $4, $5, NOW(), $6, $7)
     RETURNING id`,
    [userId, incidentId || null, type, channel.type, channel.id, deliveryStatus, errorMessage || null]
  );
  return r.rows[0].id;
}

async function updateNotificationStatus(notifId, deliveryStatus, errorMessage) {
  await query(
    `UPDATE notifications
     SET delivery_status = $1, error_message = $2
     WHERE id = $3`,
    [deliveryStatus, errorMessage || null, notifId]
  );
}

// ── Core send with retry ──────────────────────────────────────────────────────

/**
 * Delivers to one channel and logs the result.
 * On failure: logs as 'pending' and schedules one retry after 60 s.
 * Never throws — a failing channel must not block others.
 */
async function sendToChannel({ channel, message, subject, userId, incidentId, alertType }) {
  let notifId;
  try {
    if (channel.type === 'email')    await deliverEmail(channel.target, subject, message);
    if (channel.type === 'telegram') await deliverTelegram(channel.target, message);
    if (channel.type === 'discord')  await deliverDiscord(channel.target, message);

    await logNotification({ userId, incidentId, type: alertType, channel, deliveryStatus: 'sent' });
  } catch (err) {
    // Sanitise error — don't expose credentials that might appear in axios error URLs
    const safeMessage = sanitiseError(err, channel.type);

    notifId = await logNotification({
      userId, incidentId, type: alertType, channel,
      deliveryStatus: 'pending',
      errorMessage: safeMessage,
    }).catch(() => null);

    console.error(`[alerts] ${channel.type} send failed (will retry):`, safeMessage);

    // Single retry after 60 s
    setTimeout(async () => {
      try {
        if (channel.type === 'email')    await deliverEmail(channel.target, subject, message);
        if (channel.type === 'telegram') await deliverTelegram(channel.target, message);
        if (channel.type === 'discord')  await deliverDiscord(channel.target, message);

        if (notifId) await updateNotificationStatus(notifId, 'sent', null);
      } catch (retryErr) {
        const retryMsg = sanitiseError(retryErr, channel.type);
        console.error(`[alerts] ${channel.type} retry failed:`, retryMsg);
        if (notifId) await updateNotificationStatus(notifId, 'failed', retryMsg).catch(() => {});
      }
    }, 60_000);
  }
}

/**
 * Strips credentials from error messages before logging.
 * Telegram errors can include the bot token in the request URL.
 */
function sanitiseError(err, channelType) {
  let msg = err.message || String(err);
  if (channelType === 'telegram' && env.TELEGRAM_BOT_TOKEN) {
    msg = msg.replace(env.TELEGRAM_BOT_TOKEN, '[REDACTED]');
  }
  // Axios errors include the full URL — truncate at '?'
  if (err.config && err.config.url) {
    const safeUrl = err.config.url.replace(/\/bot[^/]+\//, '/bot[REDACTED]/');
    msg = `HTTP ${err.response?.status || 'error'} at ${safeUrl.split('?')[0]}`;
  }
  return msg.slice(0, 500); // cap length
}

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Sends failure or recovery alerts to all enabled channels for a user.
 * Each channel is handled independently — one failure does not block others.
 */
async function sendAlerts(website, incident, alertType, userId) {
  let channels;
  try {
    channels = await getEnabledRawChannels(userId);
  } catch (err) {
    console.error('[alerts] Could not load channels:', err.message);
    return;
  }

  if (channels.length === 0) return;

  const message = alertType === 'failure'
    ? formatFailureMessage(website, incident)
    : formatRecoveryMessage(website, incident);
  const subject = formatSubject(alertType, website.name);

  // All channels fire independently — Promise.allSettled so none blocks another
  await Promise.allSettled(
    channels.map((ch) =>
      sendToChannel({ channel: ch, message, subject, userId, incidentId: incident.id, alertType })
    )
  );
}

/**
 * Sends a test message to one specific channel (for the /test endpoint).
 */
async function sendTestAlert(channel, userId) {
  const message = formatTestMessage(channel.type);
  const subject = formatSubject('test', 'Web Monitor');
  await sendToChannel({
    channel,
    message,
    subject,
    userId,
    incidentId: null,
    alertType: 'test',
  });
}

module.exports = { sendAlerts, sendTestAlert, isSmtpConfigured, isTelegramConfigured };

