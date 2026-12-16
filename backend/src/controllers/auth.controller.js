'use strict';
const { createUser, verifyCredentials } = require('../services/auth.service');
const { ensureDefaultEmailChannel } = require('../services/notification-channels.service');
const {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  refreshCookieOptions,
} = require('../services/token.service');
const { validate } = require('../middleware/validate');

/** POST /api/auth/signup */
async function signup(req, res, next) {
  try {
    const { name, email, password } = validate(req.body, {
      name:     { type: 'string', minLength: 1, maxLength: 100 },
      email:    { type: 'string', format: 'email' },
      password: { type: 'string', minLength: 8, maxLength: 128 },
    });

    const user = await createUser({ name, email, password });
    await ensureDefaultEmailChannel(user.id).catch(() => {});
    const accessToken = signAccessToken(user.id);
    const refreshToken = signRefreshToken(user.id);

    res.cookie('refreshToken', refreshToken, refreshCookieOptions());

    return res.status(201).json({
      accessToken,
      user: { id: user.id, name: user.name, email: user.email },
    });
  } catch (err) {
    next(err);
  }
}

/** POST /api/auth/login */
async function login(req, res, next) {
  try {
    const { email, password } = validate(req.body, {
      email:    { type: 'string', format: 'email' },
      password: { type: 'string', minLength: 1, maxLength: 128 },
    });

    const user = await verifyCredentials({ email, password });
    const accessToken = signAccessToken(user.id);
    const refreshToken = signRefreshToken(user.id);

    res.cookie('refreshToken', refreshToken, refreshCookieOptions());

    return res.json({
      accessToken,
      user: { id: user.id, name: user.name, email: user.email },
    });
  } catch (err) {
    next(err);
  }
}

/** POST /api/auth/refresh */
async function refresh(req, res, next) {
  try {
    const token = req.cookies && req.cookies.refreshToken;
    if (!token) {
      return res.status(401).json({
        error: { code: 'MISSING_REFRESH_TOKEN', message: 'Refresh token not found' },
      });
    }

    let payload;
    try {
      payload = verifyRefreshToken(token);
    } catch {
      return res.status(401).json({
        error: { code: 'INVALID_REFRESH_TOKEN', message: 'Refresh token is invalid or expired' },
      });
    }

    const accessToken = signAccessToken(payload.sub);
    return res.json({ accessToken });
  } catch (err) {
    next(err);
  }
}

/** POST /api/auth/logout */
function logout(req, res) {
  res.clearCookie('refreshToken', { ...refreshCookieOptions(), maxAge: 0 });
  return res.json({ message: 'Logged out' });
}

module.exports = { signup, login, refresh, logout };

