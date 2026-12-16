'use strict';

/**
 * Lightweight input validation helper.
 *
 * Supported rule keys:
 *   type         'string' | 'number' | 'boolean'
 *   optional     true → skip the field if absent/empty
 *   minLength    string minimum length
 *   maxLength    string maximum length
 *   format       'email' | 'url'
 *   min          number minimum value (inclusive)
 *   max          number maximum value (inclusive)
 *   integer      true → value must be a whole number
 *
 * Throws { status: 400, code: 'VALIDATION_ERROR', message: '...' } on failure.
 * Returns an object containing only the validated (and trimmed) values.
 */
function validate(body, schema) {
  const safeBody = body && typeof body === 'object' ? body : {};
  const errors = [];
  const result = {};

  for (const [field, rules] of Object.entries(schema)) {
    const raw = safeBody[field];
    const isEmpty = raw === undefined || raw === null || raw === '';

    // Optional fields: skip entirely when absent
    if (rules.optional && isEmpty) {
      continue;
    }

    // Required check
    if (!rules.optional && isEmpty) {
      errors.push(`${field} is required`);
      continue;
    }

    // ── String ────────────────────────────────────────────────────────────────
    if (rules.type === 'string') {
      if (typeof raw !== 'string') {
        errors.push(`${field} must be a string`);
        continue;
      }
      const value = raw.trim();

      if (rules.minLength && value.length < rules.minLength) {
        errors.push(`${field} must be at least ${rules.minLength} characters`);
      }
      if (rules.maxLength && value.length > rules.maxLength) {
        errors.push(`${field} must be at most ${rules.maxLength} characters`);
      }
      if (rules.format === 'email') {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
          errors.push(`${field} must be a valid email address`);
        }
      }
      if (rules.format === 'url') {
        try {
          const parsed = new URL(value);
          if (!['http:', 'https:'].includes(parsed.protocol)) {
            errors.push(`${field} must use http or https`);
          }
        } catch {
          errors.push(`${field} must be a valid URL (http:// or https://)`);
        }
      }

      result[field] = value;
    }

    // ── Number ────────────────────────────────────────────────────────────────
    else if (rules.type === 'number') {
      const num = Number(raw);
      if (Number.isNaN(num)) {
        errors.push(`${field} must be a number`);
        continue;
      }
      if (rules.integer && !Number.isInteger(num)) {
        errors.push(`${field} must be a whole number`);
      }
      if (rules.min !== undefined && num < rules.min) {
        errors.push(`${field} must be at least ${rules.min}`);
      }
      if (rules.max !== undefined && num > rules.max) {
        errors.push(`${field} must be at most ${rules.max}`);
      }

      result[field] = num;
    }

    // ── Boolean ───────────────────────────────────────────────────────────────
    else if (rules.type === 'boolean') {
      if (typeof raw === 'boolean') {
        result[field] = raw;
      } else if (raw === 'true' || raw === 'false') {
        result[field] = raw === 'true';
      } else {
        errors.push(`${field} must be a boolean`);
      }
    }
  }

  if (errors.length) {
    const err = new Error(errors.join('; '));
    err.code = 'VALIDATION_ERROR';
    err.status = 400;
    throw err;
  }

  return result;
}

/**
 * Parses a positive integer ID from route/query strings.
 * Throws 400 VALIDATION_ERROR instead of passing NaN to PostgreSQL.
 */
function parseId(raw, label = 'id') {
  const str = String(raw ?? '').trim();
  if (!/^\d+$/.test(str)) {
    const err = new Error(`${label} must be a positive integer`);
    err.code = 'VALIDATION_ERROR';
    err.status = 400;
    throw err;
  }
  const num = Number(str);
  if (!Number.isSafeInteger(num) || num < 1) {
    const err = new Error(`${label} must be a positive integer`);
    err.code = 'VALIDATION_ERROR';
    err.status = 400;
    throw err;
  }
  return num;
}

module.exports = { validate, parseId };
