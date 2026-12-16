'use strict';
const { getDashboardSummary, getResponseTimeData, getPerformanceData } = require('../services/dashboard.service');
const { parseId } = require('../middleware/validate');

const VALID_RANGES = new Set(['24h', '7d', '30d']);

/** GET /api/dashboard/summary */
async function summary(req, res, next) {
  try {
    const range = VALID_RANGES.has(req.query.range) ? req.query.range : '24h';
    const data  = await getDashboardSummary(req.userId, range);
    return res.json(data);
  } catch (err) { next(err); }
}

/** GET /api/dashboard/response-time */
async function responseTime(req, res, next) {
  try {
    const range = VALID_RANGES.has(req.query.range) ? req.query.range : '24h';
    const data  = await getResponseTimeData(req.userId, range);
    return res.json({ range, data });
  } catch (err) { next(err); }
}

/** GET /api/dashboard/performance */
async function performance(req, res, next) {
  try {
    const range     = VALID_RANGES.has(req.query.range) ? req.query.range : '24h';
    const websiteId = req.query.website_id ? parseId(req.query.website_id, 'website_id') : null;
    const data      = await getPerformanceData(req.userId, range, websiteId);
    return res.json(data);
  } catch (err) { next(err); }
}

/** GET /api/dashboard/ssl-expiring */
async function sslExpiring(req, res, next) {
  try {
    const { getSslExpiringSoon } = require('../services/ssl.service');
    const sites = await getSslExpiringSoon(req.userId);
    return res.json({ sites });
  } catch (err) { next(err); }
}

module.exports = { summary, responseTime, performance, sslExpiring };
