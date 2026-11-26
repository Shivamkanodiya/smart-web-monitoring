'use strict';
const rateLimit = require('express-rate-limit');
const { Router } = require('express');
const { requireAuth } = require('../middleware/auth');
const { query } = require('../config/db');
const { buildCsv } = require('../utils/phase6-helpers');
const { parseRangeToHours } = require('../utils/uptime');

const limiter = rateLimit({ windowMs: 60_000, max: 20, standardHeaders: true, legacyHeaders: false });

const router = Router();
router.use(requireAuth);
router.use(limiter);

/** GET /api/export/results.csv?website_id=&range=24h|7d|30d */
router.get('/results.csv', async (req, res, next) => {
  try {
    const websiteId = parseInt(req.query.website_id, 10);
    if (!websiteId) {
      return res.status(400).json({ error: { message: 'website_id is required' } });
    }
    const range      = ['24h','7d','30d'].includes(req.query.range) ? req.query.range : '24h';
    const rangeHours = parseRangeToHours(range);

    // Ownership check
    const own = await query(
      `SELECT id FROM websites WHERE id = $1 AND user_id = $2`, [websiteId, req.userId]
    );
    if (!own.rows[0]) return res.status(404).json({ error: { message: 'Website not found' } });

    const rows = await query(
      `SELECT checked_at, status, http_code, response_ms, error_type
       FROM check_results
       WHERE website_id = $1 AND checked_at >= NOW() - ($2 || ' hours')::interval
       ORDER BY checked_at DESC`,
      [websiteId, rangeHours]
    );

    const csv = buildCsv(
      ['Checked At', 'Status', 'HTTP Code', 'Response (ms)', 'Error Type'],
      rows.rows,
      [
        (r) => r.checked_at,
        (r) => r.status,
        (r) => r.http_code ?? '',
        (r) => r.response_ms ?? '',
        (r) => r.error_type ?? '',
      ]
    );

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="results-${websiteId}-${range}.csv"`);
    return res.send(csv);
  } catch (err) { next(err); }
});

/** GET /api/export/incidents.csv?status=&website_id= */
router.get('/incidents.csv', async (req, res, next) => {
  try {
    const params  = [req.userId];
    let   cond    = 'w.user_id = $1';
    const VALID_STATUSES = new Set(['OPEN','RESOLVED']);

    if (req.query.status && VALID_STATUSES.has(req.query.status.toUpperCase())) {
      params.push(req.query.status.toUpperCase());
      cond += ` AND i.status = $${params.length}`;
    }
    if (req.query.website_id) {
      params.push(parseInt(req.query.website_id, 10));
      cond += ` AND i.website_id = $${params.length}`;
    }

    const rows = await query(
      `SELECT i.id, w.name AS website_name, i.failure_type, i.http_code,
              i.status, i.started_at, i.resolved_at,
              EXTRACT(EPOCH FROM (COALESCE(i.resolved_at, NOW()) - i.started_at))::int AS duration_sec
       FROM incidents i JOIN websites w ON i.website_id = w.id
       WHERE ${cond}
       ORDER BY i.started_at DESC`,
      params
    );

    const csv = buildCsv(
      ['ID','Website','Failure Type','HTTP Code','Status','Started At','Resolved At','Duration (sec)'],
      rows.rows,
      [
        (r) => r.id,
        (r) => r.website_name,
        (r) => r.failure_type ?? '',
        (r) => r.http_code ?? '',
        (r) => r.status,
        (r) => r.started_at,
        (r) => r.resolved_at ?? '',
        (r) => r.duration_sec,
      ]
    );

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="incidents.csv"');
    return res.send(csv);
  } catch (err) { next(err); }
});

module.exports = router;
