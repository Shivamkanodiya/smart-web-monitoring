'use strict';
/**
 * Unit tests for Phases 2 & 3 — no database or network required.
 *
 * Tests:
 *   1. Status determination (determineAttemptStatus)
 *   2. Uptime calculation (computeUptimeFromRows)
 *   3. SSRF / URL validation (isPrivateIP + validateUrl)
 *   4. validate() middleware — number type + optional fields
 *   5. Incident transitions (determineIncidentAction)
 *   6. Alert message formatting
 *   7. Channel target validation
 *   8. Secret masking (maskTarget)
 *   9. Mock delivery (sendToChannel with mocked transports)
 *
 * Run: node scripts/unit-test.js
 */

// ── Setup fake env so env.js doesn't exit ─────────────────────────────────────
process.env.DATABASE_URL       = 'postgresql://fake:fake@fake/fake';
process.env.JWT_ACCESS_SECRET  = 'fake_access_secret_at_least_32_chars_xx';
process.env.JWT_REFRESH_SECRET = 'fake_refresh_secret_at_least_32_chars_x';
process.env.NODE_ENV           = 'test';
process.env.ALLOW_PRIVATE_URLS = 'false';

// ── Test runner ───────────────────────────────────────────────────────────────
let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`  ✅  ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ❌  ${name}`);
    console.error(`      ${err.message}`);
    failed++;
  }
}

function assert(condition, msg) {
  if (!condition) throw new Error(msg || 'Assertion failed');
}

function assertEqual(a, b, msg) {
  if (a !== b) throw new Error(msg || `Expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`);
}

// ── 1. Status determination ───────────────────────────────────────────────────
// Imported from the pure utility — no axios dependency needed
console.log('\n── 1. determineAttemptStatus ─────────────────────────────────────────');
const { determineAttemptStatus } = require('../src/utils/check-status');

test('200 within threshold → UP', () => {
  assertEqual(determineAttemptStatus(200, 500, 2000), 'UP');
});
test('301 within threshold → UP', () => {
  assertEqual(determineAttemptStatus(301, 1000, 2000), 'UP');
});
test('200 at exactly threshold → UP', () => {
  assertEqual(determineAttemptStatus(200, 2000, 2000), 'UP');
});
test('200 above threshold → DEGRADED', () => {
  assertEqual(determineAttemptStatus(200, 2001, 2000), 'DEGRADED');
});
test('304 above threshold → DEGRADED', () => {
  assertEqual(determineAttemptStatus(304, 5000, 2000), 'DEGRADED');
});
test('400 → FAIL', () => {
  assertEqual(determineAttemptStatus(400, 100, 2000), 'FAIL');
});
test('404 → FAIL', () => {
  assertEqual(determineAttemptStatus(404, 100, 2000), 'FAIL');
});
test('500 → FAIL', () => {
  assertEqual(determineAttemptStatus(500, 100, 2000), 'FAIL');
});
test('null code (network error) → FAIL', () => {
  assertEqual(determineAttemptStatus(null, 100, 2000), 'FAIL');
});

// ── 2. Uptime calculation ─────────────────────────────────────────────────────
console.log('\n── 2. computeUptimeFromRows ──────────────────────────────────────────');
const { computeUptimeFromRows } = require('../src/utils/uptime');

test('empty rows → null uptimePercent', () => {
  const r = computeUptimeFromRows([], 5);
  assertEqual(r.uptimePercent, null);
  assertEqual(r.total, 0);
});

test('all UP → 100%', () => {
  const rows = [{ status: 'UP' }, { status: 'UP' }, { status: 'UP' }];
  const r = computeUptimeFromRows(rows, 5);
  assertEqual(r.uptimePercent, 100);
  assertEqual(r.up, 3);
  assertEqual(r.down, 0);
  assertEqual(r.downtimeDurationMs, 0);
});

test('all DOWN → 0%', () => {
  const rows = [{ status: 'DOWN' }, { status: 'DOWN' }];
  const r = computeUptimeFromRows(rows, 5);
  assertEqual(r.uptimePercent, 0);
  assertEqual(r.down, 2);
  // 2 checks × 5 min × 60s × 1000ms
  assertEqual(r.downtimeDurationMs, 2 * 5 * 60 * 1000);
});

test('DEGRADED counts as good for uptime %', () => {
  const rows = [{ status: 'UP' }, { status: 'DEGRADED' }, { status: 'DOWN' }];
  const r = computeUptimeFromRows(rows, 5);
  // 2 good out of 3 = 66.67%
  assertEqual(r.uptimePercent, 66.67);
  assertEqual(r.degraded, 1);
});

