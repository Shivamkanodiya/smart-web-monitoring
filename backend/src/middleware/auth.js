'use strict';
const { verifyAccessToken } = require('../services/token.service');
const { verifyApiKey }      = require('../services/api-keys.service');

/**
 * authenticate  –  Accepts EITHER a JWT Bearer token OR an x-api-key header.
 *
 * JWT flow:   full access (read + write).
 * API key:    sets req.userId + req.isApiKey = true (read-only enforced at route level).
 *
 * Sets req.userId and optionally req.isApiKey on success.
 * Returns 401 if neither credential is present/valid.
 */
async function authenticate(req, res, next) {
  // ── 1. Try JWT Bearer token ───────────────────────────────────────────────
  const authHeader = req.headers['authorization'];
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7);
    try {
      const payload = verifyAccessToken(token);
      req.userId = payload.sub;
      return next();
    } catch (err) {
      const isExpired = err.name === 'TokenExpiredError';
      return res.status(401).json({
        error: {
          code:    isExpired ? 'TOKEN_EXPIRED' : 'INVALID_TOKEN',
          message: isExpired ? 'Token has expired' : 'Invalid authentication token',
        },
      });
    }
  }

  // ── 2. Try x-api-key header ───────────────────────────────────────────────
  const rawKey = req.headers['x-api-key'];
  if (rawKey) {
    try {
      const userId = await verifyApiKey(rawKey);
      if (userId) {
        req.userId   = userId;
        req.isApiKey = true;    // callers can check this to enforce read-only
        return next();
      }
    } catch { /* fall through to 401 */ }
    return res.status(401).json({
      error: { code: 'INVALID_API_KEY', message: 'Invalid or revoked API key' },
    });
  }

  // ── 3. No credential ──────────────────────────────────────────────────────
  return res.status(401).json({
    error: { code: 'MISSING_TOKEN', message: 'Authentication required' },
  });
}

/**
 * requireAuth  –  Legacy alias for routes that only accept JWT (not API keys).
 * Existing Phase 1-6 routes continue to use this unchanged.
 */
function requireAuth(req, res, next) {
  const authHeader = req.headers['authorization'];
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      error: { code: 'MISSING_TOKEN', message: 'Authentication token required' },
    });
  }
  const token = authHeader.slice(7);
  try {
    const payload = verifyAccessToken(token);
    req.userId = payload.sub;
    next();
  } catch (err) {
    const isExpired = err.name === 'TokenExpiredError';
    return res.status(401).json({
      error: {
        code:    isExpired ? 'TOKEN_EXPIRED' : 'INVALID_TOKEN',
        message: isExpired ? 'Token has expired' : 'Invalid authentication token',
      },
    });
  }
}

/**
 * readOnly  –  Middleware that blocks write methods for API-key requests.
 * Place after authenticate on routes that API keys may access read-only.
 */
function readOnly(req, res, next) {
  if (req.isApiKey && req.method !== 'GET') {
    return res.status(403).json({
      error: { code: 'READ_ONLY', message: 'API keys have read-only access' },
    });
  }
  next();
}

module.exports = { requireAuth, authenticate, readOnly };
