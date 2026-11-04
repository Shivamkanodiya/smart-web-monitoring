'use strict';
const { validate } = require('../middleware/validate');
const { parseRangeToHours, calculateUptime } = require('../utils/uptime');
const {
  listWebsites,
  createWebsite,
  getWebsite,
  updateWebsite,
  deleteWebsite,
  getWebsiteResults,
} = require('../services/websites.service');

// ── Shared schema ─────────────────────────────────────────────────────────────

const CREATE_SCHEMA = {
  name:                   { type: 'string',  minLength: 1, maxLength: 100 },
  url:                    { type: 'string',  format: 'url' },
  interval_minutes:       { type: 'number',  integer: true, min: 5, max: 1440 },
  timeout_seconds:        { type: 'number',  integer: true, min: 5, max: 30, optional: true },
  degraded_threshold_ms:  { type: 'number',  integer: true, min: 100, max: 60000, optional: true },
};

const UPDATE_SCHEMA = {
  name:                   { type: 'string',  minLength: 1, maxLength: 100, optional: true },
  url:                    { type: 'string',  format: 'url', optional: true },
  interval_minutes:       { type: 'number',  integer: true, min: 5, max: 1440, optional: true },
  timeout_seconds:        { type: 'number',  integer: true, min: 5, max: 30, optional: true },
  degraded_threshold_ms:  { type: 'number',  integer: true, min: 100, max: 60000, optional: true },
};

// ── Helpers ───────────────────────────────────────────────────────────────────

const VALID_RANGES = new Set(['24h', '7d', '30d']);

function parseRange(req) {
  const r = req.query.range;
  return VALID_RANGES.has(r) ? r : '24h';
}

function applyDefaults(fields) {
  return {
    timeout_seconds:       fields.timeout_seconds       ?? 30,
    degraded_threshold_ms: fields.degraded_threshold_ms ?? 2000,
    ...fields,
  };
}

// ── Handlers ──────────────────────────────────────────────────────────────────

/** GET /api/websites */
async function list(req, res, next) {
  try {
    const websites = await listWebsites(req.userId);
    return res.json({ websites });
  } catch (err) { next(err); }
}

/** POST /api/websites */
async function create(req, res, next) {
  try {
    const fields = validate(req.body, CREATE_SCHEMA);
    const withDefaults = applyDefaults(fields);
    const website = await createWebsite(req.userId, withDefaults);
    return res.status(201).json({ website });
  } catch (err) { next(err); }
}

/** GET /api/websites/:id */
async function getOne(req, res, next) {
  try {
    const website = await getWebsite(parseInt(req.params.id, 10), req.userId);
    const range = parseRange(req);
    const rangeHours = parseRangeToHours(range);
    const uptime = await calculateUptime(website.id, rangeHours, website.interval_minutes);
    return res.json({ website, uptime, range });
  } catch (err) { next(err); }
}

/** PUT /api/websites/:id */
async function update(req, res, next) {
  try {
    const fields = validate(req.body, UPDATE_SCHEMA);
    const website = await updateWebsite(parseInt(req.params.id, 10), req.userId, fields);
    return res.json({ website });
  } catch (err) { next(err); }
}

/** DELETE /api/websites/:id */
async function remove(req, res, next) {
  try {
    await deleteWebsite(parseInt(req.params.id, 10), req.userId);
    return res.status(204).send();
  } catch (err) { next(err); }
}

/** GET /api/websites/:id/results */
async function results(req, res, next) {
  try {
    const rangeHours = parseRangeToHours(parseRange(req));
    const rows = await getWebsiteResults(parseInt(req.params.id, 10), req.userId, rangeHours);
    return res.json({ results: rows, range: parseRange(req) });
  } catch (err) { next(err); }
}

module.exports = { list, create, getOne, update, remove, results };