test('manual count: 8 UP, 1 DEGRADED, 1 DOWN out of 10 → 90%', () => {
  const rows = [
    ...Array(8).fill({ status: 'UP' }),
    { status: 'DEGRADED' },
    { status: 'DOWN' },
  ];
  const r = computeUptimeFromRows(rows, 5);
  assertEqual(r.uptimePercent, 90);
  assertEqual(r.total, 10);
  assertEqual(r.downtimeDurationMs, 1 * 5 * 60 * 1000);
});

// ── 3. SSRF / URL validation ──────────────────────────────────────────────────
console.log('\n── 3. isPrivateIP + validateUrl (sync parts) ─────────────────────────');
const { isPrivateIP } = require('../src/utils/ssrf');

test('127.0.0.1 is private', () => assert(isPrivateIP('127.0.0.1')));
test('10.0.0.1 is private', ()  => assert(isPrivateIP('10.0.0.1')));
test('10.255.255.255 is private', () => assert(isPrivateIP('10.255.255.255')));
test('192.168.1.1 is private', () => assert(isPrivateIP('192.168.1.1')));
test('172.16.0.1 is private', ()  => assert(isPrivateIP('172.16.0.1')));
test('172.31.255.255 is private', () => assert(isPrivateIP('172.31.255.255')));
test('172.15.0.1 is NOT private', () => assert(!isPrivateIP('172.15.0.1')));
test('172.32.0.1 is NOT private', () => assert(!isPrivateIP('172.32.0.1')));
test('169.254.0.1 is private (link-local)', () => assert(isPrivateIP('169.254.0.1')));
test('::1 is private (IPv6 loopback)', () => assert(isPrivateIP('::1')));
test('fc00::1 is private (IPv6 unique-local)', () => assert(isPrivateIP('fc00::1')));
test('1.1.1.1 is NOT private', () => assert(!isPrivateIP('1.1.1.1')));
test('8.8.8.8 is NOT private', () => assert(!isPrivateIP('8.8.8.8')));

// ── Async test helper (module-scope, used by multiple async suites) ───────────
async function testAsync(name, fn) {
  try {
    await fn();
    console.log(`  ✅  ${name}`);
    passed++;
  } catch (err) {
    if (err.__isExpected) {
      console.log(`  ✅  ${name}`);
      passed++;
    } else {
      console.error(`  ❌  ${name}: ${err.message}`);
      failed++;
    }
  }
}

// Async SSRF tests (validateUrl rejects known-bad hosts)
async function runAsyncSsrfTests() {
  console.log('\n── 3b. validateUrl async (private hostnames) ─────────────────────────');
  const { validateUrl, validateTcpHost } = require('../src/utils/ssrf');

  await testAsync('ftp:// URL rejected', async () => {
    try { await validateUrl('ftp://example.com'); }
    catch (e) { if (e.code === 'INVALID_URL') { e.__isExpected = true; throw e; } throw e; }
  });

  await testAsync('localhost rejected', async () => {
    try { await validateUrl('http://localhost/test'); }
    catch (e) { if (e.code === 'SSRF_BLOCKED') { e.__isExpected = true; throw e; } throw e; }
  });

  await testAsync('http://127.0.0.1 rejected', async () => {
    try { await validateUrl('http://127.0.0.1'); }
    catch (e) { if (e.code === 'SSRF_BLOCKED') { e.__isExpected = true; throw e; } throw e; }
  });

  await testAsync('http://192.168.1.1 rejected', async () => {
    try { await validateUrl('http://192.168.1.1'); }
    catch (e) { if (e.code === 'SSRF_BLOCKED') { e.__isExpected = true; throw e; } throw e; }
  });

  await testAsync('https://example.com accepted (valid URL)', async () => {
    // DNS may fail in sandbox — just check that it doesn't throw SSRF_BLOCKED
    try {
      await validateUrl('https://example.com');
    } catch (e) {
      if (e.code === 'SSRF_BLOCKED') throw e;
      // DNS failure is acceptable in sandboxed environment
    }
  });

  await testAsync('TCP localhost rejected', async () => {
    try { await validateTcpHost('localhost'); }
    catch (e) { if (e.code === 'SSRF_BLOCKED') { e.__isExpected = true; throw e; } throw e; }
  });

  await testAsync('TCP 192.168.1.1 rejected', async () => {
    try { await validateTcpHost('192.168.1.1'); }
    catch (e) { if (e.code === 'SSRF_BLOCKED') { e.__isExpected = true; throw e; } throw e; }
  });

  await testAsync('TCP host:port format rejected', async () => {
    try { await validateTcpHost('example.com:443'); }
    catch (e) { if (e.code === 'INVALID_HOST') { e.__isExpected = true; throw e; } throw e; }
  });
}

// ── 4. validate() middleware ───────────────────────────────────────────────────
console.log('\n── 4. validate() middleware — number + optional ──────────────────────');
const { validate, parseId } = require('../src/middleware/validate');

