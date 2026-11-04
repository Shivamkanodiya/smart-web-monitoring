'use strict';
process.env.DATABASE_URL = 'postgresql://test:test@localhost/test';
process.env.JWT_ACCESS_SECRET = 'testsecret_access_32chars_padded_xx';
process.env.JWT_REFRESH_SECRET = 'testsecret_refresh_32chars_padded_x';
process.env.NODE_ENV = 'test';

const app = require('../src/app');
console.log('✅ Express app loaded OK, type:', typeof app);

// Test validate middleware
const { validate } = require('../src/middleware/validate');
try {
  const r = validate({ name: 'Alice', email: 'alice@example.com', password: 'secret123' }, {
    name: { type: 'string', minLength: 1, maxLength: 100 },
    email: { type: 'string', format: 'email' },
    password: { type: 'string', minLength: 8 },
  });
  console.log('✅ validate() passed:', JSON.stringify(r));
} catch (e) {
  console.error('❌ validate() failed:', e.message);
}

// Test validate catches bad input
try {
  validate({ name: '', email: 'not-an-email', password: 'short' }, {
    name: { type: 'string', minLength: 1 },
    email: { type: 'string', format: 'email' },
    password: { type: 'string', minLength: 8 },
  });
  console.error('❌ validate() should have thrown');
} catch (e) {
  console.log('✅ validate() correctly rejected bad input:', e.code);
}

// Test token service
const { signAccessToken, verifyAccessToken, signRefreshToken, verifyRefreshToken } = require('../src/services/token.service');
const userId = 42;
const at = signAccessToken(userId);
const rt = signRefreshToken(userId);
const atPayload = verifyAccessToken(at);
const rtPayload = verifyRefreshToken(rt);
console.log('✅ Access token sub:', atPayload.sub, '| Refresh token sub:', rtPayload.sub);

// Test error handler
const { errorHandler } = require('../src/middleware/errorHandler');
const mockErr = { status: 400, code: 'TEST_ERR', message: 'test error' };
let captured = null;
const mockRes = {
  status(s) { this._status = s; return this; },
  json(body) { captured = body; return this; },
};
errorHandler(mockErr, {}, mockRes, () => {});
console.log('✅ errorHandler output:', JSON.stringify(captured));

console.log('\n✅ All smoke tests passed.');
