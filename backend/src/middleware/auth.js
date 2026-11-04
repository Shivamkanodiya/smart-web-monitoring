'use strict';
const { verifyAccessToken } = require('../services/token.service');

/**
 * Express middleware that protects routes requiring authentication.
 *
 * Expects: `Authorization: Bearer <accessToken>`
 * Sets `req.userId` to the authenticated user's id on success.
 * Responds with 401 { error: { code, message } } on failure.
 */
function requireAuth(req, res, next) {
  const authHeader = req.headers['authorization'];
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      error: { code: 'MISSING_TOKEN', message: 'Authentication token required' },
    });
  }

  const token = authHeader.slice(7); // strip "Bearer "

  try {
    const payload = verifyAccessToken(token);
    req.userId = payload.sub;
    next();
  } catch (err) {
    const isExpired = err.name === 'TokenExpiredError';
    return res.status(401).json({
      error: {
        code: isExpired ? 'TOKEN_EXPIRED' : 'INVALID_TOKEN',
        message: isExpired ? 'Token has expired' : 'Invalid authentication token',
      },
    });
  }
}

module.exports = { requireAuth };

