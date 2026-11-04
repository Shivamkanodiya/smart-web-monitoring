'use strict';
const jwt = require('jsonwebtoken');
const env = require('../config/env');

/**
 * Signs a short-lived access token (payload: { sub: userId }).
 */
function signAccessToken(userId) {
  return jwt.sign({ sub: userId }, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_EXPIRES_IN,
  });
}

/**
 * Signs a long-lived refresh token (payload: { sub: userId }).
 */
function signRefreshToken(userId) {
  return jwt.sign({ sub: userId }, env.JWT_REFRESH_SECRET, {
    expiresIn: env.JWT_REFRESH_EXPIRES_IN,
  });
}

/**
 * Verifies an access token. Throws if invalid or expired.
 */
function verifyAccessToken(token) {
  return jwt.verify(token, env.JWT_ACCESS_SECRET);
}

/**
 * Verifies a refresh token. Throws if invalid or expired.
 */
function verifyRefreshToken(token) {
  return jwt.verify(token, env.JWT_REFRESH_SECRET);
}

/**
 * Builds the cookie options for the refresh token cookie.
 * SameSite=None; Secure in production (cross-domain Vercel ↔ Render).
 * SameSite=Lax in development (same-host localhost).
 */
function refreshCookieOptions() {
  const isProd = env.isProd;
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'None' : 'Lax',
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days in ms
    path: '/api/auth', // scope the cookie to auth routes only
  };
}

module.exports = {
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
  refreshCookieOptions,
};

