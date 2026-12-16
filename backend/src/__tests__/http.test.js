'use strict';
/**
 * http.test.js — HTTP-level integration tests (Jest + Supertest).
 * No database required — the DB module is mocked before app is loaded.
 *
 * Tests:
 *  - GET  /health                        → 200
 *  - GET  /api/websites  (no token)      → 401
 *  - GET  /api/nonexistent               → 404
 *  - POST /api/auth/signup  (bad body)   → 400 validation error
 *  - GET  /api/heartbeat/:token          → 404 for unknown token
 *  - GET  /api/public/badge/:id.svg      → 404 for unknown id
 *  - POST /api/websites (SSRF: localhost) → 400 or handled safely
 */

// ── Mock the database BEFORE requiring app ───────────────────────────────────
jest.mock('../config/db', () => ({
  query:           jest.fn().mockResolvedValue({ rows: [], rowCount: 0 }),
  testConnection:  jest.fn().mockResolvedValue(true),
}));

// Mock bcrypt (no native module in CI easily)
jest.mock('bcrypt', () => ({
  hash:    jest.fn().mockResolvedValue('$2b$10$hashed'),
  compare: jest.fn().mockResolvedValue(false),
  genSalt: jest.fn().mockResolvedValue('salt'),
}));

// Stub scheduler so it doesn't boot crons
jest.mock('../services/scheduler.service', () => ({
  startScheduler: jest.fn(),
  runDueChecks: jest.fn().mockResolvedValue(undefined),
  runSslChecks: jest.fn().mockResolvedValue(undefined),
}));

// Stub ssl / heartbeat services that try to connect on import
jest.mock('../services/ssl.service', () => ({
  checkSsl: jest.fn(),
  getLatestSslCheck: jest.fn().mockResolvedValue(null),
  getSslDueWebsites: jest.fn().mockResolvedValue([]),
  getSslExpiringSoon: jest.fn().mockResolvedValue([]),
  runSslChecks: jest.fn(),
}));

jest.mock('../services/heartbeat.service', () => ({
  recordHeartbeat:       jest.fn().mockResolvedValue(null),
  checkOverdueHeartbeats: jest.fn().mockResolvedValue(undefined),
}));

const request = require('supertest');
const app     = require('../app');

// ── Helpers ───────────────────────────────────────────────────────────────────

describe('GET /health', () => {
  it('returns 200 with status ok', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });
});

describe('Protected routes without token', () => {
  const PROTECTED = [
    ['GET',    '/api/websites'],
    ['GET',    '/api/dashboard/summary'],
    ['GET',    '/api/incidents'],
    ['GET',    '/api/notifications'],
    ['GET',    '/api/api-keys'],
    ['GET',    '/api/me'],
  ];

  test.each(PROTECTED)('%s %s → 401', async (method, path) => {
    const res = await request(app)[method.toLowerCase()](path);
    expect(res.status).toBe(401);
  });
});

describe('Unknown route', () => {
  it('GET /api/nonexistent → 404 JSON', async () => {
    const res = await request(app).get('/api/nonexistent-route-xyz');
    expect(res.status).toBe(404);
  });
});

describe('POST /api/auth/signup — validation', () => {
  beforeEach(() => {
    // Ensure DB query for "email exists?" returns empty
    const { query } = require('../config/db');
    query.mockResolvedValue({ rows: [], rowCount: 0 });
  });

  it('missing email → 400', async () => {
    const res = await request(app)
      .post('/api/auth/signup')
      .send({ password: 'ValidPass1!' });
    expect(res.status).toBe(400);
  });

  it('missing password → 400', async () => {
    const res = await request(app)
      .post('/api/auth/signup')
      .send({ email: 'test@example.com' });
    expect(res.status).toBe(400);
  });

  it('invalid email format → 400', async () => {
    const res = await request(app)
      .post('/api/auth/signup')
      .send({ name: 'Test', email: 'not-an-email', password: 'ValidPass1!' });
    expect(res.status).toBe(400);
  });

  it('short password → 400', async () => {
    const res = await request(app)
      .post('/api/auth/signup')
      .send({ name: 'Test', email: 'test@example.com', password: '123' });
    expect(res.status).toBe(400);
  });
});

describe('GET /api/heartbeat/:token — unknown token', () => {
  it('→ 404 with no details', async () => {
    const { recordHeartbeat } = require('../services/heartbeat.service');
    // Simulate "not found" by returning null (controller checks this)
    recordHeartbeat.mockResolvedValueOnce(null);

    const res = await request(app).get('/api/heartbeat/unknowntoken123');
    expect(res.status).toBe(404);
    // Must not leak token or database details
    expect(JSON.stringify(res.body)).not.toContain('unknowntoken123');
  });
});

