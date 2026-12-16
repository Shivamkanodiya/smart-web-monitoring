'use strict';
/**
 * jest.setup.js — Set required environment variables for tests.
 * Uses placeholder values so the env loader doesn't exit.
 * No real database or secrets are needed.
 */

// These are placeholder values only — no real credentials.
process.env.DATABASE_URL       = 'postgresql://test:test@localhost:5432/test';
process.env.JWT_ACCESS_SECRET  = 'test-access-secret-at-least-32-chars-long';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-at-least-32-chars-long';
process.env.NODE_ENV           = 'test';
process.env.ALLOW_PRIVATE_URLS = 'false';
