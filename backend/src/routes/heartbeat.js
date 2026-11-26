'use strict';
const express = require('express');
const rateLimit = require('express-rate-limit');
const { recordHeartbeat } = require('../services/heartbeat.service');

const router = express.Router();

const heartbeatLimiter = rateLimit({
  windowMs: 60_000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { code: 'RATE_LIMITED', message: 'Too many heartbeat pings' } },
});

/**
 * GET|POST /api/heartbeat/:token
 * Public — no auth. Rate limited.
 * Returns 200 on success, 404 for unknown tokens (no details).
 */
router.get('/:token',  heartbeatLimiter, pingHandler);
router.post('/:token', heartbeatLimiter, pingHandler);

async function pingHandler(req, res) {
  try {
    const id = await recordHeartbeat(req.params.token);
    if (id === null) {
      // Unknown token — return 404 with NO details (security)
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Not found' } });
    }
    return res.json({ ok: true });
  } catch {
    return res.status(500).json({ error: { code: 'INTERNAL', message: 'Internal error' } });
  }
}

module.exports = router;
