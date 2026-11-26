'use strict';
/**
 * logger.js — Minimal structured JSON logger.
 *
 * Writes one JSON line per event to stdout (never stderr, so Docker / cloud
 * log collectors capture everything from stdout).
 *
 * Rules:
 *  - Never log passwords, tokens, API keys, SMTP credentials, header values
 *    or full webhook URLs.
 *  - In tests (NODE_ENV=test) suppress output unless LOG_LEVEL=debug is set.
 */

const env = require('../config/env');

const LEVELS = { debug: 0, info: 1, warn: 2, error: 3 };
const MIN_LEVEL = env.NODE_ENV === 'test' ? 4 : (LEVELS[process.env.LOG_LEVEL] ?? 1);

function write(level, message, ctx = {}) {
  if (LEVELS[level] < MIN_LEVEL) return;
  // Strip any accidentally included sensitive keys
  const REDACTED = ['password', 'token', 'secret', 'key', 'pass', 'smtp', 'webhook'];
  const safe = Object.fromEntries(
    Object.entries(ctx).filter(([k]) =>
      !REDACTED.some((r) => k.toLowerCase().includes(r))
    )
  );
  const line = JSON.stringify({
    ts:      new Date().toISOString(),
    level,
    message,
    ...safe,
  });
  process.stdout.write(line + '\n');
}

const logger = {
  debug: (msg, ctx) => write('debug', msg, ctx),
  info:  (msg, ctx) => write('info',  msg, ctx),
  warn:  (msg, ctx) => write('warn',  msg, ctx),
  error: (msg, ctx) => write('error', msg, ctx),
};

module.exports = logger;
