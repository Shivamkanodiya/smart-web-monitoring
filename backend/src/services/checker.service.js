'use strict';
const https   = require('https');
const http    = require('http');
const net     = require('net');
const dns     = require('dns').promises;
const { pool } = require('../config/db');
const { determineAttemptStatus, classifyError } = require('../utils/check-status');
const { determineIncidentAction } = require('../utils/incident-transitions');
const { bodyContainsKeyword, isInMaintenanceWindow } = require('../utils/phase6-helpers');
const {
  statusMatches, computeTimingBreakdown,
  decryptHeaders, maskHeaders,
} = require('../utils/phase7-helpers');
const env = require('../config/env');
const { getOpenIncident, createIncident, resolveIncident } = require('./incidents.service');
const { getActiveMaintenanceWindows } = require('./websites.service');
const { sendAlerts } = require('./alerts.service');
const { isPrivateIP } = require('../utils/ssrf');

// Re-export pure helpers for backward compatibility
module.exports.determineAttemptStatus = determineAttemptStatus;
module.exports.classifyError           = classifyError;

const MAX_BODY_BYTES  = 1_048_576; // 1 MB
const RETRY_DELAY_MS  = 10_000;
const MAX_ATTEMPTS    = 3;

// ── Encryption key helper ─────────────────────────────────────────────────────

function getEncryptionKey() {
  const hex = env.ENCRYPTION_KEY;
  if (!hex || hex.length !== 64) return null;
  return Buffer.from(hex, 'hex');
}

// ── HTTP / API single attempt ─────────────────────────────────────────────────

/**
 * Makes one HTTP/HTTPS request collecting timing events.
 * Returns { status, http_code, response_ms, error_type, dns_ms, connect_ms, tls_ms, ttfb_ms }
 */
function httpAttempt(website) {
  return new Promise((resolve) => {
    const ts = { start: Date.now() };
    const url     = website.url;
    const method  = (website.method || 'GET').toUpperCase();
    const isHttps = url.startsWith('https://');
    const lib     = isHttps ? https : http;

    // Decrypt custom headers
    let extraHeaders = {};
    if (website.headers_encrypted) {
      const key = getEncryptionKey();
      if (key) {
        try { extraHeaders = decryptHeaders(website.headers_encrypted, key); }
        catch { /* corrupt — skip */ }
      }
    }

    let parsed;
    try { parsed = new URL(url); } catch {
      return resolve({ status: 'DOWN', http_code: null, response_ms: 0, error_type: 'dns' });
    }

    const bodyStr  = website.body || null;
    const bodyBuf  = bodyStr ? Buffer.from(bodyStr, 'utf8') : null;

    const reqOptions = {
      hostname: parsed.hostname,
      port:     parsed.port || (isHttps ? 443 : 80),
      path:     parsed.pathname + parsed.search,
      method,
      timeout:  website.timeout_seconds * 1000,
      headers: {
        'User-Agent': 'WebMonitor/1.0',
        ...(bodyBuf ? {
          'Content-Type':   'application/json',
          'Content-Length': String(bodyBuf.length),
        } : {}),
        ...extraHeaders,
      },
    };

    const req = lib.request(reqOptions, (res) => {
      ts.firstByte = Date.now();
      const http_code = res.statusCode;

      let bodyChunks = [];
      let totalBytes = 0;
      const needBody = !!(website.expected_keyword && http_code >= 200 && http_code < 400);

      res.on('data', (chunk) => {
        if (needBody && totalBytes < MAX_BODY_BYTES) {
          bodyChunks.push(chunk);
          totalBytes += chunk.length;
        }
      });

      res.on('end', () => {
        ts.end = Date.now();
        const response_ms = ts.end - ts.start;
        const timing      = computeTimingBreakdown(ts);

        // Keyword check
        if (needBody) {
          const body = Buffer.concat(bodyChunks).toString('utf8').slice(0, MAX_BODY_BYTES);
          if (!bodyContainsKeyword(body, website.expected_keyword)) {
            return resolve({ status: 'DOWN', http_code, response_ms, error_type: 'keyword_missing',
              dns_ms: timing.dns_ms, connect_ms: timing.connect_ms, tls_ms: timing.tls_ms, ttfb_ms: timing.ttfb_ms });
          }
        }

        // Expected status check (api type)
        if (!statusMatches(http_code, website.expected_status)) {
          return resolve({ status: 'DOWN', http_code, response_ms, error_type: 'status_mismatch',
            dns_ms: timing.dns_ms, connect_ms: timing.connect_ms, tls_ms: timing.tls_ms, ttfb_ms: timing.ttfb_ms });
        }

        // Standard status determination
        const error_type = http_code >= 400 && http_code < 500 ? 'http_4xx'
                         : http_code >= 500                    ? 'http_5xx' : null;
        const status = determineAttemptStatus(http_code, response_ms, website.degraded_threshold_ms);
        resolve({ status, http_code, response_ms, error_type,
          dns_ms: timing.dns_ms, connect_ms: timing.connect_ms, tls_ms: timing.tls_ms, ttfb_ms: timing.ttfb_ms });
      });
    });

    // Timing events
    req.on('socket', (socket) => {
      socket.on('lookup', (_err, _addr, _fam, host) => { ts.dnsStart = ts.dnsStart ?? (Date.now() - 1); ts.dnsEnd = Date.now(); });
      socket.on('connect', () => { ts.connectStart = ts.connectStart ?? ts.start; ts.connectEnd = Date.now(); });
      socket.on('secureConnect', () => { ts.tlsStart = ts.tlsStart ?? ts.connectEnd ?? ts.start; ts.tlsEnd = Date.now(); });
    });

    req.on('timeout', () => {
      req.destroy();
      const response_ms = Date.now() - ts.start;
      resolve({ status: 'FAIL', http_code: null, response_ms, error_type: 'timeout',
        dns_ms: null, connect_ms: null, tls_ms: null, ttfb_ms: null });
    });

    req.on('error', (err) => {
      const response_ms = Date.now() - ts.start;
      resolve({ status: 'FAIL', http_code: null, response_ms, error_type: classifyError(err),
        dns_ms: null, connect_ms: null, tls_ms: null, ttfb_ms: null });
    });

    if (bodyBuf) req.write(bodyBuf);
    req.end();
  });
}

