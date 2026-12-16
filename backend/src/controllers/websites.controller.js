'use strict';
const { validate, parseId } = require('../middleware/validate');
const { parseRangeToHours, calculateUptime } = require('../utils/uptime');
const { maskHeaders } = require('../utils/phase7-helpers');
const {
  listWebsites, createWebsite, getWebsite, updateWebsite,
  setPaused, deleteWebsite, getWebsiteResults,
  listMaintenanceWindows, createMaintenanceWindow, deleteMaintenanceWindow,
} = require('../services/websites.service');
const { getLatestSslCheck } = require('../services/ssl.service');

const VALID_TYPES   = new Set(['http', 'api', 'tcp', 'heartbeat']);
const VALID_METHODS = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD']);

const CREATE_SCHEMA = {
  name:                   { type: 'string',  minLength: 1, maxLength: 100 },
  interval_minutes:       { type: 'number',  integer: true, min: 5, max: 1440 },
  timeout_seconds:        { type: 'number',  integer: true, min: 5, max: 30, optional: true },
  degraded_threshold_ms:  { type: 'number',  integer: true, min: 100, max: 60000, optional: true },
  expected_keyword:       { type: 'string',  minLength: 1, maxLength: 500, optional: true },
  expected_status:        { type: 'number',  integer: true, min: 100, max: 599, optional: true },
  port:                   { type: 'number',  integer: true, min: 1, max: 65535, optional: true },
  heartbeat_grace_minutes:{ type: 'number',  integer: true, min: 1, max: 60, optional: true },
};

const UPDATE_SCHEMA = {
  name:                   { type: 'string',  minLength: 1, maxLength: 100, optional: true },
  interval_minutes:       { type: 'number',  integer: true, min: 5, max: 1440, optional: true },
  timeout_seconds:        { type: 'number',  integer: true, min: 5, max: 30, optional: true },
  degraded_threshold_ms:  { type: 'number',  integer: true, min: 100, max: 60000, optional: true },
  expected_keyword:       { type: 'string',  minLength: 1, maxLength: 500, optional: true },
  expected_status:        { type: 'number',  integer: true, min: 100, max: 599, optional: true },
  port:                   { type: 'number',  integer: true, min: 1, max: 65535, optional: true },
  heartbeat_grace_minutes:{ type: 'number',  integer: true, min: 1, max: 60, optional: true },
};

const VALID_RANGES = new Set(['24h', '7d', '30d']);
function parseRange(req) { const r = req.query.range; return VALID_RANGES.has(r) ? r : '24h'; }
function applyDefaults(fields) {
  return { timeout_seconds: fields.timeout_seconds ?? 10, degraded_threshold_ms: fields.degraded_threshold_ms ?? 2000, ...fields };
}

/** Sanitise website for API response — mask headers, never expose encrypted blob. */
function sanitise(website) {
  if (!website) return website;
  const headers = maskHeaders(website.headers_encrypted);
  const { headers_encrypted, ...rest } = website;
  return { ...rest, headers };
}

async function list(req, res, next) {
  try {
    const websites = await listWebsites(req.userId);
    return res.json({ websites: websites.map(sanitise) });
  } catch (err) { next(err); }
}

async function create(req, res, next) {
  try {
    const fields = validate(req.body, CREATE_SCHEMA);
    const withDefaults = applyDefaults(fields);

    // Type
    const type = req.body.type || 'http';
    if (!VALID_TYPES.has(type)) {
      const e = new Error(`Invalid type. Must be one of: ${[...VALID_TYPES].join(', ')}`);
      e.status = 400; e.code = 'VALIDATION_ERROR'; throw e;
    }
    withDefaults.type = type;

    // URL — required for http/api
    if (type === 'http' || type === 'api') {
      if (!req.body.url) {
        const e = new Error('url is required for http and api monitors');
        e.status = 400; e.code = 'VALIDATION_ERROR'; throw e;
      }
      withDefaults.url = req.body.url;
    }

    // TCP — host + port required
    if (type === 'tcp') {
      if (!req.body.host) {
        const e = new Error('host is required for tcp monitors');
        e.status = 400; e.code = 'VALIDATION_ERROR'; throw e;
      }
      if (withDefaults.port === undefined) {
        const e = new Error('port is required for tcp monitors');
        e.status = 400; e.code = 'VALIDATION_ERROR'; throw e;
      }
      withDefaults.url = req.body.host; // store TCP host in url column
    }

    // Method
    if (req.body.method) {
      const m = req.body.method.toUpperCase();
      if (!VALID_METHODS.has(m)) {
        const e = new Error(`Invalid method. Allowed: ${[...VALID_METHODS].join(', ')}`);
        e.status = 400; e.code = 'VALIDATION_ERROR'; throw e;
      }
      withDefaults.method = m;
    }

    // Headers (plain object — service will encrypt)
    if (req.body.headers && typeof req.body.headers === 'object') {
      withDefaults.headers = req.body.headers;
    }

    // Body / expected_status
    if (req.body.body !== undefined)   withDefaults.body   = req.body.body;
    if (req.body.is_public !== undefined) withDefaults.is_public = !!req.body.is_public;
    if (req.body.expected_keyword === '') withDefaults.expected_keyword = null;

    const website = await createWebsite(req.userId, withDefaults);
    return res.status(201).json({ website: sanitise(website) });
  } catch (err) { next(err); }
}

