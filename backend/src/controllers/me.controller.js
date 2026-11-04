'use strict';
const { getUserById } = require('../services/auth.service');

/** GET /api/me — returns the authenticated user's profile */
async function getMe(req, res, next) {
  try {
    const user = await getUserById(req.userId);
    if (!user) {
      return res.status(404).json({
        error: { code: 'USER_NOT_FOUND', message: 'User not found' },
      });
    }
    return res.json({ user });
  } catch (err) {
    next(err);
  }
}

module.exports = { getMe };

