'use strict';
const express  = require('express');
const { authenticate } = require('../middleware/auth');
const { createApiKey, listApiKeys, revokeApiKey } = require('../services/api-keys.service');

const router = express.Router();
router.use(authenticate);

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
    const result = await revokeApiKey(parseInt(req.params.id, 10), req.userId);
    return res.json(result);
  } catch (err) { next(err); }
});

module.exports = router;
