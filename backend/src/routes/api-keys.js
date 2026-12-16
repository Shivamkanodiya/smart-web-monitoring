'use strict';
const express  = require('express');
const { requireAuth } = require('../middleware/auth');
const { parseId } = require('../middleware/validate');
const { createApiKey, listApiKeys, revokeApiKey } = require('../services/api-keys.service');

const router = express.Router();
router.use(requireAuth); // API keys cannot view, create, or revoke keys

/** GET /api/api-keys — list all keys for user */
router.get('/', async (req, res, next) => {
  try {
    const keys = await listApiKeys(req.userId);
    return res.json({ keys });
  } catch (err) { next(err); }
});

/** POST /api/api-keys — create new key */
router.post('/', async (req, res, next) => {
  try {
    const { label } = req.body;
    const { key, record } = await createApiKey(req.userId, label);
    return res.status(201).json({ key, record });
  } catch (err) { next(err); }
});

/** DELETE /api/api-keys/:id — revoke key */
router.delete('/:id', async (req, res, next) => {
  try {
    const result = await revokeApiKey(parseId(req.params.id, 'id'), req.userId);
    return res.json(result);
  } catch (err) { next(err); }
});

module.exports = router;
