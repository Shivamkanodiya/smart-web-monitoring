'use strict';
/**
 * Pure channel-target validation and masking.
 * No imports — safe to unit-test without credentials.
 */

const DISCORD_PREFIXES = [
  'https://discord.com/api/webhooks/',
  'https://discordapp.com/api/webhooks/',
];

/**
 * Validates a notification channel target.
 * Throws { status, code, message } if invalid.
 *
 * @param {'email'|'telegram'|'discord'} type
 * @param {string} target
 */
function validateChannelTarget(type, target) {
  if (!target || typeof target !== 'string' || !target.trim()) {
    throw appErr(400, 'VALIDATION_ERROR', 'target is required');
  }
  const t = target.trim();

  if (type === 'email') {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t)) {
      throw appErr(400, 'VALIDATION_ERROR', 'Email target must be a valid email address');
    }

  } else if (type === 'telegram') {
    // Telegram chat IDs are numeric (can be negative for groups)
    if (!/^-?\d+$/.test(t)) {
      throw appErr(
        400,
        'VALIDATION_ERROR',
        'Telegram target must be a numeric chat ID (e.g. 123456789 or -1001234567890)'
      );
    }

  } else if (type === 'discord') {
    const isValid = DISCORD_PREFIXES.some((p) => t.startsWith(p));
    if (!isValid) {
      throw appErr(
        400,
        'VALIDATION_ERROR',
        'Discord target must be a webhook URL starting with https://discord.com/api/webhooks/ or https://discordapp.com/api/webhooks/'
      );
    }

  } else {
    throw appErr(400, 'VALIDATION_ERROR', `Unsupported channel type: "${type}". Must be email, telegram, or discord`);
  }

  return t; // normalised
}

/**
 * Masks a channel target so secrets are not exposed in API responses.
 *
 * email    → al***@example.com  (first 2 chars of local + ***)
 * telegram → ****789            (last 3 digits)
 * discord  → https://discord.com/api/webhooks/****abcd (last 4 chars of URL)
 *
 * @param {'email'|'telegram'|'discord'} type
 * @param {string} target  raw target from DB
 */
function maskTarget(type, target) {
  if (!target) return '****';

  if (type === 'email') {
    const at = target.indexOf('@');
    if (at < 0) return '****';
    const local = target.slice(0, at);
    const domain = target.slice(at + 1);
    const visible = local.slice(0, Math.min(2, local.length));
    return `${visible}***@${domain}`;
  }

  if (type === 'telegram') {
    // Show last 4 digits (or all if very short)
    const digits = target.replace(/\D/g, '').slice(-4);
    return `****${digits}`;
  }

  if (type === 'discord') {
    // Show last 4 chars of the full URL
    return `https://discord.com/api/webhooks/…****${target.slice(-4)}`;
  }

  return '****';
}

function appErr(status, code, message) {
  const e = new Error(message);
  e.status = status;
  e.code = code;
  return e;
}

const VALID_TYPES = new Set(['email', 'telegram', 'discord']);

module.exports = { validateChannelTarget, maskTarget, VALID_TYPES };

