'use strict';
const { getUserById, updateUserName, changeUserPassword } = require('../services/auth.service');
const { validate } = require('../middleware/validate');

/** GET /api/me — returns the authenticated user's profile */
async function getMe(req, res, next) {
  try {
    const user = await getUserById(req.userId);
    if (!user) {
      return res.status(404).json({ error: { code: 'USER_NOT_FOUND', message: 'User not found' } });
    }
    return res.json({ user });
  } catch (err) { next(err); }
}

/** PUT /api/me — update display name */
async function updateMe(req, res, next) {
  try {
    const fields = validate(req.body, {
      name: { type: 'string', minLength: 1, maxLength: 100 },
    });
    const user = await updateUserName(req.userId, fields.name);
    return res.json({ user });
  } catch (err) { next(err); }
}

/** POST /api/me/change-password */
async function changePassword(req, res, next) {
  try {
    const fields = validate(req.body, {
      currentPassword: { type: 'string', minLength: 1 },
      newPassword:     { type: 'string', minLength: 8 },
    });
    await changeUserPassword(req.userId, fields.currentPassword, fields.newPassword);
    return res.json({ message: 'Password updated successfully' });
  } catch (err) { next(err); }
}

module.exports = { getMe, updateMe, changePassword };
