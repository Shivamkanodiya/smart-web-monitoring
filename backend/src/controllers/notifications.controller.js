'use strict';
const { query } = require('../config/db');

function parsePage(req)  { const p = parseInt(req.query.page,  10); return p > 0 ? p : 1; }
function parseLimit(req) { const l = parseInt(req.query.limit, 10); return l > 0 ? Math.min(l, 100) : 20; }

/** GET /api/notifications */
async function list(req, res, next) {
  try {
    const page  = parsePage(req);
    const limit = parseLimit(req);
    const offset = (page - 1) * limit;

    const countResult = await query(
      `SELECT COUNT(*) AS total FROM notifications WHERE user_id = $1`,
      [req.userId]
    );
    const total = parseInt(countResult.rows[0].total, 10);

    const rows = await query(
      `SELECT
         n.id, n.type, n.channel, n.sent_at, n.delivery_status, n.error_message,
         i.failure_type,
         w.name  AS website_name,
         w.url   AS website_url
       FROM notifications n
       LEFT JOIN incidents i ON n.incident_id = i.id
       LEFT JOIN websites  w ON i.website_id  = w.id
       WHERE n.user_id = $1
       ORDER BY n.sent_at DESC
       LIMIT $2 OFFSET $3`,
      [req.userId, limit, offset]
    );

    return res.json({
      notifications: rows.rows,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (err) { next(err); }
}

module.exports = { list };

