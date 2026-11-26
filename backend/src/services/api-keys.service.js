'use strict';
const { query } = require('../config/db');
const { generateApiKey, hashApiKey, apiKeyPrefix } = require('../utils/phase7-helpers');

/**
 * Creates a new API key for a user.
 * Returns { key, record } — key is shown ONCE and never stored plain.
 */
async function createApiKey(userId, label) {
  if (!label || !label.trim()) {
    const e = new Error('Label is required'); e.status = 400; e.code = 'VALIDATION_ERROR'; throw e;
  }
  const key    = generateApiKey();
  const hash   = hashApiKey(key);
  const prefix = apiKeyPrefix(key);

  const result = await query(
    `INSERT INTO api_keys (user_id, key_hash, key_prefix, label, created_at)
     VALUES ($1, $2, $3, $4, NOW())
     RETURNING id, key_prefix, label, created_at, last_used_at, revoked_at`,
    [userId, hash, prefix, label.trim()]
  );
  return { key, record: result.rows[0] };
}

/**
 * Lists all non-revoked API keys for a user (never returns hashes or full keys).
 */
async function listApiKeys(userId) {
  const result = await query(
    `SELECT id, key_prefix, label, created_at, last_used_at, revoked_at
     FROM api_keys WHERE user_id = $1 ORDER BY created_at DESC`,
    [userId]
  );
  return result.rows;
}

/**
 * Revokes an API key (soft-delete via revoked_at).
 */
async function revokeApiKey(keyId, userId) {
  const result = await query(
    `UPDATE api_keys SET revoked_at = NOW()
     WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL
     RETURNING id`,
    [keyId, userId]
  );
  if (!result.rows[0]) {
    const e = new Error('API key not found'); e.status = 404; e.code = 'NOT_FOUND'; throw e;
  }
  return { message: 'API key revoked' };
}

/**
 * Verifies an API key and returns the userId if valid.
 * Returns null if key is invalid/revoked.
 * Also updates last_used_at.
 */
async function verifyApiKey(rawKey) {
  if (!rawKey || !rawKey.startsWith('wm_')) return null;
  const hash = hashApiKey(rawKey);
  const result = await query(
    `UPDATE api_keys SET last_used_at = NOW()
     WHERE key_hash = $1 AND revoked_at IS NULL
     RETURNING user_id`,
    [hash]
  );
  return result.rows[0]?.user_id ?? null;
}

module.exports = { createApiKey, listApiKeys, revokeApiKey, verifyApiKey };
