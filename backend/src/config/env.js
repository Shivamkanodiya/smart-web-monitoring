'use strict';
require('dotenv').config();

/**
 * Validated environment configuration.
 *
 * Rules:
 *  - Variables needed on every request (DB, JWT) are required; the process exits
 *    if they look like the placeholder value or are missing.
 *  - Variables only needed inside a specific endpoint (CRON_SECRET) are loaded
 *    but NOT required at startup — they are validated at request time.
 *  - The app starts and passes syntax/unit checks with placeholder values.
 */

// ── Helpers ───────────────────────────────────────────────────────────────────

function required(name, hint) {
  const val = process.env[name];
  const placeholders = [
    undefined, '', 'your-neon-connection-string-here',
    'your-access-token-secret-at-least-32-chars',
    'your-refresh-token-secret-at-least-32-chars',
  ];
  if (placeholders.includes(val)) {
    console.error(
      `[env] Required variable "${name}" is missing or is still the placeholder value.`,
      hint ? `\n      ${hint}` : ''
    );
    process.exit(1);
  }
  return val;
}

function optional(name, defaultValue = '') {
  return process.env[name] || defaultValue;
}

// ── Config object ─────────────────────────────────────────────────────────────

const env = {
  NODE_ENV:   optional('NODE_ENV', 'development'),
  PORT:       parseInt(optional('PORT', '4000'), 10),
  isProd:     process.env.NODE_ENV === 'production',

  // Required — process exits if missing/placeholder
  DATABASE_URL:        required('DATABASE_URL', 'Get it from your Neon project dashboard.'),
  JWT_ACCESS_SECRET:   required('JWT_ACCESS_SECRET', 'Generate: node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))"'),
  JWT_REFRESH_SECRET:  required('JWT_REFRESH_SECRET', 'Generate: same command as above, run again for a different value.'),

  JWT_ACCESS_EXPIRES_IN:  optional('JWT_ACCESS_EXPIRES_IN',  '15m'),
  JWT_REFRESH_EXPIRES_IN: optional('JWT_REFRESH_EXPIRES_IN', '7d'),

  FRONTEND_URL: optional('FRONTEND_URL', 'http://localhost:5173'),

  // Phase 2 — optional at startup, validated at request time where needed
  CRON_SECRET:         optional('CRON_SECRET', ''),
  ALLOW_PRIVATE_URLS:  process.env.ALLOW_PRIVATE_URLS === 'true',
  MAX_WEBSITES_PER_USER: parseInt(optional('MAX_WEBSITES_PER_USER', '20'), 10),

  // Phase 3 — Email (optional HTTPS webhook for Render Free + SMTP fallback)
  EMAIL_WEBHOOK_URL:    optional('EMAIL_WEBHOOK_URL', ''),     // never log this value
  EMAIL_WEBHOOK_SECRET: optional('EMAIL_WEBHOOK_SECRET', ''),  // never log this value
  SMTP_HOST: optional('SMTP_HOST', ''),
  SMTP_PORT: parseInt(optional('SMTP_PORT', '587'), 10),
  SMTP_USER: optional('SMTP_USER', ''),
  SMTP_PASS: optional('SMTP_PASS', ''),   // never log this value
  SMTP_FROM: optional('SMTP_FROM', ''),

  // Phase 3 — Telegram Bot (optional; alerts fail gracefully if not set)
  TELEGRAM_BOT_TOKEN: optional('TELEGRAM_BOT_TOKEN', ''),  // never log this value

  // Phase 7 — Encryption key for API monitor headers (AES-256-GCM, 32 bytes hex)
  ENCRYPTION_KEY: optional('ENCRYPTION_KEY', ''),  // 64 hex chars — generate: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
};

module.exports = env;
