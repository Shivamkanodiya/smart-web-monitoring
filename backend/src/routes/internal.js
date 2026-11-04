'use strict';
const { Router } = require('express');
const { triggerChecks } = require('../controllers/internal.controller');

const router = Router();

// No auth middleware — secured by x-cron-secret header instead
router.post('/run-checks', triggerChecks);

module.exports = router;

