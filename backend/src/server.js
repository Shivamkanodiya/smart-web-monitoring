'use strict';
const app    = require('./app');
const env    = require('./config/env');
const logger = require('./utils/logger');
const { testConnection } = require('./config/db');
const { startScheduler } = require('./services/scheduler.service');

async function start() {
  try {
    await testConnection();
    logger.info('Database connection OK');
    startScheduler();
    logger.info('Scheduler started');

    app.listen(env.PORT, () => {
      logger.info('Server started', { port: env.PORT, env: env.NODE_ENV });
    });
  } catch (err) {
    logger.error('Failed to start server', { message: err.message });
    process.exit(1);
  }
}

// Log unhandled rejections instead of crashing silently
process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled rejection', { message: String(reason) });
});

start();
