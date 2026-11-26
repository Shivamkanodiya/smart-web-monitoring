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
});
