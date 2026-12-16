'use strict';
const { Router } = require('express');
const { authenticate, readOnly } = require('../middleware/auth');
const { summary, responseTime, performance, sslExpiring } = require('../controllers/dashboard.controller');

const router = Router();
router.use(authenticate, readOnly);

router.get('/summary',       summary);
router.get('/response-time', responseTime);
router.get('/performance',   performance);
router.get('/ssl-expiring',  sslExpiring);

module.exports = router;
