'use strict';
const app    = require('./app');
const env    = require('./config/env');
const logger = require('./utils/logger');
const { testConnection, pool } = require('./config/db');
const { startScheduler } = require('./services/scheduler.service');

let server;

async function start() {
  try {
    await testConnection();
    logger.info('Database connection OK');
    startScheduler();
    logger.info('Scheduler started');

    server = app.listen(env.PORT, () => {
      logger.info('Server started', { port: env.PORT, env: env.NODE_ENV });
    });
  } catch (err) {
    logger.error('Failed to start server', { message: err.message });
    process.exit(1);
  }
}

function shutdown(signal) {
  logger.info('Shutting down gracefully', { signal });
  if (server) {
    server.close(() => {
      pool.end().finally(() => process.exit(0));
    });
    // Force exit after 8s if keep-alive sockets linger
    setTimeout(() => process.exit(0), 8000).unref();
  } else {
    process.exit(0);
  }
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

// Log unhandled rejections instead of crashing silently
process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled rejection', { message: String(reason) });
});

start();
