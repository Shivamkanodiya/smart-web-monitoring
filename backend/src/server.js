'use strict';
const app = require('./app');
const env = require('./config/env');
const { testConnection } = require('./config/db');
const { startScheduler } = require('./services/scheduler.service');

async function start() {
  try {
    await testConnection();
    startScheduler();

    app.listen(env.PORT, () => {
      console.log(`[server] Running on port ${env.PORT} (${env.NODE_ENV})`);
    });
  } catch (err) {
    console.error('[server] Failed to start:', err.message);
    process.exit(1);
  }
}

start();

