'use strict';
/**
 * Migration runner.
 * Usage: node scripts/migrate.js
 *
 * Reads every *.sql file from backend/migrations/ in alphabetical order
 * and executes them against the configured DATABASE_URL.
 * Uses IF NOT EXISTS guards in each SQL file so it is safe to re-run.
 */
require('dotenv').config();
const fs   = require('fs');
const path = require('path');
const { Client } = require('pg');

async function runMigrations() {
  const client = new Client({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
  });

  try {
    await client.connect();
    console.log('[migrate] Connected to database');

    const migrationsDir = path.join(__dirname, '..', 'migrations');
    const files = fs
      .readdirSync(migrationsDir)
      .filter((f) => f.endsWith('.sql'))
      .sort(); // alphabetical → numerical order because names are zero-padded

    for (const file of files) {
      const filePath = path.join(migrationsDir, file);
      const sql = fs.readFileSync(filePath, 'utf8');
      console.log(`[migrate] Running ${file} …`);
      await client.query(sql);
      console.log(`[migrate] ✓ ${file}`);
    }

    console.log('[migrate] All migrations complete.');
  } catch (err) {
    console.error('[migrate] Failed:', err.message);
    process.exit(1);
  } finally {
    await client.end();
  }
}

runMigrations();

