'use strict';
const { Router } = require('express');
const { requireAuth } = require('../middleware/auth');
const { summary } = require('../controllers/dashboard.controller');

const router = Router();

router.get('/summary', requireAuth, summary);

module.exports = router;

