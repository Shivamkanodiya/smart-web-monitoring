'use strict';
const { listIncidents, getIncidentById } = require('../services/incidents.service');

function parsePage(req) {
  const p = parseInt(req.query.page, 10);
  return p > 0 ? p : 1;
}
function parseLimit(req) {
  const l = parseInt(req.query.limit, 10);
  return l > 0 ? Math.min(l, 100) : 20;
}

/** GET /api/incidents */
async function list(req, res, next) {
  try {
    const { status, website_id } = req.query;
    const result = await listIncidents(req.userId, {
      status: status || null,
      websiteId: website_id || null,
      page:  parsePage(req),
      limit: parseLimit(req),
    });
    return res.json(result);
  } catch (err) { next(err); }
}

/** GET /api/incidents/:id */
async function getOne(req, res, next) {
  try {
    const data = await getIncidentById(parseInt(req.params.id, 10), req.userId);
    return res.json(data);
  } catch (err) { next(err); }
}

module.exports = { list, getOne };

