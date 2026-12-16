'use strict';
const env = require('../config/env');
const logger = require('../utils/logger');
const { runDueChecks } = require('../services/scheduler.service');

/**
 * POST /api/internal/run-checks
 *
 * Called every 5 minutes by cron-job.org to keep the Render free-tier server alive
 * and trigger monitoring checks.
 *
 * Security: requires x-cron-secret header matching CRON_SECRET env var.
 * Responds 202 immediately; checks run in the background.
 */
async function triggerChecks(req, res) {
  // Validate the cron secret at request time (not at startup)
  const secret = env.CRON_SECRET;
  if (!secret || secret === 'your-cron-secret-here') {
    return res.status(503).json({
      error: { code: 'CRON_SECRET_NOT_SET', message: 'CRON_SECRET environment variable is not configured' },
    });
  }

  const provided = req.headers['x-cron-secret'];
  if (!provided || provided !== secret) {
    return res.status(401).json({
      error: { code: 'INVALID_CRON_SECRET', message: 'Invalid or missing x-cron-secret header' },
    });
  }

  // Respond 202 immediately — the external scheduler must not wait
  res.status(202).json({ message: 'Check run started' });

  // Run checks in background (do not await)
  runDueChecks().catch((err) =>
    logger.error('Internal run-checks background error', { message: err.message })
  );
}

module.exports = { triggerChecks };

