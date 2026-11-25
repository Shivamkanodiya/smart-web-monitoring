'use strict';
const { Router } = require('express');
const { requireAuth } = require('../middleware/auth');
const { summary, responseTime } = require('../controllers/dashboard.controller');

const router = Router();

router.get('/summary',       requireAuth, summary);
router.get('/response-time', requireAuth, responseTime);

module.exports = router;