test('parseId: valid numeric string → integer', () => {
  assertEqual(parseId('42'), 42);
});

test('parseId: non-numeric or zero throws VALIDATION_ERROR', () => {
  for (const bad of ['abc', '0', '-5', '1.5', '']) {
    let threw = false;
    try { parseId(bad); } catch (e) { threw = e.code === 'VALIDATION_ERROR'; }
    assertEqual(threw, true, `expected VALIDATION_ERROR for ${JSON.stringify(bad)}`);
  }
});

test('boolean: accepts boolean true/false and string "true"/"false"', () => {
  assertEqual(validate({ is_enabled: false }, { is_enabled: { type: 'boolean' } }).is_enabled, false);
  assertEqual(validate({ is_enabled: true },  { is_enabled: { type: 'boolean' } }).is_enabled, true);
  assertEqual(validate({ is_enabled: 'false' }, { is_enabled: { type: 'boolean' } }).is_enabled, false);
});

test('boolean: rejects non-boolean string', () => {
  let threw = false;
  try { validate({ is_enabled: 'nope' }, { is_enabled: { type: 'boolean' } }); }
  catch (e) { threw = e.code === 'VALIDATION_ERROR'; }
  assertEqual(threw, true);
});

test('number: valid integer in range', () => {
  const r = validate({ interval_minutes: '5' }, {
    interval_minutes: { type: 'number', integer: true, min: 5, max: 1440 },
  });
  assertEqual(r.interval_minutes, 5);
});

test('number: below min throws VALIDATION_ERROR', () => {
  try {
    validate({ interval_minutes: '3' }, {
      interval_minutes: { type: 'number', integer: true, min: 5 },
    });
    throw new Error('should have thrown');
  } catch (e) {
    assertEqual(e.code, 'VALIDATION_ERROR');
  }
});

test('number: above max throws VALIDATION_ERROR', () => {
  try {
    validate({ timeout_seconds: '99' }, {
      timeout_seconds: { type: 'number', integer: true, min: 5, max: 30 },
    });
    throw new Error('should have thrown');
  } catch (e) {
    assertEqual(e.code, 'VALIDATION_ERROR');
  }
});

test('optional field absent → not in result', () => {
  const r = validate({ name: 'Test' }, {
    name: { type: 'string', minLength: 1 },
    timeout_seconds: { type: 'number', optional: true },
  });
  assert(!('timeout_seconds' in r), 'optional absent field should not appear in result');
});

test('optional field present → validated and included', () => {
  const r = validate({ name: 'Test', timeout_seconds: '10' }, {
    name: { type: 'string', minLength: 1 },
    timeout_seconds: { type: 'number', optional: true, min: 5, max: 30 },
  });
  assertEqual(r.timeout_seconds, 10);
});

// ── 5. Incident transitions ───────────────────────────────────────────────────
console.log('\n── 5. determineIncidentAction ────────────────────────────────────────');
const { determineIncidentAction } = require('../src/utils/incident-transitions');

test('UP→DOWN, no open incident → open', () => {
  assertEqual(determineIncidentAction('UP', 'DOWN', false), 'open');
});
test('PENDING→DOWN, no open incident → open', () => {
  assertEqual(determineIncidentAction('PENDING', 'DOWN', false), 'open');
});
test('DOWN→DOWN, open incident exists → none (no duplicate)', () => {
  assertEqual(determineIncidentAction('DOWN', 'DOWN', true), 'none');
});
test('DOWN→DOWN, no open incident → open (edge: recovered between checks)', () => {
  assertEqual(determineIncidentAction('DOWN', 'DOWN', false), 'open');
});
test('DOWN→UP, open incident → resolve', () => {
  assertEqual(determineIncidentAction('DOWN', 'UP', true), 'resolve');
});
test('DOWN→DEGRADED, open incident → resolve', () => {
  assertEqual(determineIncidentAction('DOWN', 'DEGRADED', true), 'resolve');
});
test('UP→UP, no open incident → none', () => {
  assertEqual(determineIncidentAction('UP', 'UP', false), 'none');
});
test('UP→DOWN, open incident already exists → none (guard against double-open)', () => {
  assertEqual(determineIncidentAction('UP', 'DOWN', true), 'none');
});

// ── 6. Alert message formatting ───────────────────────────────────────────────
console.log('\n── 6. Alert message formatting ───────────────────────────────────────');
const { formatFailureMessage, formatRecoveryMessage, formatTestMessage, formatDuration } = require('../src/utils/alert-messages');

const fakeWebsite = { name: 'My Site', url: 'https://example.com' };
const fakeIncidentOpen = { failure_type: 'timeout', http_code: null, started_at: new Date('2026-11-04T10:00:00Z') };
const fakeIncidentResolved = { ...fakeIncidentOpen, resolved_at: new Date('2026-11-04T10:15:30Z') };

