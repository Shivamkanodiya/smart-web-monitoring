'use strict';
const rateLimit = require('express-rate-limit');
const { Router } = require('express');
const { getPublicStatus } = require('../services/public-status.service');

const limiter = rateLimit({ windowMs: 60_000, max: 60, standardHeaders: true, legacyHeaders: false });

const router = Router();

/** GET /api/public/status/:slug — no auth required */
router.get('/status/:slug', limiter, async (req, res, next) => {
  try {
    const data = await getPublicStatus(req.params.slug);
    return res.json(data);
  } catch (err) { next(err); }
});

module.exports = router;
