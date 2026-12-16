'use strict';
const { Pool } = require('pg');
const env = require('./env');

const pool = new Pool({
  connectionString: env.DATABASE_URL,
  // Neon requires SSL; allow non-strict SSL locally too
  ssl: { rejectUnauthorized: false },
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
});

pool.on('error', (err) => {
  // Log connection errors without crashing; individual queries will surface errors to callers
  console.error('[db] Unexpected pool error:', err.message);
});

/**
 * Run a parameterised query. Returns the pg Result object.
 * @param {string} text  - SQL string with $1, $2 … placeholders
 * @param {Array}  [params] - parameter values
 */
async function query(text, params) {
  const start = Date.now();
  try {
    const result = await pool.query(text, params);
    const duration = Date.now() - start;
    if (env.NODE_ENV !== 'production') {
      console.log(`[db] query (${duration}ms) rows=${result.rowCount}`);
    }
    return result;
  } catch (err) {
    console.error('[db] Query error:', err.message, '| SQL:', text);
    throw err;
  }
}

/** Test the connection on startup. */
async function testConnection() {
  const result = await query('SELECT NOW() AS now');
  console.log('[db] Connected. Server time:', result.rows[0].now);
}

module.exports = { pool, query, testConnection };

