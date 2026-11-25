'use strict';
const { Router } = require('express');
const { requireAuth } = require('../middleware/auth');
const { getMe, updateMe, changePassword } = require('../controllers/me.controller');
const rateLimit = require('express-rate-limit');

const passwordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
});

const router = Router();

router.get('/',                requireAuth, getMe);
router.put('/',                requireAuth, updateMe);
router.post('/change-password', requireAuth, passwordLimiter, changePassword);

module.exports = router;