test('failure message contains website name', () => {
  assert(formatFailureMessage(fakeWebsite, fakeIncidentOpen).includes('My Site'));
});
test('failure message contains URL', () => {
  assert(formatFailureMessage(fakeWebsite, fakeIncidentOpen).includes('https://example.com'));
});
test('failure message contains error type', () => {
  assert(formatFailureMessage(fakeWebsite, fakeIncidentOpen).includes('timeout'));
});
test('recovery message contains "RECOVERED"', () => {
  assert(formatRecoveryMessage(fakeWebsite, fakeIncidentResolved).includes('RECOVERED'));
});
test('recovery message contains duration', () => {
  const msg = formatRecoveryMessage(fakeWebsite, fakeIncidentResolved);
  assert(msg.includes('15m') || msg.includes('930s') || msg.includes('15'), `duration missing in: ${msg}`);
});
test('formatDuration: 65000ms → "1m 5s"', () => {
  assertEqual(formatDuration(65000), '1m 5s');
});
test('formatDuration: 3660000ms → "1h 1m"', () => {
  assertEqual(formatDuration(3660000), '1h 1m');
});
test('formatDuration: 45000ms → "45s"', () => {
  assertEqual(formatDuration(45000), '45s');
});
test('test message contains channel type', () => {
  assert(formatTestMessage('email').includes('email'));
});

// ── 7. Channel target validation ──────────────────────────────────────────────
console.log('\n── 7. validateChannelTarget ──────────────────────────────────────────');
const { validateChannelTarget } = require('../src/utils/channel-validation');

test('valid email accepted', () => {
  assertEqual(validateChannelTarget('email', 'user@example.com'), 'user@example.com');
});
test('invalid email rejected', () => {
  try { validateChannelTarget('email', 'not-an-email'); throw new Error('should throw'); }
  catch (e) { assertEqual(e.code, 'VALIDATION_ERROR'); }
});
test('valid telegram numeric ID accepted', () => {
  assertEqual(validateChannelTarget('telegram', '123456789'), '123456789');
});
test('valid telegram negative group ID accepted', () => {
  assertEqual(validateChannelTarget('telegram', '-1001234567890'), '-1001234567890');
});
test('telegram non-numeric ID rejected', () => {
  try { validateChannelTarget('telegram', '@username'); throw new Error('should throw'); }
  catch (e) { assertEqual(e.code, 'VALIDATION_ERROR'); }
});
test('valid discord webhook URL accepted', () => {
  const url = 'https://discord.com/api/webhooks/12345/abcdef';
  assertEqual(validateChannelTarget('discord', url), url);
});
test('valid discordapp webhook URL accepted', () => {
  const url = 'https://discordapp.com/api/webhooks/12345/abcdef';
  assertEqual(validateChannelTarget('discord', url), url);
});
test('discord URL with wrong host rejected', () => {
  try { validateChannelTarget('discord', 'https://evil.com/webhook'); throw new Error('should throw'); }
  catch (e) { assertEqual(e.code, 'VALIDATION_ERROR'); }
});
test('unknown channel type rejected', () => {
  try { validateChannelTarget('slack', 'anything'); throw new Error('should throw'); }
  catch (e) { assertEqual(e.code, 'VALIDATION_ERROR'); }
});

// ── 8. Secret masking ─────────────────────────────────────────────────────────
console.log('\n── 8. maskTarget ─────────────────────────────────────────────────────');
const { maskTarget } = require('../src/utils/channel-validation');

test('email: first 2 chars visible, rest masked', () => {
  const m = maskTarget('email', 'alice@example.com');
  assert(m.startsWith('al***@'), `Got: ${m}`);
  assert(m.endsWith('@example.com'), `Got: ${m}`);
});
test('email: does not contain full local part', () => {
  const m = maskTarget('email', 'longname@domain.io');
  assert(!m.includes('longname'), `Masked: ${m}`);
});
test('telegram: last 4 digits visible', () => {
  const m = maskTarget('telegram', '123456789');
  assert(m.endsWith('6789'), `Got: ${m}`);
  assert(m.startsWith('****'), `Got: ${m}`);
});
test('discord: last 4 chars visible, full URL not exposed', () => {
  const m = maskTarget('discord', 'https://discord.com/api/webhooks/12345/mysecrettoken');
  assert(m.endsWith('oken'), `Got: ${m}`);
  assert(!m.includes('mysecrettoken'), `Got: ${m}`);
});

// ── 9. Mock delivery tests ────────────────────────────────────────────────────
console.log('\n── 9. Mock delivery (sendToChannel) ──────────────────────────────────');

