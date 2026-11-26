'use strict';
const { validate } = require('../middleware/validate');
const { parseRangeToHours, calculateUptime } = require('../utils/uptime');
const {
  listWebsites, createWebsite, getWebsite, updateWebsite,
  setPaused, deleteWebsite, getWebsiteResults,
  listMaintenanceWindows, createMaintenanceWindow, deleteMaintenanceWindow,
} = require('../services/websites.service');

const CREATE_SCHEMA = {
  name:                   { type: 'string',  minLength: 1, maxLength: 100 },
  url:                    { type: 'string',  format: 'url' },
  interval_minutes:       { type: 'number',  integer: true, min: 5, max: 1440 },
  timeout_seconds:        { type: 'number',  integer: true, min: 5, max: 30, optional: true },
  degraded_threshold_ms:  { type: 'number',  integer: true, min: 100, max: 60000, optional: true },
  expected_keyword:       { type: 'string',  minLength: 1, maxLength: 500, optional: true },
};

const UPDATE_SCHEMA = {
  name:                   { type: 'string',  minLength: 1, maxLength: 100, optional: true },
  url:                    { type: 'string',  format: 'url', optional: true },
  interval_minutes:       { type: 'number',  integer: true, min: 5, max: 1440, optional: true },
  timeout_seconds:        { type: 'number',  integer: true, min: 5, max: 30, optional: true },
  degraded_threshold_ms:  { type: 'number',  integer: true, min: 100, max: 60000, optional: true },
  expected_keyword:       { type: 'string',  minLength: 1, maxLength: 500, optional: true },
};

const VALID_RANGES = new Set(['24h', '7d', '30d']);
function parseRange(req) { const r = req.query.range; return VALID_RANGES.has(r) ? r : '24h'; }
function applyDefaults(fields) {
  return { timeout_seconds: fields.timeout_seconds ?? 30, degraded_threshold_ms: fields.degraded_threshold_ms ?? 2000, ...fields };
}

async function list(req, res, next) {
  try {
    const websites = await listWebsites(req.userId);
    return res.json({ websites });
  } catch (err) { next(err); }
}

async function create(req, res, next) {
  try {
    const fields = validate(req.body, CREATE_SCHEMA);
    const withDefaults = applyDefaults(fields);
    // Handle is_public from body (validate() doesn't support booleans — read raw)
    if (req.body.is_public !== undefined) withDefaults.is_public = !!req.body.is_public;
    // Clear keyword if empty string sent
    if (req.body.expected_keyword === '') withDefaults.expected_keyword = null;
    const website = await createWebsite(req.userId, withDefaults);
    return res.status(201).json({ website });
  } catch (err) { next(err); }
}

async function getOne(req, res, next) {
  try {
    const website = await getWebsite(parseInt(req.params.id, 10), req.userId);
    const range = parseRange(req);
    const rangeHours = parseRangeToHours(range);
    const uptime = await calculateUptime(website.id, rangeHours, website.interval_minutes);
    return res.json({ website, uptime, range });
  } catch (err) { next(err); }
}

async function update(req, res, next) {
  try {
    const fields = validate(req.body, UPDATE_SCHEMA);
    if (req.body.is_public !== undefined) fields.is_public = !!req.body.is_public;
    if (req.body.expected_keyword === '') fields.expected_keyword = null;
    const website = await updateWebsite(parseInt(req.params.id, 10), req.userId, fields);
    return res.json({ website });
  } catch (err) { next(err); }
}

async function pause(req, res, next) {
  try {
    const paused = req.body?.paused;
    if (typeof paused !== 'boolean' && paused !== 'true' && paused !== 'false') {
      const e = new Error('paused must be a boolean');
      e.status = 400; e.code = 'VALIDATION_ERROR';
      throw e;
    }
    const data = await setPaused(parseInt(req.params.id, 10), req.userId, Boolean(paused));
    return res.json(data);
  } catch (err) { next(err); }
}

async function remove(req, res, next) {
  try {
    await deleteWebsite(parseInt(req.params.id, 10), req.userId);
    return res.status(204).send();
  } catch (err) { next(err); }
}

async function results(req, res, next) {
  try {
    const rangeHours = parseRangeToHours(parseRange(req));
    const rows = await getWebsiteResults(parseInt(req.params.id, 10), req.userId, rangeHours);
    return res.json({ results: rows, range: parseRange(req) });
  } catch (err) { next(err); }
}

// ── Maintenance windows ───────────────────────────────────────────────────────

async function listMW(req, res, next) {
  try {
    const windows = await listMaintenanceWindows(parseInt(req.params.id, 10), req.userId);
    return res.json({ windows });
  } catch (err) { next(err); }
}

async function createMW(req, res, next) {
  try {
    const { starts_at, ends_at } = req.body;
    if (!starts_at || !ends_at) {
      const e = new Error('starts_at and ends_at are required');
      e.status = 400; e.code = 'VALIDATION_ERROR';
      throw e;
    }
    const w = await createMaintenanceWindow(parseInt(req.params.id, 10), req.userId, { starts_at, ends_at });
    return res.status(201).json({ window: w });
  } catch (err) { next(err); }
}

async function deleteMW(req, res, next) {
  try {
    await deleteMaintenanceWindow(
      parseInt(req.params.id, 10), req.userId,
      parseInt(req.params.windowId, 10)
    );
    return res.status(204).send();
  } catch (err) { next(err); }
}

module.exports = { list, create, getOne, update, pause, remove, results, listMW, createMW, deleteMW };
