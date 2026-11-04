'use strict';
const { Router } = require('express');
const rateLimit = require('express-rate-limit');
const { signup, login, refresh, logout } = require('../controllers/auth.controller');

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 20,                   // max 20 requests per window per IP
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { code: 'RATE_LIMITED', message: 'Too many requests, please try again later' } },
});

const router = Router();

router.post('/signup',  authLimiter, signup);
router.post('/login',   authLimiter, login);
router.post('/refresh', authLimiter, refresh);
router.post('/logout',  logout);

module.exports = router;