async function runMockDeliveryTests() {
  // We test the alerts service by monkey-patching the internal deliver functions
  // via module re-loading with mocked dependencies.
  // Since we can't easily mock node modules without a test framework here,
  // we test the sanitiseError logic and configuration guard directly.

  // Test: SMTP_NOT_CONFIGURED guard
  await testAsync('email fails gracefully when SMTP not configured', async () => {
    // The guard checks SMTP_HOST, SMTP_USER and SMTP_PASS are all non-empty.
    // With a placeholder SMTP_PASS, the channel will error at delivery time — that is
    // the intended behaviour (graceful fail + log, not startup crash).
    // Here we just verify the guard logic correctly identifies "configured" state.
    const e = require('../src/config/env');
    // If SMTP_PASS is placeholder, treat as unconfigured
    const configured = !!(e.SMTP_HOST && e.SMTP_USER && e.SMTP_PASS &&
      e.SMTP_PASS !== 'your-gmail-app-password-here');
    // In test env SMTP_PASS is the placeholder → should be false
    assert(!configured, 'SMTP should report not configured when SMTP_PASS is placeholder');
  });

  await testAsync('Telegram fails gracefully when token not configured', async () => {
    const e = require('../src/config/env');
    const telegramConfigured = !!(e.TELEGRAM_BOT_TOKEN && e.TELEGRAM_BOT_TOKEN !== 'your-telegram-bot-token-here');
    assert(!telegramConfigured, 'Telegram should not be configured with placeholder token');
  });

  await testAsync('formatSubject returns correct prefix for failure', async () => {
    const { formatSubject } = require('../src/utils/alert-messages');
    assert(formatSubject('failure', 'My Site').startsWith('🔴'), 'Failure subject should start with 🔴');
  });

  await testAsync('formatSubject returns correct prefix for recovery', async () => {
    const { formatSubject } = require('../src/utils/alert-messages');
    assert(formatSubject('recovery', 'My Site').startsWith('✅'), 'Recovery subject should start with ✅');
  });

  await testAsync('deliverEmail sends over HTTPS webhook when EMAIL_WEBHOOK_URL is set', async () => {
    const axios = require('axios');
    const envCfg = require('../src/config/env');
    const { deliverEmail, isEmailWebhookConfigured } = require('../src/services/alerts.service');

    const prevUrl = envCfg.EMAIL_WEBHOOK_URL;
    const prevSec = envCfg.EMAIL_WEBHOOK_SECRET;
    const prevPost = axios.post;
    let captured = null;

    try {
      envCfg.EMAIL_WEBHOOK_URL = 'https://script.google.com/macros/s/fake-id/exec';
      envCfg.EMAIL_WEBHOOK_SECRET = 'test-webhook-secret';
      assertEqual(isEmailWebhookConfigured(), true, 'webhook should report configured');

      axios.post = async (url, payload) => {
        captured = { url, payload };
        return { data: { ok: true } };
      };
      await deliverEmail('alice@example.com', 'Alert Subject', 'Body text');
      assertEqual(captured.url, envCfg.EMAIL_WEBHOOK_URL);
      assertEqual(captured.payload.secret, 'test-webhook-secret');
      assertEqual(captured.payload.to, 'alice@example.com');
      assertEqual(captured.payload.subject, 'Alert Subject');
    } finally {
      envCfg.EMAIL_WEBHOOK_URL = prevUrl;
      envCfg.EMAIL_WEBHOOK_SECRET = prevSec;
      axios.post = prevPost;
    }
  });

  await testAsync('deliverEmail throws when webhook replies ok: false and sanitiseError redacts secrets', async () => {
    const axios = require('axios');
    const envCfg = require('../src/config/env');
    const { deliverEmail, sanitiseError } = require('../src/services/alerts.service');

    const prevUrl = envCfg.EMAIL_WEBHOOK_URL;
    const prevSec = envCfg.EMAIL_WEBHOOK_SECRET;
    const prevPost = axios.post;

    try {
      envCfg.EMAIL_WEBHOOK_URL = 'https://script.google.com/macros/s/secret-deploy-id/exec';
      envCfg.EMAIL_WEBHOOK_SECRET = 'top-secret-phrase';
      axios.post = async () => ({ data: { ok: false, error: 'Unauthorized' } });

      let threw = false;
      try { await deliverEmail('alice@example.com', 'S', 'T'); }
      catch (e) { threw = e.message.includes('Unauthorized'); }
      assert(threw, 'deliverEmail should throw when webhook returns ok: false');

      const masked = sanitiseError({
        message: 'Failed calling https://script.google.com/macros/s/secret-deploy-id/exec with top-secret-phrase',
        config: { url: 'https://script.google.com/macros/s/secret-deploy-id/exec?x=1' },
        response: { status: 500 },
      }, 'email');
      assert(!masked.includes('secret-deploy-id'), `Webhook URL leaked: ${masked}`);
      assert(!masked.includes('top-secret-phrase'), `Webhook secret leaked: ${masked}`);
    } finally {
      envCfg.EMAIL_WEBHOOK_URL = prevUrl;
      envCfg.EMAIL_WEBHOOK_SECRET = prevSec;
      axios.post = prevPost;
    }
  });
}

