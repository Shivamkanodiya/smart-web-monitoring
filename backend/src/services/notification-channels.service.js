'use strict';
const { query } = require('../config/db');
const { validateChannelTarget, maskTarget, VALID_TYPES } = require('../utils/channel-validation');

// ── Helpers ───────────────────────────────────────────────────────────────────

function notFound(id) {
  const e = new Error(`Notification channel ${id} not found`);
  e.status = 404; e.code = 'NOT_FOUND';
  return e;
}

/** Returns a channel row with its target masked — safe to send to the frontend. */
function maskChannel(ch) {
  return { ...ch, target: maskTarget(ch.type, ch.target) };
}

// ── Default email channel ─────────────────────────────────────────────────────

/**
 * Creates a default email channel pointing to the user's account email
 * if one does not already exist. Called lazily when channels are listed.
 */
async function ensureDefaultEmailChannel(userId) {
  const existing = await query(
    `SELECT id FROM notification_channels WHERE user_id = $1 AND type = 'email' LIMIT 1`,
    [userId]
  );
  if (existing.rows.length > 0) return;

  const userRow = await query(`SELECT email FROM users WHERE id = $1`, [userId]);
  if (!userRow.rows[0]) return;

  await query(
    `INSERT INTO notification_channels (user_id, type, target, is_enabled)
     VALUES ($1, 'email', $2, true)`,
    [userId, userRow.rows[0].email]
  );
}

// ── CRUD ──────────────────────────────────────────────────────────────────────

/** Returns all channels for the user (masked). Creates the default email channel lazily. */
async function listChannels(userId) {
  await ensureDefaultEmailChannel(userId);
  const r = await query(
    `SELECT id, type, target, is_enabled, created_at
     FROM notification_channels
     WHERE user_id = $1
     ORDER BY created_at`,
    [userId]
  );
  return r.rows.map(maskChannel);
}

/** Returns the raw (unmasked) channel for internal use — never send to frontend. */
async function getRawChannel(channelId, userId) {
  const r = await query(
    `SELECT * FROM notification_channels WHERE id = $1 AND user_id = $2`,
    [channelId, userId]
  );
  if (!r.rows[0]) throw notFound(channelId);
  return r.rows[0];
}

/** Returns the masked channel for API responses. */
async function getChannel(channelId, userId) {
  return maskChannel(await getRawChannel(channelId, userId));
}

/** Creates a new notification channel. */
async function createChannel(userId, { type, target }) {
  if (!VALID_TYPES.has(type)) {
    const e = new Error(`Channel type must be one of: ${[...VALID_TYPES].join(', ')}`);
    e.status = 400; e.code = 'VALIDATION_ERROR';
    throw e;
  }
  const safeTarget = validateChannelTarget(type, target);

  const r = await query(
    `INSERT INTO notification_channels (user_id, type, target, is_enabled)
     VALUES ($1, $2, $3, true)
     RETURNING *`,
    [userId, type, safeTarget]
  );
  return maskChannel(r.rows[0]);
}

/** Partial update — only fields provided are changed. */
async function updateChannel(channelId, userId, fields) {
  const raw = await getRawChannel(channelId, userId);

  let newTarget = raw.target;
  if (fields.target !== undefined) {
    newTarget = validateChannelTarget(raw.type, fields.target);
  }
  const isEnabled = fields.is_enabled !== undefined ? Boolean(fields.is_enabled) : raw.is_enabled;

  const r = await query(
    `UPDATE notification_channels
     SET target = $1, is_enabled = $2
     WHERE id = $3 AND user_id = $4
     RETURNING *`,
    [newTarget, isEnabled, channelId, userId]
  );
  return maskChannel(r.rows[0]);
}

/** Deletes a channel. */
async function deleteChannel(channelId, userId) {
  const r = await query(
    `DELETE FROM notification_channels WHERE id = $1 AND user_id = $2 RETURNING id`,
    [channelId, userId]
  );
  if (!r.rows[0]) throw notFound(channelId);
}

/** Returns all enabled channels (raw, unmasked) for a user — for internal alert sending. */
async function getEnabledRawChannels(userId) {
  const r = await query(
    `SELECT * FROM notification_channels WHERE user_id = $1 AND is_enabled = true`,
    [userId]
  );
  return r.rows;
}

module.exports = {
  listChannels,
  getRawChannel,
  getChannel,
  createChannel,
  updateChannel,
  deleteChannel,
  getEnabledRawChannels,
};