async function getOne(req, res, next) {
  try {
    const website = await getWebsite(parseId(req.params.id, 'id'), req.userId);
    const range = parseRange(req);
    const rangeHours = parseRangeToHours(range);
    const uptime  = await calculateUptime(website.id, rangeHours, website.interval_minutes);
    const ssl     = await getLatestSslCheck(website.id);
    return res.json({ website: sanitise(website), uptime, range, ssl });
  } catch (err) { next(err); }
}

async function update(req, res, next) {
  try {
    const id = parseId(req.params.id, 'id');
    const fields = validate(req.body, UPDATE_SCHEMA);
    if (req.body.is_public !== undefined)   fields.is_public = !!req.body.is_public;
    if (req.body.expected_keyword === '')   fields.expected_keyword = null;
    if (req.body.host !== undefined)        fields.host = req.body.host;
    if (req.body.url)                       fields.url = req.body.url;
    if (req.body.method) {
      const m = req.body.method.toUpperCase();
      if (!VALID_METHODS.has(m)) {
        const e = new Error(`Invalid method`); e.status = 400; e.code = 'VALIDATION_ERROR'; throw e;
      }
      fields.method = m;
    }
    if (req.body.headers !== undefined)     fields.headers = req.body.headers;
    if (req.body.body !== undefined)        fields.body    = req.body.body;
    if (req.body.expected_status !== undefined) fields.expected_status = req.body.expected_status || null;

    const website = await updateWebsite(id, req.userId, fields);
    return res.json({ website: sanitise(website) });
  } catch (err) { next(err); }
}

async function pause(req, res, next) {
  try {
    const id = parseId(req.params.id, 'id');
    const paused = req.body?.paused;
    if (typeof paused !== 'boolean' && paused !== 'true' && paused !== 'false') {
      const e = new Error('paused must be a boolean');
      e.status = 400; e.code = 'VALIDATION_ERROR'; throw e;
    }
    const data = await setPaused(id, req.userId, paused === true || paused === 'true');
    return res.json(data);
  } catch (err) { next(err); }
}

async function remove(req, res, next) {
  try {
    await deleteWebsite(parseId(req.params.id, 'id'), req.userId);
    return res.status(204).send();
  } catch (err) { next(err); }
}

async function results(req, res, next) {
  try {
    const rangeHours = parseRangeToHours(parseRange(req));
    const rows = await getWebsiteResults(parseId(req.params.id, 'id'), req.userId, rangeHours);
    return res.json({ results: rows, range: parseRange(req) });
  } catch (err) { next(err); }
}

// ── Maintenance windows ───────────────────────────────────────────────────────

async function listMW(req, res, next) {
  try {
    const windows = await listMaintenanceWindows(parseId(req.params.id, 'id'), req.userId);
    return res.json({ windows });
  } catch (err) { next(err); }
}

async function createMW(req, res, next) {
  try {
    const id = parseId(req.params.id, 'id');
    const { starts_at, ends_at } = req.body || {};
    if (!starts_at || !ends_at) {
      const e = new Error('starts_at and ends_at are required');
      e.status = 400; e.code = 'VALIDATION_ERROR'; throw e;
    }
    const w = await createMaintenanceWindow(id, req.userId, { starts_at, ends_at });
    return res.status(201).json({ window: w });
  } catch (err) { next(err); }
}

async function deleteMW(req, res, next) {
  try {
    await deleteMaintenanceWindow(
      parseId(req.params.id, 'id'), req.userId,
      parseId(req.params.windowId, 'windowId')
    );
    return res.status(204).send();
  } catch (err) { next(err); }
}

module.exports = { list, create, getOne, update, pause, remove, results, listMW, createMW, deleteMW };