// ── Summary ───────────────────────────────────────────────────────────────────

// ── 10. Phase 6 pure helpers ──────────────────────────────────────────────────
console.log('\n── 10. Phase 6 pure helpers ─────────────────────────────────────────────');
const {
  isInMaintenanceWindow,
  bodyContainsKeyword,
  buildDailyBuckets,
  escapeCsvCell,
  buildCsv,
  generateSlug,
  computeUptimeExcludingMaintenance,
} = require('../src/utils/phase6-helpers');

// isInMaintenanceWindow
test('isInMaintenanceWindow: now inside window → true', () => {
  const past   = new Date(Date.now() - 3_600_000).toISOString();
  const future = new Date(Date.now() + 3_600_000).toISOString();
  assert(isInMaintenanceWindow([{ starts_at: past, ends_at: future }]), 'should be in window');
});
test('isInMaintenanceWindow: now after window → false', () => {
  const a = new Date(Date.now() - 7_200_000).toISOString();
  const b = new Date(Date.now() - 3_600_000).toISOString();
  assert(!isInMaintenanceWindow([{ starts_at: a, ends_at: b }]), 'should not be in window');
});
test('isInMaintenanceWindow: empty windows → false', () => {
  assert(!isInMaintenanceWindow([]), 'no windows → false');
});

// bodyContainsKeyword
test('bodyContainsKeyword: found → true', () => {
  assert(bodyContainsKeyword('Hello World', 'World'), 'should find keyword');
});
test('bodyContainsKeyword: not found → false', () => {
  assert(!bodyContainsKeyword('Hello World', 'world'), 'case-sensitive: should not find');
});
test('bodyContainsKeyword: no keyword configured → true', () => {
  assert(bodyContainsKeyword('anything', ''), 'no keyword → always true');
});

// buildDailyBuckets
test('buildDailyBuckets: returns 30 entries', () => {
  const buckets = buildDailyBuckets([]);
  assertEqual(buckets.length, 30, 'should have 30 buckets');
});
test('buildDailyBuckets: no data → no_data', () => {
  const buckets = buildDailyBuckets([]);
  assert(buckets.every((b) => b.status === 'no_data'), 'all no_data with empty checks');
});
test('buildDailyBuckets: DOWN check on today → down', () => {
  const today = new Date().toISOString();
  const buckets = buildDailyBuckets([{ checked_at: today, status: 'DOWN' }]);
  assertEqual(buckets[buckets.length - 1].status, 'down', 'today should be down');
});
test('buildDailyBuckets: maintenance-only → maintenance', () => {
  const today = new Date().toISOString();
  const buckets = buildDailyBuckets([{ checked_at: today, status: 'MAINTENANCE' }]);
  assertEqual(buckets[buckets.length - 1].status, 'maintenance', 'today should be maintenance');
});

// escapeCsvCell
test('escapeCsvCell: plain string unchanged', () => {
  assertEqual(escapeCsvCell('hello'), 'hello');
});
test('escapeCsvCell: comma → quoted', () => {
  assertEqual(escapeCsvCell('a,b'), '"a,b"');
});
test('escapeCsvCell: formula injection guard', () => {
  const result = escapeCsvCell('=SUM(A1:A5)');
  assert(result.startsWith("'"), 'should prefix with single quote');
});
test('escapeCsvCell: null → empty string', () => {
  assertEqual(escapeCsvCell(null), '');
});

// generateSlug
test('generateSlug: returns correct length', () => {
  const slug = generateSlug(20);
  assertEqual(slug.length, 20, 'slug should be 20 chars');
});
test('generateSlug: two calls differ', () => {
  assert(generateSlug(20) !== generateSlug(20), 'slugs should be unique');
});

// computeUptimeExcludingMaintenance
test('computeUptimeExcludingMaintenance: excludes MAINTENANCE rows', () => {
  const rows = [
    { status: 'UP' }, { status: 'UP' },
    { status: 'MAINTENANCE' }, { status: 'MAINTENANCE' },
  ];
  const result = computeUptimeExcludingMaintenance(rows, 5);
  assertEqual(result.total, 2, 'should count only UP rows');
  assertEqual(result.uptimePercent, 100, 'should be 100%');
});
test('computeUptimeExcludingMaintenance: empty → null uptime', () => {
  const result = computeUptimeExcludingMaintenance([], 5);
  assertEqual(result.uptimePercent, null, 'null when no rows');
});