describe('GET /api/public/badge/:id.svg — unknown id', () => {
  it('→ 404 for private/unknown website', async () => {
    const { query } = require('../config/db');
    // No matching public website
    query.mockResolvedValueOnce({ rows: [], rowCount: 0 });

    const res = await request(app).get('/api/public/badge/9999999.svg');
    expect(res.status).toBe(404);
  });
});

describe('SSRF protection — POST /api/websites', () => {
  // These tests confirm SSRF-blocked URLs are rejected.
  // Without a valid JWT the request is rejected at 401 first.
  // We test the rejection path by checking we never get 2xx.
  it('http://localhost URL → not 2xx (blocked by auth or SSRF)', async () => {
    const res = await request(app)
      .post('/api/websites')
      .send({ name: 'test', url: 'http://localhost', type: 'http' });
    expect(res.status).not.toBe(201);
    expect(res.status).not.toBe(200);
  });

  it('http://192.168.1.1 URL → not 2xx', async () => {
    const res = await request(app)
      .post('/api/websites')
      .send({ name: 'test', url: 'http://192.168.1.1', type: 'http' });
    expect(res.status).not.toBe(201);
    expect(res.status).not.toBe(200);
  });

  it('TCP localhost with valid JWT → 400 SSRF_BLOCKED', async () => {
    const { query } = require('../config/db');
    const { signAccessToken } = require('../services/token.service');
    const token = signAccessToken(1);
    query.mockResolvedValueOnce({ rows: [{ cnt: '0' }], rowCount: 1 });

    const res = await request(app)
      .post('/api/websites')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'tcp-local', type: 'tcp', host: '127.0.0.1', port: 5432, interval_minutes: 5 });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('SSRF_BLOCKED');
  });
});

describe('Production hardening — proxy, param validation, and x-api-key read-only', () => {
  it('handles X-Forwarded-For behind Render proxy cleanly', async () => {
    const res = await request(app)
      .get('/api/unknown-proxy-check')
      .set('X-Forwarded-For', '203.0.113.10');
    expect(res.status).toBe(404);
  });

  it('non-numeric :id returns 400 instead of Postgres 500', async () => {
    const { signAccessToken } = require('../services/token.service');
    const token = signAccessToken(1);

    const res = await request(app)
      .get('/api/websites/not-an-id')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('x-api-key allows GET /api/websites and /api/dashboard/summary', async () => {
    const { query } = require('../config/db');
    query
      .mockResolvedValueOnce({ rows: [{ user_id: 1 }], rowCount: 1 }) // verifyApiKey
      .mockResolvedValueOnce({ rows: [], rowCount: 0 });              // listWebsites

    const resList = await request(app)
      .get('/api/websites')
      .set('x-api-key', 'wm_valid_test_key_1234567890');
    expect(resList.status).toBe(200);

    query
      .mockResolvedValueOnce({ rows: [{ user_id: 1 }], rowCount: 1 }) // verifyApiKey
      .mockResolvedValueOnce({ rows: [{ total: '0', up: '0', down: '0', degraded: '0', pending: '0' }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [{ total_checks: '0', good_checks: '0', avg_response_ms: null }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [{ open_incidents: '0' }], rowCount: 1 });

    const resSummary = await request(app)
      .get('/api/dashboard/summary')
      .set('x-api-key', 'wm_valid_test_key_1234567890');
    expect(resSummary.status).toBe(200);
  });

  it('x-api-key cannot write (403 READ_ONLY) or manage /api/api-keys (401)', async () => {
    const { query } = require('../config/db');
    query.mockResolvedValueOnce({ rows: [{ user_id: 1 }], rowCount: 1 });

    const resWrite = await request(app)
      .post('/api/websites')
      .set('x-api-key', 'wm_valid_test_key_1234567890')
      .send({ name: 'test', url: 'https://example.com', interval_minutes: 5 });
    expect(resWrite.status).toBe(403);
    expect(resWrite.body.error.code).toBe('READ_ONLY');

    const resKeys = await request(app)
      .get('/api/api-keys')
      .set('x-api-key', 'wm_valid_test_key_1234567890');
    expect(resKeys.status).toBe(401);
  });

  it('PUT /api/notification-channels/:id accepts boolean is_enabled false', async () => {
    const { query } = require('../config/db');
    const { signAccessToken } = require('../services/token.service');
    const token = signAccessToken(1);

    query
      .mockResolvedValueOnce({
        rows: [{ id: 5, user_id: 1, type: 'discord', target: 'https://discord.com/api/webhooks/1234/abcd', is_enabled: true }],
        rowCount: 1,
      })
      .mockResolvedValueOnce({
        rows: [{ id: 5, user_id: 1, type: 'discord', target: 'https://discord.com/api/webhooks/1234/abcd', is_enabled: false }],
        rowCount: 1,
      });

    const res = await request(app)
      .put('/api/notification-channels/5')
      .set('Authorization', `Bearer ${token}`)
      .send({ is_enabled: false });
    expect(res.status).toBe(200);
    expect(res.body.channel.is_enabled).toBe(false);
  });
});
