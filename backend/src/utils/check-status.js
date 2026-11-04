'use strict';
/**
 * Pure status-determination helpers — no external dependencies.
 * Shared by checker.service.js and unit-test.js.
 */

/**
 * Determines the status of a single HTTP check attempt.
 * Returns 'UP', 'DEGRADED', or 'FAIL'.
 *
 * UP       — 2xx/3xx response within the degraded threshold
 * DEGRADED — 2xx/3xx response but slower than the degraded threshold
 * FAIL     — anything else (needs retry confirmation before marking DOWN)
 *
 * @param {number|null} httpCode
 * @param {number}      responseMs
 * @param {number}      degradedThresholdMs
 * @returns {'UP'|'DEGRADED'|'FAIL'}
 */
function determineAttemptStatus(httpCode, responseMs, degradedThresholdMs) {
  if (httpCode !== null && httpCode >= 200 && httpCode < 400) {
    return responseMs <= degradedThresholdMs ? 'UP' : 'DEGRADED';
  }
  return 'FAIL';
}

/**
 * Maps an Axios/Node error to a short error_type string.
 * @param {Error|null} err
 * @returns {'timeout'|'dns'|'connection'|'http_4xx'|'http_5xx'}
 */
function classifyError(err) {
  if (!err) return 'connection';
  const code = err.code || '';
  if (code === 'ECONNABORTED' || (err.message && err.message.toLowerCase().includes('timeout'))) {
    return 'timeout';
  }
  if (['ENOTFOUND', 'EAI_AGAIN', 'EAI_FAIL'].includes(code)) {
    return 'dns';
  }
  if (['ECONNREFUSED', 'ECONNRESET', 'EHOSTUNREACH', 'ENETUNREACH'].includes(code)) {
    return 'connection';
  }
  if (err.response) {
    const s = err.response.status;
    if (s >= 400 && s < 500) return 'http_4xx';
    if (s >= 500) return 'http_5xx';
  }
  return 'connection';
}

module.exports = { determineAttemptStatus, classifyError };

