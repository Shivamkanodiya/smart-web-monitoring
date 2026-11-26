'use strict';
const rateLimit = require('express-rate-limit');
const { Router } = require('express');
const { getPublicStatus } = require('../services/public-status.service');
const { getPublicWebsite } = require('../services/websites.service');
const { calculateUptime, parseRangeToHours } = require('../utils/uptime');
const { generateBadgeSvg, badgeColor } = require('../utils/phase7-helpers');

const limiter = rateLimit({
  windowMs: 60_000, max: 60,
  standardHeaders: true, legacyHeaders: false,
  message: { error: { code: 'RATE_LIMITED', message: 'Too many requests' } },
});

const router = Router();

/** GET /api/public/status/:slug — no auth required */
router.get('/status/:slug', limiter, async (req, res, next) => {
  try {
    const data = await getPublicStatus(req.params.slug);
    return res.json(data);
  } catch (err) { next(err); }
});

/**
 * GET /api/public/badge/:websiteId.svg
 * Returns an SVG uptime badge for a public website.
 * Unknown websiteId or private website → 404.
 * Cache headers: 5 minutes.
 */
router.get('/badge/:id.svg', limiter, async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!id || isNaN(id)) return res.status(404).end();

    const website = await getPublicWebsite(id);
    if (!website) return res.status(404).end();

    // 30d uptime
    const uptime = await calculateUptime(id, parseRangeToHours('30d'), 5);
    const svg    = generateBadgeSvg(website.name, uptime.uptimePercent);

    res.set({
      'Content-Type':  'image/svg+xml',
      'Cache-Control': 'public, max-age=300',    // 5 minutes
      'ETag':          `"badge-${id}-${uptime.uptimePercent}"`,
    });
    return res.send(svg);
  } catch (err) { next(err); }
});

module.exports = router;
