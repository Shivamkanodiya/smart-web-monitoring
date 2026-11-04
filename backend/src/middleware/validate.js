'use strict';

/**
 * Lightweight input validation helper.
 *
 * Usage:
 *   const { name, email, password } = validate(req.body, {
 *     name:     { type: 'string', minLength: 1, maxLength: 100 },
 *     email:    { type: 'string', format: 'email' },
 *     password: { type: 'string', minLength: 8 },
 *   });
 *
 * Throws an error with status 400 and code VALIDATION_ERROR listing all failures.
 */
function validate(body, schema) {
  const errors = [];
  const result = {};

  for (const [field, rules] of Object.entries(schema)) {
    let value = body[field];

    // Required by default
    if (value === undefined || value === null || value === '') {
      errors.push(`${field} is required`);
      continue;
    }

    if (rules.type === 'string') {
      if (typeof value !== 'string') {
        errors.push(`${field} must be a string`);
        continue;
      }
      value = value.trim();

      if (rules.minLength && value.length < rules.minLength) {
        errors.push(`${field} must be at least ${rules.minLength} characters`);
      }
      if (rules.maxLength && value.length > rules.maxLength) {
        errors.push(`${field} must be at most ${rules.maxLength} characters`);
      }
      if (rules.format === 'email') {
        // Simple RFC-5322 surface check; a real confirmation email catches the rest
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
          errors.push(`${field} must be a valid email address`);
        }
      }
    }

    result[field] = value;
  }

  if (errors.length) {
    const err = new Error(errors.join('; '));
    err.code = 'VALIDATION_ERROR';
    err.status = 400;
    throw err;
  }

  return result;
}

module.exports = { validate };