// ── TCP single attempt ────────────────────────────────────────────────────────

async function tcpAttempt(website) {
  const host = website.url; // TCP host stored in url column
  const { port, timeout_seconds } = website;
  const start = Date.now();

  // SSRF protection — resolve host first
  if (!env.ALLOW_PRIVATE_URLS) {
    const BLOCKED = new Set(['localhost', '0.0.0.0', 'broadcasthost', 'ip6-localhost', 'ip6-loopback']);
    const lh = (host || '').toLowerCase();
    if (BLOCKED.has(lh) || isPrivateIP(lh)) {
      return { status: 'FAIL', http_code: null, response_ms: 0, error_type: 'ssrf_blocked' };
    }
    try {
      const { address } = await dns.lookup(host, { family: 0 });
      if (isPrivateIP(address)) {
        return { status: 'FAIL', http_code: null, response_ms: 0, error_type: 'ssrf_blocked' };
      }
    } catch { /* DNS failure handled below */ }
  }

  return new Promise((resolve) => {
    const socket = new net.Socket();
    socket.setTimeout(timeout_seconds * 1000);

    socket.connect(port, host, () => {
      const response_ms = Date.now() - start;
      socket.destroy();
      resolve({ status: 'UP', http_code: null, response_ms, error_type: null });
    });

    socket.on('timeout', () => {
      socket.destroy();
      resolve({ status: 'FAIL', http_code: null, response_ms: Date.now() - start, error_type: 'timeout' });
    });

    socket.on('error', (err) => {
      const error_type = err.code === 'ECONNREFUSED' ? 'connection'
                       : err.code === 'ENOTFOUND'    ? 'dns' : 'connection';
      resolve({ status: 'FAIL', http_code: null, response_ms: Date.now() - start, error_type });
    });
  });
}

// ── Heartbeat: no active check — overdue is detected by scheduler ─────────────