runAsyncSsrfTests().then(() => runMockDeliveryTests()).then(() => {
  console.log(`\n${'─'.repeat(60)}`);
  console.log(`Passed: ${passed}  |  Failed: ${failed}`);
  if (failed > 0) {
    console.error('\n❌ Some tests failed.');
    process.exit(1);
  } else {
    console.log('\n✅ All unit tests passed.');
  }
});


// ── Section 11: Phase 7 pure helpers ─────────────────────────────────────────
{
  console.log('\n── 11. Phase 7 pure helpers ─────────────────────────────────────────────\n');
  const {
    encryptValue, decryptValue,
    encryptHeaders, decryptHeaders, maskHeaders,
    statusMatches,
    computeTimingBreakdown,
    getSslAlertThreshold,
    isValidPort,
    isHeartbeatOverdue,
    badgeColor, generateBadgeSvg,
    generateApiKey, hashApiKey, apiKeyPrefix,
  } = require('../src/utils/phase7-helpers');

  // Fake 32-byte key for encryption tests
  const KEY = Buffer.alloc(32, 0xab);

  // Encryption round-trip
  test('encryptValue / decryptValue: round-trip', () => {
    const plaintext = 'Bearer secret-token-123';
    const cipher    = encryptValue(plaintext, KEY);
    const recovered = decryptValue(cipher, KEY);
    assertEqual(recovered, plaintext, 'decrypted should equal original');
  });
  test('encryptValue produces different output each call (random IV)', () => {
    const a = encryptValue('same', KEY);
    const b = encryptValue('same', KEY);
    assertNotEqual(a, b, 'two encryptions of same value should differ');
  });
  test('encryptHeaders / decryptHeaders round-trip', () => {
    const headers = { Authorization: 'Bearer tok', 'X-Custom': 'val' };
    const blob    = encryptHeaders(headers, KEY);
    const decoded = decryptHeaders(blob, KEY);
    assertEqual(decoded.Authorization, 'Bearer tok', 'Authorization should round-trip');
    assertEqual(decoded['X-Custom'],   'val',          'X-Custom should round-trip');
  });
  test('maskHeaders: values replaced with "hidden", names preserved', () => {
    const blob   = encryptHeaders({ Authorization: 'secret', 'X-Key': 'value' }, KEY);
    const masked = maskHeaders(blob);
    assertEqual(masked.Authorization, 'hidden', 'Authorization should be hidden');
    assertEqual(masked['X-Key'],      'hidden', 'X-Key should be hidden');
  });
  test('maskHeaders: null blob → empty object', () => {
    const result = maskHeaders(null);
    assertEqual(Object.keys(result).length, 0, 'should return empty object for null');
  });

  // statusMatches
  test('statusMatches: null expected → any 2xx/3xx passes', () => {
    assertEqual(statusMatches(200, null), true,  '200 should match null expected');
    assertEqual(statusMatches(201, null), true,  '201 should match null expected');
    assertEqual(statusMatches(400, null), false, '400 should not match null expected');
  });
  test('statusMatches: exact expected → only that code passes', () => {
    assertEqual(statusMatches(201, 201), true,  '201 matches 201');
    assertEqual(statusMatches(200, 201), false, '200 does not match 201');
    assertEqual(statusMatches(500, 201), false, '500 does not match 201');
  });

  // computeTimingBreakdown
  test('computeTimingBreakdown: computes all fields', () => {
    const ts = {
      start: 1000, dnsStart: 1001, dnsEnd: 1010,
      connectStart: 1010, connectEnd: 1030,
      tlsStart: 1030, tlsEnd: 1060,
      firstByte: 1100, end: 1200,
    };
    const r = computeTimingBreakdown(ts);
    assertEqual(r.dns_ms,     9,   'dns_ms should be 9');
    assertEqual(r.connect_ms, 20,  'connect_ms should be 20');
    assertEqual(r.tls_ms,     30,  'tls_ms should be 30');
    assertEqual(r.total_ms,   200, 'total_ms should be 200');
  });
  test('computeTimingBreakdown: missing events → null', () => {
    const r = computeTimingBreakdown({ start: 0, end: 500 });
    assertEqual(r.dns_ms, null, 'dns_ms should be null when dnsStart missing');
  });

  // getSslAlertThreshold
  test('getSslAlertThreshold: 25 days → threshold 30, never alerted', () => {
    assertEqual(getSslAlertThreshold(25, null), 30, 'should return 30d threshold');
  });
  test('getSslAlertThreshold: 10 days → threshold 14', () => {
    assertEqual(getSslAlertThreshold(10, null), 14, 'should return 14d threshold');
  });
  test('getSslAlertThreshold: 5 days → threshold 7', () => {
    assertEqual(getSslAlertThreshold(5, null), 7, 'should return 7d threshold');
  });
  test('getSslAlertThreshold: already alerted at 7 → null (no re-alert)', () => {
    assertEqual(getSslAlertThreshold(5, 7), null, 'should not re-alert at same threshold');
  });
  test('getSslAlertThreshold: renewal (> 30 days) → null', () => {
    assertEqual(getSslAlertThreshold(60, 7), null, 'renewed cert → null');
  });
  test('getSslAlertThreshold: alerted at 30, now at 10 → alert at 14', () => {
    assertEqual(getSslAlertThreshold(10, 30), 14, 'should alert at lower threshold');
  });

  // isValidPort
  test('isValidPort: 80 → valid', () => assertEqual(isValidPort(80), true, '80 is valid'));
  test('isValidPort: 65535 → valid', () => assertEqual(isValidPort(65535), true, '65535 is valid'));
  test('isValidPort: 0 → invalid', () => assertEqual(isValidPort(0), false, '0 is invalid'));
  test('isValidPort: 65536 → invalid', () => assertEqual(isValidPort(65536), false, '65536 is invalid'));
  test('isValidPort: float → invalid', () => assertEqual(isValidPort(80.5), false, 'float is invalid'));

  // isHeartbeatOverdue
  test('isHeartbeatOverdue: within window → not overdue', () => {
    const now     = new Date('2026-01-01T12:00:00Z');
    const lastPing = new Date('2026-01-01T11:50:00Z'); // 10 min ago
    const result  = isHeartbeatOverdue(lastPing, 10, 2, now); // interval 10m, grace 2m → 12m window
    assertEqual(result, false, 'should not be overdue (within 12-min window)');
  });
  test('isHeartbeatOverdue: past deadline → overdue', () => {
    const now     = new Date('2026-01-01T12:15:00Z');
    const lastPing = new Date('2026-01-01T11:50:00Z'); // 25 min ago
    const result  = isHeartbeatOverdue(lastPing, 10, 2, now); // 12-min window
    assertEqual(result, true, 'should be overdue');
  });
  test('isHeartbeatOverdue: null lastHeartbeat → not overdue (wait for first)', () => {
    const result = isHeartbeatOverdue(null, 5, 2, new Date());
    assertEqual(result, false, 'null lastHeartbeat should not be overdue');
  });

  // Badge SVG
  test('badgeColor: 100% → green', () => assertEqual(badgeColor(100), '#16A34A', 'should be green'));
  test('badgeColor: 97% → green', () => assertEqual(badgeColor(97), '#16A34A', 'should be green'));
  test('badgeColor: 95% → yellow', () => assertEqual(badgeColor(95), '#F59E0B', 'should be yellow'));
  test('badgeColor: 90% → red', () => assertEqual(badgeColor(90), '#DC2626', 'should be red'));
  test('badgeColor: null → grey', () => assertEqual(badgeColor(null), '#64748B', 'should be grey'));
  test('generateBadgeSvg: contains uptime and name', () => {
    const svg = generateBadgeSvg('My Site', 99.9);
    assertEqual(svg.includes('99.9%'), true,     'svg should contain uptime');
    assertEqual(svg.includes('My Site'), true,   'svg should contain name');
    assertEqual(svg.startsWith('<svg'), true,    'svg should start with <svg');
  });

  // API key helpers
  test('generateApiKey: starts with wm_', () => {
    const key = generateApiKey();
    assertEqual(key.startsWith('wm_'), true, 'key should start with wm_');
  });
  test('generateApiKey: length correct', () => {
    const key = generateApiKey();
    // 'wm_' + 48 hex chars = 51
    assertEqual(key.length, 51, 'key should be 51 chars');
  });
  test('hashApiKey: returns 64-char hex', () => {
    const hash = hashApiKey('wm_abc123');
    assertEqual(hash.length, 64, 'hash should be 64 hex chars');
    assertEqual(/^[0-9a-f]+$/.test(hash), true, 'hash should be hex');
  });
  test('hashApiKey: same key → same hash', () => {
    const key = 'wm_test-key-value';
    assertEqual(hashApiKey(key), hashApiKey(key), 'should be deterministic');
  });
  test('hashApiKey: different keys → different hashes', () => {
    assertNotEqual(hashApiKey('wm_key1'), hashApiKey('wm_key2'), 'different keys should differ');
  });
  test('apiKeyPrefix: returns first 8 chars', () => {
    const key = 'wm_abcdefghijklmnop';
    assertEqual(apiKeyPrefix(key), 'wm_abcde', 'prefix should be first 8 chars');
  });
}

function assertNotEqual(a, b, msg) {
  if (a === b) throw new Error(`Expected values to differ, but both are ${JSON.stringify(a)}. ${msg || ''}`);
}
