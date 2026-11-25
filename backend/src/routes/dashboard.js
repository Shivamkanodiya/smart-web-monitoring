'use strict';
const { Router } = require('express');
const { requireAuth } = require('../middleware/auth');
const { summary, responseTime, performance } = require('../controllers/dashboard.controller');

const router = Router();

router.get('/summary',       requireAuth, summary);
router.get('/response-time', requireAuth, responseTime);
router.get('/performance',   requireAuth, performance);

module.exports = router;
