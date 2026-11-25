'use strict';
const { Router } = require('express');
const { requireAuth } = require('../middleware/auth');
const { list } = require('../controllers/notifications.controller');
const router = Router();
router.use(requireAuth);
router.get('/', list);
module.exports = router;