function heartbeatAttempt() {
  // Heartbeat monitors don't perform an outbound check.
  // The scheduler calls this only when it detects the monitor as overdue.
  return Promise.resolve({ status: 'DOWN', http_code: null, response_ms: null, error_type: 'heartbeat_missed' });
}

// ── Dispatch to correct check type ───────────────────────────────────────────

async function singleAttempt(website) {
  switch (website.type) {
    case 'api':
    case 'http':
      return httpAttempt(website);
    case 'tcp':
      return tcpAttempt(website);
    case 'heartbeat':
      return heartbeatAttempt();
    default:
      return httpAttempt(website);
  }
}

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

// ── Main check (up to 3 attempts) ────────────────────────────────────────────

async function checkWebsite(website) {
  // Heartbeat monitors skip the attempt loop — overdue is determined by scheduler
  if (website.type === 'heartbeat') {
    return heartbeatAttempt();
  }

  // TCP: UP on first success; FAIL confirmed after MAX_ATTEMPTS
  let lastResult;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    lastResult = await singleAttempt(website);
    if (lastResult.status !== 'FAIL') return lastResult;
    if (attempt < MAX_ATTEMPTS) await sleep(RETRY_DELAY_MS);
  }
  return { ...lastResult, status: 'DOWN' };
}

// ── Persist result + incident management ─────────────────────────────────────

async function persistResult(website, result) {
  // Maintenance window check
  const activeWindows = await getActiveMaintenanceWindows(website.id);
  const inMaintenance = isInMaintenanceWindow(activeWindows);

  if (inMaintenance) {
    await pool.query(
      `INSERT INTO check_results
         (website_id, checked_at, status, http_code, response_ms, error_type,
          dns_ms, connect_ms, tls_ms, ttfb_ms)
       VALUES ($1, NOW(), 'MAINTENANCE', $2, $3, $4, $5, $6, $7, $8)`,
      [website.id, result.http_code, result.response_ms, result.error_type,
       result.dns_ms ?? null, result.connect_ms ?? null, result.tls_ms ?? null, result.ttfb_ms ?? null]
    );
    await pool.query(
      `UPDATE websites SET status = 'MAINTENANCE', last_checked_at = NOW() WHERE id = $1`,
      [website.id]
    );
    return;
  }

  const client = await pool.connect();
  let incidentAction = 'none';
  let incident = null;

  try {
    await client.query('BEGIN');

    await client.query(
      `INSERT INTO check_results
         (website_id, checked_at, status, http_code, response_ms, error_type,
          dns_ms, connect_ms, tls_ms, ttfb_ms)
       VALUES ($1, NOW(), $2, $3, $4, $5, $6, $7, $8, $9)`,
      [website.id, result.status, result.http_code, result.response_ms, result.error_type,
       result.dns_ms ?? null, result.connect_ms ?? null, result.tls_ms ?? null, result.ttfb_ms ?? null]
    );

    const prevStatus = website.status;
    await client.query(
      `UPDATE websites SET status = $1, last_checked_at = NOW() WHERE id = $2`,
      [result.status, website.id]
    );

    const existingIncident = await getOpenIncident(website.id, client);
    incidentAction = determineIncidentAction(prevStatus, result.status, !!existingIncident);

    if (incidentAction === 'open') {
      incident = await createIncident(
        website.id,
        { failure_type: result.error_type, http_code: result.http_code },
        client
      );
    } else if (incidentAction === 'resolve') {
      incident = await resolveIncident(existingIncident.id, client);
    }

    await client.query('COMMIT');
  } catch (err) {
    try { await client.query('ROLLBACK'); } catch (_) { /* ignore */ }
    throw err;
  } finally {
    client.release();
  }

  if (incident && incidentAction !== 'none') {
    const alertType = incidentAction === 'open' ? 'failure' : 'recovery';
    sendAlerts(website, incident, alertType, website.user_id).catch((err) =>
      console.error('[checker] Alert dispatch error:', err.message)
    );
  }
}

module.exports.checkWebsite  = checkWebsite;
module.exports.persistResult = persistResult;
