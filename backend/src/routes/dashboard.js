'use strict';
const { Router } = require('express');
const { requireAuth } = require('../middleware/auth');
const { summary, responseTime, performance, sslExpiring } = require('../controllers/dashboard.controller');

const router = Router();

router.get('/summary',       requireAuth, summary);
router.get('/response-time', requireAuth, responseTime);
router.get('/performance',   requireAuth, performance);
router.get('/ssl-expiring',  requireAuth, sslExpiring);

module.exports = router;
