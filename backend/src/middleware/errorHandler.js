'use strict';

/**
 * Centralised Express error handler.
 * All errors are shaped as: { error: { code, message } }
 *
 * Usage: app.use(errorHandler) — must be the last app.use() call.
 */
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  // Known application errors carry a status and code
  const status = err.status || 500;
  const code = err.code || 'INTERNAL_ERROR';
  const message =
    status === 500 ? 'An unexpected error occurred' : err.message;

  // Log the real error server-side (never expose stack to client)
  if (status === 500) {
    console.error('[error]', err);
  }

  return res.status(status).json({ error: { code, message } });
}

module.exports = { errorHandler };

