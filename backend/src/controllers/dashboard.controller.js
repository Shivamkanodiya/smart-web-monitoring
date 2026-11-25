'use strict';
const { getDashboardSummary, getResponseTimeData } = require('../services/dashboard.service');

const VALID_RANGES = new Set(['24h', '7d', '30d']);

/** GET /api/dashboard/summary */
async function summary(req, res, next) {
  try {
    const range = VALID_RANGES.has(req.query.range) ? req.query.range : '24h';
    const data = await getDashboardSummary(req.userId, range);
    return res.json(data);
  } catch (err) { next(err); }
}

/** GET /api/dashboard/response-time */
async function responseTime(req, res, next) {
  try {
    const range = VALID_RANGES.has(req.query.range) ? req.query.range : '24h';
    const data = await getResponseTimeData(req.userId, range);
    return res.json({ range, data });
  } catch (err) { next(err); }
}

module.exports = { summary, responseTime };
