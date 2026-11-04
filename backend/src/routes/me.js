'use strict';
const { Router } = require('express');
const { requireAuth } = require('../middleware/auth');
const { getMe } = require('../controllers/me.controller');

const router = Router();

router.get('/', requireAuth, getMe);

module.exports = router;

